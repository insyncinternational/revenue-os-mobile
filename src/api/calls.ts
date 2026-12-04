import type { CallBrief, CallHistoryPage, CallSession, CampaignCallAnalysis } from "@/types/calls";
import { api } from "./client";

export const callsApi = {
  /** A contact's calls, newest first. */
  history: (baseId: number, leadId: number, signal?: AbortSignal) => api.get<CallHistoryPage>("/calls/history", { base_id: baseId, lead_id: leadId, limit: 30 }, signal),
  /** An AI campaign call: transcript, recording link and the AI's analysis. */
  analysis: (id: number, signal?: AbortSignal) => api.get<CampaignCallAnalysis>(`/calls/${id}/analysis`, undefined, signal),
  /** A call logged with notes from the rep's own phone. */
  session: (baseId: number, id: number, signal?: AbortSignal) => api.get<{ session: CallSession }>(`/calls/sessions/${id}`, { base_id: baseId }, signal),
  /** Cached on the server for 6 hours; refresh makes a new one (an AI call on the workspace's key). */
  brief: (baseId: number, leadId: number, refresh: boolean, signal?: AbortSignal) =>
    api.get<CallBrief>(`/calls/leads/${leadId}/brief`, { base_id: baseId, refresh: refresh ? "1" : undefined }, signal),
};
