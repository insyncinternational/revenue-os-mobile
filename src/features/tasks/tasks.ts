import { daysBetween } from "@/lib/when";
import type { CrmTask, TaskInput } from "@/types/contact";

/** The sections of the Tasks list, in the order they show. */
export const BUCKETS = ["overdue", "today", "tomorrow", "week", "later", "none"] as const;
export type Bucket = (typeof BUCKETS)[number];

/** Pure: which section an open task belongs to. Overdue = its time has passed (same rule as the web). */
export function bucketOf(task: Pick<CrmTask, "due_at">, now: Date): Bucket {
  const at = task.due_at ? new Date(task.due_at) : null;
  if (!at || Number.isNaN(at.getTime())) return "none";
  if (at.getTime() < now.getTime()) return "overdue";
  const days = daysBetween(now, at);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 7) return "week";
  return "later";
}

export type TaskItem = { type: "header"; key: string; bucket: Bucket | "done"; count: number } | { type: "row"; key: string; task: CrmTask; bucket: Bucket | "done" };

/** Pure: open tasks → sections in a fixed order (each sorted by due time), empty sections left out. */
export function groupTasks(tasks: CrmTask[], now: Date): TaskItem[] {
  const by = new Map<Bucket, CrmTask[]>();
  for (const t of tasks) {
    const b = bucketOf(t, now);
    by.set(b, [...(by.get(b) ?? []), t]);
  }
  const due = (t: CrmTask) => (t.due_at ? Date.parse(t.due_at) : Number.POSITIVE_INFINITY);
  return BUCKETS.flatMap((bucket) => {
    const list = (by.get(bucket) ?? []).sort((a, b) => due(a) - due(b) || b.id - a.id);
    if (!list.length) return [];
    return [{ type: "header" as const, key: `h-${bucket}`, bucket, count: list.length }, ...list.map((task) => ({ type: "row" as const, key: `t-${task.id}`, task, bucket }))];
  });
}

/** Pure: finished tasks, most recently finished first, under one header. */
export function groupDone(tasks: CrmTask[]): TaskItem[] {
  if (!tasks.length) return [];
  const when = (t: CrmTask) => Date.parse(t.completed_at ?? t.due_at ?? "") || 0;
  const list = [...tasks].sort((a, b) => when(b) - when(a) || b.id - a.id);
  return [{ type: "header", key: "h-done", bucket: "done", count: list.length }, ...list.map((task) => ({ type: "row" as const, key: `t-${task.id}`, task, bucket: "done" as const }))];
}

/** "Sara Ahmed" / "Northwind Events" — who a task is about. */
export function taskContact(task: Pick<CrmTask, "lead">): string | null {
  const l = task.lead;
  if (!l) return null;
  return [l.first_name, l.last_name].filter(Boolean).join(" ") || l.company || null;
}

/**
 * Pure: form → request body. Only the fields the app edits are ever sent. The API drops a null due date (it
 * can't clear one), and on create a description must be left out rather than null.
 */
export function taskBody(input: TaskInput, mode: "create" | "edit"): { ok: true; body: Record<string, unknown> } | { ok: false } {
  const title = input.title.trim();
  if (!title) return { ok: false };
  const description = input.description.trim();
  const body: Record<string, unknown> = {
    title: title.slice(0, 512),
    task_type: input.task_type,
    priority: input.priority,
    lead_id: input.lead_id,
    deal_id: input.deal_id,
  };
  if (input.due_at) body.due_at = input.due_at;
  if (description) body.description = description.slice(0, 5000);
  else if (mode === "edit") body.description = null;
  if (input.reminder_at) body.reminder_at = input.reminder_at;
  else if (input.reminder_at === null && mode === "edit") body.reminder_at = null;
  return { ok: true, body };
}

/** The deal's "Remind me" choices (as on the web): that many days from today, at 9:00 local time. */
export const FOLLOW_UP_DAYS = [1, 3, 7] as const;

/** Pure: `days` from today at 9:00 local time. */
export function followUpAt(days: number, now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 9, 0, 0, 0);
}

/** Pure: the follow-up task's title, as the web names it. */
export function followUpTitle(dealName: string | null | undefined): string {
  const name = (dealName ?? "").trim();
  return name ? `Follow up: ${name}`.slice(0, 255) : "Follow up on deal";
}

/** How long before the due time the reminder goes out: the web task form's choices. */
export const REMINDER_MINUTES = { "30min": 30, "1h": 60, "2h": 120, "1day": 1440 } as const;
export type ReminderKey = keyof typeof REMINDER_MINUTES;
/** "none": no reminder. "custom": one set elsewhere at another time (kept as it is). */
export type ReminderChoice = ReminderKey | "none" | "custom";

/** Pure: the reminder time for a due time and a choice (null when there's no due time or no reminder). */
export function reminderAt(dueIso: string | null, key: ReminderChoice): string | null {
  if (!dueIso || key === "none" || key === "custom") return null;
  const due = Date.parse(dueIso);
  return Number.isNaN(due) ? null : new Date(due - REMINDER_MINUTES[key] * 60_000).toISOString();
}

/** Pure: which choice an existing task's reminder matches ("custom" when it's at some other time). */
export function reminderChoiceOf(task: Pick<CrmTask, "due_at" | "reminder_at"> | null | undefined): ReminderChoice {
  if (!task?.reminder_at) return "none";
  const due = task.due_at ? Date.parse(task.due_at) : NaN;
  const at = Date.parse(task.reminder_at);
  const minutes = Math.round((due - at) / 60_000);
  const key = (Object.keys(REMINDER_MINUTES) as ReminderKey[]).find((k) => REMINDER_MINUTES[k] === minutes);
  return key ?? "custom";
}

/**
 * Pure: today's progress for the Tasks hero — what was due today (or is overdue) and what was finished today.
 * `total` counts both, so ticking one off moves it from open to done and the ring fills.
 */
export function todayProgress(open: Pick<CrmTask, "due_at">[], done: Pick<CrmTask, "completed_at">[], now: Date): { done: number; total: number } {
  const due = open.filter((t) => {
    const b = bucketOf(t, now);
    return b === "overdue" || b === "today";
  }).length;
  const doneToday = done.filter((t) => t.completed_at && daysBetween(now, new Date(t.completed_at)) === 0).length;
  return { done: doneToday, total: due + doneToday };
}
