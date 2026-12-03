import type {
  HolidayRule,
  HolidayInfo,
  HolidayEngine as IHolidayEngine,
  HolidayCalculator,
} from '../../core/types/holiday.js';
import type { KairosPlugin } from '../../core/types/plugin.js';
import { createHolidayCache } from '../../core/utils/cache.js';
import { validateHolidayRule } from '../../core/utils/validators.js';
import { localeManager } from '../../core/locale-manager.js';
import { makeDate, wallClockDate } from '../../core/utils/date-utils.js';
import { FixedCalculator } from './calculators/fixed.js';
import { NthWeekdayCalculator } from './calculators/nth-weekday.js';
import { EasterCalculator } from './calculators/easter.js';
import { LunarCalculator } from './calculators/lunar.js';
import { RelativeCalculator } from './calculators/relative.js';
import { CustomCalculator } from './calculators/custom.js';

export class HolidayEngine implements IHolidayEngine {
  private calculators = new Map<string, HolidayCalculator>();
  private cache = createHolidayCache();
  // Keyed by rule object identity: two different rules that share a name (e.g. a
  // user rule and a locale rule) must never share cached dates.
  private ruleCache = new WeakMap<HolidayRule, Map<number, Date[]>>();
  private dayIndexCache = new WeakMap<
    HolidayRule[],
    {
      rules: HolidayRule[];
      active: Array<boolean | undefined>;
      years: Map<number, Map<string, HolidayInfo>>;
    }
  >();

  constructor() {
    this.registerCalculators();
  }

  private registerCalculators(): void {
    // All built-in calculators are available out of the box; the calculator
    // plugins remain usable (they simply re-register the same strategies).
    this.calculators.set('fixed', new FixedCalculator());
    this.calculators.set('nth-weekday', new NthWeekdayCalculator());
    this.calculators.set('easter-based', new EasterCalculator());
    this.calculators.set('lunar', new LunarCalculator());
    this.calculators.set('relative', new RelativeCalculator());
    this.calculators.set('custom', new CustomCalculator());
  }

  private getYearCache(rule: HolidayRule): Map<number, Date[]> {
    let yearCache = this.ruleCache.get(rule);
    if (!yearCache) {
      yearCache = new Map();
      this.ruleCache.set(rule, yearCache);
    }
    return yearCache;
  }

  registerCalculator(type: string, calculator: HolidayCalculator): void {
    if (this.calculators.get(type) !== calculator && this.calculators.has(type)) {
      // A different strategy may produce different dates: drop cached results.
      this.clearCache();
    }
    this.calculators.set(type, calculator);
  }

  calculate(rule: HolidayRule, year: number): Date[] {
    const errors = validateHolidayRule(rule);
    if (errors.length > 0) {
      throw new Error(`Invalid holiday rule: ${errors.join(', ')}`);
    }

    const yearCache = this.getYearCache(rule);
    if (yearCache.has(year)) {
      return yearCache.get(year)!.map((d) => new Date(d.getTime()));
    }

    const calculator = this.calculators.get(rule.type);
    if (!calculator) {
      throw new Error(`Unknown holiday type: ${rule.type}`);
    }

    let dates = calculator.calculate(rule, year);

    // Apply observed rules if present
    if (rule.observedRule) {
      dates = this.applyObservedRules(dates, rule.observedRule);
    }

    // Apply duration if specified
    if (rule.duration && rule.duration > 1) {
      dates = this.expandDuration(dates, rule.duration);
    }

    // Cache the result (callers get copies so they cannot corrupt the cache)
    yearCache.set(year, dates);

    return dates.map((d) => new Date(d.getTime()));
  }

  private applyObservedRules(dates: Date[], observedRule: any): Date[] {
    const result: Date[] = [];

    for (const date of dates) {
      const weekday = date.getDay();
      const isWeekend = observedRule.weekends
        ? observedRule.weekends.includes(weekday)
        : weekday === 0 || weekday === 6;

      if (!isWeekend) {
        result.push(date);
        continue;
      }

      switch (observedRule.type) {
        case 'substitute':
          result.push(this.findSubstituteDate(date, observedRule));
          break;
        case 'nearest-weekday':
          result.push(this.findNearestWeekday(date));
          break;
        case 'bridge':
          result.push(date);
          result.push(this.findBridgeDate(date));
          break;
        default:
          result.push(date);
      }
    }

    return result;
  }

  private findSubstituteDate(date: Date, observedRule: any): Date {
    const direction = observedRule.direction || 'forward';
    const weekends = observedRule.weekends || [0, 6];

    // Validation: Ensure weekends array doesn't include all days (0-6)
    // If it does, there's no valid non-weekend day to substitute
    const uniqueWeekends = new Set(weekends);
    if (uniqueWeekends.size >= 7) {
      throw new Error(
        'Invalid observed rule configuration: weekends array cannot include all days (0-6). ' +
          'There must be at least one non-weekend day available for substitution.'
      );
    }

    const current = new Date(date);
    const increment = direction === 'forward' ? 1 : -1;

    // Add iteration limit to prevent infinite loops (max 7 days to find a non-weekend)
    let iterations = 0;
    const maxIterations = 7;

    while (weekends.includes(current.getDay())) {
      if (++iterations > maxIterations) {
        throw new Error(
          `Unable to find substitute date within ${maxIterations} days. ` +
            'This indicates a configuration error in the observed rule.'
        );
      }
      current.setDate(current.getDate() + increment);
    }

    return current;
  }

  private findNearestWeekday(date: Date): Date {
    const weekday = date.getDay();

    if (weekday === 0) {
      // Sunday
      return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    } else if (weekday === 6) {
      // Saturday
      return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
    }

    return date;
  }

  private findBridgeDate(date: Date): Date {
    // Simple bridge logic - can be enhanced
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  }

  private expandDuration(dates: Date[], duration: number): Date[] {
    const result: Date[] = [];

    for (const date of dates) {
      for (let i = 0; i < duration; i++) {
        const expandedDate = new Date(date);
        expandedDate.setDate(expandedDate.getDate() + i);
        result.push(expandedDate);
      }
    }

    return result;
  }

  isHoliday(date: Date, holidays: HolidayRule[]): HolidayInfo | null {
    if (isNaN(date.getTime())) {
      return null;
    }
    const info = this.getDayIndex(date.getFullYear(), holidays).get(
      `${date.getMonth()}-${date.getDate()}`
    );
    if (!info) {
      return null;
    }
    return { ...info, date: new Date(info.date.getTime()), regions: [...(info.regions || [])] };
  }

  /**
   * Per-year lookup table (month-day -> holiday) for a rule list. Observed dates
   * and multi-day holidays can cross a year boundary (New Year's Day on a
   * Saturday is observed on Friday, December 31), so the rules of the adjacent
   * years are evaluated too. The first matching rule (in list order) wins.
   * The table is rebuilt whenever the list or a rule's `active` flag changes.
   */
  private getDayIndex(year: number, holidays: HolidayRule[]): Map<string, HolidayInfo> {
    let entry = this.dayIndexCache.get(holidays);
    if (
      !entry ||
      entry.rules.length !== holidays.length ||
      entry.rules.some((rule, i) => rule !== holidays[i] || entry!.active[i] !== rule.active)
    ) {
      entry = { rules: [...holidays], active: holidays.map((r) => r.active), years: new Map() };
      this.dayIndexCache.set(holidays, entry);
    }

    let index = entry.years.get(year);
    if (!index) {
      index = new Map();
      for (const holiday of holidays) {
        if (!holiday.active && holiday.active !== undefined) {
          continue;
        }
        for (const y of [year, year - 1, year + 1]) {
          for (const holidayDate of this.calculateWithContext(holiday, y, holidays)) {
            if (holidayDate.getFullYear() !== year) {
              continue;
            }
            const key = `${holidayDate.getMonth()}-${holidayDate.getDate()}`;
            if (!index.has(key)) {
              index.set(key, {
                id: holiday.id || holiday.name,
                name: holiday.name,
                type: holiday.type,
                date: holidayDate,
                regions: holiday.regions || [],
              });
            }
          }
        }
      }
      entry.years.set(year, index);
    }
    return index;
  }

  getHolidaysForYear(year: number, holidays: HolidayRule[]): HolidayInfo[] {
    const result: HolidayInfo[] = [];

    for (const holiday of holidays) {
      if (!holiday.active && holiday.active !== undefined) {
        continue;
      }

      const dates = this.calculateWithContext(holiday, year, holidays);

      for (const date of dates) {
        result.push({
          id: holiday.id || holiday.name,
          name: holiday.name,
          type: holiday.type,
          date,
          regions: holiday.regions || [],
        });
      }
    }

    return result.sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  private calculateWithContext(
    rule: HolidayRule,
    year: number,
    allHolidays: HolidayRule[]
  ): Date[] {
    const errors = validateHolidayRule(rule);
    if (errors.length > 0) {
      throw new Error(`Invalid holiday rule: ${errors.join(', ')}`);
    }

    const yearCache = this.getYearCache(rule);
    if (yearCache.has(year)) {
      return yearCache.get(year)!.map((d) => new Date(d.getTime()));
    }

    const calculator = this.calculators.get(rule.type);
    if (!calculator) {
      throw new Error(`Unknown holiday type: ${rule.type}`);
    }

    // Pass context with all holidays for relative calculations
    let dates: Date[];
    if (rule.type === 'relative') {
      dates = (calculator as any).calculate(rule, year, { holidays: allHolidays });
    } else {
      dates = calculator.calculate(rule, year);
    }

    // Apply observed rules if present
    if (rule.observedRule) {
      dates = this.applyObservedRules(dates, rule.observedRule);
    }

    // Apply duration if specified
    if (rule.duration && rule.duration > 1) {
      dates = this.expandDuration(dates, rule.duration);
    }

    // Cache the result (callers get copies so they cannot corrupt the cache)
    yearCache.set(year, dates);

    return dates.map((d) => new Date(d.getTime()));
  }

  getHolidaysInRange(start: Date, end: Date, holidays: HolidayRule[]): HolidayInfo[] {
    const result: HolidayInfo[] = [];
    // Include adjacent years: observed/multi-day dates can cross year boundaries.
    const startYear = start.getFullYear() - 1;
    const endYear = end.getFullYear() + 1;

    for (let year = startYear; year <= endYear; year++) {
      const yearHolidays = this.getHolidaysForYear(year, holidays);

      for (const holiday of yearHolidays) {
        if (holiday.date >= start && holiday.date <= end) {
          result.push(holiday);
        }
      }
    }

    return result;
  }

  getNextHoliday(after: Date, holidays: HolidayRule[]): HolidayInfo | null {
    const year = after.getFullYear();

    // Check current year
    const currentYearHolidays = this.getHolidaysForYear(year, holidays);
    for (const holiday of currentYearHolidays) {
      if (holiday.date > after) {
        return holiday;
      }
    }

    // Check next year
    const nextYearHolidays = this.getHolidaysForYear(year + 1, holidays);
    return nextYearHolidays[0] || null;
  }

  getPreviousHoliday(before: Date, holidays: HolidayRule[]): HolidayInfo | null {
    const year = before.getFullYear();

    // Check current year
    const currentYearHolidays = this.getHolidaysForYear(year, holidays);
    for (let i = currentYearHolidays.length - 1; i >= 0; i--) {
      const holiday = currentYearHolidays[i]!;
      if (holiday.date < before) {
        return holiday;
      }
    }

    // Check previous year
    const prevYearHolidays = this.getHolidaysForYear(year - 1, holidays);
    return prevYearHolidays[prevYearHolidays.length - 1] || null;
  }

  clearCache(): void {
    this.cache.clear();
    this.ruleCache = new WeakMap();
    this.dayIndexCache = new WeakMap();
  }
}

// Global engine instance (shared with the business-day plugin)
const engine = new HolidayEngine();
export { engine as defaultHolidayEngine };

export default {
  name: 'holiday-engine',
  version: '1.0.0',
  size: 2048,
  install(kairos, _utils) {
    // UTC-mode instances are looked up by their UTC calendar day, and holiday dates
    // come back as UTC midnight for them (local midnight otherwise).
    const isUTC = (instance: unknown): boolean =>
      (instance as { _isUTC?: boolean })._isUTC === true;
    const dayOf = (instance: { toDate(): Date }): Date =>
      wallClockDate(instance.toDate(), isUTC(instance));
    const holidayAt = (instance: unknown, date: Date): any =>
      isUTC(instance)
        ? kairos.utc(makeDate(true, date.getFullYear(), date.getMonth(), date.getDate()))
        : kairos(date);

    kairos.extend({
      isHoliday(holidays?: HolidayRule[]): boolean {
        const rules = holidays || localeManager.getHolidays();
        return engine.isHoliday(dayOf(this), rules) !== null;
      },

      getHolidayInfo(holidays?: HolidayRule[]): HolidayInfo | null {
        const rules = holidays || localeManager.getHolidays();
        return engine.isHoliday(dayOf(this), rules);
      },

      getHolidayName(holidays?: HolidayRule[]): string | null {
        const rules = holidays || localeManager.getHolidays();
        return engine.isHoliday(dayOf(this), rules)?.name ?? null;
      },

      nextHoliday(holidays?: HolidayRule[]): any {
        const rules = holidays || localeManager.getHolidays();
        const next = engine.getNextHoliday(dayOf(this), rules);
        return next ? holidayAt(this, next.date) : null;
      },

      previousHoliday(holidays?: HolidayRule[]): any {
        const rules = holidays || localeManager.getHolidays();
        const prev = engine.getPreviousHoliday(dayOf(this), rules);
        return prev ? holidayAt(this, prev.date) : null;
      },

      // Generic getHolidays that uses the locale manager
      getHolidays(type?: string): HolidayRule[] {
        return localeManager.getHolidays(undefined, type);
      },
    });

    kairos.addStatic?.({
      getYearHolidays(year: number, holidays: HolidayRule[]): HolidayInfo[] {
        return engine.getHolidaysForYear(year, holidays);
      },

      /** Holidays (with dates) of a year for the current locale, or for the given rules. */
      getHolidays(year?: number, holidays?: HolidayRule[]): HolidayInfo[] {
        const targetYear = year ?? new Date().getFullYear();
        return engine.getHolidaysForYear(targetYear, holidays || localeManager.getHolidays());
      },

      getHolidaysInRange(start: any, end: any, holidays: HolidayRule[]): HolidayInfo[] {
        const startDate = kairos(start).toDate();
        const endDate = kairos(end).toDate();
        return engine.getHolidaysInRange(startDate, endDate, holidays);
      },

      holidayEngine: engine,
    });
  },
} as KairosPlugin;
