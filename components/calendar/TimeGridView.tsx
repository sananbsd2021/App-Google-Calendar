"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { addMinutes, format, isSameDay, startOfDay } from "date-fns";
import { EVENT_COLOR_CONFIG, type CalendarEvent } from "@/types/calendar";
import {
  HOUR_HEIGHT,
  MIN_EVENT_MINUTES,
  eventOccursOnDay,
  fromAppZonedDate,
  getNowZoned,
  getWeekGridDays,
  layoutDayTimedEvents,
  minutesToTimeLabel,
  snapMinutes,
  toAppZonedDate,
} from "@/lib/calendar-utils";
import { cn } from "@/lib/utils";

interface TimeGridViewProps {
  anchorDate: Date;
  view: "week" | "day";
  events: CalendarEvent[];
  savingIds: Set<string>;
  onSelectTimeSlot: (zonedStart: Date, allDay?: boolean) => void;
  onSelectEvent: (event: CalendarEvent) => void;
  onRescheduleEvent: (
    eventId: string,
    newStartAtIso: string,
    newEndAtIso: string
  ) => void;
}

interface ActivePointerInteraction {
  event: CalendarEvent;
  mode: "move" | "resize";
  originDayIndex: number;
  previewDayIndex: number;
  previewStartMinutes: number;
  previewEndMinutes: number;
  hasMoved: boolean;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function TimeGridView({
  anchorDate,
  view,
  events,
  savingIds,
  onSelectTimeSlot,
  onSelectEvent,
  onRescheduleEvent,
}: TimeGridViewProps) {
  const days = useMemo(
    () => (view === "week" ? getWeekGridDays(anchorDate) : [anchorDate]),
    [anchorDate, view]
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const columnsContainerRef = useRef<HTMLDivElement | null>(null);

  const [nowZoned, setNowZoned] = useState<Date>(() => getNowZoned());
  const [interaction, setInteraction] =
    useState<ActivePointerInteraction | null>(null);

  // Keep current time indicator live every 30s
  useEffect(() => {
    const interval = setInterval(() => {
      setNowZoned(getNowZoned());
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  // Scroll near 07:30 on initial mount
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7.5 * HOUR_HEIGHT;
    }
  }, [view]);

  const nowMinutes = nowZoned.getHours() * 60 + nowZoned.getMinutes();

  const startPointerInteraction = (
    e: React.PointerEvent,
    event: CalendarEvent,
    dayIndex: number,
    startMinutes: number,
    endMinutes: number,
    mode: "move" | "resize"
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialDuration = Math.max(
      MIN_EVENT_MINUTES,
      endMinutes - startMinutes
    );

    let currentState: ActivePointerInteraction = {
      event,
      mode,
      originDayIndex: dayIndex,
      previewDayIndex: dayIndex,
      previewStartMinutes: startMinutes,
      previewEndMinutes: endMinutes,
      hasMoved: false,
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startClientX;
      const dy = moveEvent.clientY - startClientY;

      if (!currentState.hasMoved && Math.hypot(dx, dy) < 5) {
        return;
      }

      const deltaMinutes = snapMinutes((dy / HOUR_HEIGHT) * 60);

      if (mode === "move") {
        let nextDayIndex = dayIndex;
        if (columnsContainerRef.current && days.length > 1) {
          const rect = columnsContainerRef.current.getBoundingClientRect();
          const colWidth = rect.width / days.length;
          const relX = moveEvent.clientX - rect.left;
          nextDayIndex = Math.max(
            0,
            Math.min(days.length - 1, Math.floor(relX / colWidth))
          );
        }

        const maxStart = 24 * 60 - initialDuration;
        const nextStart = Math.max(
          0,
          Math.min(maxStart, startMinutes + deltaMinutes)
        );
        const nextEnd = nextStart + initialDuration;

        currentState = {
          ...currentState,
          hasMoved: true,
          previewDayIndex: nextDayIndex,
          previewStartMinutes: nextStart,
          previewEndMinutes: nextEnd,
        };
      } else {
        const nextEnd = Math.max(
          startMinutes + MIN_EVENT_MINUTES,
          Math.min(24 * 60, endMinutes + deltaMinutes)
        );
        currentState = {
          ...currentState,
          hasMoved: true,
          previewEndMinutes: nextEnd,
        };
      }

      setInteraction({ ...currentState });
    };

    const cleanupListeners = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };

    const handlePointerCancel = () => {
      cleanupListeners();
      setInteraction(null);
    };

    const handlePointerUp = () => {
      cleanupListeners();
      setInteraction(null);

      if (!currentState.hasMoved) {
        onSelectEvent(event);
        return;
      }

      const targetDay = startOfDay(days[currentState.previewDayIndex]);
      const newZonedStart = addMinutes(
        targetDay,
        currentState.previewStartMinutes
      );
      const newStartUtc = fromAppZonedDate(newZonedStart);
      const origDurationMs =
        new Date(event.endAt).getTime() - new Date(event.startAt).getTime();

      const newEndUtc =
        mode === "move" && origDurationMs > 24 * 60 * 60 * 1000
          ? new Date(newStartUtc.getTime() + origDurationMs)
          : fromAppZonedDate(
              addMinutes(targetDay, currentState.previewEndMinutes)
            );

      onRescheduleEvent(
        event.id,
        newStartUtc.toISOString(),
        newEndUtc.toISOString()
      );
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
  };

  const handleEmptyGridClick = (
    e: React.MouseEvent<HTMLDivElement>,
    zonedDay: Date
  ) => {
    if (interaction?.hasMoved) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetY = e.clientY - rect.top;
    const rawMinutes = (offsetY / HOUR_HEIGHT) * 60;
    const snapped = Math.max(0, Math.min(23 * 60 + 30, snapMinutes(rawMinutes)));
    const slotStart = addMinutes(startOfDay(zonedDay), snapped);
    onSelectTimeSlot(slotStart, false);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      {/* Sticky top day header + all-day row */}
      <div className="shrink-0 border-b bg-background">
        <div className="flex">
          <div className="w-14 sm:w-16 shrink-0 border-r py-2 pr-2 text-right text-[10px] font-medium text-muted-foreground flex items-end justify-end">
            GMT+7
          </div>
          <div
            className="grid flex-1"
            style={{
              gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            {days.map((day) => {
              const isToday = isSameDay(day, nowZoned);
              return (
                <div
                  key={format(day, "yyyy-MM-dd")}
                  className="flex flex-col items-center justify-center border-r last:border-r-0 py-2"
                >
                  <span
                    className={cn(
                      "text-[11px] font-medium uppercase",
                      isToday ? "text-blue-600" : "text-muted-foreground"
                    )}
                  >
                    {format(day, "EEE")}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold sm:text-base",
                      isToday
                        ? "bg-blue-600 text-white"
                        : "text-foreground"
                    )}
                  >
                    {format(day, "d")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* All-day row */}
        <div className="flex border-t bg-muted/15">
          <div className="w-14 sm:w-16 shrink-0 border-r py-1.5 pr-2 text-right text-[10px] font-medium text-muted-foreground">
            All day
          </div>
          <div
            className="grid flex-1"
            style={{
              gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            {days.map((day) => {
              const allDayEvents = events.filter(
                (ev) => ev.allDay && eventOccursOnDay(ev, day)
              );

              return (
                <div
                  key={`allday-${format(day, "yyyy-MM-dd")}`}
                  onClick={() => onSelectTimeSlot(startOfDay(day), true)}
                  className="flex min-h-7 flex-col gap-1 border-r last:border-r-0 p-1 cursor-pointer hover:bg-muted/40 transition-colors"
                >
                  {allDayEvents.map((ev) => {
                    const cfg = EVENT_COLOR_CONFIG[ev.color];
                    const isSaving = savingIds.has(ev.id);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className={cn(
                          "w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium border-l-2 cursor-pointer",
                          cfg.bg,
                          cfg.bgHover,
                          cfg.border,
                          cfg.text,
                          isSaving && "opacity-60 animate-pulse"
                        )}
                      >
                        {ev.title}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable 24-hour time grid */}
      <div
        ref={scrollContainerRef}
        className="calendar-scroll flex-1 overflow-y-auto"
      >
        <div
          className="relative flex"
          style={{ height: `${24 * HOUR_HEIGHT}px` }}
        >
          {/* Time gutter */}
          <div className="w-14 sm:w-16 shrink-0 border-r bg-background select-none">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="relative border-b border-transparent"
                style={{ height: `${HOUR_HEIGHT}px` }}
              >
                {hour > 0 && (
                  <span className="absolute -top-2.5 right-2 text-[11px] text-muted-foreground tabular-nums">
                    {`${String(hour).padStart(2, "0")}:00`}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Day columns */}
          <div
            ref={columnsContainerRef}
            className="relative grid flex-1"
            style={{
              gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            {days.map((day, dayIndex) => {
              const isToday = isSameDay(day, nowZoned);
              const positionedEvents = layoutDayTimedEvents(events, day);

              return (
                <div
                  key={`col-${format(day, "yyyy-MM-dd")}`}
                  onClick={(e) => handleEmptyGridClick(e, day)}
                  className="relative border-r last:border-r-0 cursor-pointer"
                >
                  {/* Hour grid lines */}
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="border-b border-border/70 relative pointer-events-none"
                      style={{ height: `${HOUR_HEIGHT}px` }}
                    >
                      <div className="absolute inset-x-0 top-1/2 border-b border-dashed border-border/35" />
                    </div>
                  ))}

                  {/* Current Time Indicator */}
                  {isToday && (
                    <div
                      className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                      style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
                    >
                      <div className="-ml-1.5 size-3 rounded-full bg-red-500 shadow-xs" />
                      <div className="h-[2px] flex-1 bg-red-500" />
                    </div>
                  )}

                  {/* Timed Events */}
                  {positionedEvents.map(
                    ({
                      event,
                      startMinutes,
                      endMinutes,
                      column,
                      totalColumns,
                    }) => {
                      const isBeingManipulated =
                        interaction?.event.id === event.id &&
                        interaction.hasMoved;
                      if (
                        isBeingManipulated &&
                        interaction.previewDayIndex !== dayIndex
                      ) {
                        return null;
                      }

                      const activeStart = isBeingManipulated
                        ? interaction.previewStartMinutes
                        : startMinutes;
                      const activeEnd = isBeingManipulated
                        ? interaction.previewEndMinutes
                        : endMinutes;

                      const topPx = (activeStart / 60) * HOUR_HEIGHT;
                      const heightPx = Math.max(
                        18,
                        ((activeEnd - activeStart) / 60) * HOUR_HEIGHT
                      );

                      const widthPct = 100 / totalColumns;
                      const leftPct = column * widthPct;

                      const cfg = EVENT_COLOR_CONFIG[event.color];
                      const isSaving = savingIds.has(event.id);
                      const isCompact = heightPx < 38;

                      return (
                        <div
                          key={event.id}
                          onPointerDown={(e) =>
                            startPointerInteraction(
                              e,
                              event,
                              dayIndex,
                              startMinutes,
                              endMinutes,
                              "move"
                            )
                          }
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                          }}
                          className={cn(
                            "group absolute z-10 flex flex-col justify-between overflow-hidden rounded-md border border-l-[3px] px-1.5 py-1 text-xs shadow-xs select-none transition-shadow cursor-grab active:cursor-grabbing",
                            cfg.bg,
                            cfg.bgHover,
                            cfg.border,
                            cfg.text,
                            isBeingManipulated &&
                              "z-30 shadow-lg ring-2 ring-blue-500/70 opacity-95",
                            isSaving && "opacity-60 animate-pulse"
                          )}
                        >
                          <div className="min-w-0">
                            <div
                              className={cn(
                                "font-semibold leading-tight truncate",
                                isCompact && "text-[11px]"
                              )}
                            >
                              {event.title}
                            </div>
                            {!isCompact && (
                              <div className="mt-0.5 text-[11px] opacity-80 truncate tabular-nums">
                                {minutesToTimeLabel(activeStart)} –{" "}
                                {minutesToTimeLabel(activeEnd)}
                                {event.location ? ` • ${event.location}` : ""}
                              </div>
                            )}
                          </div>

                          {/* Resize handle */}
                          <div
                            onPointerDown={(e) =>
                              startPointerInteraction(
                                e,
                                event,
                                dayIndex,
                                startMinutes,
                                endMinutes,
                                "resize"
                              )
                            }
                            className="touch-none absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100 flex items-center justify-center"
                            title="Drag to resize"
                          >
                            <span className="h-0.5 w-6 rounded-full bg-current opacity-50" />
                          </div>
                        </div>
                      );
                    }
                  )}

                  {/* Cross-day drag preview if moved into this column */}
                  {interaction?.hasMoved &&
                    interaction.previewDayIndex === dayIndex &&
                    interaction.originDayIndex !== dayIndex && (
                      <div
                        style={{
                          top: `${(interaction.previewStartMinutes / 60) * HOUR_HEIGHT}px`,
                          height: `${Math.max(
                            18,
                            ((interaction.previewEndMinutes -
                              interaction.previewStartMinutes) /
                              60) *
                              HOUR_HEIGHT
                          )}px`,
                          left: "2px",
                          width: "calc(100% - 4px)",
                        }}
                        className={cn(
                          "pointer-events-none absolute z-30 rounded-md border border-l-[3px] px-1.5 py-1 text-xs shadow-lg ring-2 ring-blue-500/70",
                          EVENT_COLOR_CONFIG[interaction.event.color].bg,
                          EVENT_COLOR_CONFIG[interaction.event.color].border,
                          EVENT_COLOR_CONFIG[interaction.event.color].text
                        )}
                      >
                        <div className="font-semibold truncate">
                          {interaction.event.title}
                        </div>
                        <div className="text-[11px] opacity-80 tabular-nums">
                          {minutesToTimeLabel(interaction.previewStartMinutes)}{" "}
                          – {minutesToTimeLabel(interaction.previewEndMinutes)}
                        </div>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
