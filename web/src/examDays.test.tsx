import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Pace } from "./ExamCountdown";
import { dailyPace, daysUntil, localDay } from "./examDays";

describe("days to the exam", () => {
  it("counts the learner's calendar days, whatever the hour", () => {
    // Local-time constructors: late evening here is already the next day in UTC for much of the world.
    expect(daysUntil("2027-01-08", new Date(2026, 11, 23, 23, 59))).toBe(16);
    expect(daysUntil("2027-01-08", new Date(2026, 11, 23, 0, 1))).toBe(16);
    expect(daysUntil("2027-01-08", new Date(2027, 0, 8, 23, 59))).toBe(0);
    expect(daysUntil("2027-01-08", new Date(2027, 0, 9, 0, 1))).toBe(-1);
    expect(localDay(new Date(2027, 0, 8, 23, 59))).toBe("2027-01-08");
  });
  it("is not thrown off by a clock change on the way", () => {
    expect(daysUntil("2027-03-15", new Date(2027, 2, 13, 12))).toBe(2);
    expect(daysUntil("2027-11-08", new Date(2027, 10, 6, 12))).toBe(2);
  });
  it("rounds the daily pace up, so the bank is covered in time", () => {
    expect(dailyPace(333, 16)).toBe(21);
    expect(dailyPace(5, 1)).toBe(5);
    expect(dailyPace(3, 10)).toBe(1);
  });
});

describe("what the countdown says", () => {
  const say = (remaining: number, days: number) => renderToStaticMarkup(<Pace plan={{ examDate: "2027-01-08", bank: 40, remaining }} days={days} />);
  it("gives no goal for a bank with only drafts", () => {
    expect(renderToStaticMarkup(<Pace plan={{ examDate: "2027-01-08", bank: 0, remaining: 0 }} days={9} />)).toContain("no reviewed questions yet");
  });
  it("covers a normal day, the last day, exam day, a past date and a finished bank", () => {
    expect(say(30, 10)).toContain("3 questions a day");
    expect(say(30, 1)).toContain("all of them today");
    expect(say(30, 0)).toContain("Good luck");
    expect(say(30, -2)).toContain("has passed");
    expect(say(0, 10)).toContain("answered all 40");
  });
});
