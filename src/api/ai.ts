import type { AiAgent, LeaMessage, LeaPlan, LeaReply, ReplyAgentSettings } from "@/types/ai";
import { api, request } from "./client";

/** Lea reads the workspace and may call the AI a few times: give her longer than an ordinary request. */
const LEA_TIMEOUT_MS = 90_000;

export const aiApi = {
  agents: (baseId: number, signal?: AbortSignal) => api.get<{ agents: AiAgent[] }>("/ai-agents", { base_id: baseId }, signal),
  pauseAgent: (baseId: number, id: number) => api.post<{ agent: AiAgent }>(`/ai-agents/${id}/pause`, { base_id: baseId }),
  resumeAgent: (baseId: number, id: number) => api.post<{ agent: AiAgent }>(`/ai-agents/${id}/resume`, { base_id: baseId }),
  replyAgent: (baseId: number, signal?: AbortSignal) => api.get<{ settings: ReplyAgentSettings }>("/ai-sdr/settings", { base_id: baseId }, signal),
  setReplyAgent: (baseId: number, on: boolean) => api.put<{ settings: ReplyAgentSettings }>("/ai-sdr/settings", { base_id: baseId, is_enabled: on }),

  leaPlans: (baseId: number, signal?: AbortSignal) => api.get<{ plans: LeaPlan[] }>(`/lea/plans/${baseId}`, undefined, signal),
  confirmPlan: (baseId: number, id: number) => api.post<{ plan: LeaPlan }>(`/lea/plans/${baseId}/${id}/confirm`),
  stopPlan: (baseId: number, id: number) => api.post<{ plan: LeaPlan }>(`/lea/plans/${baseId}/${id}/stop`),
  /** One turn with Lea (no credits; rate limited). Proposals come back as text and cards; nothing runs from here. */
  leaChat: (baseId: number, messages: LeaMessage[]) => request<LeaReply>(`/lea/chat/${baseId}`, { method: "POST", body: { messages }, timeoutMs: LEA_TIMEOUT_MS }),
};
