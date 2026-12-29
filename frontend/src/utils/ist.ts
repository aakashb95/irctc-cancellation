// Train times are always Indian Standard Time, wherever the phone is.
const IST_OFFSET_MINUTES = 330;

/** The instant of a wall-clock time in India. Month is 1 to 12. */
export const istDate = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0) =>
  new Date(Date.UTC(year, month - 1, day, hour, minute, second) - IST_OFFSET_MINUTES * 60_000);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const monthNumber = (abbreviation: string) => MONTHS.indexOf(abbreviation.slice(0, 3).toLowerCase()) + 1;

const parts = (date: Date) => {
  const values: Record<string, string> = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true,
    }).formatToParts(date).map(({ type, value }) => [type, value]),
  );
  const { weekday, day, month, hour, minute, dayPeriod = '' } = values;
  const name = MONTHS[Number(month) - 1];
  return { weekday, day: String(Number(day)), month: name[0].toUpperCase() + name.slice(1), hour: String(Number(hour)), minute, dayPeriod: dayPeriod.toUpperCase() };
};

/** "Sat 23 Jan" in IST. */
export const istDay = (date: Date) => {
  const p = parts(date);
  return `${p.weekday} ${p.day} ${p.month}`;
};

/** "Sat 23 Jan, 7:45 PM" in IST. */
export const istWhen = (date: Date) => {
  const p = parts(date);
  return `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute} ${p.dayPeriod}`;
};

/**
 * When the first reservation chart is made, as Indian Railways has done since July 2025:
 * by 9 PM the night before for trains leaving between 5 AM and 2 PM, otherwise 8 hours
 * before departure. Uses the boarding time, as the ticket doesn't give the origin time.
 */
export const chartPreparedAt = (departure: Date) => {
  const local = new Date(departure.getTime() + IST_OFFSET_MINUTES * 60_000);
  const hour = local.getUTCHours();
  return hour >= 5 && hour < 14
    ? istDate(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate() - 1, 21)
    : new Date(departure.getTime() - 8 * 60 * 60_000);
};
