"use client";

import React from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Search,
  Shield,
  User as UserIcon,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatHeaderTitle, APP_TIMEZONE } from "@/lib/calendar-utils";
import type { CalendarView, SessionUser } from "@/types/calendar";
import { cn } from "@/lib/utils";

interface CalendarHeaderProps {
  currentUser: SessionUser;
  anchorDate: Date;
  view: CalendarView;
  searchQuery: string;
  isLoading: boolean;
  isSaving: boolean;
  activeColorCount: number;
  onViewChange: (view: CalendarView) => void;
  onNavigate: (direction: "prev" | "next" | "today") => void;
  onSearchChange: (value: string) => void;
  onCreateClick: () => void;
  onOpenMobileSidebar: () => void;
  onToggleDesktopSidebar: () => void;
  onLogout: () => void;
}

export function CalendarHeader({
  currentUser,
  anchorDate,
  view,
  searchQuery,
  isLoading,
  isSaving,
  activeColorCount,
  onViewChange,
  onNavigate,
  onSearchChange,
  onCreateClick,
  onOpenMobileSidebar,
  onToggleDesktopSidebar,
  onLogout,
}: CalendarHeaderProps) {
  const headerTitle = formatHeaderTitle(anchorDate, view);

  return (
    <header className="sticky top-0 z-30 flex flex-col gap-2 border-b bg-background/95 px-3 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        {/* Left: Sidebar toggle, brand, today & prev/next */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden shrink-0"
            onClick={onOpenMobileSidebar}
            aria-label="Open sidebar"
          >
            <Menu className="size-5" />
            {activeColorCount > 0 && activeColorCount < 5 && (
              <span className="sr-only">Filters active</span>
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:inline-flex shrink-0"
            onClick={onToggleDesktopSidebar}
            aria-label="Toggle sidebar"
          >
            <Menu className="size-5" />
          </Button>

          <div className="hidden sm:flex items-center gap-2 shrink-0 pr-1">
            <div className="flex size-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <CalendarDays className="size-4.5" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-foreground">
              Calendar
            </span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate("today")}
            className="shrink-0 font-medium"
          >
            Today
          </Button>

          <div className="flex items-center shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-full"
              onClick={() => onNavigate("prev")}
              aria-label="Previous"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-full"
              onClick={() => onNavigate("next")}
              aria-label="Next"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <h1 className="truncate text-base font-semibold tracking-tight sm:text-xl">
            {headerTitle}
          </h1>

          {(isLoading || isSaving) && (
            <div className="hidden md:flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
              <Loader2 className="size-3.5 animate-spin text-blue-600" />
              <span>{isSaving ? "Saving..." : "Syncing..."}</span>
            </div>
          )}
        </div>

        {/* Right: Search (desktop), View Switcher, Create button */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative hidden md:block w-56 lg:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search events..."
              className="h-9 pl-8 pr-8 bg-muted/40 focus-visible:bg-background"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <Badge
            variant="secondary"
            className="hidden xl:inline-flex font-normal text-xs text-muted-foreground"
          >
            {APP_TIMEZONE}
          </Badge>

          {/* Desktop View Segmented Control */}
          <div className="hidden sm:inline-flex items-center rounded-lg border bg-muted/40 p-0.5">
            {(["month", "week", "day"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => onViewChange(v)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium capitalize transition-all cursor-pointer",
                  view === v
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {v}
              </button>
            ))}
          </div>

          {/* Mobile View Select */}
          <div className="sm:hidden">
            <Select
              value={view}
              onValueChange={(v) => onViewChange(v as CalendarView)}
            >
              <SelectTrigger size="sm" className="w-[88px] capitalize">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Month</SelectItem>
                <SelectItem value="week">Week</SelectItem>
                <SelectItem value="day">Day</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            size="sm"
            onClick={onCreateClick}
            className="bg-blue-600 text-white hover:bg-blue-700 shadow-xs"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">Create</span>
          </Button>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-full pl-2 pr-2.5"
              >
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full text-[11px] font-bold text-white",
                    currentUser.role === "admin"
                      ? "bg-violet-600"
                      : "bg-blue-600"
                  )}
                >
                  {currentUser.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden md:inline max-w-24 truncate text-xs font-medium">
                  {currentUser.name}
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3">
              <div className="flex items-start gap-2.5 border-b pb-3">
                <div
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white",
                    currentUser.role === "admin"
                      ? "bg-violet-600"
                      : "bg-blue-600"
                  )}
                >
                  <UserIcon className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {currentUser.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {currentUser.email}
                  </p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1.5 text-[10px] uppercase",
                      currentUser.role === "admin"
                        ? "bg-violet-100 text-violet-800 border-violet-200"
                        : "bg-blue-100 text-blue-800 border-blue-200"
                    )}
                  >
                    {currentUser.role}
                  </Badge>
                </div>
              </div>

              <div className="mt-2.5 flex flex-col gap-1">
                {currentUser.role === "admin" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    asChild
                    className="justify-start text-violet-700 hover:bg-violet-50 hover:text-violet-800"
                  >
                    <Link href="/admin">
                      <Shield className="size-4" />
                      <span>จัดการสมาชิก (Admin)</span>
                    </Link>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onLogout}
                  className="justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <LogOut className="size-4" />
                  <span>ออกจากระบบ</span>
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Mobile Search Bar */}
      <div className="relative md:hidden">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search title, location, description..."
          className="h-8 pl-8 pr-8 text-sm bg-muted/40"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label="Clear search"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </header>
  );
}
