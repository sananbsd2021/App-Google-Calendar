export type EventColor = "blue" | "emerald" | "amber" | "rose" | "violet";

export type CalendarView = "month" | "week" | "day";

export type UserRole = "user" | "admin";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  startAt: string; // UTC ISO string
  endAt: string; // UTC ISO string
  allDay: boolean;
  color: EventColor;
  reminderMinutes: number | null;
  reminders: number[];
  sentReminders: number[];
  notifiedAt: string | null;
  ownerId?: string | null;
  ownerName?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EventPayload {
  title: string;
  description?: string;
  location?: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  color: EventColor;
  reminderMinutes?: number | null;
  reminders?: number[];
  notifyNow?: boolean;
}

export const REMINDER_OPTIONS: { value: string; label: string; minutes: number | null }[] = [
  { value: "none", label: "ไม่แจ้งเตือน LINE OA", minutes: null },
  { value: "0", label: "เมื่อถึงเวลา (0 นาที)", minutes: 0 },
  { value: "5", label: "ก่อน 5 นาที", minutes: 5 },
  { value: "10", label: "ก่อน 10 นาที", minutes: 10 },
  { value: "30", label: "ก่อน 30 นาที", minutes: 30 },
  { value: "60", label: "ก่อน 1 ชั่วโมง", minutes: 60 },
  { value: "1440", label: "ก่อน 1 วัน", minutes: 1440 },
];

export const AUTO_REMINDER_PRESETS: { minutes: number; label: string; shortLabel: string }[] = [
  { minutes: 30, label: "ก่อน 30 นาที", shortLabel: "30 นาที" },
  { minutes: 10, label: "ก่อน 10 นาที", shortLabel: "10 นาที" },
  { minutes: 5, label: "ก่อน 5 นาที", shortLabel: "5 นาที" },
  { minutes: 0, label: "เมื่อถึงเวลา", shortLabel: "ถึงเวลา" },
];

export interface EventColorConfig {
  id: EventColor;
  label: string;
  dot: string;
  bg: string;
  bgHover: string;
  border: string;
  text: string;
  ring: string;
  badge: string;
}

export const EVENT_COLOR_CONFIG: Record<EventColor, EventColorConfig> = {
  blue: {
    id: "blue",
    label: "Blue",
    dot: "bg-blue-500",
    bg: "bg-blue-500/15",
    bgHover: "hover:bg-blue-500/25",
    border: "border-l-blue-600 border-blue-500/30",
    text: "text-blue-900 dark:text-blue-100",
    ring: "ring-blue-500",
    badge: "bg-blue-100 text-blue-800 border-blue-200",
  },
  emerald: {
    id: "emerald",
    label: "Emerald",
    dot: "bg-emerald-500",
    bg: "bg-emerald-500/15",
    bgHover: "hover:bg-emerald-500/25",
    border: "border-l-emerald-600 border-emerald-500/30",
    text: "text-emerald-900 dark:text-emerald-100",
    ring: "ring-emerald-500",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  amber: {
    id: "amber",
    label: "Amber",
    dot: "bg-amber-500",
    bg: "bg-amber-500/15",
    bgHover: "hover:bg-amber-500/25",
    border: "border-l-amber-600 border-amber-500/30",
    text: "text-amber-950 dark:text-amber-100",
    ring: "ring-amber-500",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
  },
  rose: {
    id: "rose",
    label: "Rose",
    dot: "bg-rose-500",
    bg: "bg-rose-500/15",
    bgHover: "hover:bg-rose-500/25",
    border: "border-l-rose-600 border-rose-500/30",
    text: "text-rose-900 dark:text-rose-100",
    ring: "ring-rose-500",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  violet: {
    id: "violet",
    label: "Violet",
    dot: "bg-violet-500",
    bg: "bg-violet-500/15",
    bgHover: "hover:bg-violet-500/25",
    border: "border-l-violet-600 border-violet-500/30",
    text: "text-violet-900 dark:text-violet-100",
    ring: "ring-violet-500",
    badge: "bg-violet-100 text-violet-800 border-violet-200",
  },
};

export const ALL_EVENT_COLORS: EventColor[] = [
  "blue",
  "emerald",
  "amber",
  "rose",
  "violet",
];
