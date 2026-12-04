import { t } from "@/i18n";
import type { InboundItem, TeamMember } from "@/types/team";

/** Pure: "45 min", "3.5 h", "2 days"; "—" when there is nothing to show. */
export function durationText(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return "—";
  if (minutes < 60) return t("team.minutes", { n: Math.max(0, Math.round(minutes)) });
  const hours = minutes / 60;
  if (hours < 48) return t("team.hours", { n: hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours) });
  return t("team.days", { n: Math.round(hours / 24) });
}

/** Pure: "45%" of a whole, or "—" with nothing to divide by. */
export function shareText(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

/** Pure: the allowed time for a first contact, as people say it ("4 hours", "1 day"). */
export function slaText(hours: number): string {
  return hours < 24 ? t("team.slaHours", { n: hours }) : t("team.slaDays", { n: hours / 24 });
}

/** Pure: someone with leads not contacted in time, overdue follow-ups or meetings without an outcome. */
export function needsAttention(m: Pick<TeamMember, "overdue" | "overdue_tasks" | "meetings_need_outcome">): boolean {
  return m.overdue > 0 || m.overdue_tasks > 0 || m.meetings_need_outcome > 0;
}

/** Pure: who an inbound person is, best name first. */
export function inboundName(i: Pick<InboundItem, "name" | "email" | "phone" | "company">): string {
  return i.name || i.email || i.phone || i.company || t("inbound.unknown");
}

/** Pure: where they stand: how they were answered, or how long they've waited. */
export function inboundState(i: Pick<InboundItem, "worked" | "response_label" | "waited_minutes">): { label: string; tone: "success" | "warning" } {
  if (i.worked) return { label: i.response_label || t("inbound.followedUp"), tone: "success" };
  return { label: t("inbound.waiting", { time: durationText(i.waited_minutes) }), tone: "warning" };
}
