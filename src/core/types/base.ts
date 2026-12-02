export interface KairosInstance {
  valueOf(): number;
  toString(): string;
  toISOString(): string;
  toDate(): Date;
  clone(): KairosInstance;

  // Getters
  year(): number;
  month(): number;
  date(): number;
  day(): number;
  hour(): number;
  minute(): number;
  second(): number;
  millisecond(): number;

  // Setters
  year(value: number): KairosInstance;
  month(value: number): KairosInstance;
  date(value: number): KairosInstance;
  hour(value: number): KairosInstance;
  minute(value: number): KairosInstance;
  second(value: number): KairosInstance;
  millisecond(value: number): KairosInstance;

  // Manipulation
  add(amount: number, unit: TimeUnit): KairosInstance;
  subtract(amount: number, unit: TimeUnit): KairosInstance;

  // Comparison (an optional unit compares at that granularity, e.g. 'day')
  isBefore(other: KairosInput, unit?: TimeUnit): boolean;
  isAfter(other: KairosInput, unit?: TimeUnit): boolean;
  isSame(other: KairosInput, unit?: TimeUnit): boolean;
  isSameOrBefore(other: KairosInput, unit?: TimeUnit): boolean;
  isSameOrAfter(other: KairosInput, unit?: TimeUnit): boolean;
  isBetween(
    start: KairosInput,
    end: KairosInput,
    unit?: TimeUnit | null,
    inclusivity?: '()' | '[]' | '[)' | '(]'
  ): boolean;
  diff(other: KairosInput, unit?: TimeUnit, asFloat?: boolean): number;

  // Start/end of unit
  startOf(unit: TimeUnit): KairosInstance;
  endOf(unit: TimeUnit): KairosInstance;

  // Validation and conversion
  isValid(): boolean;
  offset(): number;
  toJSON(): string | null;

  // Formatting
  format(template?: string): string;

  // Extensions (added by plugins)
  [key: string]: any;
}

export type TimeUnit =
  | 'year'
  | 'years'
  | 'y'
  | 'quarter'
  | 'quarters'
  | 'Q'
  | 'month'
  | 'months'
  | 'M'
  | 'isoWeek'
  | 'isoWeeks'
  | 'W'
  | 'week'
  | 'weeks'
  | 'w'
  | 'day'
  | 'days'
  | 'd'
  | 'date'
  | 'dates'
  | 'D'
  | 'hour'
  | 'hours'
  | 'h'
  | 'minute'
  | 'minutes'
  | 'm'
  | 'second'
  | 'seconds'
  | 's'
  | 'millisecond'
  | 'milliseconds'
  | 'ms';

// Date-like object interface
export interface DateLike {
  _date?: Date;
  toDate?(): Date;
  year?: number;
  month?: number;
  day?: number;
  hour?: number;
  minute?: number;
  second?: number;
  millisecond?: number;
  /** A Date (legacy) or the day of month (alias of `day`). */
  date?: Date | number;
}

export type KairosInput =
  | string
  | number
  | Date
  | number[]
  | KairosInstance
  | DateLike
  | null
  | undefined;

/**
 * What `kairos.use()` accepts: a plugin, or a module namespace object whose
 * `default` export is a plugin (`import * as p from '...'`, or `require()` of
 * the ESM build).
 */
export type KairosPluginInput = KairosPlugin | { readonly default: KairosPlugin };

export interface KairosPlugin {
  name: string;
  version?: string;
  size?: number;
  dependencies?: string[];
  install(kairos: KairosStatic, utils: any): void;
}

export interface KairosStatic {
  (input?: KairosInput): KairosInstance;
  use(plugin: KairosPluginInput | KairosPluginInput[]): KairosStatic;
  /**
   * Adds instance methods; `this` inside them is the Kairos instance. A method
   * another plugin already defines is replaced (last installed wins) with a
   * development warning; `{ fallback: true }` adds methods only where none exist.
   */
  extend(
    methods: Record<string, (this: KairosInstance, ...args: any[]) => any>,
    options?: { fallback?: boolean }
  ): void;
  /** Without an argument: the current locale code. With one: switches locale and returns kairos. */
  locale(): string;
  locale(name: string): KairosStatic;
  setLocale(name: string): KairosStatic;
  getAvailableLocales(): string[];
  utc(input?: KairosInput): KairosInstance;
  unix(timestamp: number | string): KairosInstance;
  isKairos(value: unknown): value is KairosInstance;
  /** Gets (and optionally sets) strict parsing mode. */
  strict(enabled?: boolean): boolean;

  // Plugin registry
  plugins: Map<string, KairosPlugin>;

  // Extensions
  [key: string]: any;
}

export interface KairosConfig {
  locale: string;
  timezone?: string;
  strict?: boolean;
  suppressDeprecationWarnings?: boolean;
}
