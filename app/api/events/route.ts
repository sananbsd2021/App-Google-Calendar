import { NextRequest, NextResponse } from "next/server";
import mongoose, { type FilterQuery } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import Event, { type IEvent } from "@/models/Event";
import {
  escapeRegex,
  isValidEventColor,
  parseValidDate,
  serializeEvent,
  validateCreateEventBody,
} from "@/lib/event-validation";
import { getLineConfigStatus, sendEventLineNotification } from "@/lib/line";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();

    const { searchParams } = new URL(req.url);
    const startParam = searchParams.get("start");
    const endParam = searchParams.get("end");
    const queryParam = searchParams.get("q")?.trim() ?? "";
    const colorParam = searchParams.get("color")?.trim() ?? "";

    const filter: FilterQuery<IEvent> = {};
    const conditions: FilterQuery<IEvent>[] = [];

    if (startParam) {
      const startDate = parseValidDate(startParam);
      if (!startDate) {
        return NextResponse.json(
          { error: "Invalid 'start' date query parameter." },
          { status: 400 }
        );
      }
      conditions.push({ endAt: { $gte: startDate } });
    }

    if (endParam) {
      const endDate = parseValidDate(endParam);
      if (!endDate) {
        return NextResponse.json(
          { error: "Invalid 'end' date query parameter." },
          { status: 400 }
        );
      }
      conditions.push({ startAt: { $lte: endDate } });
    }

    if (queryParam) {
      const safeRegex = new RegExp(escapeRegex(queryParam), "i");
      conditions.push({
        $or: [
          { title: safeRegex },
          { description: safeRegex },
          { location: safeRegex },
        ],
      });
    }

    if (colorParam) {
      const requestedColors = colorParam
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const invalidColor = requestedColors.find((c) => !isValidEventColor(c));
      if (invalidColor) {
        return NextResponse.json(
          { error: `Invalid color filter '${invalidColor}'.` },
          { status: 400 }
        );
      }

      if (requestedColors.length > 0) {
        conditions.push({ color: { $in: requestedColors } });
      }
    }

    if (auth.user.role !== "admin") {
      conditions.push({
        $or: [
          { ownerId: new mongoose.Types.ObjectId(auth.user.id) },
          { ownerId: null },
        ],
      });
    }

    if (conditions.length > 0) {
      filter.$and = conditions;
    }

    const events = await Event.find(filter)
      .populate("ownerId", "name email")
      .sort({ startAt: 1, createdAt: 1 });

    return NextResponse.json(
      { events: events.map(serializeEvent) },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/events error:", error);
    return NextResponse.json(
      { error: "Failed to load events from database." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const validation = validateCreateEventBody(body);
    if (!validation.valid || !validation.data) {
      return NextResponse.json(
        { error: validation.error ?? "Validation failed." },
        { status: 400 }
      );
    }

    const created = await Event.create({
      ...validation.data,
      ownerId: new mongoose.Types.ObjectId(auth.user.id),
    });
    const serialized = serializeEvent(created);
    serialized.ownerName = auth.user.name;

    let lineNotification: { sent: boolean; error?: string } | undefined;
    if (body.notifyNow === true) {
      if (!getLineConfigStatus().configured) {
        lineNotification = {
          sent: false,
          error: "LINE OA credentials are not configured in .env.local.",
        };
      } else {
        try {
          await sendEventLineNotification(serialized, "created");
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
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/events error:", error);
    return NextResponse.json(
      { error: "Failed to create event." },
      { status: 500 }
    );
  }
}
