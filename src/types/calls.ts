/** GET /calls/history?lead_id= : one row per call, AI campaign calls and calls logged from the rep's own phone. */
export type CallHistoryRow = {
  id: number;
  lead_id: number | null;
  name: string | null;
  status: string | null;
  duration_seconds: number | null;
  started_at: string | null;
  campaign_name: string | null;
  has_recording: boolean;
  has_transcript: boolean;
  /** campaign: id is a call_logs id (GET /calls/:id/analysis); notes: a call_sessions id (GET /calls/sessions/:id). */
  source: "campaign" | "notes";
  outcome: string | null;
};

export type CallHistoryPage = { calls: CallHistoryRow[]; has_more: boolean };

export type TranscriptLine = { role: string; message: string };

/** What the AI made of one call: the fields both kinds of call share. */
export type CallResult = {
  summary: string | null;
  outcome: string | null;
  sentiment: string | null;
  next_action: string | null;
  pain_points: string[];
  objections: string[];
  action_items: { task: string; owner?: string | null; due?: string | null }[];
  qualification_score: number | null;
};

/** GET /calls/:id/analysis (campaign call). */
export type CampaignCallAnalysis = {
  call: { id: number; lead_id: number | null; status: string | null; duration_seconds: number | null; started_at: string | null; recording_url: string | null; transcript: string | null };
  analysis: (Partial<Omit<CallResult, "action_items">> & { action_items?: unknown }) | null;
};

/** GET /calls/sessions/:id (a call logged with notes from the rep's phone, or an in-app call). */
export type CallSession = {
  id: number;
  lead_id: number;
  status: "live" | "done";
  notes: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  analysis: (Partial<Omit<CallResult, "action_items">> & { requirements?: string[]; budget?: string | null; timeline?: string | null }) | null;
  call_status: string | null;
  has_recording: boolean;
  transcript: string | null;
};

/** GET /calls/leads/:id/brief : what to know before calling someone (the workspace's own AI key; no credits). */
export type CallBrief = {
  signals: { title: string; why_now?: string | null }[];
  call_goal?: string | null;
  company_brief?: string | null;
  person_summary?: string | null;
  suggested_opening?: string | null;
  discovery_questions?: string[];
  likely_objections?: { objection: string; response: string }[];
  pain_points?: string[];
  to_confirm?: string[];
  generated_at: string;
};
