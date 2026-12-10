"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowLeft,
  CalendarDays,
  Loader2,
  LogOut,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SessionUser, UserRole } from "@/types/calendar";

interface AdminUserRow extends SessionUser {
  eventCount: number;
}

interface AdminDashboardProps {
  currentUser: SessionUser;
}

export function AdminDashboard({ currentUser }: AdminDashboardProps) {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to load users");
      }
      setUsers(data.users ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถโหลดรายชื่อสมาชิกได้"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, search]);

  const stats = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.role === "admin").length;
    const active = users.filter((u) => u.isActive).length;
    const totalEvents = users.reduce((acc, u) => acc + u.eventCount, 0);
    return { total, admins, active, totalEvents };
  }, [users]);

  const updateUser = async (
    id: string,
    patch: { role?: UserRole; isActive?: boolean }
  ) => {
    setSavingUserId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update user");
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === id ? { ...u, ...data.user } : u))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถอัปเดตข้อมูลสมาชิกได้"
      );
    } finally {
      setSavingUserId(null);
    }
  };

  const deleteUser = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setSavingUserId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete user");
      }
      setUsers((prev) => prev.filter((u) => u.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถลบสมาชิกได้"
      );
    } finally {
      setSavingUserId(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-dvh bg-muted/20">
      <header className="sticky top-0 z-20 border-b bg-background px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link href="/">
                <ArrowLeft className="size-4" />
                <span>กลับไปปฏิทิน</span>
              </Link>
            </Button>
            <div className="flex items-center gap-2">
              <Shield className="size-5 text-violet-600" />
              <h1 className="text-lg font-semibold">จัดการสมาชิก (Admin)</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge className="hidden sm:inline-flex bg-violet-100 text-violet-800 border-violet-200 hover:bg-violet-100">
              {currentUser.name} ({currentUser.role})
            </Badge>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="size-4" />
              <span className="hidden sm:inline">ออกจากระบบ</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
        {/* Stats cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border bg-background p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>สมาชิกทั้งหมด</span>
              <Users className="size-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.total}</p>
          </div>
          <div className="rounded-xl border bg-background p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>ผู้ดูแลระบบ (Admin)</span>
              <Shield className="size-4 text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.admins}</p>
          </div>
          <div className="rounded-xl border bg-background p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>บัญชีที่ใช้งานได้</span>
              <UserCheck className="size-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.active}</p>
          </div>
          <div className="rounded-xl border bg-background p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>กิจกรรมทั้งหมด</span>
              <CalendarDays className="size-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.totalEvents}</p>
          </div>
        </div>

        {/* Filter & Error */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ, อีเมล, สิทธิ์..."
              className="pl-8 bg-background"
            />
          </div>
          <Button variant="outline" size="sm" onClick={fetchUsers}>
            รีเฟรชข้อมูล
          </Button>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* Users Table */}
        <div className="overflow-hidden rounded-xl border bg-background shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-blue-600" />
              <span>กำลังโหลดรายชื่อสมาชิก...</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              ไม่พบสมาชิกที่ตรงกับเงื่อนไข
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">สมาชิก</th>
                    <th className="px-4 py-3 font-medium">สิทธิ์ (Role)</th>
                    <th className="px-4 py-3 font-medium">สถานะ</th>
                    <th className="px-4 py-3 font-medium text-right">
                      กิจกรรม
                    </th>
                    <th className="px-4 py-3 font-medium">วันที่สมัคร</th>
                    <th className="px-4 py-3 font-medium text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const isSaving = savingUserId === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {u.name}{" "}
                            {isSelf && (
                              <Badge variant="secondary" className="ml-1 text-[10px]">
                                คุณ
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {u.email}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Select
                            value={u.role}
                            disabled={isSelf || isSaving}
                            onValueChange={(val) =>
                              updateUser(u.id, { role: val as UserRole })
                            }
                          >
                            <SelectTrigger size="sm" className="w-28">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="user">user</SelectItem>
                              <SelectItem value="admin">admin</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={u.isActive}
                              disabled={isSelf || isSaving}
                              onCheckedChange={(checked) =>
                                updateUser(u.id, { isActive: checked })
                              }
                            />
                            <span className="text-xs text-muted-foreground">
                              {u.isActive ? "ใช้งาน" : "ระงับ"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {u.eventCount}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {u.createdAt
                            ? format(new Date(u.createdAt), "d MMM yyyy")
                            : "-"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {!isSelf && (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant={
                                  confirmDeleteId === u.id
                                    ? "destructive"
                                    : "ghost"
                                }
                                size="sm"
                                disabled={isSaving}
                                onClick={() => deleteUser(u.id)}
                              >
                                <Trash2 className="size-3.5" />
                                {confirmDeleteId === u.id && (
                                  <span>ยืนยันลบ</span>
                                )}
                              </Button>
                              {confirmDeleteId === u.id && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  ยกเลิก
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
