/** Whole days from the learner's own calendar day to `date` (YYYY-MM-DD): 0 on the day, negative after it. */
export function daysUntil(date: string, today: Date = new Date()): number {
  // Both days are placed at midnight UTC, so a daylight saving change in between cannot shift the count.
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000);
}

/** Today on the learner's calendar, as YYYY-MM-DD. */
export function localDay(today: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}`;
}

/** A calendar day in words, without the shift a time zone would add. */
export const dayInWords = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { dateStyle: "full", timeZone: "UTC" });

/** Questions a day that cover `remaining` before exam day, counting today and not exam day itself. */
export const dailyPace = (remaining: number, days: number) => Math.ceil(remaining / Math.max(1, days));
