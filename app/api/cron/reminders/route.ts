import { NextRequest, NextResponse } from "next/server";
import { dispatchDueReminders } from "@/lib/reminder-dispatcher";

function isAuthorizedCronRequest(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) return true;

  const authHeader = req.headers.get("authorization");
  if (authHeader === `Bearer ${cronSecret}`) return true;

  const urlSecret = new URL(req.url).searchParams.get("secret");
  return urlSecret === cronSecret;
}

async function handleCronDispatch(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const summary = await dispatchDueReminders();
    if (summary.skipped) {
      return NextResponse.json(
        { error: summary.reason || "LINE OA is not configured." },
        { status: 400 }
      );
    }

    return NextResponse.json(summary, {
      status:
        summary.failures.length > 0 && summary.sent === 0 ? 500 : 200,
    });
  } catch (error) {
    console.error("Cron reminder dispatch error:", error);
    return NextResponse.json(
      { error: "Failed to dispatch reminders." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCronDispatch(req);
}

export async function POST(req: NextRequest) {
  return handleCronDispatch(req);
}
