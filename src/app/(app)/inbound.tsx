import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { userMessage } from "@/api/errors";
import { useWorkspaceMembers } from "@/features/contacts/useContacts";
import { inboundName, inboundState } from "@/features/team/team";
import { useInbound, useInboundChange, useInboundCreateLead } from "@/features/team/useTeam";
import { getIntlLocale, t } from "@/i18n";
import { afterDialogCloses } from "@/lib/confirm";
import { relativeTime } from "@/lib/format";
import { openContact, openConversation } from "@/lib/navigate";
import { useOnline } from "@/query/useOnline";
import { useSession } from "@/session/sessionStore";
import { useCan } from "@/session/workspace";
import { useTheme } from "@/theme/ThemeProvider";
import { gutter, radius, space } from "@/theme/tokens";
import type { InboundItem, InboundStatus } from "@/types/team";
import { Badge } from "@/ui/Badge";
import { FilterChips } from "@/ui/Chip";
import { showDialog, type DialogAction } from "@/ui/Dialog";
import { IconButton } from "@/ui/IconButton";
import { Inbox, MoreHorizontal } from "@/ui/icons";
import { PressableScale } from "@/ui/PressableScale";
import { PullRefresh } from "@/ui/PullRefresh";
import { SegmentedControl } from "@/ui/SegmentedControl";
import { DelayedFallback, SkeletonList } from "@/ui/Skeleton";
import { EmptyState, ErrorState, OfflineBanner } from "@/ui/States";
import { Text } from "@/ui/Text";

type Who = "everyone" | "mine";

/**
 * People who reached out on their own (website chat, forms, social messages) in the last 30 days, and whether
 * someone has answered them yet. Tap opens the conversation or contact; the "…" button assigns, marks handled, or
 * makes a contact.
 */
export default function InboundScreen() {
  const { colors } = useTheme();
  const online = useOnline();
  const locale = getIntlLocale();
  const me = useSession((s) => s.user?.id ?? null);
  const canEdit = useCan("contacts_edit");
  const canCreate = useCan("contacts_create");
  const [status, setStatus] = useState<InboundStatus>("needs_follow_up");
  const [who, setWho] = useState<Who>("everyone");
  const list = useInbound(status, who === "mine");
  const members = useWorkspaceMembers(canEdit).data ?? [];
  const nameOf = (id: number | null) => (id == null ? null : id === me ? t("inbound.you") : (members.find((m) => m.id === id)?.name || null));

  const change = useInboundChange((c) =>
    c.kind === "handled" ? (c.value ? t("inbound.markedHandled") : t("inbound.markedOpen")) : c.userId ? t("inbound.assignedTo", { name: nameOf(c.userId) ?? "" }) : t("inbound.unassigned"),
  );
  const createLead = useInboundCreateLead();

  const open = (item: InboundItem) => {
    if (item.conversation_id) return openConversation(item.conversation_id);
    if (item.lead_id) return openContact(item.lead_id);
    actions(item);
  };

  const assignTo = (item: InboundItem) =>
    showDialog({
      title: t("inbound.assignTitle"),
      actions: [
        ...members.slice(0, 8).map((m): DialogAction => ({ label: m.id === me ? t("inbound.toMe") : m.name || m.email, onPress: () => change.mutate({ item, kind: "assign", userId: m.id }) })),
        ...(item.assignee_user_id ? [{ label: t("inbound.unassign"), onPress: () => change.mutate({ item, kind: "assign", userId: null }) }] : []),
        { label: t("common.cancel"), style: "cancel" },
      ],
    });

  const actions = (item: InboundItem) => {
    const list: DialogAction[] = [];
    if (item.conversation_id) list.push({ label: t("inbound.openConversation"), onPress: () => openConversation(item.conversation_id!) });
    if (item.lead_id) list.push({ label: t("inbound.openContact"), onPress: () => openContact(item.lead_id!) });
    else if (canCreate) list.push({ label: t("inbound.createContact"), onPress: () => createLead.mutate(item, { onSuccess: (r) => openContact(r.lead_id) }) });
    if (canEdit) {
      if (item.assignee_user_id !== me && me) list.push({ label: t("inbound.toMe"), onPress: () => change.mutate({ item, kind: "assign", userId: me }) });
      if (members.length > 1) list.push({ label: t("inbound.assignOther"), onPress: () => void afterDialogCloses().then(() => assignTo(item)) });
      if (item.handled_at) list.push({ label: t("inbound.markOpen"), onPress: () => change.mutate({ item, kind: "handled", value: false }) });
      else if (!item.worked) list.push({ label: t("inbound.markHandled"), onPress: () => change.mutate({ item, kind: "handled", value: true }) });
    }
    showDialog({ title: inboundName(item), actions: [...list, { label: t("common.cancel"), style: "cancel" }] });
  };

  const counts = list.data?.counts;
  const items = list.data?.items ?? [];

  return (
    <>
      <Stack.Screen options={{ title: t("inbound.title") }} />
      <View style={[styles.fill, { backgroundColor: colors.background }]}>
        {!online ? <OfflineBanner /> : null}
        <FlashList
          data={items}
          keyExtractor={(i) => i.key}
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={<PullRefresh busy={list.isRefetching} onRefresh={() => void list.refetch()} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <FilterChips<InboundStatus>
                value={status}
                onChange={setStatus}
                options={[
                  { key: "needs_follow_up", label: t("inbound.needsFollowUp"), count: counts?.needs_follow_up || undefined },
                  { key: "followed_up", label: t("inbound.followedUp") },
                  { key: "all", label: t("inbound.all") },
                ]}
              />
              <View style={styles.who}>
                <SegmentedControl<Who>
                  size="sm"
                  value={who}
                  onChange={setWho}
                  options={[
                    { key: "everyone", label: t("inbound.everyone") },
                    { key: "mine", label: counts ? t("inbound.mineCount", { n: counts.mine }) : t("inbound.mine") },
                  ]}
                />
              </View>
            </View>
          }
          ListEmptyComponent={
            list.isPending ? (
              <DelayedFallback>
                <SkeletonList rows={5} />
              </DelayedFallback>
            ) : list.isError ? (
              <ErrorState offline={!online} message={online ? userMessage(list.error) : undefined} onRetry={() => void list.refetch()} />
            ) : (
              <EmptyState icon={Inbox} title={status === "needs_follow_up" ? t("inbound.allAnswered") : t("inbound.none")} message={t("inbound.emptyMessage")} />
            )
          }
          ListFooterComponent={<View style={styles.footer} />}
          renderItem={({ item }) => {
            const state = inboundState(item);
            const owner = nameOf(item.assignee_user_id);
            return (
              <View style={[styles.row, { backgroundColor: colors.surface }]}>
                <PressableScale onPress={() => open(item)} onLongPress={() => actions(item)} scaleTo={0.985} style={styles.main} accessibilityHint={t("inbound.rowHint")}>
                  <View style={styles.titleLine}>
                    <Text variant="callout" weight="semibold" numberOfLines={1} style={styles.flex}>
                      {inboundName(item)}
                    </Text>
                    <Text variant="caption" tone="muted" numeric>
                      {relativeTime(item.arrived_at, locale)}
                    </Text>
                  </View>
                  <Text variant="footnote" tone="muted" numberOfLines={1}>
                    {[item.source_label, item.company && item.company !== item.name ? item.company : null, owner ? t("inbound.owner", { name: owner }) : null].filter(Boolean).join(" · ")}
                  </Text>
                  {item.detail ? (
                    <Text variant="subhead" numberOfLines={2}>
                      {item.detail}
                    </Text>
                  ) : null}
                  <View style={styles.badges}>
                    <Badge label={state.label} tone={state.tone} />
                  </View>
                </PressableScale>
                <IconButton icon={MoreHorizontal} label={t("inbound.actions")} onPress={() => actions(item)} />
              </View>
            );
          }}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { paddingTop: space.sm, paddingBottom: space.md, gap: space.md },
  who: { paddingHorizontal: gutter },
  row: { flexDirection: "row", alignItems: "flex-start", marginHorizontal: gutter, marginBottom: space.sm, borderRadius: radius.lg, paddingEnd: space.xs, paddingTop: space.xs },
  main: { flex: 1, minWidth: 0, gap: 3, padding: space.md, paddingEnd: space.xs },
  titleLine: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
  badges: { flexDirection: "row", marginTop: space.xs },
  footer: { height: space.huge },
});
