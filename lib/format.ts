/**
 * Arabic dates, times and money, one implementation per shape.
 *
 * The app needs a handful of shapes: an event's calendar day, a full date, a
 * moment with a clock, a booking stamp, a price. Each one used to be written
 * again wherever it was needed, so the same date could read differently on two
 * screens. They all live here now.
 *
 * Sudan is UTC+2 all year with no daylight saving, so a date-only value is the
 * same calendar day whether it is read in Khartoum or in UTC; the formats below
 * differ in what they show, never in the day they show.
 */
const AR = "ar-SD-u-nu-latn";
const KHARTOUM = "Africa/Khartoum";

const eventDayFormat = new Intl.DateTimeFormat(AR, {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const fullDayFormat = new Intl.DateTimeFormat(AR, {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: KHARTOUM,
});

const momentFormat = new Intl.DateTimeFormat(AR, {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: KHARTOUM,
});

const eventMomentFormat = new Intl.DateTimeFormat(AR, {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: KHARTOUM,
});

const stampFormat = new Intl.DateTimeFormat(AR, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: KHARTOUM,
});

const fullStampFormat = new Intl.DateTimeFormat(AR, {
  day: "2-digit",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: KHARTOUM,
});

const shortStampFormat = new Intl.DateTimeFormat(AR, {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: KHARTOUM,
});

const clockFormat = new Intl.DateTimeFormat(AR, {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});

const countFormat = new Intl.NumberFormat("en-US");
const labelClockFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

/** An event's day on the calendar: «السبت، 12 ديسمبر». */
export function eventDay(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isNaN(date.getTime()) ? "" : eventDayFormat.format(date);
}

/** A full date: «12 ديسمبر 2026». */
export function fullDay(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? "" : fullDayFormat.format(date);
}

/** A day and a clock, for a stored moment: «12 ديسمبر، 07:30 م». */
export function moment(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : momentFormat.format(date);
}

/**
 * An event's start, day and clock together: «السبت، 12 ديسمبر، 07:30 م».
 * The date and time come from two columns, and Sudan's fixed +02:00 turns them
 * into one instant.
 */
export function eventMoment(date?: string | null, time?: string | null): string {
  if (!date) return "";
  const parsed = new Date(date + "T" + (time || "00:00").slice(0, 5) + ":00+02:00");
  if (Number.isNaN(parsed.getTime())) return date;
  return eventMomentFormat.format(parsed);
}

/** The same event shape, from an instant already in milliseconds. */
export function eventMomentAt(instant: number): string {
  return eventMomentFormat.format(new Date(instant));
}

/** A short date and time stamp, for a row that records when something happened. */
export function stamp(value: string): string {
  return stampFormat.format(new Date(value));
}

/** The same stamp with the year spelled out and a 12-hour clock. */
export function fullStamp(value?: string | null): string {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : fullStampFormat.format(parsed);
}

/** A compact stamp for a list row: «11 ديسمبر، 03:20 م». */
export function shortStamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : shortStampFormat.format(date);
}

/**
 * The «صدر في» line on a printable report: the reader's own clock, because the
 * report is a document for whoever is holding it, not a database timestamp.
 */
export function issuedStamp(date: Date): string {
  const locale = "ar-SD-u-nu-latn";
  return date.toLocaleDateString(locale, { day: "2-digit", month: "long", year: "numeric" })
    + "، "
    + date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: true });
}

/** A clock time from an «HH:MM» column, in the reader's 12-hour Arabic form. */
export function clockTime(value?: string | null): string {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  const date = new Date(Date.UTC(2026, 0, 1, hours || 0, minutes || 0));
  return clockFormat.format(date);
}

/**
 * The same clock time with the Arabic day-part word instead of the AM/PM
 * marker: «7:30 مساءً». Written by hand because Intl's Arabic day periods read
 * stiffly next to the rest of the copy.
 */
export function arabicTime(value: string): string {
  const [hourValue, minuteValue = "00"] = value.split(":");
  const hour = Number(hourValue);
  const minute = Number(minuteValue);
  const suffix = hour < 12 ? "صباحًا" : hour < 16 ? "ظهرًا" : "مساءً";
  const displayHour = hour % 12 || 12;
  return `${displayHour}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${suffix}`;
}

/** The clock half of a relative time: «3:20» and «PM», for «أمس 3:20 م». */
export function clockLabel(date: Date): { clock: string; period: string } {
  const [clock, period] = labelClockFormat.format(date).split(" ");
  return { clock, period };
}

/** A number with thousands separators: «1,234». */
export function number(value: number): string {
  return countFormat.format(value);
}

/** An amount in Sudanese pounds: «15,000 ج.س». */
export function money(amount: number): string {
  return countFormat.format(amount) + " ج.س";
}

/** The price line for a ticket tier: free reads «مجانًا», not «0 ج.س». */
export function price(amount: number): string {
  return amount <= 0 ? "مجانًا" : money(amount);
}
