import { VisitMode } from '@prisma/client';
import { isVisitingOpen, visitingRelations, VisitingSchedule } from './visiting';

const time = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const vn = (iso: string) => new Date(`${iso}+07:00`);

const shop = (over: Partial<VisitingSchedule> = {}): VisitingSchedule => ({
  visitMode: VisitMode.SCHEDULED,
  // 2026-12-30 is a Wednesday.
  weeklyHours: [{ weekday: 3, enabled: true, opens: time('08:00'), closes: time('17:00') }],
  closures: [],
  ...over,
});
const closure = (over: Partial<VisitingSchedule['closures'][number]> = {}) => ({
  startDate: day('2026-12-30'),
  endDate: day('2026-12-30'),
  wholeDay: true,
  startTime: null,
  endTime: null,
  ...over,
});

describe('isVisitingOpen (UC-25 BR-4)', () => {
  it('is never open in OFF mode, even with weekly hours stored', () => {
    expect(isVisitingOpen(shop({ visitMode: VisitMode.OFF }), vn('2026-12-30T10:00:00'))).toBe(
      false,
    );
  });

  it('is open around the clock in ALWAYS_ON mode', () => {
    const always = shop({ visitMode: VisitMode.ALWAYS_ON, weeklyHours: [] });
    expect(isVisitingOpen(always, vn('2026-12-30T02:00:00'))).toBe(true);
  });

  it.each([
    ['07:59:59', false],
    ['08:00:00', true],
    ['17:00:59', true],
    ['17:01:00', false],
  ])('follows weekly hours to the minute: %s → %s', (at, open) => {
    expect(isVisitingOpen(shop(), vn(`2026-12-30T${at}`))).toBe(open);
  });

  it('ignores disabled days and other weekdays', () => {
    const [hours] = shop().weeklyHours;
    const disabled = shop({ weeklyHours: [{ ...hours, enabled: false }] });
    expect(isVisitingOpen(disabled, vn('2026-12-30T10:00:00'))).toBe(false);
    expect(isVisitingOpen(shop(), vn('2026-12-31T10:00:00'))).toBe(false);
  });

  it('uses the Vietnam date, not the UTC date, and counts Sunday as 7', () => {
    const [hours] = shop().weeklyHours;
    const sunday = shop({
      weeklyHours: [{ ...hours, weekday: 7, opens: time('00:00'), closes: time('06:00') }],
    });
    // Still Saturday in UTC.
    expect(isVisitingOpen(sunday, new Date('2027-01-02T18:00:00Z'))).toBe(true);
  });

  it.each([VisitMode.ALWAYS_ON, VisitMode.SCHEDULED])(
    'a whole-day closure wins over %s',
    (mode) => {
      const closed = shop({ visitMode: mode, closures: [closure()] });
      expect(isVisitingOpen(closed, vn('2026-12-30T10:00:00'))).toBe(false);
    },
  );

  it.each([
    ['11:59:59', true],
    ['12:00:00', false],
    ['12:59:59', false],
    ['13:00:00', true],
  ])('a timed closure covers [start, end): %s → %s', (at, open) => {
    const timed = closure({ wholeDay: false, startTime: time('12:00'), endTime: time('13:00') });
    expect(isVisitingOpen(shop({ closures: [timed] }), vn(`2026-12-30T${at}`))).toBe(open);
  });

  it('loads only the rows of the current Vietnam day', () => {
    expect(visitingRelations(new Date('2026-12-29T17:30:00Z'))).toEqual({
      weeklyHours: { where: { weekday: 3 } },
      closures: {
        where: { startDate: { lte: day('2026-12-30') }, endDate: { gte: day('2026-12-30') } },
      },
    });
  });
});
