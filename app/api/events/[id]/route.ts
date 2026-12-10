import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAuth, type AuthUser } from "@/lib/auth";
import Event, { type IEvent } from "@/models/Event";
import {
  isValidEventColor,
  parseReminderMinutes,
  parseRemindersArray,
  parseValidDate,
  serializeEvent,
} from "@/lib/event-validation";
import { getLineConfigStatus, sendEventLineNotification } from "@/lib/line";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function canAccessEvent(doc: IEvent, user: AuthUser): boolean {
  if (user.role === "admin") return true;
  if (!doc.ownerId) return true;
  const ownerRef =
    typeof doc.ownerId === "object" && "_id" in doc.ownerId
      ? String((doc.ownerId as { _id: unknown })._id)
      : String(doc.ownerId);
  return ownerRef === user.id;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid event ID format." },
        { status: 400 }
      );
    }

    await connectDB();
    const event = await Event.findById(id).populate("ownerId", "name email");

    if (!event) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    if (!canAccessEvent(event, auth.user)) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this event." },
        { status: 403 }
      );
    }

    return NextResponse.json({ event: serializeEvent(event) }, { status: 200 });
  } catch (error) {
    console.error("GET /api/events/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch event." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid event ID format." },
        { status: 400 }
      );
    }

    await connectDB();
    const existing = await Event.findById(id);

    if (!existing) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    if (!canAccessEvent(existing, auth.user)) {
      return NextResponse.json(
        { error: "Forbidden. You cannot modify another user's event." },
        { status: 403 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    if ("title" in body) {
      const nextTitle =
        typeof body.title === "string" ? body.title.trim() : "";
      if (!nextTitle) {
        return NextResponse.json(
          { error: "Title cannot be empty." },
          { status: 400 }
        );
      }
      if (nextTitle.length > 200) {
        return NextResponse.json(
          { error: "Title cannot exceed 200 characters." },
          { status: 400 }
        );
      }
      existing.title = nextTitle;
    }

    if ("description" in body) {
      if (typeof body.description !== "string") {
        return NextResponse.json(
          { error: "Description must be a string." },
          { status: 400 }
        );
      }
      existing.description = body.description.trim();
    }

    if ("location" in body) {
      if (typeof body.location !== "string") {
        return NextResponse.json(
          { error: "Location must be a string." },
          { status: 400 }
        );
      }
      existing.location = body.location.trim();
    }

    if ("allDay" in body) {
      if (typeof body.allDay !== "boolean") {
        return NextResponse.json(
          { error: "allDay must be a boolean." },
          { status: 400 }
        );
      }
      existing.allDay = body.allDay;
    }

    if ("color" in body) {
      if (!isValidEventColor(body.color)) {
        return NextResponse.json(
          { error: "Invalid color value." },
          { status: 400 }
        );
      }
      existing.color = body.color;
    }

    let shouldResetNotifiedAt = false;

    if ("startAt" in body) {
      const nextStart = parseValidDate(body.startAt);
      if (!nextStart) {
        return NextResponse.json(
          { error: "Invalid startAt date." },
          { status: 400 }
        );
      }
      if (nextStart.getTime() !== existing.startAt.getTime()) {
        shouldResetNotifiedAt = true;
      }
      existing.startAt = nextStart;
    }

    if ("endAt" in body) {
      const nextEnd = parseValidDate(body.endAt);
      if (!nextEnd) {
        return NextResponse.json(
          { error: "Invalid endAt date." },
          { status: 400 }
        );
      }
      existing.endAt = nextEnd;
    }

    if ("reminderMinutes" in body) {
      const parsedReminder = parseReminderMinutes(body.reminderMinutes);
      if (!parsedReminder.valid) {
        return NextResponse.json(
          {
            error:
              "reminderMinutes must be null or an integer between 0 and 43200.",
          },
          { status: 400 }
        );
      }
      if (parsedReminder.value !== existing.reminderMinutes) {
        shouldResetNotifiedAt = true;
      }
      existing.reminderMinutes = parsedReminder.value;
      if (!("reminders" in body)) {
        existing.reminders =
          parsedReminder.value !== null ? [parsedReminder.value] : [];
      }
    }

    if ("reminders" in body) {
      const parsedReminders = parseRemindersArray(body.reminders);
      if (!parsedReminders.valid) {
        return NextResponse.json(
          {
            error:
              "reminders must be an array of integers between 0 and 43200.",
          },
          { status: 400 }
        );
      }
      existing.reminders = parsedReminders.values;
      existing.reminderMinutes = parsedReminders.values[0] ?? null;
      // Keep sent status only for intervals still configured (unless startAt changed)
      existing.sentReminders = (existing.sentReminders ?? []).filter((m) =>
        parsedReminders.values.includes(m)
      );
    }

    if (shouldResetNotifiedAt) {
      existing.notifiedAt = null;
      existing.sentReminders = [];
    }

    if (
      !existing.allDay &&
      existing.endAt.getTime() < existing.startAt.getTime()
    ) {
      return NextResponse.json(
        { error: "endAt must not be earlier than startAt." },
        { status: 400 }
      );
    }

    if (
      existing.allDay &&
      existing.endAt.getTime() < existing.startAt.getTime()
    ) {
      return NextResponse.json(
        { error: "endAt must not be earlier than startAt." },
        { status: 400 }
      );
    }

    await existing.save();
    await existing.populate("ownerId", "name email");
    const serialized = serializeEvent(existing);

    let lineNotification: { sent: boolean; error?: string } | undefined;
    if (body.notifyNow === true) {
      if (!getLineConfigStatus().configured) {
        lineNotification = {
          sent: false,
          error: "LINE OA credentials are not configured in .env.local.",
        };
      } else {
        try {
          await sendEventLineNotification(serialized, "updated");
          lineNotification = { sent: true };
        } catch (lineErr) {
          lineNotification = {
            sent: false,
            error:
              lineErr instanceof Error
                ? lineErr.message
                : "Failed to send LINE OA notification.",
          };
        }
      }
    }

    return NextResponse.json(
      { event: serialized, lineNotification },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/events/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update event." },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid event ID format." },
        { status: 400 }
      );
    }

    await connectDB();
    const existing = await Event.findById(id);

    if (!existing) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    if (!canAccessEvent(existing, auth.user)) {
      return NextResponse.json(
        { error: "Forbidden. You cannot delete another user's event." },
        { status: 403 }
      );
    }

    await existing.deleteOne();

    return NextResponse.json(
      { message: "Event deleted.", id },
      { status: 200 }
    );
  } catch (error) {
    console.error("DELETE /api/events/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete event." },
      { status: 500 }
    );
  }
}
