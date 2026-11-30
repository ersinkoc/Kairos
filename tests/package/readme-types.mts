// README "TypeScript" example: must compile against the installed package (NodeNext).
import kairos, { type Kairos, type HolidayRule, type HolidayInfo } from '@oxog/kairos';
import holidayEngine from '@oxog/kairos/plugins/holiday/engine';
import localeUS from '@oxog/kairos/plugins/locale/en-US';

kairos.use([holidayEngine, localeUS]);

const date: Kairos = kairos('2024-12-25');
const isHoliday: boolean = date.isHoliday();
const holidayName: string | null = date.getHolidayName();
const holidays: HolidayInfo[] = kairos.getHolidays(2024);
const rule: HolidayRule = { name: 'Company Day', type: 'fixed', rule: { month: 3, day: 1 } };
const days: number = date.diff(kairos('2024-12-20'), 'days');
const same: boolean = date.isSame('2024-12-01', 'month');
const utcHour: number = kairos.utc('2024-06-15T14:30:00').hour();

export { isHoliday, holidayName, holidays, rule, days, same, utcHour };
