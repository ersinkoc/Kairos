// Kairos - Revolutionary zero-dependency JavaScript date/time library
import kairos from './core/plugin-system.js';
import type { KairosStatic, KairosInstance } from './core/types/base.js';
import holidayEngine from './plugins/holiday/engine.js';
import fixedCalculator from './plugins/holiday/calculators/fixed.js';
import nthWeekdayCalculator from './plugins/holiday/calculators/nth-weekday.js';
import easterCalculator from './plugins/holiday/calculators/easter.js';
import lunarCalculator from './plugins/holiday/calculators/lunar.js';
import relativeCalculator from './plugins/holiday/calculators/relative.js';
import customCalculator from './plugins/holiday/calculators/custom.js';
import businessWorkday from './plugins/business/workday.js';
import businessFiscal from './plugins/business/fiscal.js';
import relativeTimePlugin from './plugins/relative/relative-time.js';
import calendarPlugin from './plugins/calendar/calendar.js';
import durationPlugin from './plugins/duration/duration.js';
import rangePlugin from './plugins/range/range.js';
import timezonePlugin from './plugins/timezone/timezone.js';
import parseFlexible from './plugins/parse/flexible.js';
import parseISO from './plugins/parse/iso.js';
import parseRFC2822 from './plugins/parse/rfc2822.js';
import parseUnix from './plugins/parse/unix.js';
import formatTokens from './plugins/format/tokens.js';
import localeUS from './plugins/locale/en-US/index.js';
import localeTR from './plugins/locale/tr-TR/index.js';
import localeDE from './plugins/locale/de-DE/index.js';
import localeJP from './plugins/locale/ja-JP/index.js';
import localeFR from './plugins/locale/fr-FR/index.js';
import localeES from './plugins/locale/es-ES/index.js';
import localeIT from './plugins/locale/it-IT/index.js';
import localePT from './plugins/locale/pt-BR/index.js';
import localeRU from './plugins/locale/ru-RU/index.js';
import localeCN from './plugins/locale/zh-CN/index.js';

// Core export
export default kairos;
export { KairosCore } from './core/plugin-system.js';

/** Alias of KairosInstance (the type of `kairos(...)`). */
export type Kairos = KairosInstance;

// Type exports
export type {
  KairosInstance,
  KairosStatic,
  KairosInput,
  KairosConfig as BaseKairosConfig,
  KairosConfig,
  TimeUnit as BaseTimeUnit,
  TimeUnit,
  DateLike,
} from './core/types/base.js';

export type {
  KairosPlugin,
  KairosPluginInput,
  PluginContext,
  PluginUtils,
  ParsePlugin,
  FormatPlugin,
  LocalePlugin,
  ExtensionMethods,
  StaticMethods,
} from './core/types/plugin.js';

export type {
  HolidayRule,
  FixedRule,
  NthWeekdayRule,
  RelativeRule,
  LunarRule,
  EasterRule,
  CustomRule,
  ObservedRule,
  HolidayInfo,
  HolidayCalculator,
  CalendarConverter,
  HolidaySet,
  BusinessDayConfig,
} from './core/types/holiday.js';

export type { PoolableObject } from './core/utils/object-pool.js';
export type { MemorySnapshot, MemoryAlert, MemoryThresholds } from './core/utils/memory-monitor.js';

// Advanced type exports
export type {
  // Branded types
  Timestamp,
  Year,
  Month,
  Day,
  Hour,
  Minute,
  Second,
  Millisecond,
  DayOfWeek,
  DayOfYear,
  WeekOfYear,
  LocaleCode,
  TimeZone,
  FormatString,
  DateString,
  HolidayId,
  BusinessDayId,
} from './core/types/brands.js';

// Branded type utility functions
export {
  createTimestamp,
  createYear,
  createMonth,
  createDay,
  createHour,
  createMinute,
  createSecond,
  createMillisecond,
  createDayOfWeek,
  createDayOfYear,
  createWeekOfYear,
  createLocaleCode,
  createTimeZone,
  createFormatString,
  createDateString,
  createHolidayId,
  createBusinessDayId,
  isValidTimestamp,
  isValidHour,
  isValidMinute,
  isValidSecond,
  isValidMillisecond,
  isValidDayOfWeek,
  isValidDayOfYear,
  isValidWeekOfYear,
  isValidLocaleCode,
  isValidFormatString,
  toTimestamp,
  toYear,
  toMonth,
  toDay,
  toHour,
  toMinute,
  toSecond,
  toMillisecond,
  toDayOfWeek,
  toDayOfYear,
  toWeekOfYear,
  toLocaleCode,
  toFormatString,
  isTimestamp,
  isYear,
  isMonth,
  isDay,
  isHour,
  isMinute,
  isSecond,
  isMillisecond,
  isDayOfWeek,
  isDayOfYear,
  isWeekOfYear,
  isLocaleCode,
  isFormatString,
} from './core/types/brands.js';

export type {
  // Format types
  FormatString as DateFormatString,
  StandardFormats,
  FormatToken,
  FormatValidator,
  FormatCompiler,
  CompiledFormat,
  DateOnlyFormat,
  TimeOnlyFormat,
  ISOFormat,
  LocaleFormat,
} from './core/types/format.js';

// Format token registry
export { FORMAT_TOKENS } from './core/types/format.js';

export type {
  // Utility types (avoiding duplicates with other imports)
  StrictDateComponents,
  PartialDateComponents,
  DateArithmeticOperation,
  DateValidation,
  DateParser,
  DateFormatter,
  Duration,
  DeepPartial,
  DeepRequired,
  DateComponents,
  ValidationSchema,
} from './core/types/utilities.js';

export type {
  // Error types
  ParsingError,
  ConfigurationError,
} from './core/types/errors.js';

// Error handling classes
export {
  ErrorFactory,
  ErrorHandler,
  InvalidDateError,
  ValidationError,
  InvalidFormatError,
  PluginError,
  InvalidLocaleError,
  InvalidTimezoneError,
  KairosBaseError,
} from './core/types/errors.js';

// Plugin exports
export {
  holidayEngine,
  fixedCalculator,
  nthWeekdayCalculator,
  easterCalculator,
  lunarCalculator,
  relativeCalculator,
  customCalculator,
  businessWorkday,
  businessFiscal,
  relativeTimePlugin,
  calendarPlugin,
  durationPlugin,
  rangePlugin,
  timezonePlugin,
  parseFlexible,
  parseISO,
  parseRFC2822,
  parseUnix,
  formatTokens,
  localeUS,
  localeTR,
  localeDE,
  localeJP,
  localeFR,
  localeES,
  localeIT,
  localePT,
  localeRU,
  localeCN,
};

// Utility exports
export { LRUCache, memoize, createDateCache, createHolidayCache } from './core/utils/cache.js';
export { ObjectPool, createPool, globalPoolManager, datePool } from './core/utils/object-pool.js';
export { MemoryMonitor, globalMemoryMonitor } from './core/utils/memory-monitor.js';
export {
  isValidDate,
  isValidNumber,
  isValidString,
  isValidYear,
  isValidMonth,
  isValidDay,
  isValidWeekday,
  isValidNth,
  validateHolidayRule,
  throwError,
} from './core/utils/validators.js';

// Advanced validation and error handling system
export {
  AdvancedValidator,
  globalValidator,
  validateDateComponents,
  validateHolidayRule as validateHolidayRuleAdvanced,
  createCustomValidator,
  type ValidationContext,
  type ValidationRule,
  type EnhancedValidationResult,
  type EnhancedValidationSchema,
  type ValidationErrorDetail,
  type ValidationWarning,
} from './core/utils/validation-framework.js';

export {
  AdvancedErrorHandler,
  globalErrorHandler,
  ErrorBoundary,
  ErrorMonitor,
  globalErrorMonitor,
  handleError,
  type RecoveryStrategy,
  type ErrorSeverity,
  type ErrorContext,
  type ErrorRecoveryResult,
  type RecoveryConfig,
  type ErrorMetrics,
  type ErrorAlert,
} from './core/utils/error-handling.js';

export {
  ErrorManager,
  globalErrorManager,
  executeWithErrorHandling,
  validateWithErrorHandling,
  handleWithErrorRecovery,
  type ErrorManagerConfig,
  type ErrorManagerOptions,
  type ErrorManagerResult,
  type OperationConfig,
} from './core/utils/error-manager.js';

// Calculator classes
export { FixedCalculator } from './plugins/holiday/calculators/fixed.js';

export { NthWeekdayCalculator } from './plugins/holiday/calculators/nth-weekday.js';

export { EasterCalculator } from './plugins/holiday/calculators/easter.js';

export { LunarCalculator } from './plugins/holiday/calculators/lunar.js';

export { RelativeCalculator } from './plugins/holiday/calculators/relative.js';

export { CustomCalculator, CustomCalculatorUtils } from './plugins/holiday/calculators/custom.js';

export { BusinessDayCalculator } from './plugins/business/workday.js';

export { FiscalYearCalculator } from './plugins/business/fiscal.js';

export { RelativeTimeCalculator } from './plugins/relative/relative-time.js';
export { CalendarCalculator } from './plugins/calendar/calendar.js';

// Holiday definitions
export {
  holidays as usHolidays,
  stateHolidays as usStateHolidays,
  federalHolidays as usFederalHolidays,
  allHolidays as allUSHolidays,
} from './plugins/locale/en-US/holidays.js';

export {
  holidays as turkishHolidays,
  observances as turkishObservances,
  historicalHolidays as turkishHistoricalHolidays,
  allHolidays as allTurkishHolidays,
  publicHolidays as turkishPublicHolidays,
} from './plugins/locale/tr-TR/holidays.js';

export {
  holidays as germanHolidays,
  stateHolidays as germanStateHolidays,
  federalHolidays as germanFederalHolidays,
  allHolidays as allGermanHolidays,
  historicalHolidays as germanHistoricalHolidays,
} from './plugins/locale/de-DE/holidays.js';

export {
  holidays as japaneseHolidays,
  observances as japaneseObservances,
  historicalHolidays as japaneseHistoricalHolidays,
  goldenWeekHolidays as japaneseGoldenWeekHolidays,
  publicHolidays as japanesePublicHolidays,
  allHolidays as allJapaneseHolidays,
  reiwaHolidays as japaneseReiwaHolidays,
  heiseiHolidays as japaneseHeiseiHolidays,
} from './plugins/locale/ja-JP/holidays.js';

// Version and metadata
export const VERSION = '1.5.5';
export const AUTHOR = 'Ersin Koc';
export const REPOSITORY = 'https://github.com/ersinkoc/kairos';
export const HOMEPAGE = 'https://github.com/ersinkoc/kairos#readme';
export const DESCRIPTION =
  'Revolutionary zero-dependency JavaScript date/time library with modular architecture and dynamic holiday system';

const ALL_LOCALES = [
  localeUS,
  localeDE,
  localeTR,
  localeJP,
  localeFR,
  localeES,
  localeIT,
  localePT,
  localeRU,
  localeCN,
];

const HOLIDAY_CALCULATORS = [
  fixedCalculator,
  nthWeekdayCalculator,
  easterCalculator,
  lunarCalculator,
  relativeCalculator,
  customCalculator,
];

/** Installs the parsing (flexible, ISO) and formatting plugins. Works in ESM and CommonJS. */
export function setupBasic(): KairosStatic {
  kairos.use([parseFlexible, parseISO, formatTokens]);
  return kairos;
}

/** Installs the holiday engine and the business-day and fiscal-year plugins. */
export function setupWithBusiness(): KairosStatic {
  kairos.use([holidayEngine, ...HOLIDAY_CALCULATORS, businessWorkday, businessFiscal]);
  return kairos;
}

/** Installs the holiday engine and all bundled locales, then selects en-US. */
export function setupWithLocales(): KairosStatic {
  kairos.use([holidayEngine, ...ALL_LOCALES]);
  kairos.locale('en-US');
  return kairos;
}

/** Installs every bundled plugin and locale, then selects en-US. */
export function setupFull(): KairosStatic {
  kairos.use([
    holidayEngine,
    ...HOLIDAY_CALCULATORS,
    businessWorkday,
    businessFiscal,
    relativeTimePlugin,
    calendarPlugin,
    durationPlugin,
    rangePlugin,
    timezonePlugin,
    parseFlexible,
    parseISO,
    parseRFC2822,
    parseUnix,
    formatTokens,
    ...ALL_LOCALES,
  ]);
  kairos.locale('en-US');
  return kairos;
}
