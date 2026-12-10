import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getLineConfigStatus } from "@/lib/line";
import { getSchedulerStatus } from "@/lib/reminder-dispatcher";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  return NextResponse.json(
    {
      ...getLineConfigStatus(),
      scheduler: getSchedulerStatus(),
    },
    { status: 200 }
  );
}
