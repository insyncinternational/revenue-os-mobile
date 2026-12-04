import type { InboundPage, InboundStatus, TeamReport } from "@/types/team";
import { api } from "./client";

/** Team follow-up numbers (routes/teamMonitor.ts) and the inbound queue (routes/engage.ts). */
export const teamApi = {
  report: (baseId: number, sinceDays: number, signal?: AbortSignal) => api.get<TeamReport>("/team-monitor/report", { base_id: baseId, since_days: sinceDays }, signal),
  inbound: (baseId: number, status: InboundStatus, assignee: "me" | null, signal?: AbortSignal) =>
    api.get<InboundPage>("/engage/inbound", { base_id: baseId, status, since_days: 30, limit: 200, ...(assignee ? { assignee } : {}) }, signal),
  assign: (baseId: number, key: string, userId: number | null) => api.post<{ ok: true }>(`/engage/inbound/${encodeURIComponent(key)}/assign`, { assignee_user_id: userId }, { base_id: baseId }),
  handled: (baseId: number, key: string, handled: boolean) => api.post<{ ok: true }>(`/engage/inbound/${encodeURIComponent(key)}/handled`, { handled }, { base_id: baseId }),
  createLead: (baseId: number, key: string) => api.post<{ lead_id: number; created: boolean }>(`/engage/inbound/${encodeURIComponent(key)}/create-lead`, {}, { base_id: baseId }),
};
