import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAdmin, serializeUser } from "@/lib/auth";
import User, { USER_ROLES, type UserRole } from "@/models/User";
import Event from "@/models/Event";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(req: NextRequest, context: RouteContext) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid user ID format." },
        { status: 400 }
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

    await connectDB();
    const targetUser = await User.findById(id);
    if (!targetUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const isSelf = String(targetUser._id) === auth.user.id;

    if ("role" in body) {
      if (
        typeof body.role !== "string" ||
        !(USER_ROLES as readonly string[]).includes(body.role)
      ) {
        return NextResponse.json(
          { error: "Role must be 'user' or 'admin'." },
          { status: 400 }
        );
      }
      if (isSelf && body.role !== "admin") {
        return NextResponse.json(
          { error: "ไม่สามารถลดสิทธิ์ Admin ของบัญชีตัวเองได้" },
          { status: 400 }
        );
      }
      targetUser.role = body.role as UserRole;
    }

    if ("isActive" in body) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json(
          { error: "isActive must be a boolean." },
          { status: 400 }
        );
      }
      if (isSelf && body.isActive === false) {
        return NextResponse.json(
          { error: "ไม่สามารถระงับการใช้งานบัญชีตัวเองได้" },
          { status: 400 }
        );
      }
      targetUser.isActive = body.isActive;
    }

    await targetUser.save();

    return NextResponse.json(
      { user: serializeUser(targetUser) },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/admin/users/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update user." },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid user ID format." },
        { status: 400 }
      );
    }

    if (id === auth.user.id) {
      return NextResponse.json(
        { error: "ไม่สามารถลบบัญชีตัวเองได้" },
        { status: 400 }
      );
    }

    await connectDB();
    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    await Event.deleteMany({ ownerId: deleted._id });

    return NextResponse.json({ ok: true, id }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/admin/users/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete user." },
      { status: 500 }
    );
  }
}
