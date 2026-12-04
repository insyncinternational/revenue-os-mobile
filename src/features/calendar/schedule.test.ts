import type { CalendarEvent, Meeting } from "@/types/calendar";
import { agenda, canJoin, countByDay, eventsOn, eventStart, eventsUntil, hoursUntil, meetingPhase, meetingWith, withNowLine, type AgendaItem } from "./schedule";

const NOW = new Date(2026, 10, 3, 14, 0);
const now = NOW.getTime();
const min = 60_000;
const meeting = (id: number, due: Date | null, extra: Partial<Meeting> = {}): Meeting =>
  ({ id, title: `M${id}`, due_at: due ? due.toISOString() : null, status: "pending", outcome: null, join_url: null, contact_name: null, company: null, ...extra }) as Meeting;

describe("schedule", () => {
  it("knows where a meeting stands", () => {
    const due = (offsetMin: number) => new Date(now + offsetMin * min).toISOString();
    expect(meetingPhase({ status: "pending", outcome: null, due_at: due(90) }, now)).toBe("upcoming");
    expect(meetingPhase({ status: "pending", outcome: null, due_at: due(20) }, now)).toBe("soon");
    expect(meetingPhase({ status: "pending", outcome: null, due_at: due(-30) }, now)).toBe("now");
    expect(meetingPhase({ status: "pending", outcome: null, due_at: due(-180) }, now)).toBe("needs_outcome");
    expect(meetingPhase({ status: "completed", outcome: "no_show", due_at: due(-180) }, now)).toBe("no_show");
    expect(meetingPhase({ status: "completed", outcome: "attended", due_at: due(-180) }, now)).toBe("attended");
    expect(meetingPhase({ status: "cancelled", outcome: "cancelled", due_at: due(60) }, now)).toBe("cancelled");
  });

  it("offers Join only while the meeting can still happen", () => {
    const m = (offsetMin: number, join_url: string | null) => ({ status: "pending", outcome: null, due_at: new Date(now + offsetMin * min).toISOString(), join_url });
    expect(canJoin(m(10, "https://meet.example/x"), now)).toBe(true);
    expect(canJoin(m(10, null), now)).toBe(false);
    expect(canJoin(m(-30, "https://meet.example/x"), now)).toBe(true);
    expect(canJoin(m(240, "https://meet.example/x"), now)).toBe(false); // hours away: the link is in the details
    expect(canJoin(m(-300, "https://meet.example/x"), now)).toBe(false);
  });

  it("puts a header before each new day", () => {
    const items = agenda([meeting(1, new Date(2026, 10, 3, 16)), meeting(2, new Date(2026, 10, 3, 17)), meeting(3, new Date(2026, 10, 4, 9)), meeting(4, new Date(2026, 10, 9, 9))], NOW);
    expect(items.map((i) => (i.type === "header" ? i.day : i.key))).toEqual(["today", "m-1", "m-2", "tomorrow", "m-3", "date", "m-4"]);
  });

  it("counts meetings per day, skipping cancelled ones", () => {
    const counts = countByDay([meeting(1, new Date(2026, 10, 3, 9)), meeting(2, new Date(2026, 10, 3, 11)), meeting(3, new Date(2026, 10, 3, 12), { status: "cancelled" })]);
    expect(counts.get("2026-11-03")).toBe(2);
  });

  it("says who it's with", () => {
    expect(meetingWith({ contact_name: "Sara Ahmed", company: "Northwind" })).toBe("Sara Ahmed · Northwind");
    expect(meetingWith({ contact_name: null, company: null })).toBeNull();
  });
});

describe("hoursUntil", () => {
  const now = Date.parse("2026-11-03T15:00:00Z");
  const at = (iso: string, status: "pending" | "completed" = "pending") => ({ due_at: iso, status });
  it("counts whole hours for a pending meeting 1–23 h away", () => {
    expect(hoursUntil(at("2026-11-04T06:00:00Z"), now)).toBe(15);
    expect(hoursUntil(at("2026-11-03T16:10:00Z"), now)).toBe(1);
  });
  it("says nothing when it's under an hour, a day or more away, past, or not pending", () => {
    expect(hoursUntil(at("2026-11-03T15:40:00Z"), now)).toBeNull();
    expect(hoursUntil(at("2026-11-04T15:00:00Z"), now)).toBeNull();
    expect(hoursUntil(at("2026-11-02T10:00:00Z"), now)).toBeNull();
    expect(hoursUntil(at("2026-11-04T06:00:00Z", "completed"), now)).toBeNull();
  });
});

describe("withNowLine", () => {
  const row = (id: number, iso: string): AgendaItem => ({ type: "row", key: `m-${id}`, meeting: { id, due_at: iso } as never });
  const head = (day: "today" | "tomorrow"): AgendaItem => ({ type: "header", key: `h-${day}`, day, date: "" });
  const now = Date.parse("2026-11-03T15:00:00Z");
  const keys = (items: AgendaItem[]) => items.map((i) => i.key);
  it("goes inside today's group, before the next meeting", () => {
    const items = [head("today"), row(1, "2026-11-03T10:00:00Z"), row(2, "2026-11-03T16:00:00Z")];
    expect(keys(withNowLine(items, now))).toEqual(["h-today", "m-1", "now", "m-2"]);
  });
  it("goes above the next day's heading when nothing is left today", () => {
    const items = [head("tomorrow"), row(3, "2026-11-04T06:00:00Z")];
    expect(keys(withNowLine(items, now))).toEqual(["now", "h-tomorrow", "m-3"]);
  });
  it("adds nothing when nothing is ahead", () => {
    expect(keys(withNowLine([head("today"), row(1, "2026-11-03T10:00:00Z")], now))).toEqual(["h-today", "m-1"]);
    expect(withNowLine([], now)).toEqual([]);
  });
});

describe("calendar events", () => {
  const ev = (id: string, start: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, provider: "google", title: id, start, ...extra });
  it("reads an all-day date as local midnight", () => {
    const d = eventStart(ev("a", "2026-11-05", { allDay: true }));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 10, 5, 0]);
  });
  it("puts events among meetings by start time", () => {
    const items = agenda([meeting(1, new Date(2026, 10, 3, 16)), meeting(2, new Date(2026, 10, 4, 9))], NOW, [ev("x", new Date(2026, 10, 3, 15).toISOString()), ev("y", new Date(2026, 10, 4, 10).toISOString())]);
    expect(items.map((i) => (i.type === "header" ? i.day : i.key))).toEqual(["today", "e-google-x", "m-1", "tomorrow", "m-2", "e-google-y"]);
  });
  it("picks a day's events and stops at the last loaded meeting", () => {
    const list = [ev("x", new Date(2026, 10, 3, 15).toISOString()), ev("y", new Date(2026, 10, 6, 10).toISOString())];
    expect(eventsOn(list, "2026-11-06").map((e) => e.id)).toEqual(["y"]);
    expect(eventsUntil(list, new Date(2026, 10, 4).toISOString()).map((e) => e.id)).toEqual(["x"]);
    expect(eventsUntil(list, null)).toHaveLength(2);
  });
  it("puts the now line before the next timed event too", () => {
    const items = agenda([], NOW, [ev("x", new Date(2026, 10, 3, 15).toISOString())]);
    expect(withNowLine(items, now).map((i) => i.key)).toEqual(["h-2026-11-03", "now", "e-google-x"]);
  });
});
