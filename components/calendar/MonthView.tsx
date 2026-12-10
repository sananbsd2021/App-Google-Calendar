"use client";

import React, { useMemo, useState } from "react";
import {
  addDays,
  differenceInCalendarDays,
  format,
  isSameDay,
  isSameMonth,
  startOfDay,
} from "date-fns";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { EVENT_COLOR_CONFIG, type CalendarEvent } from "@/types/calendar";
import {
  eventOccursOnDay,
  fromAppZonedDate,
  getMonthGridDays,
  getNowZoned,
  toAppZonedDate,
} from "@/lib/calendar-utils";
import { cn } from "@/lib/utils";

interface MonthViewProps {
  anchorDate: Date;
  events: CalendarEvent[];
  savingIds: Set<string>;
  onSelectDaySlot: (zonedDay: Date) => void;
  onSelectEvent: (event: CalendarEvent) => void;
  onRescheduleEvent: (
    eventId: string,
    newStartAtIso: string,
    newEndAtIso: string
  ) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MAX_VISIBLE_EVENTS = 3;

export function MonthView({
  anchorDate,
  events,
  savingIds,
  onSelectDaySlot,
  onSelectEvent,
  onRescheduleEvent,
}: MonthViewProps) {
  const days = useMemo(() => getMonthGridDays(anchorDate), [anchorDate]);
  const nowZoned = getNowZoned();
  const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null);

  const handleDropOnDay = (
    e: React.DragEvent<HTMLDivElement>,
    targetDay: Date
  ) => {
    e.preventDefault();
    setDragOverDayKey(null);
    const eventId = e.dataTransfer.getData("text/plain");
    if (!eventId) return;

    const draggedEvent = events.find((ev) => ev.id === eventId);
    if (!draggedEvent) return;

    const origStartZoned = toAppZonedDate(draggedEvent.startAt);
    const origEndZoned = toAppZonedDate(draggedEvent.endAt);
    const dayDelta = differenceInCalendarDays(
      startOfDay(targetDay),
      startOfDay(origStartZoned)
    );
    if (dayDelta === 0) return;

    const nextStartZoned = addDays(origStartZoned, dayDelta);
    const nextEndZoned = addDays(origEndZoned, dayDelta);

    onRescheduleEvent(
      draggedEvent.id,
      fromAppZonedDate(nextStartZoned).toISOString(),
      fromAppZonedDate(nextEndZoned).toISOString()
    );
  };

  const rowsCount = Math.ceil(days.length / 7);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      {/* Weekday header */}
      <div className="grid grid-cols-7 border-b bg-muted/20">
        {WEEKDAYS.map((dayName) => (
          <div
            key={dayName}
            className="border-r last:border-r-0 py-2 text-center text-xs font-medium text-muted-foreground"
          >
            {dayName}
          </div>
        ))}
      </div>

      {/* Month grid */}
      <div
        className="grid flex-1 grid-cols-7 overflow-y-auto"
        style={{
          gridTemplateRows: `repeat(${rowsCount}, minmax(112px, 1fr))`,
        }}
      >
        {days.map((day) => {
          const dayKey = format(day, "yyyy-MM-dd");
          const isCurrentMonth = isSameMonth(day, anchorDate);
          const isToday = isSameDay(day, nowZoned);
          const dayEvents = events
            .filter((ev) => eventOccursOnDay(ev, day))
            .sort((a, b) => {
              if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
              return (
                new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
              );
            });

          const visibleEvents = dayEvents.slice(0, MAX_VISIBLE_EVENTS);
          const hiddenCount = dayEvents.length - visibleEvents.length;

          return (
            <div
              key={dayKey}
              onClick={() => onSelectDaySlot(day)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverDayKey !== dayKey) setDragOverDayKey(dayKey);
              }}
              onDragLeave={() => {
                if (dragOverDayKey === dayKey) setDragOverDayKey(null);
              }}
              onDrop={(e) => handleDropOnDay(e, day)}
              className={cn(
                "group relative flex flex-col border-b border-r last:border-r-0 p-1.5 transition-colors cursor-pointer select-none",
                !isCurrentMonth && "bg-muted/20 text-muted-foreground",
                dragOverDayKey === dayKey && "bg-blue-500/10 ring-2 ring-inset ring-blue-500/50"
              )}
            >
              {/* Day number */}
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={cn(
                    "inline-flex size-6 items-center justify-center rounded-full text-xs font-medium",
                    isToday
                      ? "bg-blue-600 text-white font-semibold"
                      : isCurrentMonth
                      ? "text-foreground group-hover:bg-muted"
                      : "text-muted-foreground"
                  )}
                >
                  {day.getDate() === 1 && !isToday
                    ? format(day, "d MMM")
                    : day.getDate()}
                </span>
              </div>

              {/* Event pills */}
              <div className="flex flex-col gap-1 overflow-hidden">
                {visibleEvents.map((ev) => {
                  const cfg = EVENT_COLOR_CONFIG[ev.color];
                  const zonedStart = toAppZonedDate(ev.startAt);
                  const isSaving = savingIds.has(ev.id);

                  return (
                    <div
                      key={ev.id}
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        e.dataTransfer.setData("text/plain", ev.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent(ev);
                      }}
                      className={cn(
                        "flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] leading-tight border-l-2 truncate transition-opacity cursor-grab active:cursor-grabbing",
                        cfg.bg,
                        cfg.bgHover,
                        cfg.border,
                        cfg.text,
                        isSaving && "opacity-60 animate-pulse"
                      )}
                      title={`${ev.title}${ev.allDay ? " (All day)" : ` (${format(zonedStart, "HH:mm")})`}`}
                    >
                      {!ev.allDay && (
                        <span
                          className={cn(
                            "size-1.5 rounded-full shrink-0",
                            cfg.dot
                          )}
                        />
                      )}
                      {!ev.allDay && (
                        <span className="hidden sm:inline font-medium opacity-75 shrink-0">
                          {format(zonedStart, "HH:mm")}
                        </span>
                      )}
                      <span className="truncate font-medium">{ev.title}</span>
                    </div>
                  );
                })}

                {hiddenCount > 0 && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        className="w-fit rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                      >
                        +{hiddenCount} more
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-64 p-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <p className="mb-2 text-xs font-semibold text-muted-foreground">
                        {format(day, "EEEE, d MMM yyyy")}
                      </p>
                      <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
                        {dayEvents.map((ev) => {
                          const cfg = EVENT_COLOR_CONFIG[ev.color];
                          const zonedStart = toAppZonedDate(ev.startAt);
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => onSelectEvent(ev)}
                              className={cn(
                                "flex items-center gap-1.5 rounded px-2 py-1 text-left text-xs border-l-2 cursor-pointer",
                                cfg.bg,
                                cfg.bgHover,
                                cfg.border,
                                cfg.text
                              )}
                            >
                              {!ev.allDay && (
                                <span className="font-medium opacity-75 shrink-0">
                                  {format(zonedStart, "HH:mm")}
                                </span>
                              )}
                              <span className="truncate font-medium">
                                {ev.title}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
