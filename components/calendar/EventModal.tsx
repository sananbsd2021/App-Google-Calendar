"use client";

import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import {
  AlignLeft,
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  ALL_EVENT_COLORS,
  AUTO_REMINDER_PRESETS,
  EVENT_COLOR_CONFIG,
  type CalendarEvent,
  type EventColor,
  type EventPayload,
} from "@/types/calendar";
import {
  APP_TIMEZONE,
  buildAllDayUtcRange,
  buildUtcIsoFromZonedParts,
  formatEventTimeRange,
  getZonedFormParts,
  toAppZonedDate,
} from "@/lib/calendar-utils";
import { cn } from "@/lib/utils";

export interface EventModalDraft {
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endDate: string; // YYYY-MM-DD
  endTime: string; // HH:mm
  allDay: boolean;
}

interface EventModalProps {
  open: boolean;
  event: CalendarEvent | null;
  draft: EventModalDraft | null;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: EventPayload, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function EventModal({
  open,
  event,
  draft,
  onOpenChange,
  onSave,
  onDelete,
}: EventModalProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)");

  const [mode, setMode] = useState<"view" | "edit">(event ? "view" : "edit");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("10:00");
  const [allDay, setAllDay] = useState(false);
  const [color, setColor] = useState<EventColor>("blue");
  const [selectedReminders, setSelectedReminders] = useState<number[]>([
    30, 10, 5,
  ]);
  const [notifyNow, setNotifyNow] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sendingLine, setSendingLine] = useState(false);
  const [lineFeedback, setLineFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setLineFeedback(null);
    setConfirmDelete(false);
    setSubmitting(false);
    setDeleting(false);
    setSendingLine(false);
    setNotifyNow(false);

    if (event) {
      setMode("view");
      const startParts = getZonedFormParts(event.startAt);
      const endParts = getZonedFormParts(event.endAt);
      setTitle(event.title);
      setDescription(event.description ?? "");
      setLocation(event.location ?? "");
      setStartDate(startParts.date);
      setStartTime(event.allDay ? "09:00" : startParts.time);
      setEndDate(endParts.date);
      setEndTime(event.allDay ? "10:00" : endParts.time);
      setAllDay(event.allDay);
      setColor(event.color);
      const initialReminders =
        Array.isArray(event.reminders) && event.reminders.length > 0
          ? event.reminders
          : typeof event.reminderMinutes === "number"
          ? [event.reminderMinutes]
          : [];
      setSelectedReminders(initialReminders);
    } else if (draft) {
      setMode("edit");
      setTitle("");
      setDescription("");
      setLocation("");
      setStartDate(draft.startDate);
      setStartTime(draft.startTime);
      setEndDate(draft.endDate);
      setEndTime(draft.endTime);
      setAllDay(draft.allDay);
      setColor("blue");
      setSelectedReminders([30, 10, 5]);
    }
  }, [open, event, draft]);

  const toggleReminderMinute = (minute: number) => {
    setSelectedReminders((prev) =>
      prev.includes(minute)
        ? prev.filter((m) => m !== minute)
        : [...prev, minute].sort((a, b) => b - a)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError("กรุณากรอกชื่อกิจกรรม (Title)");
      return;
    }

    if (!startDate || !endDate) {
      setFormError("กรุณาระบุวันที่เริ่มต้นและสิ้นสุด");
      return;
    }

    let startAtIso: string;
    let endAtIso: string;

    if (allDay) {
      if (endDate < startDate) {
        setFormError("วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น");
        return;
      }
      const range = buildAllDayUtcRange(startDate, endDate);
      startAtIso = range.startAt;
      endAtIso = range.endAt;
    } else {
      startAtIso = buildUtcIsoFromZonedParts(startDate, startTime || "00:00");
      endAtIso = buildUtcIsoFromZonedParts(endDate, endTime || "00:00");

      if (new Date(endAtIso).getTime() < new Date(startAtIso).getTime()) {
        setFormError("เวลาสิ้นสุดต้องไม่น้อยกว่าเวลาเริ่มต้น");
        return;
      }
    }

    const sortedReminders = [...new Set(selectedReminders)].sort(
      (a, b) => b - a
    );
    const reminderMinutes = sortedReminders[0] ?? null;

    setSubmitting(true);
    try {
      await onSave(
        {
          title: trimmedTitle,
          description: description.trim(),
          location: location.trim(),
          startAt: startAtIso,
          endAt: endAtIso,
          allDay,
          color,
          reminderMinutes,
          reminders: sortedReminders,
          notifyNow,
        },
        event?.id
      );
      onOpenChange(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกกิจกรรมได้"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!event) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    setFormError(null);
    try {
      await onDelete(event.id);
      onOpenChange(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "ไม่สามารถลบกิจกรรมได้"
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSendLineNow = async () => {
    if (!event) return;
    setSendingLine(true);
    setLineFeedback(null);
    setFormError(null);
    try {
      const res = await fetch(`/api/events/${event.id}/notify`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "ไม่สามารถส่งแจ้งเตือนไปยัง LINE OA ได้");
      }
      setLineFeedback("ส่งแจ้งเตือนไปยัง LINE OA เรียบร้อยแล้ว");
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถส่งแจ้งเตือนไปยัง LINE OA ได้"
      );
    } finally {
      setSendingLine(false);
    }
  };

  const colorCfg = EVENT_COLOR_CONFIG[event?.color ?? color];

  const renderViewBody = () => {
    if (!event) return null;
    const zonedStart = toAppZonedDate(event.startAt);
    const zonedEnd = toAppZonedDate(event.endAt);
    const dateLine =
      format(zonedStart, "yyyy-MM-dd") === format(zonedEnd, "yyyy-MM-dd")
        ? format(zonedStart, "EEEE, d MMMM yyyy")
        : `${format(zonedStart, "d MMM yyyy")} – ${format(zonedEnd, "d MMM yyyy")}`;

    return (
      <div className="flex flex-col gap-4 py-2">
        <div className="flex items-start gap-3">
          <span
            className={cn("mt-1.5 size-3.5 rounded-sm shrink-0", colorCfg.dot)}
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-semibold leading-snug break-words">
              {event.title}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={colorCfg.badge}>
                {colorCfg.label}
              </Badge>
              {event.allDay && <Badge variant="secondary">All-day</Badge>}
              {event.ownerName && (
                <Badge variant="secondary" className="text-[11px] font-normal">
                  โดย {event.ownerName}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border bg-muted/25 p-3.5 text-sm">
          <div className="flex items-start gap-2.5">
            <Clock className="mt-0.5 size-4 text-muted-foreground shrink-0" />
            <div>
              <p className="font-medium">{dateLine}</p>
              <p className="text-muted-foreground">
                {formatEventTimeRange(event)} ({APP_TIMEZONE})
              </p>
            </div>
          </div>

          {event.location && (
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 size-4 text-muted-foreground shrink-0" />
              <p className="break-words">{event.location}</p>
            </div>
          )}

          {event.description && (
            <div className="flex items-start gap-2.5">
              <AlignLeft className="mt-0.5 size-4 text-muted-foreground shrink-0" />
              <p className="whitespace-pre-wrap break-words text-muted-foreground">
                {event.description}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2 border-t pt-2.5">
            <div className="flex items-center gap-2">
              <Bell className="size-4 text-emerald-600 shrink-0" />
              <span className="font-medium">แจ้งเตือนอัตโนมัติ</span>
            </div>
            {(() => {
              const list =
                Array.isArray(event.reminders) && event.reminders.length > 0
                  ? event.reminders
                  : typeof event.reminderMinutes === "number"
                  ? [event.reminderMinutes]
                  : [];
              const sentSet = new Set(event.sentReminders ?? []);

              if (list.length === 0) {
                return (
                  <p className="text-xs text-muted-foreground pl-6">
                    ไม่ได้ตั้งแจ้งเตือนล่วงหน้า
                  </p>
                );
              }

              return (
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {list.map((m) => {
                    const sent =
                      sentSet.has(m) ||
                      (Boolean(event.notifiedAt) &&
                        sentSet.size === 0 &&
                        m === event.reminderMinutes);
                    const label =
                      AUTO_REMINDER_PRESETS.find((p) => p.minutes === m)
                        ?.label ?? `ก่อน ${m} นาที`;
                    return (
                      <Badge
                        key={m}
                        variant="outline"
                        className={
                          sent
                            ? "bg-emerald-100 text-emerald-800 border-emerald-200 text-[11px]"
                            : "bg-background text-muted-foreground text-[11px]"
                        }
                      >
                        {sent && <CheckCircle2 className="size-3" />}
                        <span>{label}</span>
                        {sent && <span>(ส่งแล้ว)</span>}
                      </Badge>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>

        {lineFeedback && (
          <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">
            {lineFeedback}
          </p>
        )}

        {formError && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={confirmDelete ? "destructive" : "outline"}
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              <span>{confirmDelete ? "Confirm Delete" : "Delete"}</span>
            </Button>
            {confirmDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSendLineNow}
              disabled={sendingLine}
              className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
            >
              {sendingLine ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              <span>ส่งเข้า LINE OA</span>
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={() => setMode("edit")}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              <Pencil className="size-3.5" />
              <span>Edit event</span>
            </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderFormBody = () => (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 py-1">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="event-title">Title *</Label>
        <Input
          id="event-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add title (e.g., Product Sync, Lunch)"
          autoFocus
          required
        />
      </div>

      <div className="flex items-center justify-between rounded-lg border px-3 py-2">
        <div className="flex items-center gap-2 text-sm">
          <CalendarIcon className="size-4 text-muted-foreground" />
          <span className="font-medium">All day</span>
        </div>
        <Switch checked={allDay} onCheckedChange={setAllDay} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="event-start-date">Start Date</Label>
          <Input
            id="event-start-date"
            type="date"
            value={startDate}
            onChange={(e) => {
              const val = e.target.value;
              setStartDate(val);
              if (endDate < val) setEndDate(val);
            }}
            required
          />
        </div>
        {!allDay && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="event-start-time">Start Time</Label>
            <Input
              id="event-start-time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="event-end-date">End Date</Label>
          <Input
            id="event-end-date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
          />
        </div>
        {!allDay && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="event-end-time">End Time</Label>
            <Input
              id="event-end-time"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label>Color Tag</Label>
        <div className="flex flex-wrap items-center gap-2">
          {ALL_EVENT_COLORS.map((colorKey) => {
            const cfg = EVENT_COLOR_CONFIG[colorKey];
            const selected = color === colorKey;
            return (
              <button
                key={colorKey}
                type="button"
                onClick={() => setColor(colorKey)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all cursor-pointer",
                  selected
                    ? `${cfg.badge} ring-2 ${cfg.ring} ring-offset-1`
                    : "bg-background hover:bg-muted"
                )}
              >
                <span className={cn("size-2.5 rounded-full", cfg.dot)} />
                <span>{cfg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="event-location">Location</Label>
        <Input
          id="event-location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Add room, address, or meeting link"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="event-description">Description</Label>
        <Textarea
          id="event-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add notes or agenda..."
          rows={3}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-lg border bg-emerald-500/5 p-3">
        <div className="flex items-center justify-between gap-2">
          <Label className="flex items-center gap-1.5">
            <BellRing className="size-3.5 text-emerald-600" />
            <span>แจ้งเตือนอัตโนมัติ (LINE OA + ระบบ)</span>
          </Label>
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setSelectedReminders([30, 10, 5])}
              className="text-emerald-700 hover:underline cursor-pointer"
            >
              30/10/5 นาที
            </button>
            <span className="text-muted-foreground">•</span>
            <button
              type="button"
              onClick={() => setSelectedReminders([])}
              className="text-muted-foreground hover:underline cursor-pointer"
            >
              ปิดทั้งหมด
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setNotifyNow((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              notifyNow
                ? "border-blue-600 bg-blue-600 text-white"
                : "bg-background text-foreground hover:bg-muted"
            )}
          >
            {notifyNow && <Check className="size-3" />}
            <span>ทันที (เมื่อบันทึก)</span>
          </button>

          {AUTO_REMINDER_PRESETS.map((preset) => {
            const active = selectedReminders.includes(preset.minutes);
            return (
              <button
                key={preset.minutes}
                type="button"
                onClick={() => toggleReminderMinute(preset.minutes)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "bg-background text-foreground hover:bg-muted"
                )}
              >
                {active && <Check className="size-3" />}
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-muted-foreground">
          ระบบเบื้องหลังจะตรวจสอบและส่งเข้า LINE OA อัตโนมัติตามเวลาที่เลือกทุกๆ 20 วินาที
        </p>
      </div>

      {formError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}

      {isDesktop ? (
        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => (event ? setMode("view") : onOpenChange(false))}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            <span>{event ? "Save changes" : "Create event"}</span>
          </Button>
        </DialogFooter>
      ) : (
        <SheetFooter className="px-0 pt-2">
          <Button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-600 text-white hover:bg-blue-700"
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            <span>{event ? "Save changes" : "Create event"}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => (event ? setMode("view") : onOpenChange(false))}
            disabled={submitting}
          >
            Cancel
          </Button>
        </SheetFooter>
      )}
    </form>
  );

  const modalTitle =
    mode === "view"
      ? "Event Details"
      : event
      ? "Edit Event"
      : "Create Event";
  const modalDescription =
    mode === "view"
      ? `Scheduled in ${APP_TIMEZONE}`
      : `All times are saved in ${APP_TIMEZONE}`;

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{modalTitle}</DialogTitle>
            <DialogDescription>{modalDescription}</DialogDescription>
          </DialogHeader>
          {mode === "view" ? renderViewBody() : renderFormBody()}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="overflow-y-auto px-4 pb-6">
        <SheetHeader className="px-0">
          <SheetTitle>{modalTitle}</SheetTitle>
          <SheetDescription>{modalDescription}</SheetDescription>
        </SheetHeader>
        {mode === "view" ? renderViewBody() : renderFormBody()}
      </SheetContent>
    </Sheet>
  );
}
