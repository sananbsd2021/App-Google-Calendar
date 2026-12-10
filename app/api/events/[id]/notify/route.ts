import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import Event from "@/models/Event";
import { serializeEvent } from "@/lib/event-validation";
import {
  getLineConfigStatus,
  LineConfigError,
  sendEventLineNotification,
} from "@/lib/line";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_req: NextRequest, context: RouteContext) {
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

    const status = getLineConfigStatus();
    if (!status.configured) {
      return NextResponse.json(
        {
          error:
            status.targetError ||
            "LINE OA is not configured. Please set LINE_CHANNEL_ACCESS_TOKEN and LINE_TARGET_ID in .env.local.",
        },
        { status: 400 }
      );
    }

    await connectDB();
    const doc = await Event.findById(id);
    if (!doc) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    if (
      auth.user.role !== "admin" &&
      doc.ownerId &&
      String(doc.ownerId) !== auth.user.id
    ) {
      return NextResponse.json(
        { error: "Forbidden. You cannot notify for another user's event." },
        { status: 403 }
      );
    }

    await sendEventLineNotification(serializeEvent(doc), "manual");

    return NextResponse.json(
      { ok: true, message: "Sent event notification to LINE OA." },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/events/[id]/notify error:", error);
    const statusCode = error instanceof LineConfigError ? 400 : 500;
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to send LINE OA notification.",
      },
      { status: statusCode }
    );
  }
}
