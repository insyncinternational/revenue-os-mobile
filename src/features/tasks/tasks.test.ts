import type { CrmTask, TaskInput } from "@/types/contact";
import { bucketOf, followUpAt, followUpTitle, groupDone, groupTasks, reminderAt, reminderChoiceOf, taskBody, taskContact, todayProgress } from "./tasks";

const now = new Date(2026, 10, 3, 14, 0); // Tue 3 Nov 2026, 14:00 local
const at = (d: number, h = 9) => new Date(2026, 10, d, h, 0).toISOString();
const task = (id: number, due_at: string | null, extra: Partial<CrmTask> = {}): CrmTask => ({ id, title: `T${id}`, status: "pending", task_type: "call", due_at, lead_id: null, deal_id: null, ...extra });

describe("tasks", () => {
  it("puts tasks in the right section", () => {
    expect(bucketOf(task(1, at(3, 9)), now)).toBe("overdue"); // earlier today
    expect(bucketOf(task(1, at(3, 17)), now)).toBe("today");
    expect(bucketOf(task(1, at(4)), now)).toBe("tomorrow");
    expect(bucketOf(task(1, at(8)), now)).toBe("week");
    expect(bucketOf(task(1, at(20)), now)).toBe("later");
    expect(bucketOf(task(1, null), now)).toBe("none");
  });

  it("groups in a fixed order with counts, soonest first, empty sections left out", () => {
    const items = groupTasks([task(1, null), task(2, at(20)), task(3, at(3, 17)), task(4, at(1)), task(5, at(3, 16))], now);
    expect(items.filter((i) => i.type === "header").map((i) => (i.type === "header" ? `${i.bucket}:${i.count}` : ""))).toEqual(["overdue:1", "today:2", "later:1", "none:1"]);
    const today = items.filter((i) => i.type === "row" && i.bucket === "today").map((i) => (i.type === "row" ? i.task.id : 0));
    expect(today).toEqual([5, 3]);
  });

  it("lists finished tasks most recent first", () => {
    const items = groupDone([task(1, null, { completed_at: at(1) }), task(2, null, { completed_at: at(2) })]);
    expect(items.map((i) => i.key)).toEqual(["h-done", "t-2", "t-1"]);
    expect(groupDone([])).toEqual([]);
  });

  it("names the contact a task is about", () => {
    expect(taskContact({ lead: { id: 1, first_name: "Sara", last_name: "Ahmed", company: "Northwind" } })).toBe("Sara Ahmed");
    expect(taskContact({ lead: { id: 1, first_name: null, last_name: null, company: "Northwind" } })).toBe("Northwind");
    expect(taskContact({ lead: null })).toBeNull();
  });

  it("builds a safe body: needs a title, never sends a null due date, clears a description only on edit", () => {
    const input: TaskInput = { title: "  Call back ", task_type: "call", priority: "high", due_at: null, lead_id: 7, deal_id: null, description: " " };
    expect(taskBody({ ...input, title: " " }, "create")).toEqual({ ok: false });
    const created = taskBody(input, "create");
    expect(created).toEqual({ ok: true, body: { title: "Call back", task_type: "call", priority: "high", lead_id: 7, deal_id: null } });
    const edited = taskBody({ ...input, due_at: at(5) }, "edit");
    expect(edited.ok && edited.body.description).toBeNull();
    expect(edited.ok && edited.body.due_at).toBe(at(5));
  });

  it("sends a reminder when one is set, and null only to turn one off on edit", () => {
    const input: TaskInput = { title: "Call", task_type: "call", priority: "medium", due_at: at(5), lead_id: null, deal_id: null, description: "" };
    expect(taskBody(input, "create").ok && (taskBody(input, "create") as { body: Record<string, unknown> }).body).not.toHaveProperty("reminder_at");
    const withReminder = taskBody({ ...input, reminder_at: at(4) }, "create");
    expect(withReminder.ok && withReminder.body.reminder_at).toBe(at(4));
    const offOnCreate = taskBody({ ...input, reminder_at: null }, "create");
    expect(offOnCreate.ok && offOnCreate.body).not.toHaveProperty("reminder_at");
    const offOnEdit = taskBody({ ...input, reminder_at: null }, "edit");
    expect(offOnEdit.ok && offOnEdit.body.reminder_at).toBeNull();
  });

  it("puts deal follow-ups at 9:00 that many days ahead", () => {
    const now = new Date(2026, 11, 3, 17, 45);
    expect(followUpAt(1, now)).toEqual(new Date(2026, 11, 4, 9, 0));
    expect(followUpAt(7, now)).toEqual(new Date(2026, 11, 10, 9, 0));
    expect(followUpAt(30, now)).toEqual(new Date(2027, 0, 2, 9, 0));
    expect(followUpTitle(" Clinic fit-out ")).toBe("Follow up: Clinic fit-out");
    expect(followUpTitle(null)).toBe("Follow up on deal");
  });

  it("works out reminder times and reads them back", () => {
    const due = "2026-12-10T09:00:00.000Z";
    expect(reminderAt(due, "30min")).toBe("2026-12-10T08:30:00.000Z");
    expect(reminderAt(due, "1day")).toBe("2026-12-09T09:00:00.000Z");
    expect(reminderAt(due, "none")).toBeNull();
    expect(reminderAt(null, "1h")).toBeNull();
    expect(reminderChoiceOf({ due_at: due, reminder_at: "2026-12-10T07:00:00.000Z" })).toBe("2h");
    expect(reminderChoiceOf({ due_at: due, reminder_at: "2026-12-10T08:50:00.000Z" })).toBe("custom");
    expect(reminderChoiceOf({ due_at: due, reminder_at: null })).toBe("none");
    expect(reminderChoiceOf(null)).toBe("none");
  });
});

describe("todayProgress", () => {
  const now = new Date(2026, 10, 3, 18, 0);
  const at = (h: number, day = 3) => new Date(2026, 10, day, h, 0).toISOString();
  it("counts open tasks due today or overdue, plus those finished today", () => {
    const open = [{ due_at: at(9) }, { due_at: at(21) }, { due_at: at(10, 5) }, { due_at: null }];
    const done = [{ completed_at: at(12) }, { completed_at: at(12, 1) }, { completed_at: null }];
    expect(todayProgress(open, done, now)).toEqual({ done: 1, total: 3 });
  });
  it("is empty when nothing is due and nothing was done", () => {
    expect(todayProgress([], [], now)).toEqual({ done: 0, total: 0 });
  });
});
