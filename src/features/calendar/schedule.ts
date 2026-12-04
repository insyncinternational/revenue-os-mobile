import { dayKey, daysBetween } from "@/lib/when";
import type { CalendarEvent, Meeting } from "@/types/calendar";

/** Same grace the backend uses before a meeting counts as "needs an outcome" (meetings.service GRACE_HOURS). */
const GRACE_MS = 2 * 3_600_000;
const SOON_MS = 30 * 60_000;

/**
 * Pure: where a meeting stands right now — drives its badge and which actions the screen offers.
 *  soon: starts within 30 min · now: started, inside the 2 h grace · needs_outcome: over, nothing recorded.
 */
export type MeetingPhase = "upcoming" | "soon" | "now" | "needs_outcome" | "attended" | "no_show" | "cancelled";

export function meetingPhase(m: Pick<Meeting, "status" | "due_at" | "outcome">, now: number): MeetingPhase {
  if (m.status === "cancelled") return "cancelled";
  if (m.status === "completed") return m.outcome === "no_show" ? "no_show" : "attended";
  const at = m.due_at ? Date.parse(m.due_at) : NaN;
  if (!Number.isFinite(at)) return "upcoming";
  if (now < at - SOON_MS) return "upcoming";
  if (now < at) return "soon";
  if (now < at + GRACE_MS) return "now";
  return "needs_outcome";
}

/** Join is offered from 30 minutes before until the grace ends (before that, the link is in the details). */
export function canJoin(m: Pick<Meeting, "status" | "due_at" | "outcome" | "join_url">, now: number): boolean {
  const phase = meetingPhase(m, now);
  return Boolean(m.join_url) && (phase === "soon" || phase === "now");
}

export type AgendaItem =
  | { type: "header"; key: string; day: "today" | "tomorrow" | "yesterday" | "date"; date: string }
  | { type: "row"; key: string; meeting: Meeting }
  | { type: "event"; key: string; event: CalendarEvent }
  | { type: "now"; key: string };

/** Pure: when a calendar event starts. An all-day "2026-12-05" is local midnight, not UTC (else it can land a day early). */
export function eventStart(e: Pick<CalendarEvent, "start" | "allDay">): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(e.start) ? new Date(`${e.start}T00:00:00`) : new Date(e.start);
}

/** Pure: the events on one local day. */
export function eventsOn(events: readonly CalendarEvent[], day: string): CalendarEvent[] {
  return events.filter((e) => dayKey(eventStart(e)) === day);
}

/** Pure: events up to a time — with more meetings still to load, later events would sit above meetings not shown yet. */
export function eventsUntil(events: readonly CalendarEvent[], until: string | null | undefined): CalendarEvent[] {
  if (!until) return [...events];
  const end = Date.parse(until);
  return events.filter((e) => eventStart(e).getTime() <= end);
}

/**
 * Pure: meetings in list order → a flat list with a header before each new local day. Calendar events, when given,
 * go in among them by start time (only the upcoming view passes them, and it runs soonest first).
 */
export function agenda(meetings: Meeting[], now: Date, events: readonly CalendarEvent[] = []): AgendaItem[] {
  type Entry = { at: Date | null; item: { type: "row"; key: string; meeting: Meeting } | { type: "event"; key: string; event: CalendarEvent } };
  let entries: Entry[] = meetings.map((m) => ({ at: m.due_at ? new Date(m.due_at) : null, item: { type: "row", key: `m-${m.id}`, meeting: m } }));
  if (events.length) {
    const timed = (e: Entry) => (e.at && !Number.isNaN(e.at.getTime()) ? e.at.getTime() : Number.POSITIVE_INFINITY);
    entries = [...entries, ...events.map((e): Entry => ({ at: eventStart(e), item: { type: "event", key: `e-${e.provider}-${e.id}`, event: e } }))].sort((a, b) => timed(a) - timed(b));
  }
  const out: AgendaItem[] = [];
  let current: string | null = null;
  for (const { at: d, item } of entries) {
    const key = d && !Number.isNaN(d.getTime()) ? dayKey(d) : "none";
    if (key !== current) {
      current = key;
      const diff = d ? daysBetween(now, d) : NaN;
      out.push({
        type: "header",
        key: `h-${key}`,
        day: diff === 0 ? "today" : diff === 1 ? "tomorrow" : diff === -1 ? "yesterday" : "date",
        date: d && !Number.isNaN(d.getTime()) ? d.toISOString() : "",
      });
    }
    out.push(item);
  }
  return out;
}

/** Pure: how many (not cancelled) meetings fall on each local day — the dots on the day strip. */
export function countByDay(meetings: Pick<Meeting, "due_at" | "status">[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const m of meetings) {
    if (!m.due_at || m.status === "cancelled") continue;
    const d = new Date(m.due_at);
    if (Number.isNaN(d.getTime())) continue;
    const k = dayKey(d);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

/** Who the meeting is with, for rows and titles. */
export function meetingWith(m: Pick<Meeting, "contact_name" | "company">): string | null {
  return [m.contact_name, m.company].filter(Boolean).join(" · ") || null;
}

/** Pure: whole hours until a pending meeting starts, when that's 1–23 h away (sooner, the "in N min" badge says it; later, the date does). */
export function hoursUntil(m: Pick<Meeting, "due_at" | "status">, now: number): number | null {
  if (m.status !== "pending" || !m.due_at) return null;
  const h = Math.floor((Date.parse(m.due_at) - now) / 3_600_000);
  return h >= 1 && h < 24 ? h : null;
}

/**
 * Pure: the agenda with a "now" marker just before the next meeting — inside today's group, or above the next
 * day's heading when nothing else is left today. Nothing ahead (or nothing at all): no marker.
 */
export function withNowLine(items: AgendaItem[], now: number): AgendaItem[] {
  const next = items.findIndex((i) => (i.type === "row" ? i.meeting.due_at != null && Date.parse(i.meeting.due_at) >= now : i.type === "event" && !i.event.allDay && eventStart(i.event).getTime() >= now));
  if (next < 0) return items;
  const before = items[next - 1];
  const at = before && before.type === "header" && before.day !== "today" ? next - 1 : next;
  return [...items.slice(0, at), { type: "now", key: "now" }, ...items.slice(at)];
}
