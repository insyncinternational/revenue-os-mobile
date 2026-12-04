import type { CrmTask, TaskPage } from "@/types/contact";
import { api } from "./client";

/** Enough for anyone's open list on a phone; the screen says so when there are more. */
export const TASKS_LIMIT = 200;

export type TaskQuery = { status: "pending" | "completed"; assigneeId: number | null };

/**
 * Meetings whose time has passed with no outcome recorded (still "pending"). The web counts these as overdue
 * tasks, so the open lists and counts include them too; upcoming meetings stay in Calendar only.
 */
const OUTCOME_GRACE_MS = 2 * 3_600_000;
const OUTCOME_WINDOW_MS = 90 * 86_400_000;
const pastMeetings = (baseId: number, q: TaskQuery, limit: number, signal?: AbortSignal) => {
  // Same window as the web (lib/meetingsApi.ts): over 2 hours past, and not older than 90 days.
  const now = Date.now();
  return api.get<TaskPage>(
    "/crm/tasks",
    {
      base_id: baseId,
      status: "pending",
      assignee_id: q.assigneeId ?? undefined,
      task_type: "meeting",
      due_date_from: new Date(now - OUTCOME_WINDOW_MS).toISOString(),
      due_date_to: new Date(now - OUTCOME_GRACE_MS).toISOString(),
      limit,
    },
    signal
  );
};

/** CRM tasks without meetings (those live in Calendar), plus open ones past meetings still waiting for an outcome. Backend routes/crm/tasks.ts. */
export const tasksApi = {
  list: async (baseId: number, q: TaskQuery, signal?: AbortSignal): Promise<TaskPage> => {
    const tasks = api.get<TaskPage>(
      "/crm/tasks",
      { base_id: baseId, status: q.status, assignee_id: q.assigneeId ?? undefined, exclude_type: "meeting", limit: TASKS_LIMIT },
      signal
    );
    if (q.status !== "pending") return tasks;
    // The meetings are extra: if they fail to load, the tasks still show.
    const [page, past] = await Promise.all([tasks, pastMeetings(baseId, q, 50, signal).catch(() => null)]);
    if (!past?.tasks?.length) return page;
    return { ...page, tasks: [...past.tasks, ...page.tasks], total: (page.total ?? page.tasks.length) + (past.total ?? past.tasks.length) };
  },
  /** How many, without the rows (limit 1: the total comes back with the first page). */
  count: (baseId: number, q: TaskQuery, signal?: AbortSignal) =>
    Promise.all([
      api.get<TaskPage>("/crm/tasks", { base_id: baseId, status: q.status, assignee_id: q.assigneeId ?? undefined, exclude_type: "meeting", limit: 1 }, signal).then((p) => p.total ?? 0),
      q.status === "pending" ? pastMeetings(baseId, q, 1, signal).then((p) => p.total ?? 0, () => 0) : 0,
    ]).then(([tasks, meetings]) => tasks + meetings),
  /** One task by id (opened from a notification, when no loaded list has it). */
  get: (baseId: number, id: number, signal?: AbortSignal) => api.get<{ task: CrmTask }>(`/crm/tasks/${id}`, { base_id: baseId }, signal).then((r) => r.task),
  create: (baseId: number, body: Record<string, unknown>) => api.post<{ task: CrmTask }>("/crm/tasks", { base_id: baseId, ...body }),
  update: (baseId: number, id: number, body: Record<string, unknown>) => api.put<{ task: CrmTask }>(`/crm/tasks/${id}`, { base_id: baseId, ...body }),
  setStatus: (baseId: number, id: number, status: "completed" | "pending") => api.put<{ task: CrmTask }>(`/crm/tasks/${id}`, { base_id: baseId, status }),
};
