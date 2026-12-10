import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAdmin, serializeUser } from "@/lib/auth";
import User from "@/models/User";
import Event from "@/models/Event";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    await connectDB();

    const [users, eventCounts] = await Promise.all([
      User.find().sort({ createdAt: -1 }),
      Event.aggregate<{ _id: unknown; count: number }>([
        { $match: { ownerId: { $ne: null } } },
        { $group: { _id: "$ownerId", count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map<string, number>();
    for (const row of eventCounts) {
      if (row._id) {
        countMap.set(String(row._id), row.count);
      }
    }

    const payload = users.map((u) => ({
      ...serializeUser(u),
      eventCount: countMap.get(String(u._id)) ?? 0,
    }));

    return NextResponse.json({ users: payload }, { status: 200 });
  } catch (error) {
    console.error("GET /api/admin/users error:", error);
    return NextResponse.json(
      { error: "Failed to load users." },
      { status: 500 }
    );
  }
}
