/**
 * Pure helpers for a contact's call results (unit tested). The server sends AI campaign calls and calls logged from
 * the rep's own phone in slightly different shapes; these turn both into what the Calls tab and call screen show.
 */
import { t, type TranslationKey } from "@/i18n";
import type { CallResult, CampaignCallAnalysis, CallSession, TranscriptLine } from "@/types/calls";

/** Outcomes the logging sheet already names (call.*), plus the two only the AI gives. */
const OUTCOME_KEYS: Record<string, TranslationKey> = {
  interested: "call.interested",
  meeting_booked: "call.meeting_booked",
  follow_up: "call.follow_up",
  voicemail: "call.voicemail",
  no_answer: "call.no_answer",
  not_interested: "call.not_interested",
  wrong_person: "call.wrong_person",
  no_decision: "calls.outcome_no_decision",
};

/** Pure: a call's outcome in words; null for none or "unknown". Other values show with spaces for underscores. */
export function callOutcomeLabel(outcome: string | null | undefined): string | null {
  const v = (outcome ?? "").trim();
  if (!v || v === "unknown") return null;
  return OUTCOME_KEYS[v] ? t(OUTCOME_KEYS[v]) : v.replace(/_/g, " ");
}

/** Pure: "4:05" for 245 seconds; "1:02:03" past an hour; null for nothing. */
export function callLength(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/**
 * Pure: a transcript as speaker lines. Campaign calls store JSON [{role, message}]; anything else is plain text,
 * returned as one line with no speaker. Empty lines and empty transcripts are dropped.
 */
export function transcriptLines(raw: string | null | undefined): TranscriptLine[] {
  const text = (raw ?? "").trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed
          .map((x) => (x && typeof x === "object" ? { role: String((x as Record<string, unknown>).role ?? ""), message: String((x as Record<string, unknown>).message ?? "").trim() } : null))
          .filter((x): x is TranscriptLine => !!x && !!x.message);
      }
    } catch {
      // Not JSON after all: plain text below.
    }
  }
  return [{ role: "", message: text }];
}

/** Pure: the speaker's word for a transcript role ("agent" is the AI caller, "user" the person called). */
export function speakerLabel(role: string, contactName: string): string {
  if (role === "agent" || role === "assistant") return t("calls.speakerAgent");
  if (role === "user") return contactName || t("calls.speakerThem");
  return role;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()) : []);

/** Pure: action items, sent as an array or as a JSON string of one. */
export function actionItemsOf(raw: unknown): CallResult["action_items"] {
  let v = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  const items: CallResult["action_items"] = [];
  for (const x of v) {
    if (typeof x === "string") {
      if (x.trim()) items.push({ task: x.trim() });
      continue;
    }
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    const task = typeof r.task === "string" ? r.task.trim() : "";
    if (task) items.push({ task, owner: typeof r.owner === "string" ? r.owner : null, due: typeof r.due === "string" ? r.due : null });
  }
  return items;
}

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const score = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null;
};

/** Pure: the AI result of either kind of call, or null when the AI hasn't looked at it (yet). */
export function callResultOf(analysis: CampaignCallAnalysis["analysis"] | CallSession["analysis"] | null | undefined): CallResult | null {
  if (!analysis) return null;
  const a = analysis as Record<string, unknown>;
  const result: CallResult = {
    summary: text(a.summary),
    outcome: text(a.outcome),
    sentiment: text(a.sentiment),
    next_action: text(a.next_action),
    pain_points: strings(a.pain_points),
    objections: strings(a.objections),
    action_items: actionItemsOf(a.action_items),
    qualification_score: score(a.qualification_score),
  };
  const empty = !result.summary && !result.next_action && !result.pain_points.length && !result.objections.length && !result.action_items.length && result.qualification_score == null;
  return empty && !callOutcomeLabel(result.outcome) ? null : result;
}
