import type { KairosPlugin, KairosStatic, KairosInstance } from '../../core/types/plugin.js';
import {
  calendarDaysBetween,
  dayOfYear,
  daysInMonth,
  getParts,
  isWeekendMethod,
  isoWeek,
  isoWeekYear,
} from '../../core/utils/date-utils.js';

interface CalendarInfo {
  year: number;
  quarter: number;
  month: number;
  week: number;
  weekYear: number;
  isoWeek: number;
  isoWeekYear: number;
  dayOfYear: number;
  dayOfWeek: number;
  daysInMonth: number;
  daysInYear: number;
  isLeapYear: boolean;
  weekOfMonth: number;
}

class CalendarCalculator {
  /**
   * Calculate ISO week number
   * ISO weeks start on Monday and the first week contains January 4th
   */
  static getISOWeek(date: Date): number {
    return isoWeek(date);
  }

  /**
   * Get the year for ISO week
   */
  static getISOWeekYear(date: Date): number {
    return isoWeekYear(date);
  }

  /**
   * Calculate week number (week starts on Sunday by default)
   */
  static getWeek(date: Date, startDay = 0): number {
    return weekNumber(date, startDay, false);
  }

  /**
   * Get the quarter (1-4)
   */
  static getQuarter(date: Date): number {
    return quarterOf(date, false);
  }

  /**
   * Get day of year (1-366)
   */
  static getDayOfYear(date: Date): number {
    return dayOfYear(date);
  }

  /**
   * Get number of days in month
   */
  static getDaysInMonth(date: Date): number {
    return daysInMonthOf(date, false);
  }

  /**
   * Get number of days in year
   */
  static getDaysInYear(year: number): number {
    return this.isLeapYear(year) ? 366 : 365;
  }

  /**
   * Check if year is a leap year
   */
  static isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  /**
   * Get week of month (1-5)
   */
  static getWeekOfMonth(date: Date, startDay = 0): number {
    return weekOfMonthOf(date, startDay, false);
  }

  /**
   * Get full calendar information
   */
  static getCalendarInfo(date: Date): CalendarInfo {
    return calendarInfoOf(date, false);
  }
}

// The helpers below read the date's UTC fields when `utc` is true, so instance
// methods of UTC-mode instances (kairos.utc()) answer in UTC like the core does.

function quarterOf(date: Date, utc: boolean): number {
  return Math.floor(getParts(date, utc).month / 3) + 1;
}

function daysInMonthOf(date: Date, utc: boolean): number {
  const { year, month } = getParts(date, utc);
  return daysInMonth(year, month);
}

function weekdayOf(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(2000, month, day));
  d.setUTCFullYear(year, month, day);
  return d.getUTCDay();
}

function weekNumber(date: Date, startDay: number, utc: boolean): number {
  const { year, month, day } = getParts(date, utc);
  // Week 1 starts on the last `startDay` on or before January 1.
  const daysToWeekStart = (weekdayOf(year, 0, 1) - startDay + 7) % 7;
  const target = new Date(Date.UTC(2000, month, day));
  target.setUTCFullYear(year, month, day);
  const jan1 = new Date(Date.UTC(2000, 0, 1));
  jan1.setUTCFullYear(year, 0, 1);
  const daysDiff = calendarDaysBetween(jan1, target, true) + daysToWeekStart;
  return Math.floor(daysDiff / 7) + 1;
}

function weekOfMonthOf(date: Date, startDay: number, utc: boolean): number {
  const { year, month, day } = getParts(date, utc);
  const offsetDays = (weekdayOf(year, month, 1) - startDay + 7) % 7;
  return Math.ceil((day + offsetDays) / 7);
}

function calendarInfoOf(date: Date, utc: boolean): CalendarInfo {
  const { year, month } = getParts(date, utc);

  return {
    year,
    quarter: quarterOf(date, utc),
    month: month + 1,
    week: weekNumber(date, 0, utc),
    weekYear: year,
    isoWeek: isoWeek(date, utc),
    isoWeekYear: isoWeekYear(date, utc),
    dayOfYear: dayOfYear(date, utc),
    dayOfWeek: utc ? date.getUTCDay() : date.getDay(),
    daysInMonth: daysInMonthOf(date, utc),
    daysInYear: CalendarCalculator.getDaysInYear(year),
    isLeapYear: CalendarCalculator.isLeapYear(year),
    weekOfMonth: weekOfMonthOf(date, 0, utc),
  };
}

function isUTC(instance: KairosInstance): boolean {
  return (instance as unknown as { _isUTC?: boolean })._isUTC === true;
}

const calendarPlugin: KairosPlugin = {
  name: 'calendar',

  install(kairos: KairosStatic) {
    // Add instance methods
    kairos.extend({
      quarter(value?: number): number | KairosInstance {
        const current = quarterOf(this.toDate(), isUTC(this));

        if (value === undefined) {
          return current;
        }

        if (value < 1 || value > 4) {
          throw new Error('Quarter must be between 1 and 4');
        }

        const clone = this.clone();
        const month = (value - 1) * 3 + 1; // First month of the quarter (1-based)
        return clone.month(month);
      },

      week(value?: number): number | KairosInstance {
        const current = weekNumber(this.toDate(), 0, isUTC(this));

        if (value === undefined) {
          return current;
        }

        const clone = this.clone();
        const currentWeek = current;
        const weekDiff = value - currentWeek;
        return clone.add(weekDiff * 7, 'days');
      },

      isoWeek(value?: number): number | KairosInstance {
        const current = isoWeek(this.toDate(), isUTC(this));

        if (value === undefined) {
          return current;
        }

        const clone = this.clone();
        const currentWeek = current;
        const weekDiff = value - currentWeek;
        return clone.add(weekDiff * 7, 'days');
      },

      isoWeekYear(): number {
        return isoWeekYear(this.toDate(), isUTC(this));
      },

      weekYear(): number {
        return this.year();
      },

      dayOfYear(value?: number): number | KairosInstance {
        const current = dayOfYear(this.toDate(), isUTC(this));

        if (value === undefined) {
          return current;
        }

        // Start of the given day of the year, in the instance's mode (local or UTC)
        return this.clone()
          .add(value - current, 'days')
          .startOf('day');
      },

      daysInMonth(): number {
        return daysInMonthOf(this.toDate(), isUTC(this));
      },

      daysInYear(): number {
        return CalendarCalculator.getDaysInYear(this.year());
      },

      isLeapYear(): boolean {
        return CalendarCalculator.isLeapYear(this.year());
      },

      weekOfMonth(): number {
        return weekOfMonthOf(this.toDate(), 0, isUTC(this));
      },

      calendarInfo(): CalendarInfo {
        return calendarInfoOf(this.toDate(), isUTC(this));
      },

      startOfQuarter(): KairosInstance {
        return this.clone().startOf('quarter');
      },

      endOfQuarter(): KairosInstance {
        return this.clone().endOf('quarter');
      },

      startOfWeek(startDay = 0): KairosInstance {
        const clone = this.clone();
        const day = clone.day();
        const diff = (day < startDay ? -7 : 0) + startDay - day;
        return clone.add(diff, 'days').startOf('day');
      },

      endOfWeek(startDay = 0): KairosInstance {
        const clone = this.clone();
        const day = clone.day();
        const diff = (day < startDay ? -7 : 0) + startDay - day + 6;
        return clone.add(diff, 'days').endOf('day');
      },

      startOfISOWeek(): KairosInstance {
        return this.startOfWeek(1); // ISO weeks start on Monday
      },

      endOfISOWeek(): KairosInstance {
        return this.endOfWeek(1); // ISO weeks start on Monday
      },

      isWeekday(): boolean {
        return !this.isWeekend();
      },

      isSameQuarter(other: KairosInstance): boolean {
        return this.quarter() === other.quarter() && this.year() === other.year();
      },

      isSameWeek(other: KairosInstance, startDay = 0): boolean {
        const thisStart = this.startOfWeek(startDay);
        const otherStart = other.startOfWeek(startDay);
        // Compare just the date parts, not the time
        return thisStart.format('YYYY-MM-DD') === otherStart.format('YYYY-MM-DD');
      },

      isSameISOWeek(other: KairosInstance): boolean {
        return this.isoWeek() === other.isoWeek() && this.isoWeekYear() === other.isoWeekYear();
      },

      weeksInYear(): number {
        const lastDay = kairos(new Date(this.year(), 11, 31));
        return CalendarCalculator.getWeek(lastDay.toDate());
      },

      isoWeeksInYear(): number {
        const year = this.year();
        const lastWeek = CalendarCalculator.getISOWeek(new Date(year, 11, 31));

        // If last week is 1, then the year has 52 weeks
        if (lastWeek === 1) {
          return CalendarCalculator.getISOWeek(new Date(year, 11, 24));
        }

        return lastWeek;
      },
    });

    // Shared with the business-workday plugin (same definition, Saturday and
    // Sunday); a fallback, so installing both never reports a collision.
    kairos.extend({ isWeekend: isWeekendMethod }, { fallback: true });

    // Add static methods
    kairos.addStatic({
      calendar: CalendarCalculator,
    });
  },
};

export default calendarPlugin;
export { CalendarCalculator };
export type { CalendarInfo };
