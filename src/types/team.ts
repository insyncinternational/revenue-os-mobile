/** Team follow-up report (GET /team-monitor/report) and the inbound queue (GET /engage/inbound). */

export type TeamActivity = { calls: number; messages: number; meetings: number; notes: number; status_updates?: number; other?: number; total: number };

export type TeamFunnel = {
  assigned: number;
  contacted: number;
  contacted_in_time: number;
  /** Not contacted yet and past the allowed time. */
  overdue: number;
  /** Not contacted yet, still in time. */
  waiting: number;
  median_first_contact_minutes: number | null;
  attempts: number;
  followed_up: number;
  one_attempt_only?: number;
  meetings_booked: number;
  meetings_held: number;
  won: number;
};

export type TeamMember = TeamFunnel & { user_id: number; name: string; activity: TeamActivity; overdue_tasks: number; meetings_need_outcome: number };

export type TeamReport = {
  settings: { sla_hours: number; alerts: boolean };
  window: { from: string; to: string };
  members: TeamMember[];
  totals: TeamFunnel & { activity: TeamActivity; overdue_tasks: number; meetings_need_outcome: number };
  /** "me": not a manager, so only their own numbers. */
  scope: "team" | "me";
};

export type InboundSource = "website_chat" | "form" | "social";
export type InboundStatus = "needs_follow_up" | "followed_up" | "all";

export type InboundItem = {
  key: string;
  source: InboundSource;
  source_label: string;
  lead_id: number | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  detail: string | null;
  arrived_at: string;
  worked: boolean;
  /** How they were answered: "Email reply", "Call", "Marked handled"… (server text). */
  response_label: string | null;
  waited_minutes: number;
  assignee_user_id: number | null;
  handled_at: string | null;
  conversation_id: string | null;
};

export type InboundPage = {
  items: InboundItem[];
  total: number;
  counts: { needs_follow_up: number; followed_up: number; all: number; mine: number; unassigned: number };
};
