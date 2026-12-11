/**
 * Arabic counts for a noun that has four forms. Arabic does not use one plural
 * for every number: 1 and 2 have their own words, 3 to 10 take the plural, and
 * 11 and above go back to the singular. The form follows the last two digits,
 * so 101 takes the singular like 11 does.
 *
 * Zero is passed in by the caller because what reads naturally depends on where
 * the count is printed («ما في فعاليات» in a list heading, «0 فعالية» in a table).
 */
export type ArabicCountForms = {
  one: string;
  two: string;
  few: string;
  many: string;
  zero?: string;
};

export function arabicCount(count: number, forms: ArabicCountForms): string {
  const value = Math.abs(Math.trunc(Number.isFinite(count) ? count : 0));
  const lastTwo = value % 100;

  if (value === 0 && forms.zero) return forms.zero;
  if (value === 1) return forms.one;
  if (value === 2) return forms.two;
  if (lastTwo >= 3 && lastTwo <= 10) return `${value} ${forms.few}`;
  return `${value} ${forms.many}`;
}

/** The four forms of «فعالية», for callers that want their own zero wording. */
export const eventCountForms: ArabicCountForms = {
  one: "فعالية واحدة",
  two: "فعاليتان",
  few: "فعاليات",
  many: "فعالية",
};

/**
 * «فعالية واحدة»، «فعاليتان»، «3 فعاليات»، «12 فعالية».
 * Zero reads «ما في فعاليات» because every place that uses this helper heads a
 * list of events; a table cell that wants «0 فعالية» uses arabicCount directly.
 */
export function eventsCount(count: number): string {
  return arabicCount(count, { ...eventCountForms, zero: "ما في فعاليات" });
}
