"use client";

import React, { useState } from "react";
import {
  BellRing,
  Check,
  Globe,
  Loader2,
  Plus,
  RotateCcw,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import {
  ALL_EVENT_COLORS,
  EVENT_COLOR_CONFIG,
  type EventColor,
} from "@/types/calendar";
import { APP_TIMEZONE } from "@/lib/calendar-utils";
import { cn } from "@/lib/utils";

interface CalendarSidebarProps {
  anchorDate: Date;
  selectedColors: EventColor[];
  lineConfigured: boolean | null;
  schedulerActive: boolean | null;
  isAdmin: boolean;
  onSelectDate: (date: Date) => void;
  onToggleColor: (color: EventColor) => void;
  onResetColors: () => void;
  onCreateClick: () => void;
}

export function CalendarSidebar({
  anchorDate,
  selectedColors,
  lineConfigured,
  schedulerActive,
  isAdmin,
  onSelectDate,
  onToggleColor,
  onResetColors,
  onCreateClick,
}: CalendarSidebarProps) {
  const isAllSelected = selectedColors.length === ALL_EVENT_COLORS.length;
  const [testingLine, setTestingLine] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleTestLine = async () => {
    setTestingLine(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/line/test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to send test message");
      }
      setTestResult({ ok: true, message: "ส่งข้อความทดสอบแล้ว!" });
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : "ส่งข้อความทดสอบไม่สำเร็จ",
      });
    } finally {
      setTestingLine(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <Button
        onClick={onCreateClick}
        className="w-fit rounded-full bg-background text-foreground border shadow-sm hover:shadow-md hover:bg-accent px-5 py-5 gap-2.5 font-medium"
        variant="outline"
      >
        <Plus className="size-5 text-blue-600" />
        <span>Create event</span>
      </Button>

      <div className="rounded-xl border bg-card p-1 shadow-xs">
        <Calendar
          mode="single"
          selected={anchorDate}
          month={anchorDate}
          onMonthChange={onSelectDate}
          onSelect={(date) => {
            if (date) onSelectDate(date);
          }}
        />
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Categories
          </h2>
          {!isAllSelected && (
            <button
              type="button"
              onClick={onResetColors}
              className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline cursor-pointer"
            >
              <RotateCcw className="size-3" />
              All
            </button>
          )}
        </div>

        <div className="flex flex-col gap-1">
          {ALL_EVENT_COLORS.map((colorKey) => {
            const cfg = EVENT_COLOR_CONFIG[colorKey];
            const active = selectedColors.includes(colorKey);

            return (
              <button
                key={colorKey}
                type="button"
                onClick={() => onToggleColor(colorKey)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors cursor-pointer",
                  active
                    ? "bg-accent/70 text-foreground font-medium"
                    : "text-muted-foreground hover:bg-muted/50"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded-sm border transition-colors",
                      active
                        ? `${cfg.dot} border-transparent text-white`
                        : "border-muted-foreground/40 bg-transparent"
                    )}
                  >
                    {active && <Check className="size-3 stroke-[3]" />}
                  </span>
                  <span>{cfg.label}</span>
                </span>
                <span className={cn("size-2.5 rounded-full", cfg.dot)} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-2.5">
        <div className="rounded-lg border bg-muted/30 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <BellRing className="size-3.5 text-emerald-600" />
              <span>LINE OA</span>
            </div>
            {lineConfigured !== null && (
              <Badge
                variant="outline"
                className={
                  lineConfigured
                    ? "bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]"
                    : "bg-amber-100 text-amber-800 border-amber-200 text-[10px]"
                }
              >
                {lineConfigured ? "Connected" : "Not configured"}
              </Badge>
            )}
          </div>
          {schedulerActive !== null && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span
                className={cn(
                  "size-2 rounded-full",
                  schedulerActive ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                )}
              />
              <span>
                {schedulerActive
                  ? "Auto-Notify ทำงานอัตโนมัติ (ทุก 20 วิ)"
                  : "Auto-Notify รอการเริ่มต้น"}
              </span>
            </div>
          )}
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleTestLine}
              disabled={testingLine}
              className="mt-2.5 h-7 w-full text-xs"
            >
              {testingLine ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Send className="size-3" />
              )}
              <span>ทดสอบส่ง LINE OA</span>
            </Button>
          )}
          {testResult && (
            <p
              className={cn(
                "mt-1.5 text-[11px] leading-snug break-words",
                testResult.ok ? "text-emerald-700" : "text-destructive"
              )}
            >
              {testResult.message}
            </p>
          )}
        </div>

        <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <Globe className="size-3.5 text-blue-600" />
            <span>Timezone</span>
          </div>
          <p className="mt-1">{APP_TIMEZONE} (UTC+07:00)</p>
        </div>
      </div>
    </div>
  );
}
