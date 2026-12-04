import type { BusinessDayConfig, HolidayRule } from '../../core/types/holiday.js';
import type { KairosInstance } from '../../core/types/base.js';
import type { KairosPlugin } from '../../core/types/plugin.js';
import { defaultHolidayEngine } from '../holiday/engine.js';
import {
  calendarDaysBetween,
  isWeekendMethod,
  wallClockDate,
} from '../../core/utils/date-utils.js';

function isUTC(instance: KairosInstance): boolean {
  return (instance as unknown as { _isUTC?: boolean })._isUTC === true;
}

/** The instance's calendar day as a local date (UTC-mode instances read UTC fields). */
function dayOf(instance: KairosInstance): Date {
  return wallClockDate(instance.toDate(), isUTC(instance));
}

/**
 * `config` without its `undefined` values: a setting forwarded unset (e.g.
 * `weekends: undefined`) keeps the default (or current) value instead of erasing it.
 */
function definedConfig(config: Partial<BusinessDayConfig>): Partial<BusinessDayConfig> {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined));
}

/**
 * Calculator for business day operations with configurable weekends and holidays.
 * Provides efficient caching for repeated calculations.
 *
 * @example
 * ```typescript
 * import { BusinessDayCalculator } from 'kairos/plugins/business';
 *
 * const calculator = new BusinessDayCalculator({
 *   weekends: [0, 6],  // Sunday, Saturday
 *   holidays: [
 *     { id: 'new-year', name: 'New Year', type: 'fixed', rule: { month: 1, day: 1 } }
 *   ]
 * });
 *
 * const isBusinessDay = calculator.isBusinessDay(new Date());
 * const nextBusinessDay = calculator.nextBusinessDay(new Date());
 * ```
 */
export class BusinessDayCalculator {
  private config: BusinessDayConfig;
  private cache = new Map<string, boolean>();
  /** Holidays last applied by `setHolidays` (rules and their `active` flags). */
  private holidaySnapshot: { rules: HolidayRule[]; active: unknown[] } | null = null;

  /**
   * Creates a new BusinessDayCalculator.
   *
   * @param config - Configuration object for business day rules
   * @param config.weekends - Array of weekend days (0=Sunday, 1=Monday, etc.)
   * @param config.holidays - Array of holiday rules
   * @param config.customRules - Array of custom rule functions
   */
  constructor(config: BusinessDayConfig = {}) {
    this.config = {
      weekends: [0, 6], // Sunday, Saturday
      holidays: [],
      customRules: [],
      ...definedConfig(config),
    };
  }

  updateConfig(config: Partial<BusinessDayConfig>): void {
    this.config = { ...this.config, ...definedConfig(config) };
    this.cache.clear();
    this.holidaySnapshot = null;
  }

  /**
   * Like `updateConfig({ holidays })`, but keeps the cached results when the list holds the
   * same rules (with the same `active` flags) as the last call, so callers may pass the
   * current locale's holidays on every call.
   */
  setHolidays(holidays: HolidayRule[]): void {
    const snapshot = this.holidaySnapshot;
    if (
      snapshot &&
      snapshot.rules.length === holidays.length &&
      snapshot.rules.every((rule, i) => rule === holidays[i] && snapshot.active[i] === rule.active)
    ) {
      return;
    }
    this.updateConfig({ holidays });
    this.holidaySnapshot = { rules: [...holidays], active: holidays.map((rule) => rule.active) };
  }

  /**
   * Checks if a given date is a business day.
   * Business days exclude weekends, holidays, and any custom rules.
   * Results are cached for performance.
   *
   * @param date - The date to check
   * @returns True if the date is a business day
   *
   * @example
   * ```typescript
   * const calc = new BusinessDayCalculator();
   *
   * console.log(calc.isBusinessDay(new Date('2024-01-01'))); // false (New Year)
   * console.log(calc.isBusinessDay(new Date('2024-01-02'))); // true (Tuesday)
   * console.log(calc.isBusinessDay(new Date('2024-01-06'))); // false (Saturday)
   * ```
   */
  isBusinessDay(date: Date): boolean {
    if (isNaN(date.getTime())) {
      return false;
    }
    // Key by the local calendar date: weekends and holidays are local-date concepts
    // (a UTC-date key mixed up e.g. Saturday 00:30 in UTC+2 with Friday).
    const cacheKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const cached = this.cache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const result = this.calculateIsBusinessDay(date);
    if (this.cache.size >= 10000) {
      this.cache.clear();
    }
    this.cache.set(cacheKey, result);
    return result;
  }

  private calculateIsBusinessDay(date: Date): boolean {
    // Check if it's a weekend
    const dayOfWeek = date.getDay();
    if (this.config.weekends?.includes(dayOfWeek)) {
      return false;
    }

    // Check if it's a holiday
    if (this.config.holidays && this.config.holidays.length > 0) {
      // Use the shared holiday engine directly (it used to be looked up on a
      // `globalThis.kairos` that only existed in the test setup, so holidays were ignored).
      if (defaultHolidayEngine.isHoliday(date, this.config.holidays)) {
        return false;
      }
    }

    // Check custom rules
    if (this.config.customRules) {
      for (const rule of this.config.customRules) {
        if (!rule(date)) {
          return false;
        }
      }
    }

    return true;
  }

  nextBusinessDay(date: Date, maxIterations: number = 1000): Date {
    const next = new Date(date);
    next.setDate(next.getDate() + 1);

    let iterations = 0;
    while (!this.isBusinessDay(next)) {
      if (++iterations > maxIterations) {
        throw new Error(
          'No business day found within reasonable range (1000 days). Check your business day configuration.'
        );
      }
      next.setDate(next.getDate() + 1);
    }

    return next;
  }

  previousBusinessDay(date: Date, maxIterations: number = 1000): Date {
    const prev = new Date(date);
    prev.setDate(prev.getDate() - 1);

    let iterations = 0;
    while (!this.isBusinessDay(prev)) {
      if (++iterations > maxIterations) {
        throw new Error(
          'No business day found within reasonable range (1000 days). Check your business day configuration.'
        );
      }
      prev.setDate(prev.getDate() - 1);
    }

    return prev;
  }

  addBusinessDays(date: Date, days: number, maxIterations: number = 10000): Date {
    if (days === 0) return new Date(date);

    const current = new Date(date);
    let count = 0;
    const direction = days > 0 ? 1 : -1;
    const target = Math.abs(days);
    let iterations = 0;

    while (count < target) {
      if (++iterations > maxIterations) {
        throw new Error(
          `Unable to add ${days} business days within ${maxIterations} iterations. Check your business day configuration.`
        );
      }

      current.setDate(current.getDate() + direction);

      if (this.isBusinessDay(current)) {
        count++;
      }
    }

    return current;
  }

  businessDaysBetween(start: Date, end: Date): number {
    const startDate = new Date(start);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(end);
    endDate.setHours(0, 0, 0, 0);

    if (startDate.getTime() === endDate.getTime()) {
      return 0;
    }

    const isForward = startDate < endDate;
    const direction = isForward ? 1 : -1;
    let count = 0;
    const current = new Date(startDate);

    // Move to next/previous day first (don't count start date)
    current.setDate(current.getDate() + direction);

    while (
      isForward ? current.getTime() <= endDate.getTime() : current.getTime() >= endDate.getTime()
    ) {
      if (this.isBusinessDay(current)) {
        count++;
      }
      current.setDate(current.getDate() + direction);
    }

    return isForward ? count : -count;
  }

  businessDaysInMonth(year: number, month: number): number {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    let count = 0;
    const current = new Date(firstDay);

    while (current <= lastDay) {
      if (this.isBusinessDay(current)) {
        count++;
      }
      current.setDate(current.getDate() + 1);
    }

    return count;
  }

  businessDaysInYear(year: number): number {
    const firstDay = new Date(year, 0, 1);
    const lastDay = new Date(year, 11, 31);

    let count = 0;
    const current = new Date(firstDay);

    while (current <= lastDay) {
      if (this.isBusinessDay(current)) {
        count++;
      }
      current.setDate(current.getDate() + 1);
    }

    return count;
  }

  // Settlement date calculation (T+N business days)
  settlementDate(date: Date, days: number): Date {
    return this.addBusinessDays(date, days);
  }

  // Get all business days in a month
  getBusinessDaysInMonth(year: number, month: number): Date[] {
    const result: Date[] = [];
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const current = new Date(firstDay);

    while (current <= lastDay) {
      if (this.isBusinessDay(current)) {
        result.push(new Date(current));
      }
      current.setDate(current.getDate() + 1);
    }

    return result;
  }

  // Get all business days in a date range
  getBusinessDaysInRange(start: Date, end: Date): Date[] {
    const result: Date[] = [];
    const current = new Date(start);

    while (current <= end) {
      if (this.isBusinessDay(current)) {
        result.push(new Date(current));
      }
      current.setDate(current.getDate() + 1);
    }

    return result;
  }

  // Get Nth business day of month
  getNthBusinessDay(year: number, month: number, nth: number): Date | null {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const current = new Date(firstDay);
    let count = 0;

    while (current <= lastDay) {
      if (this.isBusinessDay(current)) {
        count++;
        if (count === nth) {
          return new Date(current);
        }
      }
      current.setDate(current.getDate() + 1);
    }

    return null;
  }

  // Get last business day of month
  getLastBusinessDay(year: number, month: number): Date | null {
    const lastDay = new Date(year, month + 1, 0);
    const current = new Date(lastDay);

    while (current.getMonth() === month) {
      if (this.isBusinessDay(current)) {
        return new Date(current);
      }
      current.setDate(current.getDate() - 1);
    }

    return null;
  }

  clearCache(): void {
    this.cache.clear();
  }
}

// Default business day calculator
const defaultCalculator = new BusinessDayCalculator();

export default {
  name: 'business-workday',
  version: '1.0.0',
  size: 2048,
  dependencies: ['holiday-engine'],
  install(kairos, _utils) {
    // The instance on the calendar day `day` (from dayOf): local instances keep the
    // calculator's result; UTC-mode ones move by whole days and stay in UTC.
    const moveTo = (instance: KairosInstance, day: Date): KairosInstance =>
      isUTC(instance)
        ? instance.clone().add(calendarDaysBetween(dayOf(instance), day), 'days')
        : kairos(day);

    // Add business day methods to Kairos instances
    kairos.extend({
      isBusinessDay(config?: BusinessDayConfig): boolean {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;

        // Get holidays from current locale if available
        if (!config?.holidays && this.getHolidays) {
          const holidays = this.getHolidays();
          calculator.setHolidays(holidays);
        }

        return calculator.isBusinessDay(dayOf(this));
      },

      nextBusinessDay(config?: BusinessDayConfig): KairosInstance {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;

        if (!config?.holidays && this.getHolidays) {
          const holidays = this.getHolidays();
          calculator.setHolidays(holidays);
        }

        const nextDate = calculator.nextBusinessDay(dayOf(this));
        return moveTo(this, nextDate);
      },

      previousBusinessDay(config?: BusinessDayConfig): KairosInstance {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;

        if (!config?.holidays && this.getHolidays) {
          const holidays = this.getHolidays();
          calculator.setHolidays(holidays);
        }

        const prevDate = calculator.previousBusinessDay(dayOf(this));
        return moveTo(this, prevDate);
      },

      addBusinessDays(days: number, config?: BusinessDayConfig): KairosInstance {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;

        if (!config?.holidays && this.getHolidays) {
          const holidays = this.getHolidays();
          calculator.setHolidays(holidays);
        }

        const resultDate = calculator.addBusinessDays(dayOf(this), days);
        return moveTo(this, resultDate);
      },

      businessDaysBetween(other: KairosInstance, config?: BusinessDayConfig): number {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;

        if (!config?.holidays && this.getHolidays) {
          const holidays = this.getHolidays();
          calculator.setHolidays(holidays);
        }

        return calculator.businessDaysBetween(dayOf(this), dayOf(other));
      },

      businessDaysInMonth(config?: BusinessDayConfig): number {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;

        if (!config?.holidays && this.getHolidays) {
          const holidays = this.getHolidays();
          calculator.setHolidays(holidays);
        }

        return calculator.businessDaysInMonth(this.year(), this.month() - 1);
      },

      settlementDate(days: number, config?: BusinessDayConfig): KairosInstance {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;

        if (!config?.holidays && this.getHolidays) {
          const holidays = this.getHolidays();
          calculator.setHolidays(holidays);
        }

        const settlementDate = calculator.settlementDate(dayOf(this), days);
        return moveTo(this, settlementDate);
      },

      // Check if it's a working hour (9 AM to 5 PM by default)
      isWorkingHour(startHour: number = 9, endHour: number = 17): boolean {
        const hour = this.hour();
        return this.isBusinessDay() && hour >= startHour && hour < endHour;
      },
    });

    // Shared with the calendar plugin (same definition, Saturday and Sunday);
    // a fallback, so installing both never reports a collision.
    kairos.extend({ isWeekend: isWeekendMethod }, { fallback: true });

    // Add static methods
    kairos.addStatic?.({
      businessDayCalculator: defaultCalculator,

      createBusinessDayCalculator(config: BusinessDayConfig): BusinessDayCalculator {
        return new BusinessDayCalculator(config);
      },

      getBusinessDaysInMonth(year: number, month: number, config?: BusinessDayConfig): any[] {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;
        const dates = calculator.getBusinessDaysInMonth(year, month - 1);
        return dates.map((date) => kairos(date));
      },

      getBusinessDaysInRange(start: any, end: any, config?: BusinessDayConfig): any[] {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;
        const startDate = kairos(start).toDate();
        const endDate = kairos(end).toDate();
        const dates = calculator.getBusinessDaysInRange(startDate, endDate);
        return dates.map((date) => kairos(date));
      },

      getNthBusinessDay(year: number, month: number, nth: number, config?: BusinessDayConfig): any {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;
        const date = calculator.getNthBusinessDay(year, month - 1, nth);
        return date ? kairos(date) : null;
      },

      getLastBusinessDay(year: number, month: number, config?: BusinessDayConfig): any {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;
        const date = calculator.getLastBusinessDay(year, month - 1);
        return date ? kairos(date) : null;
      },

      businessDaysInYear(year: number, config?: BusinessDayConfig): number {
        const calculator = config ? new BusinessDayCalculator(config) : defaultCalculator;
        return calculator.businessDaysInYear(year);
      },
    });
  },
} as KairosPlugin;
