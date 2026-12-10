import { connectDB } from "@/lib/db";
import Event from "@/models/Event";
import { serializeEvent } from "@/lib/event-validation";
import { getLineConfigStatus, sendEventLineNotification } from "@/lib/line";

export interface DispatchSummary {
  skipped: boolean;
  reason?: string;
  checked: number;
  due: number;
  sent: number;
  failures: { id: string; minute: number; error: string }[];
  timestamp: string;
}

export interface SchedulerStatus {
  active: boolean;
  intervalSeconds: number;
  lastRunAt: string | null;
  lastSentCount: number;
  lastError: string | null;
}

const SCHEDULER_INTERVAL_MS = 20_000; // Check every 20 seconds

declare global {
  // eslint-disable-next-line no-var
  var reminderSchedulerGlobal:
    | {
        started: boolean;
        running: boolean;
        timer: ReturnType<typeof setInterval> | null;
        lastRunAt: string | null;
        lastSentCount: number;
        lastError: string | null;
      }
    | undefined;
}

const schedulerState = globalThis.reminderSchedulerGlobal ?? {
  started: false,
  running: false,
  timer: null,
  lastRunAt: null,
  lastSentCount: 0,
  lastError: null,
};

if (!globalThis.reminderSchedulerGlobal) {
  globalThis.reminderSchedulerGlobal = schedulerState;
}

export function getSchedulerStatus(): SchedulerStatus {
  return {
    active: schedulerState.started,
    intervalSeconds: SCHEDULER_INTERVAL_MS / 1000,
    lastRunAt: schedulerState.lastRunAt,
    lastSentCount: schedulerState.lastSentCount,
    lastError: schedulerState.lastError,
  };
}

/**
 * Finds all active/upcoming events with un-sent reminder intervals whose
 * trigger time (startAt - m minutes) has arrived, claims each interval
 * atomically in MongoDB, and pushes LINE OA Flex Messages.
 */
export async function dispatchDueReminders(): Promise<DispatchSummary> {
  const now = new Date();
  const lineStatus = getLineConfigStatus();

  if (!lineStatus.configured) {
    return {
      skipped: true,
      reason:
        lineStatus.targetError ||
        "LINE OA is not configured in .env.local.",
      checked: 0,
      due: 0,
      sent: 0,
      failures: [],
      timestamp: now.toISOString(),
    };
  }

  await connectDB();

  // Candidates: active/upcoming events that either use the new `reminders` array
  // or the legacy `reminderMinutes` field.
  const candidates = await Event.find({
    endAt: { $gte: now },
    $or: [
      { "reminders.0": { $exists: true } },
      { reminderMinutes: { $ne: null, $gte: 0 }, notifiedAt: null },
    ],
  })
    .populate("ownerId", "name email")
    .sort({ startAt: 1 });

  let dueCount = 0;
  let sentCount = 0;
  const failures: { id: string; minute: number; error: string }[] = [];

  for (const candidate of candidates) {
    const configuredMinutes =
      Array.isArray(candidate.reminders) && candidate.reminders.length > 0
        ? [...new Set(candidate.reminders)].sort((a, b) => b - a)
        : typeof candidate.reminderMinutes === "number"
        ? [candidate.reminderMinutes]
        : [];

    const alreadySent = new Set<number>(candidate.sentReminders ?? []);

    // If legacy notifiedAt is set and sentReminders was empty, respect it
    if (
      candidate.notifiedAt &&
      alreadySent.size === 0 &&
      typeof candidate.reminderMinutes === "number"
    ) {
      alreadySent.add(candidate.reminderMinutes);
    }

    const dueMinutes = configuredMinutes.filter((m) => {
      if (alreadySent.has(m)) return false;
      const triggerAtMs = candidate.startAt.getTime() - m * 60 * 1000;
      return triggerAtMs <= now.getTime();
    });

    for (const minute of dueMinutes) {
      dueCount += 1;

      // Atomically claim (eventId, minute) so concurrent runners never double-send
      const claimed = await Event.findOneAndUpdate(
        { _id: candidate._id, sentReminders: { $ne: minute } },
        {
          $addToSet: { sentReminders: minute },
          $set: { notifiedAt: now },
        },
        { new: true }
      ).populate("ownerId", "name email");

      if (!claimed) continue;

      try {
        await sendEventLineNotification(
          serializeEvent(claimed),
          "reminder",
          minute
        );
        sentCount += 1;
      } catch (err) {
        // Roll back this specific minute so the next tick can retry
        await Event.updateOne(
          { _id: claimed._id },
          { $pull: { sentReminders: minute } }
        );
        failures.push({
          id: String(claimed._id),
          minute,
          error:
            err instanceof Error ? err.message : "Failed to push LINE message",
        });
      }
    }
  }

  schedulerState.lastRunAt = now.toISOString();
  schedulerState.lastSentCount = sentCount;
  schedulerState.lastError =
    failures.length > 0 ? failures[0].error : null;

  return {
    skipped: false,
    checked: candidates.length,
    due: dueCount,
    sent: sentCount,
    failures,
    timestamp: now.toISOString(),
  };
}

/**
 * Starts the singleton in-process background reminder scheduler.
 * Safe across Next.js hot reloads.
 */
export function startReminderScheduler(): void {
  if (schedulerState.started) return;
  schedulerState.started = true;

  const tick = async () => {
    if (schedulerState.running) return;
    schedulerState.running = true;
    try {
      const summary = await dispatchDueReminders();
      if (summary.sent > 0) {
        console.log(
          `[AutoReminder] Sent ${summary.sent} LINE OA notification(s) at ${summary.timestamp}`
        );
      }
    } catch (error) {
      schedulerState.lastError =
        error instanceof Error ? error.message : "Scheduler error";
      console.error("[AutoReminder] Scheduler tick error:", error);
    } finally {
      schedulerState.running = false;
    }
  };

  // Run shortly after server boot, then every 20 seconds
  setTimeout(() => {
    void tick();
  }, 5_000);

  schedulerState.timer = setInterval(() => {
    void tick();
  }, SCHEDULER_INTERVAL_MS);

  // Allow Node process to exit cleanly on shutdown signals
  if (schedulerState.timer && typeof schedulerState.timer.unref === "function") {
    schedulerState.timer.unref();
  }
}
