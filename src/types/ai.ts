/** GET /ai-agents: the workspace's own agents (built in the web's agent builder). */
export type AiAgent = { id: number; name: string; description: string | null; status: "draft" | "published" | "paused"; channels?: string[] | null };

/** GET /ai-sdr/settings: the built-in Reply Agent. */
export type ReplyAgentSettings = { is_enabled: boolean; mode?: string | null; enabled_channels?: string[] | null };

/** GET /lea/plans/:baseId: follow-up plans Lea proposes when a goal falls behind (nothing runs until confirmed). */
export type LeaPlan = {
  id: number;
  goal: string;
  steps: { title: string; status?: string }[];
  status: "proposed" | "running" | "waiting" | "completed" | "failed" | "stopped";
  proposal_reason: string | null;
  createdAt?: string;
};

export type LeaMessage = { role: "user" | "assistant"; content: string };

/** What a Lea answer can carry besides its text. The app shows the records and choices; actions run on the web. */
export type LeaCard =
  | { type: "leads"; title: string; items: { id: number; name: string; company: string | null; why?: string | null }[] }
  | { type: "deals"; title: string; items: { id: number; name: string; stage: string | null }[] }
  | { type: "threads"; title: string; items: { item_id: string; contact_name: string; preview: string }[] }
  | { type: "links"; title: string; items: { label: string; href: string; hint?: string | null }[] }
  | { type: "draft"; channel: string; subject: string | null; body: string; lead_id: number | null; lead_name: string | null }
  | { type: string; title?: string; items?: unknown[] };

export type LeaReply = {
  reply: string;
  cards?: LeaCard[];
  choices?: { question: string; options: { label: string; description: string | null }[]; allow_other?: boolean } | null;
  action?: { type: string; data?: Record<string, unknown> } | null;
};
