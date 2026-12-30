import { Prisma, VisitMode } from '@prisma/client';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** The schedule rows needed to decide whether a shop is receiving visitors at one moment. */
export interface VisitingSchedule {
  visitMode: VisitMode;
  weeklyHours: { weekday: number; enabled: boolean; opens: Date; closes: Date }[];
  closures: {
    startDate: Date;
    endDate: Date;
    wholeDay: boolean;
    startTime: Date | null;
    endTime: Date | null;
  }[];
}

/** Vietnam wall clock (UTC+7, no daylight saving), read through the UTC getters. */
function vietnamClock(now: Date) {
  const local = new Date(now.getTime() + VN_OFFSET_MS);
  return {
    /** Midnight UTC of the Vietnam date: how Prisma represents a DATE column. */
    date: new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())),
    /** 1 = Monday .. 7 = Sunday (data dictionary `weekly_hours.weekday`). */
    weekday: local.getUTCDay() || 7,
    minute: minuteOf(local),
  };
}

/** Prisma returns a TIME column as a 1970-01-01 UTC date. */
function minuteOf(time: Date): number {
  return time.getUTCHours() * 60 + time.getUTCMinutes();
}

/**
 * Relations for a Prisma `include` or `select`: today's rows, all that `isVisitingOpen` looks at.
 * A `select` must also ask for `visitMode`.
 */
export function visitingRelations(now: Date) {
  const { date, weekday } = vietnamClock(now);
  return {
    weeklyHours: { where: { weekday } },
    closures: { where: { startDate: { lte: date }, endDate: { gte: date } } },
  } satisfies Prisma.ShopInclude;
}

/**
 * "Đang đón khách" (UC-25 BR-4), to the minute in Vietnam time and independent of the shop status.
 * Closures win over every mode and cover [start, end); weekly hours include the closing minute.
 */
export function isVisitingOpen(shop: VisitingSchedule, now: Date): boolean {
  if (shop.visitMode === VisitMode.OFF) return false;
  const { date, weekday, minute } = vietnamClock(now);

  const closed = shop.closures.some(
    (c) =>
      c.startDate <= date &&
      c.endDate >= date &&
      (c.wholeDay ||
        (!!c.startTime &&
          !!c.endTime &&
          minuteOf(c.startTime) <= minute &&
          minute < minuteOf(c.endTime))),
  );
  if (closed) return false;
  if (shop.visitMode === VisitMode.ALWAYS_ON) return true;

  return shop.weeklyHours.some(
    (h) =>
      h.enabled &&
      h.weekday === weekday &&
      minuteOf(h.opens) <= minute &&
      minute <= minuteOf(h.closes),
  );
}
