import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { teamApi } from "@/api/team";
import { userMessage } from "@/api/errors";
import { haptics } from "@/lib/haptics";
import { keys } from "@/query/keys";
import { useActiveBaseId } from "@/session/workspace";
import type { InboundItem, InboundPage, InboundStatus } from "@/types/team";
import { useToast } from "@/ui/Toast";

export function useTeamReport(days: number) {
  const baseId = useActiveBaseId() ?? 0;
  return useQuery({
    queryKey: keys.team.report(baseId, days),
    queryFn: ({ signal }) => teamApi.report(baseId, days, signal),
    enabled: baseId > 0,
    staleTime: 5 * 60_000,
    placeholderData: (prev) => prev,
    meta: { persist: false },
  });
}

/** People who reached out (website chat, forms, social) in the last 30 days, by follow-up state. */
export function useInbound(status: InboundStatus, mine: boolean, enabled = true) {
  const baseId = useActiveBaseId() ?? 0;
  return useQuery({
    queryKey: keys.inbound.list(baseId, status, mine),
    queryFn: ({ signal }) => teamApi.inbound(baseId, status, mine ? "me" : null, signal),
    enabled: enabled && baseId > 0,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
    meta: { persist: false },
  });
}

export type InboundChange = { item: InboundItem; kind: "handled"; value: boolean } | { item: InboundItem; kind: "assign"; userId: number | null };

/** Assign or mark handled. The row changes at once (and moves tab on the refetch); put back if the server refuses. */
export function useInboundChange(success: (c: InboundChange) => string) {
  const baseId = useActiveBaseId() ?? 0;
  const qc = useQueryClient();
  const toast = useToast();
  const all = keys.inbound.all(baseId);
  return useMutation({
    mutationFn: (c: InboundChange) => (c.kind === "handled" ? teamApi.handled(baseId, c.item.key, c.value) : teamApi.assign(baseId, c.item.key, c.userId)),
    onMutate: async (c) => {
      await qc.cancelQueries({ queryKey: all });
      const before = qc.getQueriesData<InboundPage>({ queryKey: all });
      qc.setQueriesData<InboundPage>({ queryKey: all }, (page) =>
        page
          ? {
              ...page,
              items: page.items.map((i) =>
                i.key !== c.item.key ? i : c.kind === "handled" ? { ...i, worked: c.value || Boolean(i.response_label && i.response_label !== "Marked handled"), handled_at: c.value ? new Date().toISOString() : null } : { ...i, assignee_user_id: c.userId },
              ),
            }
          : page,
      );
      return { before };
    },
    onSuccess: (_r, c) => {
      haptics.success();
      toast.show(success(c), { kind: "success" });
    },
    onError: (e, _c, ctx) => {
      for (const [key, data] of ctx?.before ?? []) qc.setQueryData(key, data);
      toast.show(userMessage(e), { kind: "error" });
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: all }),
  });
}

/** Makes a contact from an inbound person (or finds the one that exists). */
export function useInboundCreateLead() {
  const baseId = useActiveBaseId() ?? 0;
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (item: InboundItem) => teamApi.createLead(baseId, item.key),
    onSuccess: () => {
      haptics.success();
      void qc.invalidateQueries({ queryKey: keys.inbound.all(baseId) });
      void qc.invalidateQueries({ queryKey: keys.contacts.all(baseId), refetchType: "none" });
    },
    onError: (e) => toast.show(userMessage(e), { kind: "error" }),
  });
}
