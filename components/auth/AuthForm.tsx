"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface AuthFormProps {
  mode: "login" | "register";
  isFirstUser?: boolean;
}

export function AuthForm({ mode, isFirstUser = false }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === "register";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = isRegister ? "/api/auth/register" : "/api/auth/login";
      const payload = isRegister
        ? { name, email, password }
        : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการยืนยันตัวตน"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border bg-background p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <CalendarDays className="size-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isRegister ? "สมัครสมาชิก" : "เข้าสู่ระบบปฏิทิน"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isRegister
              ? "สร้างบัญชีเพื่อจัดการตารางเวลาและการแจ้งเตือน LINE OA"
              : "ลงชื่อเข้าใช้เพื่อจัดการกิจกรรมของคุณ"}
          </p>

          {isRegister && isFirstUser && (
            <Badge className="mt-3 bg-violet-100 text-violet-800 border-violet-200 hover:bg-violet-100">
              <ShieldCheck className="size-3.5" />
              ผู้ใช้คนแรกของระบบจะได้รับสิทธิ์ Admin อัตโนมัติ
            </Badge>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {isRegister && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-name">ชื่อ-นามสกุล</Label>
              <Input
                id="auth-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="เช่น สมชาย ใจดี"
                required
                minLength={2}
                autoFocus
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="auth-email">อีเมล</Label>
            <Input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
              autoFocus={!isRegister}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="auth-password">รหัสผ่าน</Label>
            <Input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                isRegister ? "อย่างน้อย 6 ตัวอักษร" : "กรอกรหัสผ่าน"
              }
              required
              minLength={isRegister ? 6 : 1}
            />
          </div>

          {error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting}
            className="mt-1 w-full bg-blue-600 text-white hover:bg-blue-700"
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            <span>{isRegister ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</span>
          </Button>
        </form>

        <div className="mt-6 border-t pt-4 text-center text-sm text-muted-foreground">
          {isRegister ? (
            <>
              มีบัญชีอยู่แล้ว?{" "}
              <Link
                href="/login"
                className="font-medium text-blue-600 hover:underline"
              >
                เข้าสู่ระบบ
              </Link>
            </>
          ) : (
            <>
              ยังไม่มีบัญชี?{" "}
              <Link
                href="/register"
                className="font-medium text-blue-600 hover:underline"
              >
                สมัครสมาชิกใหม่
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
