/**
 * Where an enquiry came from and what the AI made of it, plus the lead status the web sets (pure, unit tested).
 * Same values and words as the web (revenue-os-frontend lib/leadChannel.ts, lib/leadStatus.ts, LeadDetailsPanel).
 */
import { t, type TranslationKey } from "@/i18n";
import type { Contact } from "@/types/contact";

export const LEAD_STATUSES = ["new", "contacted", "qualified", "nurture", "not_qualified", "referral", "negotiation", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** The web keeps the status in this custom field. */
export const LEAD_STATUS_FIELD = "Lead status";

/** Pure: the contact's status, or null when none (or an unknown value) is set. */
export function leadStatusOf(contact: Pick<Contact, "custom_fields"> | null | undefined): LeadStatus | null {
  const raw = contact?.custom_fields?.[LEAD_STATUS_FIELD];
  const v = typeof raw === "string" ? raw.trim().toLowerCase().replace(/\s+/g, "_") : "";
  return (LEAD_STATUSES as readonly string[]).includes(v) ? (v as LeadStatus) : null;
}

export function leadStatusLabel(s: LeadStatus | null): string {
  return t(s ? (`leadStatus.${s}` as TranslationKey) : "leadStatus.none");
}

/** Where a contact came in from (leads.lead_source), in the web's order. */
export const LEAD_SOURCES = ["website_form", "website_chat", "whatsapp", "social_dm", "meta_lead_ad", "phone_call", "manual", "import", "api", "prospecting", "google_sheet", "other"] as const;

/** Pure: "Meta lead ad" for meta_lead_ad; an unknown value shows with its underscores as spaces. */
export function leadSourceLabel(source: string | null | undefined): string | null {
  const v = (source ?? "").trim();
  if (!v) return null;
  return (LEAD_SOURCES as readonly string[]).includes(v) ? t(`leadSource.${v}` as TranslationKey) : v.replace(/_/g, " ");
}

export type Qualification = {
  category: "qualified" | "nurture" | "not_qualified" | "referral" | null;
  category_reason: string | null;
  matter_type: string | null;
  urgency: "low" | "normal" | "high" | "urgent" | null;
  urgent_reason: string | null;
  jurisdiction: string | null;
  key_dates: string[];
  consultation_format: "in_person" | "phone" | "video" | "unknown" | null;
  consultation_timing: string | null;
  language: string | null;
  high_value: boolean;
  answers: { question: string; answer: string }[];
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Pure: the AI's qualification from the contact's enrichment (a JSON object or string), if there is one. */
export function qualificationOf(contact: Pick<Contact, "enrichment"> | null | undefined): Qualification | null {
  let e: unknown = contact?.enrichment;
  if (typeof e === "string") {
    try {
      e = JSON.parse(e);
    } catch {
      return null;
    }
  }
  const q = e && typeof e === "object" ? (e as Record<string, unknown>).qualification : null;
  if (!q || typeof q !== "object") return null;
  const r = q as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | null => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : null);
  return {
    category: pick(r.category, ["qualified", "nurture", "not_qualified", "referral"] as const),
    category_reason: str(r.category_reason),
    matter_type: str(r.matter_type),
    urgency: pick(r.urgency, ["low", "normal", "high", "urgent"] as const),
    urgent_reason: str(r.urgent_reason),
    jurisdiction: str(r.jurisdiction),
    key_dates: Array.isArray(r.key_dates) ? r.key_dates.map(str).filter((x): x is string => !!x) : [],
    consultation_format: pick(r.consultation_format, ["in_person", "phone", "video", "unknown"] as const),
    consultation_timing: str(r.consultation_timing),
    language: str(r.language),
    high_value: r.high_value === true,
    answers: Array.isArray(r.answers)
      ? r.answers
          .map((a) => (a && typeof a === "object" ? { question: str((a as Record<string, unknown>).question), answer: str((a as Record<string, unknown>).answer) } : null))
          .filter((a): a is { question: string; answer: string } => !!a?.question && !!a.answer)
      : [],
  };
}

export type EnquiryRow = { key: string; label: string; value: string };

/**
 * Pure: the Enquiry card's rows, in the web's order, only the filled ones. The AI part shows only when the AI
 * gave a result, a matter or answers (as on the web).
 */
export function enquiryRows(contact: Contact | null | undefined): { rows: EnquiryRow[]; answers: { question: string; answer: string }[] } {
  if (!contact) return { rows: [], answers: [] };
  const q = qualificationOf(contact);
  const ai = q && (q.category || q.matter_type || q.answers.length) ? q : null;
  const consultation = ai?.consultation_format && ai.consultation_format !== "unknown" ? t(`enquiry.consult_${ai.consultation_format}` as TranslationKey) : null;
  const rows: (EnquiryRow | null)[] = [
    contact.practice_area?.trim() ? { key: "practice", label: t("enquiry.practiceArea"), value: contact.practice_area.trim() } : null,
    leadSourceLabel(contact.lead_source) ? { key: "source", label: t("enquiry.cameIn"), value: leadSourceLabel(contact.lead_source)! } : null,
    contact.source_campaign?.trim() ? { key: "campaign", label: t("enquiry.campaign"), value: contact.source_campaign.trim() } : null,
    contact.source_ad_set?.trim() ? { key: "adSet", label: t("enquiry.adSet"), value: contact.source_ad_set.trim() } : null,
    ai?.category ? { key: "result", label: t("enquiry.aiResult"), value: [t(`enquiry.cat_${ai.category}` as TranslationKey), ai.category_reason].filter(Boolean).join(" · ") } : null,
    ai && (ai.urgency === "high" || ai.urgency === "urgent") ? { key: "urgency", label: t("enquiry.urgency"), value: ai.urgent_reason ? t("enquiry.urgentWhy", { why: ai.urgent_reason }) : t("enquiry.urgent") } : null,
    ai?.matter_type ? { key: "matter", label: t("enquiry.matter"), value: ai.matter_type } : null,
    ai?.jurisdiction ? { key: "jurisdiction", label: t("enquiry.jurisdiction"), value: ai.jurisdiction } : null,
    ai?.key_dates.length ? { key: "dates", label: t("enquiry.keyDates"), value: ai.key_dates.join("; ") } : null,
    ai?.language ? { key: "language", label: t("enquiry.language"), value: ai.high_value ? `${ai.language} · ${t("enquiry.highValue")}` : ai.language } : null,
    consultation ? { key: "consultation", label: t("enquiry.consultation"), value: [consultation, ai?.consultation_timing].filter(Boolean).join(", ") } : null,
  ];
  return { rows: rows.filter((r): r is EnquiryRow => !!r), answers: ai?.answers ?? [] };
}
