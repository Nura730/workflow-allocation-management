import type { RecurrenceType, ScheduleStatus } from "@/types/database";

export interface RecurrenceRuleInput {
  recurrenceType: RecurrenceType;
  intervalValue: number;
  weekdays: number[];
  monthlyDay: number | null;
  timezone: string;
  runTimeHhmm: string;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  maxOccurrences: number | null;
  generatedCount: number;
  deadlineOffsetHours: number;
  status: ScheduleStatus;
}

export interface ScheduledOccurrence {
  occurrenceKey: string; // YYYY-MM-DD in schedule timezone
  scheduledForUtc: Date;
  deadlineUtc: Date;
}

export function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const [y, m, d] = ymd.split("-").map(Number);
  return { year: y, month: m, day: d };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addCalendarDays(ymd: string, deltaDays: number): string {
  const { year, month, day } = parseYmd(ymd);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function getWeekdayOfYmd(ymd: string): number {
  const { year, month, day } = parseYmd(ymd);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function diffCalendarDays(aYmd: string, bYmd: string): number {
  const a = parseYmd(aYmd);
  const b = parseYmd(bYmd);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 86_400_000);
}

export function addCalendarMonths(
  baseYmd: string,
  deltaMonths: number,
  targetDay: number
): string {
  const { year, month } = parseYmd(baseYmd);
  const zeroBasedMonth = month - 1 + deltaMonths;
  const targetYear = year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = ((zeroBasedMonth % 12) + 12) % 12 + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(Math.max(1, targetDay), maxDay);
  return formatYmd(targetYear, targetMonth, clampedDay);
}

export function getZonedParts(
  date: Date,
  timeZone: string
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  ymd: string;
  hhmm: string;
  weekday: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map = new Map(parts.map((p) => [p.type, p.value]));
  const year = Number(map.get("year"));
  const month = Number(map.get("month"));
  const day = Number(map.get("day"));
  const rawHour = Number(map.get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.get("minute"));
  const second = Number(map.get("second"));
  const ymd = formatYmd(year, month, day);
  const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const weekday = getWeekdayOfYmd(ymd);

  return { year, month, day, hour, minute, second, ymd, hhmm, weekday };
}

/**
 * Converts a local calendar date (YYYY-MM-DD) + wall-clock time (HH:mm)
 * in an IANA timezone into the exact UTC Date, handling DST shifts cleanly.
 */
export function zonedWallTimeToUtc(
  ymd: string,
  hhmm: string,
  timeZone: string
): Date {
  const { year, month, day } = parseYmd(ymd);
  const [hour, minute] = hhmm.split(":").map(Number);
  const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  // Two-pass fixed-point offset resolution handles DST transitions accurately
  let guess = new Date(targetUtcMs);
  for (let i = 0; i < 3; i += 1) {
    const actual = getZonedParts(guess, timeZone);
    const actualAsUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      0,
      0
    );
    const diffMs = targetUtcMs - actualAsUtcMs;
    if (diffMs === 0) {
      return guess;
    }
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess;
}

/**
 * Finds the next occurrence date (YYYY-MM-DD) on or after `minYmd`
 * (or strictly after `lastOccurrenceKey` when provided).
 */
export function findNextOccurrenceYmd(
  rule: RecurrenceRuleInput,
  options?: {
    minYmd?: string;
    afterOccurrenceKey?: string | null;
  }
): string | null {
  if (rule.status !== "active") return null;
  if (
    rule.maxOccurrences !== null &&
    rule.generatedCount >= rule.maxOccurrences
  ) {
    return null;
  }

  const minCandidate = options?.afterOccurrenceKey
    ? addCalendarDays(options.afterOccurrenceKey, 1)
    : options?.minYmd ?? rule.startDate;

  const searchStart =
    minCandidate > rule.startDate ? minCandidate : rule.startDate;

  if (rule.endDate && searchStart > rule.endDate) {
    return null;
  }

  const interval = Math.max(1, rule.intervalValue);

  let foundYmd: string | null = null;

  if (rule.recurrenceType === "daily" || rule.recurrenceType === "custom_interval") {
    const delta = diffCalendarDays(searchStart, rule.startDate);
    const remainder = ((delta % interval) + interval) % interval;
    const stepForward = remainder === 0 ? 0 : interval - remainder;
    foundYmd = addCalendarDays(searchStart, stepForward);
  } else if (rule.recurrenceType === "weekly") {
    const allowedDays =
      rule.weekdays.length > 0
        ? new Set(rule.weekdays)
        : new Set([getWeekdayOfYmd(rule.startDate)]);

    // Anchor weeks on the Sunday of start_date's week
    const startWeekday = getWeekdayOfYmd(rule.startDate);
    const startWeekSunday = addCalendarDays(rule.startDate, -startWeekday);

    for (let offset = 0; offset < 366 * 5; offset += 1) {
      const candidate = addCalendarDays(searchStart, offset);
      if (rule.endDate && candidate > rule.endDate) break;
      const candWeekday = getWeekdayOfYmd(candidate);
      if (!allowedDays.has(candWeekday)) continue;
      const weeksSinceStart = Math.floor(
        diffCalendarDays(candidate, startWeekSunday) / 7
      );
      if (weeksSinceStart >= 0 && weeksSinceStart % interval === 0) {
        foundYmd = candidate;
        break;
      }
    }
  } else if (rule.recurrenceType === "monthly") {
    const startParts = parseYmd(rule.startDate);
    const desiredDay = rule.monthlyDay ?? startParts.day;
    const searchParts = parseYmd(searchStart);
    const approxMonthDiff =
      (searchParts.year - startParts.year) * 12 +
      (searchParts.month - startParts.month);
    let mOffset = Math.max(0, Math.floor(approxMonthDiff / interval) * interval);

    for (let iter = 0; iter < 120; iter += 1) {
      const candidate = addCalendarMonths(rule.startDate, mOffset, desiredDay);
      if (candidate >= searchStart) {
        foundYmd = candidate;
        break;
      }
      mOffset += interval;
    }
  }

  if (!foundYmd) return null;
  if (rule.endDate && foundYmd > rule.endDate) return null;
  return foundYmd;
}

export function computeInitialNextRunUtc(
  rule: RecurrenceRuleInput,
  nowUtc: Date = new Date()
): { occurrenceKey: string; scheduledForUtc: Date } | null {
  if (rule.status !== "active") return null;

  const nowLocalYmd = getZonedParts(nowUtc, rule.timezone).ymd;
  let candidateYmd = findNextOccurrenceYmd(rule, {
    minYmd: rule.startDate >= nowLocalYmd ? rule.startDate : nowLocalYmd,
  });

  if (!candidateYmd) return null;
  let scheduledForUtc = zonedWallTimeToUtc(
    candidateYmd,
    rule.runTimeHhmm,
    rule.timezone
  );

  // If today's wall-clock run time already passed and start_date is before or today,
  // allow today if it's >= startDate? Better: if scheduledForUtc is in the past by >5 min
  // and startDate === today, run immediately (scheduledForUtc) on first cron/run;
  // otherwise keep today's wall-clock time so newly created schedule for today runs on next cron tick!
  if (candidateYmd < rule.startDate) {
    candidateYmd = findNextOccurrenceYmd(rule, { minYmd: rule.startDate });
    if (!candidateYmd) return null;
    scheduledForUtc = zonedWallTimeToUtc(
      candidateYmd,
      rule.runTimeHhmm,
      rule.timezone
    );
  }

  return { occurrenceKey: candidateYmd, scheduledForUtc };
}

export function previewUpcomingOccurrences(
  rule: RecurrenceRuleInput,
  count: number = 5,
  fromDateUtc: Date = new Date()
): ScheduledOccurrence[] {
  if (rule.status !== "active") return [];

  const results: ScheduledOccurrence[] = [];
  const remainingByMax =
    rule.maxOccurrences !== null
      ? Math.max(0, rule.maxOccurrences - rule.generatedCount)
      : count;
  const targetCount = Math.min(count, remainingByMax);
  if (targetCount <= 0) return [];

  const todayYmd = getZonedParts(fromDateUtc, rule.timezone).ymd;
  let cursorAfter: string | null = null;

  for (let i = 0; i < targetCount; i += 1) {
    const ymd = findNextOccurrenceYmd(
      { ...rule, generatedCount: rule.generatedCount + i },
      cursorAfter
        ? { afterOccurrenceKey: cursorAfter }
        : { minYmd: rule.startDate >= todayYmd ? rule.startDate : todayYmd }
    );
    if (!ymd) break;
    const scheduledForUtc = zonedWallTimeToUtc(
      ymd,
      rule.runTimeHhmm,
      rule.timezone
    );
    const deadlineUtc = new Date(
      scheduledForUtc.getTime() + rule.deadlineOffsetHours * 3_600_000
    );
    results.push({ occurrenceKey: ymd, scheduledForUtc, deadlineUtc });
    cursorAfter = ymd;
  }

  return results;
}
