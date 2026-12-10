import { NextResponse } from "next/server";
import { format } from "date-fns";
import { requireAdmin } from "@/lib/auth";
import { APP_TIMEZONE, getNowZoned } from "@/lib/calendar-utils";
import {
  getLineConfigStatus,
  LineConfigError,
  pushLineMessages,
} from "@/lib/line";

export async function POST() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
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

    const nowStr = format(getNowZoned(), "d MMM yyyy HH:mm:ss");
    await pushLineMessages([
      {
        type: "text",
        text: `✅ ทดสอบการเชื่อมต่อ LINE OA จากระบบปฏิทินสำเร็จ!\nเวลาปัจจุบัน: ${nowStr} (${APP_TIMEZONE})`,
      },
    ]);

    return NextResponse.json(
      { ok: true, message: "Test message sent to LINE OA." },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/line/test error:", error);
    const statusCode = error instanceof LineConfigError ? 400 : 500;
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to send LINE OA test message.",
      },
      { status: statusCode }
    );
  }
}
