import { useMemo } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { callsApi } from "@/api/calls";
import { contactsApi, type ContactFilter } from "@/api/contacts";
import { pipelineApi } from "@/api/pipeline";
import { userMessage } from "@/api/errors";
import { t } from "@/i18n";
import { haptics } from "@/lib/haptics";
import { keys } from "@/query/keys";
import { useSession } from "@/session/sessionStore";
import { useActiveBaseId } from "@/session/workspace";
import type { CallOutcome, Contact, ContactInput } from "@/types/contact";
import type { SendMessageInput } from "@/types/messaging";
import { ownerIdsAfter } from "./contact";
import { LEAD_STATUS_FIELD, leadStatusLabel, type LeadStatus } from "./enquiry";
import { useToast } from "@/ui/Toast";

export function useContactList(filter: ContactFilter) {
  const baseId = useActiveBaseId();
  const me = useSession((s) => s.user?.id ?? null);
  const query = useInfiniteQuery({
    queryKey: keys.contacts.list(baseId ?? 0, filter),
    queryFn: ({ pageParam, signal }) => contactsApi.list(baseId!, filter, pageParam, me, signal),
    enabled: baseId != null,
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.hasNextPage ? last.pagination.page + 1 : undefined),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
  const items = useMemo(() => {
    const seen = new Set<number>();
    return (query.data?.pages ?? []).flatMap((p) => p.leads).filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
  }, [query.data]);
  return { ...query, items, total: query.data?.pages[0]?.pagination.total ?? 0 };
}

/** Up to six contacts with the most recent activity (none without any), for the "Recently active" row. */
export function useRecentContacts(enabled: boolean) {
  const baseId = useActiveBaseId();
  return useQuery({
    queryKey: keys.contacts.recent(baseId ?? 0),
    queryFn: ({ signal }) => contactsApi.recent(baseId!, signal),
    enabled: enabled && baseId != null,
    staleTime: 60_000,
    select: (page) => page.leads.filter((c) => c.last_activity_at).slice(0, 6),
  });
}

/** The contact as the screen under a sheet already has it: never fetches (a sheet must not refetch what it edits). */
export function useCachedContact(id: number) {
  const baseId = useActiveBaseId() ?? 0;
  return useQuery({ queryKey: keys.contacts.detail(baseId, id), queryFn: ({ signal }) => contactsApi.get(id, signal), enabled: false });
}

/** One contact and everything around it; each part loads on its own so the screen fills in progressively. */
export function useContact(id: number) {
  const baseId = useActiveBaseId() ?? 0;
  const enabled = baseId > 0 && id > 0;
  const contact = useQuery({ queryKey: keys.contacts.detail(baseId, id), queryFn: ({ signal }) => contactsApi.get(id, signal), enabled, staleTime: 30_000 });
  const timeline = useQuery({ queryKey: keys.contacts.timeline(baseId, id), queryFn: ({ signal }) => contactsApi.timeline(baseId, id, signal), enabled, staleTime: 30_000, meta: { persist: false } });
  const tasks = useQuery({ queryKey: keys.contacts.tasks(baseId, id), queryFn: ({ signal }) => contactsApi.tasks(baseId, id, signal), enabled, staleTime: 30_000, meta: { persist: false } });
  const deals = useQuery({ queryKey: keys.contacts.deals(baseId, id), queryFn: ({ signal }) => contactsApi.deals(baseId, id, signal), enabled, staleTime: 60_000, meta: { persist: false } });
  return { contact, timeline, tasks, deals };
}

export function useSaveContact(id: number | null) {
  const baseId = useActiveBaseId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ContactInput): Promise<Contact> => (id ? (await contactsApi.update(id, input)).lead : (await contactsApi.create(baseId!, input)).lead),
    onSuccess: (saved) => {
      haptics.success();
      if (baseId != null) {
        qc.setQueryData(keys.contacts.detail(baseId, saved.id), (prev: Contact | undefined) => ({ ...prev, ...saved }));
        void qc.invalidateQueries({ queryKey: keys.contacts.all(baseId) });
      }
    },
  });
}

export function useAddNote(leadId: number) {
  const baseId = useActiveBaseId();
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: string) => contactsApi.addNote(baseId!, leadId, body),
    onSuccess: () => {
      haptics.success();
      toast.show(t("contacts.noteSaved"), { kind: "success" });
      if (baseId != null) void qc.invalidateQueries({ queryKey: keys.contacts.timeline(baseId, leadId) });
    },
    onError: (e) => toast.show(userMessage(e), { kind: "error" }),
  });
}

export function useLogCall(leadId: number) {
  const baseId = useActiveBaseId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { outcome: CallOutcome; label: string; notes: string }) => contactsApi.logCall(baseId!, leadId, v.outcome, v.label, v.notes),
    onSuccess: () => {
      haptics.success();
      if (baseId != null) {
        void qc.invalidateQueries({ queryKey: keys.contacts.timeline(baseId, leadId) });
        void qc.invalidateQueries({ queryKey: keys.contacts.all(baseId), refetchType: "none" });
        void qc.invalidateQueries({ queryKey: ["home", baseId] });
      }
    },
  });
}

/** The people a contact can belong to (the workspace's members, from the CRM bootstrap). */
export function useWorkspaceMembers(enabled = true) {
  const baseId = useActiveBaseId() ?? 0;
  return useQuery({
    queryKey: [...keys.pipeline.bootstrap(baseId), null],
    queryFn: ({ signal }) => pipelineApi.bootstrap(baseId, null, signal),
    enabled: enabled && baseId > 0,
    staleTime: 5 * 60_000,
    select: (b) => b.members,
  });
}

export type ContactFieldChange = { field: "status"; value: LeadStatus | null } | { field: "owner"; value: number | null; name: string };

/** Pure: the contact with a new lead status or owner (the server's reply has no owner object). */
function withField(prev: Contact, change: ContactFieldChange): Contact {
  if (change.field === "status") return { ...prev, custom_fields: { ...(prev.custom_fields ?? {}), [LEAD_STATUS_FIELD]: change.value } };
  return { ...prev, owner_id: change.value, owner_ids: ownerIdsAfter(prev, change.value), owner: change.value ? { id: change.value, name: change.name, email: "", avatar_url: null } : null };
}

/** Sets the lead status or the owner. Shown at once, and put back if the server refuses. */
export function useContactField(id: number) {
  const baseId = useActiveBaseId();
  const qc = useQueryClient();
  const toast = useToast();
  const key = keys.contacts.detail(baseId ?? 0, id);
  return useMutation({
    mutationFn: async (change: ContactFieldChange) =>
      (change.field === "status"
        ? contactsApi.setStatus(id, change.value)
        : // Everyone else on the contact stays on it (onMutate already worked out the list, from what was loaded).
          contactsApi.setOwners(id, qc.getQueryData<Contact>(key)?.owner_ids ?? (change.value ? [change.value] : []))
      ).then((r) => r.lead),
    onMutate: async (change) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<Contact>(key);
      if (before) qc.setQueryData(key, withField(before, change));
      return { before };
    },
    onSuccess: (_saved, change) => {
      haptics.success();
      if (baseId != null) void qc.invalidateQueries({ queryKey: keys.contacts.all(baseId), refetchType: "none" });
      toast.show(change.field === "status" ? t("contacts.statusSaved", { status: leadStatusLabel(change.value) }) : change.value ? t("contacts.ownerSaved", { name: change.name }) : t("contacts.ownerCleared"), { kind: "success" });
    },
    onError: (e, _change, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before);
      toast.show(userMessage(e), { kind: "error" });
    },
  });
}

/** A contact's calls (AI campaign calls and calls logged with notes), newest first. */
export function useCallHistory(leadId: number, enabled: boolean) {
  const baseId = useActiveBaseId() ?? 0;
  return useQuery({
    queryKey: keys.contacts.calls(baseId, leadId),
    queryFn: ({ signal }) => callsApi.history(baseId, leadId, signal),
    enabled: enabled && baseId > 0 && leadId > 0,
    staleTime: 60_000,
    meta: { persist: false },
  });
}

/** The workspace's own mailboxes and WhatsApp numbers. */
export function useMessagingChannels(enabled: boolean) {
  const baseId = useActiveBaseId() ?? 0;
  return useQuery({
    queryKey: keys.contacts.channels(baseId),
    queryFn: ({ signal }) => contactsApi.channels(baseId, signal).then((r) => r.channels),
    enabled: enabled && baseId > 0,
    staleTime: 5 * 60_000,
    meta: { persist: false },
  });
}

export function useSendMessage(leadId: number) {
  const baseId = useActiveBaseId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SendMessageInput) => contactsApi.send(baseId!, leadId, input),
    onSuccess: () => {
      haptics.success();
      if (baseId != null) {
        void qc.invalidateQueries({ queryKey: keys.contacts.timeline(baseId, leadId) });
        void qc.invalidateQueries({ queryKey: keys.inbox.all(baseId), refetchType: "none" });
      }
    },
  });
}

export function useRequestReview(leadId: number) {
  const baseId = useActiveBaseId();
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (channel: "email" | "whatsapp") => contactsApi.requestReview(baseId!, leadId, channel),
    onSuccess: () => {
      haptics.success();
      toast.show(t("contacts.reviewSent"), { kind: "success" });
      if (baseId != null) void qc.invalidateQueries({ queryKey: keys.contacts.timeline(baseId, leadId) });
    },
    onError: (e) => toast.show(userMessage(e), { kind: "error" }),
  });
}
