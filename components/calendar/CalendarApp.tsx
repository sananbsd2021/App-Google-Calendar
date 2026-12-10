"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addMinutes, format } from "date-fns";
import { AlertCircle, BellRing, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CalendarHeader } from "@/components/calendar/CalendarHeader";
import { CalendarSidebar } from "@/components/calendar/CalendarSidebar";
import { MonthView } from "@/components/calendar/MonthView";
import { TimeGridView } from "@/components/calendar/TimeGridView";
import { EventModal, type EventModalDraft } from "@/components/calendar/EventModal";
import {
  ALL_EVENT_COLORS,
  type CalendarEvent,
  type CalendarView,
  type EventColor,
  type EventPayload,
  type SessionUser,
} from "@/types/calendar";
import {
  getNowZoned,
  getVisibleUtcRange,
  navigateAnchorDate,
} from "@/lib/calendar-utils";

interface CalendarAppProps {
  currentUser: SessionUser;
}

export function CalendarApp({ currentUser }: CalendarAppProps) {
  const router = useRouter();
  const [view, setView] = useState<CalendarView>("week");
  const [anchorDate, setAnchorDate] = useState<Date>(() => getNowZoned());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedColors, setSelectedColors] =
    useState<EventColor[]>(ALL_EVENT_COLORS);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null);
  const [draftEvent, setDraftEvent] = useState<EventModalDraft | null>(null);
  const [lineConfigured, setLineConfigured] = useState<boolean | null>(null);
  const [schedulerActive, setSchedulerActive] = useState<boolean | null>(null);
  const [liveAlerts, setLiveAlerts] = useState<
    { key: string; event: CalendarEvent; minute: number }[]
  >([]);
  const shownAlertKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    fetch("/api/line/status")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            configured?: boolean;
            scheduler?: { active?: boolean };
          } | null
        ) => {
          if (data && typeof data.configured === "boolean") {
            setLineConfigured(data.configured);
          }
          if (data?.scheduler && typeof data.scheduler.active === "boolean") {
            setSchedulerActive(data.scheduler.active);
          }
        }
      )
      .catch(() => {});
  }, []);

  // Debounce search query for smoother API requests
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchEvents = useCallback(
    async (signal?: AbortSignal) => {
      if (selectedColors.length === 0) {
        setEvents([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const { start, end } = getVisibleUtcRange(anchorDate, view);
        const params = new URLSearchParams({
          start,
          end,
        });
        if (debouncedQuery) {
          params.set("q", debouncedQuery);
        }
        if (selectedColors.length < ALL_EVENT_COLORS.length) {
          params.set("color", selectedColors.join(","));
        }

        const res = await fetch(`/api/events?${params.toString()}`, {
          signal,
          cache: "no-store",
        });

        if (!res.ok) {
          if (res.status === 401) {
            router.push("/login");
            return;
          }
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to load events");
        }

        const data = (await res.json()) as { events: CalendarEvent[] };
        setEvents(data.events);
        setErrorBanner(null);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setErrorBanner(
          err instanceof Error
            ? err.message
            : "Unable to load events. Check your MongoDB connection."
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [anchorDate, view, debouncedQuery, selectedColors, router]
  );

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchEvents(controller.signal);
    return () => controller.abort();
  }, [fetchEvents]);

  // Live in-app auto-reminder watcher (checks every 20 seconds for 30/10/5/0 min alerts)
  useEffect(() => {
    const checkDueInAppAlerts = () => {
      const nowMs = Date.now();
      let crossedAnyWindow = false;

      for (const ev of events) {
        const startMs = new Date(ev.startAt).getTime();
        const endMs = new Date(ev.endAt).getTime();
        if (endMs < nowMs) continue;

        const intervals =
          Array.isArray(ev.reminders) && ev.reminders.length > 0
            ? ev.reminders
            : typeof ev.reminderMinutes === "number"
            ? [ev.reminderMinutes]
            : [];

        for (const minute of intervals) {
          const triggerMs = startMs - minute * 60 * 1000;
          const elapsedSinceTrigger = nowMs - triggerMs;

          // Trigger in-app alert if within 2 minutes of the scheduled reminder
          if (elapsedSinceTrigger >= 0 && elapsedSinceTrigger <= 120_000) {
            const key = `${ev.id}:${minute}:${ev.startAt}`;
            if (!shownAlertKeysRef.current.has(key)) {
              shownAlertKeysRef.current.add(key);
              crossedAnyWindow = true;
              setLiveAlerts((prev) => [
                ...prev.slice(-3),
                { key, event: ev, minute },
              ]);
            }
          }
        }
      }

      if (crossedAnyWindow) {
        // Refresh events shortly so LINE sentReminders status badges sync
        setTimeout(() => {
          void fetchEvents();
        }, 3_000);
      }
    };

    checkDueInAppAlerts();
    const timer = setInterval(checkDueInAppAlerts, 20_000);
    return () => clearInterval(timer);
  }, [events, fetchEvents]);

  const handleNavigate = (direction: "prev" | "next" | "today") => {
    if (direction === "today") {
      setAnchorDate(getNowZoned());
      return;
    }
    setAnchorDate((prev) => navigateAnchorDate(prev, view, direction));
  };

  const handleToggleColor = (color: EventColor) => {
    setSelectedColors((prev) =>
      prev.includes(color)
        ? prev.filter((c) => c !== color)
        : [...prev, color]
    );
  };

  const openCreateModalForSlot = (zonedStart: Date, allDay = false) => {
    const startDate = format(zonedStart, "yyyy-MM-dd");
    const startTime = format(zonedStart, "HH:mm");
    const zonedEnd = addMinutes(zonedStart, 60);
    const endDate = format(zonedEnd, "yyyy-MM-dd");
    const endTime = format(zonedEnd, "HH:mm");

    setActiveEvent(null);
    setDraftEvent({
      startDate,
      startTime: allDay ? "09:00" : startTime,
      endDate: allDay ? startDate : endDate,
      endTime: allDay ? "10:00" : endTime,
      allDay,
    });
    setModalOpen(true);
  };

  const handleCreateButtonClick = () => {
    const now = getNowZoned();
    const base = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      anchorDate.getDate(),
      now.getHours(),
      0,
      0,
      0
    );
    openCreateModalForSlot(base, false);
  };

  const handleSelectEvent = (event: CalendarEvent) => {
    setDraftEvent(null);
    setActiveEvent(event);
    setModalOpen(true);
  };

  const handleSaveEvent = async (
    payload: EventPayload,
    existingId?: string
  ) => {
    if (existingId) {
      const res = await fetch(`/api/events/${existingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update event");
      }
      const updated = data.event as CalendarEvent;
      setEvents((prev) =>
        prev.map((ev) => (ev.id === existingId ? updated : ev))
      );
      if (data.lineNotification && data.lineNotification.sent === false) {
        setErrorBanner(
          `บันทึกกิจกรรมแล้ว แต่แจ้งเตือน LINE OA ไม่สำเร็จ: ${data.lineNotification.error ?? "Unknown error"}`
        );
      }
      return;
    }

    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Failed to create event");
    }
    const created = data.event as CalendarEvent;
    if (selectedColors.includes(created.color)) {
      setEvents((prev) => [...prev, created]);
    }
    if (data.lineNotification && data.lineNotification.sent === false) {
      setErrorBanner(
        `สร้างกิจกรรมแล้ว แต่แจ้งเตือน LINE OA ไม่สำเร็จ: ${data.lineNotification.error ?? "Unknown error"}`
      );
    }
  };

  const handleDeleteEvent = async (id: string) => {
    const res = await fetch(`/api/events/${id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Failed to delete event");
    }
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
  };

  const handleRescheduleEvent = async (
    eventId: string,
    newStartAtIso: string,
    newEndAtIso: string
  ) => {
    const previousEvents = events;
    // Optimistic UI update
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId
          ? { ...ev, startAt: newStartAtIso, endAt: newEndAtIso }
          : ev
      )
    );
    setSavingIds((prev) => new Set(prev).add(eventId));
    setErrorBanner(null);

    try {
      const res = await fetch(`/api/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startAt: newStartAtIso,
          endAt: newEndAtIso,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to reschedule event");
      }
      const updated = data.event as CalendarEvent;
      setEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? updated : ev))
      );
    } catch (err) {
      // Rollback optimistic update on failure
      setEvents(previousEvents);
      setErrorBanner(
        err instanceof Error ? err.message : "Could not save dragged changes."
      );
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(eventId);
        return next;
      });
    }
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <CalendarHeader
        currentUser={currentUser}
        anchorDate={anchorDate}
        view={view}
        searchQuery={searchQuery}
        isLoading={isLoading}
        isSaving={savingIds.size > 0}
        activeColorCount={selectedColors.length}
        onViewChange={setView}
        onNavigate={handleNavigate}
        onSearchChange={setSearchQuery}
        onCreateClick={handleCreateButtonClick}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        onToggleDesktopSidebar={() => setDesktopSidebarOpen((v) => !v)}
        onLogout={handleLogout}
      />

      {errorBanner && (
        <div className="flex items-center justify-between gap-2 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="rounded p-1 hover:bg-destructive/10 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        {desktopSidebarOpen && (
          <aside className="hidden lg:block w-72 shrink-0 border-r bg-muted/10 overflow-y-auto">
            <CalendarSidebar
              anchorDate={anchorDate}
              selectedColors={selectedColors}
              lineConfigured={lineConfigured}
              schedulerActive={schedulerActive}
              isAdmin={currentUser.role === "admin"}
              onSelectDate={(d) => setAnchorDate(d)}
              onToggleColor={handleToggleColor}
              onResetColors={() => setSelectedColors(ALL_EVENT_COLORS)}
              onCreateClick={handleCreateButtonClick}
            />
          </aside>
        )}

        {/* Mobile Drawer Sidebar */}
        <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">Calendar Navigation</SheetTitle>
            <CalendarSidebar
              anchorDate={anchorDate}
              selectedColors={selectedColors}
              lineConfigured={lineConfigured}
              schedulerActive={schedulerActive}
              isAdmin={currentUser.role === "admin"}
              onSelectDate={(d) => {
                setAnchorDate(d);
                setMobileSidebarOpen(false);
              }}
              onToggleColor={handleToggleColor}
              onResetColors={() => setSelectedColors(ALL_EVENT_COLORS)}
              onCreateClick={() => {
                setMobileSidebarOpen(false);
                handleCreateButtonClick();
              }}
            />
          </SheetContent>
        </Sheet>

        {/* Main Calendar Canvas */}
        <main className="flex-1 overflow-hidden">
          {view === "month" ? (
            <MonthView
              anchorDate={anchorDate}
              events={events}
              savingIds={savingIds}
              onSelectDaySlot={(day) => {
                const slot = new Date(
                  day.getFullYear(),
                  day.getMonth(),
                  day.getDate(),
                  9,
                  0,
                  0,
                  0
                );
                openCreateModalForSlot(slot, false);
              }}
              onSelectEvent={handleSelectEvent}
              onRescheduleEvent={handleRescheduleEvent}
            />
          ) : (
            <TimeGridView
              anchorDate={anchorDate}
              view={view}
              events={events}
              savingIds={savingIds}
              onSelectTimeSlot={openCreateModalForSlot}
              onSelectEvent={handleSelectEvent}
              onRescheduleEvent={handleRescheduleEvent}
            />
          )}
        </main>
      </div>

      <EventModal
        open={modalOpen}
        event={activeEvent}
        draft={draftEvent}
        onOpenChange={setModalOpen}
        onSave={handleSaveEvent}
        onDelete={handleDeleteEvent}
      />

      {liveAlerts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
          {liveAlerts.map(({ key, event: ev, minute }) => (
            <div
              key={key}
              className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-background p-3.5 shadow-lg ring-1 ring-emerald-500/20"
            >
              <button
                type="button"
                onClick={() => {
                  handleSelectEvent(ev);
                  setLiveAlerts((prev) => prev.filter((a) => a.key !== key));
                }}
                className="flex flex-1 items-start gap-2.5 text-left cursor-pointer"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700">
                  <BellRing className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-emerald-700">
                    {minute === 0
                      ? "ถึงเวลากิจกรรมแล้ว!"
                      : `แจ้งเตือนล่วงหน้า ${minute} นาที`}
                  </p>
                  <p className="truncate text-sm font-semibold text-foreground">
                    {ev.title}
                  </p>
                  {ev.location && (
                    <p className="truncate text-xs text-muted-foreground">
                      {ev.location}
                    </p>
                  )}
                </div>
              </button>
              <button
                type="button"
                onClick={() =>
                  setLiveAlerts((prev) => prev.filter((a) => a.key !== key))
                }
                className="rounded p-1 text-muted-foreground hover:bg-muted cursor-pointer"
                aria-label="Dismiss alert"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
