import { EVENT_COLORS, type EventColorType, type IEvent } from "@/models/Event";
import type { CalendarEvent } from "@/types/calendar";

export function serializeEvent(doc: IEvent): CalendarEvent {
  const rawOwner = doc.ownerId as unknown;
  let ownerId: string | null = null;
  let ownerName: string | null = null;

  if (rawOwner && typeof rawOwner === "object" && "name" in rawOwner) {
    const populated = rawOwner as { _id: unknown; name?: string };
    ownerId = String(populated._id);
    ownerName = populated.name ?? null;
  } else if (rawOwner) {
    ownerId = String(rawOwner);
  }

  const reminders = Array.isArray(doc.reminders) && doc.reminders.length > 0
    ? [...new Set(doc.reminders)].sort((a, b) => b - a)
    : typeof doc.reminderMinutes === "number"
    ? [doc.reminderMinutes]
    : [];

  const sentReminders = Array.isArray(doc.sentReminders)
    ? [...new Set(doc.sentReminders)].sort((a, b) => b - a)
    : [];

  return {
    id: String(doc._id),
    title: doc.title,
    description: doc.description ?? "",
    location: doc.location ?? "",
    startAt: doc.startAt.toISOString(),
    endAt: doc.endAt.toISOString(),
    allDay: Boolean(doc.allDay),
    color: doc.color,
    reminderMinutes:
      reminders.length > 0
        ? reminders[0]
        : typeof doc.reminderMinutes === "number"
        ? doc.reminderMinutes
        : null,
    reminders,
    sentReminders,
    notifiedAt: doc.notifiedAt ? doc.notifiedAt.toISOString() : null,
    ownerId,
    ownerName,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
  };
}

export function parseRemindersArray(
  value: unknown
): { valid: boolean; values: number[] } {
  if (value === undefined || value === null) {
    return { valid: true, values: [] };
  }
  if (!Array.isArray(value)) {
    return { valid: false, values: [] };
  }
  const unique = new Set<number>();
  for (const item of value) {
    if (
      typeof item !== "number" ||
      !Number.isInteger(item) ||
      item < 0 ||
      item > 43200
    ) {
      return { valid: false, values: [] };
    }
    unique.add(item);
  }
  return {
    valid: true,
    values: Array.from(unique).sort((a, b) => b - a),
  };
}

export function parseReminderMinutes(
  value: unknown
): { valid: boolean; value: number | null } {
  if (value === undefined || value === null || value === "") {
    return { valid: true, value: null };
  }
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return { valid: false, value: null };
  }
  if (value < 0 || value > 43200) {
    return { valid: false, value: null };
  }
  return { valid: true, value };
}

export function isValidEventColor(color: unknown): color is EventColorType {
  return (
    typeof color === "string" &&
    (EVENT_COLORS as readonly string[]).includes(color)
  );
}

export function parseValidDate(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface ValidationResult {
  valid: boolean;
  error?: string;
  data?: {
    title: string;
    description: string;
    location: string;
    startAt: Date;
    endAt: Date;
    allDay: boolean;
    color: EventColorType;
    reminderMinutes: number | null;
    reminders: number[];
  };
}

export function validateCreateEventBody(
  body: Record<string, unknown>
): ValidationResult {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return { valid: false, error: "Title is required." };
  }
  if (title.length > 200) {
    return { valid: false, error: "Title cannot exceed 200 characters." };
  }

  const startAt = parseValidDate(body.startAt);
  const endAt = parseValidDate(body.endAt);
  if (!startAt || !endAt) {
    return {
      valid: false,
      error: "Valid startAt and endAt ISO dates are required.",
    };
  }

  const allDay = Boolean(body.allDay);
  if (!allDay && endAt.getTime() < startAt.getTime()) {
    return {
      valid: false,
      error: "endAt must not be earlier than startAt.",
    };
  }
  if (allDay && endAt.getTime() < startAt.getTime()) {
    return {
      valid: false,
      error: "endAt must not be earlier than startAt for all-day events.",
    };
  }

  const colorInput = body.color ?? "blue";
  if (!isValidEventColor(colorInput)) {
    return {
      valid: false,
      error: `Invalid color. Allowed values: ${EVENT_COLORS.join(", ")}.`,
    };
  }

  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const location =
    typeof body.location === "string" ? body.location.trim() : "";
  const reminderParsed = parseReminderMinutes(body.reminderMinutes);
  if (!reminderParsed.valid) {
    return {
      valid: false,
      error: "reminderMinutes must be null or an integer between 0 and 43200.",
    };
  }

  let reminders: number[] = [];
  if ("reminders" in body) {
    const parsedArr = parseRemindersArray(body.reminders);
    if (!parsedArr.valid) {
      return {
        valid: false,
        error: "reminders must be an array of integers between 0 and 43200.",
      };
    }
    reminders = parsedArr.values;
  } else if (reminderParsed.value !== null) {
    reminders = [reminderParsed.value];
  }

  return {
    valid: true,
    data: {
      title,
      description,
      location,
      startAt,
      endAt,
      allDay,
      color: colorInput,
      reminderMinutes: reminders[0] ?? reminderParsed.value,
      reminders,
    },
  };
}
