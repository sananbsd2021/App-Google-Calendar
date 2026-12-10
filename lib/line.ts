import crypto from "crypto";
import { format, isSameDay } from "date-fns";
import { APP_TIMEZONE, toAppZonedDate } from "@/lib/calendar-utils";
import type { CalendarEvent, EventColor } from "@/types/calendar";

const LINE_API_BASE = "https://api.line.me/v2/bot/message";

const LINE_HEX_COLORS: Record<EventColor, string> = {
  blue: "#2563EB",
  emerald: "#059669",
  amber: "#D97706",
  rose: "#E11D48",
  violet: "#7C3AED",
};

export type LineNotificationKind =
  | "reminder"
  | "created"
  | "updated"
  | "manual";

export interface LineConfigStatus {
  configured: boolean;
  hasToken: boolean;
  hasTarget: boolean;
  hasWebhookSecret: boolean;
  targetError?: string;
}

const LINE_TARGET_ID_REGEX = /^[UCR][0-9a-f]{32}$/i;

function stripWrappingQuotes(value: string | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function validateLineTargetId(targetId: string): string | null {
  if (!targetId || targetId === "your_line_user_or_group_id") {
    return "ยังไม่ได้ตั้งค่า LINE_TARGET_ID ใน .env.local (ต้องเป็น User ID ขึ้นต้นด้วย U... หรือ Group ID ขึ้นต้นด้วย C...)";
  }
  if (targetId.startsWith("@")) {
    return "ห้ามใช้ LINE Basic ID (@...) ใน LINE_TARGET_ID — กรุณาใช้ User ID ที่ขึ้นต้นด้วย 'U' จากหน้า LINE Developers Console -> แท็บ Messaging API -> Your user ID (ด้านล่างสุด)";
  }
  if (/^\d+$/.test(targetId)) {
    return "ห้ามใช้ Channel ID ตัวเลขใน LINE_TARGET_ID — กรุณาใช้ User ID ที่ขึ้นต้นด้วย 'U' (33 ตัวอักษร) จากหน้า LINE Developers Console -> แท็บ Messaging API -> Your user ID";
  }
  if (!LINE_TARGET_ID_REGEX.test(targetId)) {
    return "รูปแบบ LINE_TARGET_ID ไม่ถูกต้อง (ต้องขึ้นต้นด้วย U, C หรือ R ตามด้วยเลขฐานสิบหก 32 ตัว รวม 33 ตัวอักษร)";
  }
  return null;
}

export class LineConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LineConfigError";
  }
}

function getLineCredentials() {
  const rawToken = stripWrappingQuotes(process.env.LINE_CHANNEL_ACCESS_TOKEN);
  const channelAccessToken =
    rawToken === "your_line_channel_access_token" ? "" : rawToken;
  const targetId =
    stripWrappingQuotes(process.env.LINE_TARGET_ID) ||
    stripWrappingQuotes(process.env.LINE_USER_ID);
  const channelSecret = stripWrappingQuotes(process.env.LINE_CHANNEL_SECRET);

  return { channelAccessToken, targetId, channelSecret };
}

export function getLineConfigStatus(): LineConfigStatus {
  const { channelAccessToken, targetId, channelSecret } = getLineCredentials();
  const targetError = validateLineTargetId(targetId) ?? undefined;
  return {
    configured: Boolean(channelAccessToken && targetId && !targetError),
    hasToken: Boolean(channelAccessToken),
    hasTarget: Boolean(targetId && !targetError),
    hasWebhookSecret: Boolean(channelSecret),
    targetError,
  };
}

export function verifyLineSignature(
  rawBody: string,
  signature: string | null
): boolean {
  const { channelSecret } = getLineCredentials();
  if (!channelSecret || !signature) return false;

  const expected = crypto
    .createHmac("sha256", channelSecret)
    .update(rawBody)
    .digest("base64");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expBuf);
}

function formatLineEventDateTime(event: CalendarEvent): {
  dateLabel: string;
  timeLabel: string;
} {
  const start = toAppZonedDate(event.startAt);
  const end = toAppZonedDate(event.endAt);

  if (event.allDay) {
    const dateLabel = isSameDay(start, end)
      ? format(start, "EEE, d MMM yyyy")
      : `${format(start, "d MMM yyyy")} – ${format(end, "d MMM yyyy")}`;
    return { dateLabel, timeLabel: "ตลอดวัน (All-day)" };
  }

  if (isSameDay(start, end)) {
    return {
      dateLabel: format(start, "EEE, d MMM yyyy"),
      timeLabel: `${format(start, "HH:mm")} – ${format(end, "HH:mm")} (${APP_TIMEZONE})`,
    };
  }

  return {
    dateLabel: `${format(start, "d MMM HH:mm")} – ${format(end, "d MMM HH:mm")}`,
    timeLabel: APP_TIMEZONE,
  };
}

function getHeaderBadgeText(
  kind: LineNotificationKind,
  reminderMinutes: number | null | undefined
): string {
  if (kind === "created") return "กิจกรรมใหม่ (New Event)";
  if (kind === "updated") return "อัปเดตกิจกรรม (Updated)";
  if (kind === "manual") return "แจ้งเตือนกิจกรรม (Event Alert)";
  if (reminderMinutes === 0) return "ถึงเวลากิจกรรมแล้ว (Starting Now)";
  if (typeof reminderMinutes === "number" && reminderMinutes > 0) {
    if (reminderMinutes >= 1440) {
      const days = Math.round(reminderMinutes / 1440);
      return `แจ้งเตือนล่วงหน้า ${days} วัน`;
    }
    if (reminderMinutes >= 60 && reminderMinutes % 60 === 0) {
      return `แจ้งเตือนล่วงหน้า ${reminderMinutes / 60} ชั่วโมง`;
    }
    return `แจ้งเตือนล่วงหน้า ${reminderMinutes} นาที`;
  }
  return "แจ้งเตือนกิจกรรม (Reminder)";
}

export function buildEventFlexMessage(
  event: CalendarEvent,
  kind: LineNotificationKind,
  reminderMinutesOverride?: number | null
) {
  const accentHex = LINE_HEX_COLORS[event.color] ?? LINE_HEX_COLORS.blue;
  const effectiveMinutes =
    reminderMinutesOverride !== undefined
      ? reminderMinutesOverride
      : event.reminderMinutes;
  const headerLabel = getHeaderBadgeText(kind, effectiveMinutes);
  const { dateLabel, timeLabel } = formatLineEventDateTime(event);

  const bodyContents: Record<string, unknown>[] = [
    {
      type: "text",
      text: event.title,
      weight: "bold",
      size: "lg",
      wrap: true,
      color: "#111827",
    },
    {
      type: "box",
      layout: "vertical",
      margin: "md",
      spacing: "sm",
      contents: [
        {
          type: "box",
          layout: "baseline",
          spacing: "sm",
          contents: [
            {
              type: "text",
              text: "วันที่",
              color: "#6B7280",
              size: "sm",
              flex: 2,
            },
            {
              type: "text",
              text: dateLabel,
              wrap: true,
              color: "#1F2937",
              size: "sm",
              flex: 5,
            },
          ],
        },
        {
          type: "box",
          layout: "baseline",
          spacing: "sm",
          contents: [
            {
              type: "text",
              text: "เวลา",
              color: "#6B7280",
              size: "sm",
              flex: 2,
            },
            {
              type: "text",
              text: timeLabel,
              wrap: true,
              color: "#1F2937",
              size: "sm",
              flex: 5,
            },
          ],
        },
      ],
    },
  ];

  if (event.location) {
    (
      bodyContents[1] as { contents: Record<string, unknown>[] }
    ).contents.push({
      type: "box",
      layout: "baseline",
      spacing: "sm",
      contents: [
        {
          type: "text",
          text: "สถานที่",
          color: "#6B7280",
          size: "sm",
          flex: 2,
        },
        {
          type: "text",
          text: event.location,
          wrap: true,
          color: "#1F2937",
          size: "sm",
          flex: 5,
        },
      ],
    });
  }

  if (event.description) {
    bodyContents.push({
      type: "separator",
      margin: "md",
    });
    bodyContents.push({
      type: "text",
      text: event.description.slice(0, 300),
      margin: "md",
      size: "xs",
      color: "#4B5563",
      wrap: true,
    });
  }

  return {
    type: "flex",
    altText: `${headerLabel}: ${event.title} (${dateLabel} ${timeLabel})`,
    contents: {
      type: "bubble",
      size: "kilo",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: accentHex,
        paddingAll: "12px",
        contents: [
          {
            type: "text",
            text: headerLabel,
            color: "#FFFFFF",
            weight: "bold",
            size: "xs",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "16px",
        contents: bodyContents,
      },
    },
  };
}

export async function pushLineMessages(
  messages: Record<string, unknown>[],
  overrideTargetId?: string
): Promise<void> {
  const { channelAccessToken, targetId } = getLineCredentials();
  const to = overrideTargetId?.trim() || targetId;

  if (!channelAccessToken) {
    throw new LineConfigError(
      "Missing LINE_CHANNEL_ACCESS_TOKEN environment variable in .env.local."
    );
  }
  const targetError = validateLineTargetId(to);
  if (targetError) {
    throw new LineConfigError(targetError);
  }

  const res = await fetch(`${LINE_API_BASE}/push`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${channelAccessToken}`,
    },
    body: JSON.stringify({
      to,
      messages,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    if (errorText.includes("'to'")) {
      throw new LineConfigError(
        `LINE_TARGET_ID ไม่ถูกต้องหรือไม่ได้อยู่ภายใต้ Channel นี้ (${errorText}) — ตรวจสอบ Your user ID ใน Messaging API ของ Channel เดียวกัน และเพิ่ม LINE OA เป็นเพื่อนแล้ว`
      );
    }
    throw new Error(
      `LINE Messaging API error (${res.status}): ${errorText || res.statusText}`
    );
  }
}

export async function replyLineMessages(
  replyToken: string,
  messages: Record<string, unknown>[]
): Promise<void> {
  const { channelAccessToken } = getLineCredentials();
  if (!channelAccessToken) {
    throw new Error("Missing LINE_CHANNEL_ACCESS_TOKEN.");
  }

  const res = await fetch(`${LINE_API_BASE}/reply`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${channelAccessToken}`,
    },
    body: JSON.stringify({
      replyToken,
      messages,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    throw new Error(
      `LINE Reply API error (${res.status}): ${errorText || res.statusText}`
    );
  }
}

export async function sendEventLineNotification(
  event: CalendarEvent,
  kind: LineNotificationKind,
  reminderMinutesOverride?: number | null
): Promise<void> {
  const flexMessage = buildEventFlexMessage(
    event,
    kind,
    reminderMinutesOverride
  );
  await pushLineMessages([flexMessage]);
}
