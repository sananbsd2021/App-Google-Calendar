import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import type { CalendarEvent, CalendarView } from "@/types/calendar";

export const APP_TIMEZONE =
  process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Bangkok";

export const HOUR_HEIGHT = 60; // px per hour
export const SNAP_MINUTES = 15;
export const MIN_EVENT_MINUTES = 15;

/**
 * Converts a UTC ISO string or Date into a Date object whose wall-clock
 * getters/setters represent APP_TIMEZONE (Asia/Bangkok).
 */
export function toAppZonedDate(input: Date | string): Date {
  const date = typeof input === "string" ? new Date(input) : input;
  return toZonedTime(date, APP_TIMEZONE);
}

/**
 * Converts a wall-clock Date (representing APP_TIMEZONE) into a true UTC Date.
 */
export function fromAppZonedDate(zonedDate: Date): Date {
  return fromZonedTime(zonedDate, APP_TIMEZONE);
}

/**
 * Returns "now" as a zoned Date in APP_TIMEZONE.
 */
export function getNowZoned(): Date {
  return toZonedTime(new Date(), APP_TIMEZONE);
}

/**
 * Builds a UTC ISO string from local date ("YYYY-MM-DD") and time ("HH:mm")
 * interpreted strictly in APP_TIMEZONE, avoiding browser offset shifts.
 */
export function buildUtcIsoFromZonedParts(
  dateStr: string,
  timeStr: string
): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hours, minutes] = timeStr.split(":").map(Number);
  const wallClock = new Date(year, month - 1, day, hours, minutes, 0, 0);
  return fromZonedTime(wallClock, APP_TIMEZONE).toISOString();
}

/**
 * Builds a UTC ISO range for an all-day event spanning startDateStr..endDateStr
 * in APP_TIMEZONE (00:00:00.000 to 23:59:59.999).
 */
export function buildAllDayUtcRange(
  startDateStr: string,
  endDateStr: string
): { startAt: string; endAt: string } {
  const [sy, sm, sd] = startDateStr.split("-").map(Number);
  const [ey, em, ed] = endDateStr.split("-").map(Number);

  const zonedStart = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
  const zonedEnd = new Date(ey, em - 1, ed, 23, 59, 59, 999);

  return {
    startAt: fromZonedTime(zonedStart, APP_TIMEZONE).toISOString(),
    endAt: fromZonedTime(zonedEnd, APP_TIMEZONE).toISOString(),
  };
}

/**
 * Formats a UTC ISO date into YYYY-MM-DD and HH:mm strings in APP_TIMEZONE.
 */
export function getZonedFormParts(iso: string): { date: string; time: string } {
  const zoned = toAppZonedDate(iso);
  return {
    date: format(zoned, "yyyy-MM-dd"),
    time: format(zoned, "HH:mm"),
  };
}

/**
 * Calculates the visible UTC date range for the current view and anchor date
 * (with a small buffer on Month view so adjacent grid days are covered).
 */
export function getVisibleUtcRange(
  anchorZonedDate: Date,
  view: CalendarView
): { start: string; end: string } {
  let rangeStart: Date;
  let rangeEnd: Date;

  if (view === "month") {
    const monthStart = startOfMonth(anchorZonedDate);
    const monthEnd = endOfMonth(anchorZonedDate);
    rangeStart = startOfDay(startOfWeek(monthStart, { weekStartsOn: 0 }));
    rangeEnd = endOfDay(endOfWeek(monthEnd, { weekStartsOn: 0 }));
  } else if (view === "week") {
    rangeStart = startOfDay(startOfWeek(anchorZonedDate, { weekStartsOn: 0 }));
    rangeEnd = endOfDay(endOfWeek(anchorZonedDate, { weekStartsOn: 0 }));
  } else {
    rangeStart = startOfDay(anchorZonedDate);
    rangeEnd = endOfDay(anchorZonedDate);
  }

  return {
    start: fromAppZonedDate(rangeStart).toISOString(),
    end: fromAppZonedDate(rangeEnd).toISOString(),
  };
}

/**
 * Generates the 35 or 42 days shown in Month View.
 */
export function getMonthGridDays(anchorZonedDate: Date): Date[] {
  const monthStart = startOfMonth(anchorZonedDate);
  const monthEnd = endOfMonth(anchorZonedDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  return eachDayOfInterval({ start: gridStart, end: gridEnd });
}

/**
 * Generates the 7 days shown in Week View.
 */
export function getWeekGridDays(anchorZonedDate: Date): Date[] {
  const weekStart = startOfWeek(anchorZonedDate, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(anchorZonedDate, { weekStartsOn: 0 });
  return eachDayOfInterval({ start: weekStart, end: weekEnd });
}

export function navigateAnchorDate(
  anchorZonedDate: Date,
  view: CalendarView,
  direction: "prev" | "next"
): Date {
  const delta = direction === "next" ? 1 : -1;
  if (view === "month") {
    return delta > 0
      ? addMonths(anchorZonedDate, 1)
      : subMonths(anchorZonedDate, 1);
  }
  if (view === "week") {
    return delta > 0
      ? addWeeks(anchorZonedDate, 1)
      : subWeeks(anchorZonedDate, 1);
  }
  return delta > 0
    ? addDays(anchorZonedDate, 1)
    : subDays(anchorZonedDate, 1);
}

export function formatHeaderTitle(
  anchorZonedDate: Date,
  view: CalendarView
): string {
  if (view === "month") {
    return format(anchorZonedDate, "MMMM yyyy");
  }
  if (view === "day") {
    return format(anchorZonedDate, "EEE, d MMMM yyyy");
  }
  const weekStart = startOfWeek(anchorZonedDate, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(anchorZonedDate, { weekStartsOn: 0 });
  if (isSameMonth(weekStart, weekEnd)) {
    return `${format(weekStart, "d")} – ${format(weekEnd, "d MMMM yyyy")}`;
  }
  if (weekStart.getFullYear() === weekEnd.getFullYear()) {
    return `${format(weekStart, "d MMM")} – ${format(weekEnd, "d MMM yyyy")}`;
  }
  return `${format(weekStart, "d MMM yyyy")} – ${format(weekEnd, "d MMM yyyy")}`;
}

/**
 * Checks whether an event overlaps a given zoned calendar day.
 */
export function eventOccursOnDay(
  event: CalendarEvent,
  zonedDay: Date
): boolean {
  const dayStartUtc = fromAppZonedDate(startOfDay(zonedDay)).getTime();
  const dayEndUtc = fromAppZonedDate(endOfDay(zonedDay)).getTime();
  const eventStart = new Date(event.startAt).getTime();
  const eventEnd = new Date(event.endAt).getTime();

  // For zero-duration events (start === end), check containment in the day
  if (eventStart === eventEnd) {
    return eventStart >= dayStartUtc && eventStart <= dayEndUtc;
  }

  return eventStart <= dayEndUtc && eventEnd > dayStartUtc;
}

export interface PositionedTimedEvent {
  event: CalendarEvent;
  startMinutes: number;
  endMinutes: number;
  column: number;
  totalColumns: number;
}

/**
 * Computes side-by-side column layout for overlapping timed events on a single day.
 */
export function layoutDayTimedEvents(
  events: CalendarEvent[],
  zonedDay: Date
): PositionedTimedEvent[] {
  const dayStart = startOfDay(zonedDay);
  const dayEnd = endOfDay(zonedDay);
  const dayStartUtc = fromAppZonedDate(dayStart).getTime();
  const dayEndUtc = fromAppZonedDate(dayEnd).getTime();

  const items = events
    .filter((ev) => !ev.allDay && eventOccursOnDay(ev, zonedDay))
    .map((ev) => {
      const evStartUtc = Math.max(new Date(ev.startAt).getTime(), dayStartUtc);
      const evEndUtc = Math.min(new Date(ev.endAt).getTime(), dayEndUtc);
      const zonedStart = toAppZonedDate(new Date(evStartUtc));
      const zonedEnd = toAppZonedDate(new Date(evEndUtc));

      const startMinutes = zonedStart.getHours() * 60 + zonedStart.getMinutes();
      let endMinutes = zonedEnd.getHours() * 60 + zonedEnd.getMinutes();
      if (isSameDay(zonedEnd, zonedDay) && endMinutes === 0 && evEndUtc > evStartUtc) {
        endMinutes = 24 * 60;
      }
      if (!isSameDay(zonedEnd, zonedDay) || evEndUtc >= dayEndUtc) {
        endMinutes = 24 * 60;
      }
      endMinutes = Math.max(startMinutes + MIN_EVENT_MINUTES, endMinutes);

      return {
        event: ev,
        startMinutes,
        endMinutes: Math.min(24 * 60, endMinutes),
      };
    })
    .sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) {
        return a.startMinutes - b.startMinutes;
      }
      return b.endMinutes - a.endMinutes;
    });

  // Group into overlapping clusters
  const result: PositionedTimedEvent[] = [];
  let cluster: typeof items = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;

    const columnEndTimes: number[] = [];
    const assignments: { item: (typeof items)[number]; col: number }[] = [];

    for (const item of cluster) {
      let assignedCol = -1;
      for (let c = 0; c < columnEndTimes.length; c++) {
        if (columnEndTimes[c] <= item.startMinutes) {
          assignedCol = c;
          columnEndTimes[c] = item.endMinutes;
          break;
        }
      }
      if (assignedCol === -1) {
        assignedCol = columnEndTimes.length;
        columnEndTimes.push(item.endMinutes);
      }
      assignments.push({ item, col: assignedCol });
    }

    const totalColumns = Math.max(1, columnEndTimes.length);
    for (const { item, col } of assignments) {
      result.push({
        event: item.event,
        startMinutes: item.startMinutes,
        endMinutes: item.endMinutes,
        column: col,
        totalColumns,
      });
    }

    cluster = [];
    clusterEnd = -1;
  };

  for (const item of items) {
    if (cluster.length === 0 || item.startMinutes < clusterEnd) {
      cluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMinutes);
    } else {
      flushCluster();
      cluster.push(item);
      clusterEnd = item.endMinutes;
    }
  }
  flushCluster();

  return result;
}

export function minutesToTimeLabel(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function snapMinutes(minutes: number): number {
  return Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES;
}

export function formatEventTimeRange(event: CalendarEvent): string {
  if (event.allDay) return "ตลอดวัน";
  const start = toAppZonedDate(event.startAt);
  const end = toAppZonedDate(event.endAt);
  if (isSameDay(start, end)) {
    return `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`;
  }
  return `${format(start, "d MMM HH:mm")} – ${format(end, "d MMM HH:mm")}`;
}
