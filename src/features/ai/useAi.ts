import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { aiApi } from "@/api/ai";
import { userMessage } from "@/api/errors";
import { t } from "@/i18n";
import { haptics } from "@/lib/haptics";
import { useActiveBaseId } from "@/session/workspace";
import type { AiAgent, LeaPlan, ReplyAgentSettings } from "@/types/ai";
import { useToast } from "@/ui/Toast";

export const aiKeys = {
  agents: (baseId: number) => ["ai", baseId, "agents"] as const,
  replyAgent: (baseId: number) => ["ai", baseId, "replyAgent"] as const,
  plans: (baseId: number) => ["ai", baseId, "plans"] as const,
};

export function useAiAgents() {
  const baseId = useActiveBaseId() ?? 0;
  const agents = useQuery({ queryKey: aiKeys.agents(baseId), queryFn: ({ signal }) => aiApi.agents(baseId, signal).then((r) => r.agents), enabled: baseId > 0, staleTime: 60_000 });
  const reply = useQuery({ queryKey: aiKeys.replyAgent(baseId), queryFn: ({ signal }) => aiApi.replyAgent(baseId, signal).then((r) => r.settings), enabled: baseId > 0, staleTime: 60_000 });
  return { agents, reply };
}

/** Turns an agent (or the built-in Reply Agent, id "reply") on or off; the switch moves at once. */
export function useToggleAgent() {
  const baseId = useActiveBaseId() ?? 0;
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async ({ id, on }: { id: number | "reply"; on: boolean; name: string }) => {
      if (id === "reply") return aiApi.setReplyAgent(baseId, on);
      return on ? aiApi.resumeAgent(baseId, id) : aiApi.pauseAgent(baseId, id);
    },
    onMutate: async ({ id, on }) => {
      if (id === "reply") {
        await qc.cancelQueries({ queryKey: aiKeys.replyAgent(baseId) });
        const before = qc.getQueryData<ReplyAgentSettings>(aiKeys.replyAgent(baseId));
        if (before) qc.setQueryData(aiKeys.replyAgent(baseId), { ...before, is_enabled: on });
        return { reply: before };
      }
      await qc.cancelQueries({ queryKey: aiKeys.agents(baseId) });
      const before = qc.getQueryData<AiAgent[]>(aiKeys.agents(baseId));
      if (before) qc.setQueryData(aiKeys.agents(baseId), before.map((a) => (a.id === id ? { ...a, status: on ? ("published" as const) : ("paused" as const) } : a)));
      return { agents: before };
    },
    onSuccess: (_r, v) => {
      haptics.success();
      toast.show(v.on ? t("ai.turnedOn", { name: v.name }) : t("ai.turnedOff", { name: v.name }), { kind: "success" });
    },
    onError: (e, _v, ctx) => {
      if (ctx?.reply) qc.setQueryData(aiKeys.replyAgent(baseId), ctx.reply);
      if (ctx?.agents) qc.setQueryData(aiKeys.agents(baseId), ctx.agents);
      toast.show(userMessage(e), { kind: "error" });
    },
    onSettled: (_r, _e, v) => void qc.invalidateQueries({ queryKey: v.id === "reply" ? aiKeys.replyAgent(baseId) : aiKeys.agents(baseId) }),
  });
}

/** Plans Lea suggests (waiting for a yes) — shown on the Lea screen. */
export function useLeaPlans(enabled = true) {
  const baseId = useActiveBaseId() ?? 0;
  return useQuery({
    queryKey: aiKeys.plans(baseId),
    queryFn: ({ signal }) => aiApi.leaPlans(baseId, signal).then((r) => r.plans),
    enabled: enabled && baseId > 0,
    staleTime: 60_000,
    select: (plans: LeaPlan[]) => plans.filter((p) => p.status === "proposed"),
  });
}

export function usePlanDecision() {
  const baseId = useActiveBaseId() ?? 0;
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, confirm }: { id: number; confirm: boolean }) => (confirm ? aiApi.confirmPlan(baseId, id) : aiApi.stopPlan(baseId, id)),
    onSuccess: (_r, v) => {
      haptics.success();
      toast.show(v.confirm ? t("lea.planStarted") : t("lea.planDismissed"), { kind: "success" });
      void qc.invalidateQueries({ queryKey: aiKeys.plans(baseId) });
    },
    onError: (e) => toast.show(userMessage(e), { kind: "error" }),
  });
}
