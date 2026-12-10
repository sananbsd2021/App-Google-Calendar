import { NextRequest, NextResponse } from "next/server";
import { replyLineMessages, verifyLineSignature } from "@/lib/line";

interface LineWebhookSource {
  type: "user" | "group" | "room";
  userId?: string;
  groupId?: string;
  roomId?: string;
}

interface LineWebhookEvent {
  type: string;
  replyToken?: string;
  source?: LineWebhookSource;
  message?: {
    type: string;
    text?: string;
  };
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-line-signature");

    if (process.env.LINE_CHANNEL_SECRET) {
      const valid = verifyLineSignature(rawBody, signature);
      if (!valid) {
        return NextResponse.json(
          { error: "Invalid LINE webhook signature." },
          { status: 401 }
        );
      }
    }

    const payload = JSON.parse(rawBody || "{}") as {
      events?: LineWebhookEvent[];
    };
    const events = Array.isArray(payload.events) ? payload.events : [];

    for (const ev of events) {
      if (
        ev.type === "message" &&
        ev.message?.type === "text" &&
        ev.replyToken
      ) {
        const text = (ev.message.text ?? "").trim().toLowerCase();
        if (text === "id" || text === "myid" || text === "/id") {
          const src = ev.source;
          const targetId =
            src?.groupId || src?.roomId || src?.userId || "unknown";
          const targetType = src?.type || "user";

          await replyLineMessages(ev.replyToken, [
            {
              type: "text",
              text: `LINE Target (${targetType}) ID:\n${targetId}\n\nนำค่านี้ไปใส่ใน LINE_TARGET_ID ของไฟล์ .env.local เพื่อรับแจ้งเตือนจากปฏิทินได้เลยครับ`,
            },
          ]);
        }
      }
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("POST /api/line/webhook error:", error);
    return NextResponse.json(
      { error: "Failed to process LINE webhook." },
      { status: 500 }
    );
  }
}
