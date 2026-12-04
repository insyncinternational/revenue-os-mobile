import { StyleSheet, Switch, View } from "react-native";
import { userMessage } from "@/api/errors";
import { useAiAgents, useToggleAgent } from "@/features/ai/useAi";
import { t, type TranslationKey } from "@/i18n";
import { useCan, useModuleEnabled } from "@/session/workspace";
import { useTheme } from "@/theme/ThemeProvider";
import { gutter, space } from "@/theme/tokens";
import type { AiAgent } from "@/types/ai";
import { Badge } from "@/ui/Badge";
import { Card } from "@/ui/Card";
import { Bot, ICON_STROKE, MessageCircle } from "@/ui/icons";
import { Screen } from "@/ui/Screen";
import { Divider, SectionHeader } from "@/ui/Section";
import { DelayedFallback, SkeletonList } from "@/ui/Skeleton";
import { ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";

/**
 * The workspace's AI agents, each on or off: the built-in Reply Agent first, then the agents built on the web.
 * Owners and admins switch them; everyone else sees which are working. Drafts are finished on the web.
 */
export default function AiAgentsScreen() {
  const { agents, reply } = useAiAgents();
  const canManage = useCan("ai_agents_manage");
  // The Reply Agent has its own permission, and can't be switched while its module is locked (plan or agency).
  const replyAllowed = useCan("reply_agent_manage");
  const replyModuleOn = useModuleEnabled("ai_sdr");
  const canReply = replyAllowed && replyModuleOn;
  const toggle = useToggleAgent();
  const list = agents.data ?? [];

  return (
    <Screen onRefresh={() => void Promise.all([agents.refetch(), reply.refetch()])} refreshing={agents.isRefetching || reply.isRefetching}>
      <Text variant="footnote" tone="muted" style={styles.intro}>
        {canManage || canReply ? t("ai.intro") : t("ai.introViewOnly")}
      </Text>
      {reply.data ? (
        <Card padded={false} style={styles.card}>
          <AgentRow
            name={t("ai.replyAgent")}
            detail={t("ai.replyAgentHint")}
            badge={t("ai.builtIn")}
            icon="reply"
            on={reply.data.is_enabled}
            onToggle={canReply ? (on) => toggle.mutate({ id: "reply", on, name: t("ai.replyAgent") }) : undefined}
          />
        </Card>
      ) : null}

      <SectionHeader title={t("ai.yourAgents")} count={list.length} />
      {agents.isPending ? (
        <DelayedFallback>
          <SkeletonList rows={3} />
        </DelayedFallback>
      ) : agents.error ? (
        <ErrorState message={userMessage(agents.error)} onRetry={() => void agents.refetch()} />
      ) : list.length === 0 ? (
        <Text variant="callout" tone="secondary" style={styles.intro}>
          {t("ai.none")}
        </Text>
      ) : (
        <Card padded={false} style={styles.card}>
          {list.map((a, i) => (
            <View key={a.id}>
              {i > 0 ? <Divider inset={gutter + 36 + space.md} /> : null}
              <AgentRow
                name={a.name}
                detail={a.description}
                badge={t(STATUS[a.status])}
                icon="agent"
                on={a.status === "published"}
                // A draft has never been published: that happens in the builder on the web.
                onToggle={canManage && a.status !== "draft" ? (on) => toggle.mutate({ id: a.id, on, name: a.name }) : undefined}
              />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const STATUS: Record<AiAgent["status"], TranslationKey> = { published: "ai.on", paused: "ai.off", draft: "ai.draft" };

function AgentRow({ name, detail, badge, icon, on, onToggle }: { name: string; detail: string | null; badge: string; icon: "reply" | "agent"; on: boolean; onToggle?: (on: boolean) => void }) {
  const { colors } = useTheme();
  const Icon = icon === "reply" ? MessageCircle : Bot;
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceSecondary }]}>
        <Icon size={18} color={colors.text} strokeWidth={ICON_STROKE} />
      </View>
      <View style={styles.flex}>
        <View style={styles.title}>
          <Text variant="callout" weight="semibold" numberOfLines={1} style={styles.shrink}>
            {name}
          </Text>
          <Badge label={badge} tone={on ? "success" : "neutral"} />
        </View>
        {detail ? (
          <Text variant="footnote" tone="muted" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {onToggle ? (
        <Switch value={on} onValueChange={onToggle} accessibilityLabel={name} trackColor={{ true: colors.primaryFill, false: colors.borderStrong }} ios_backgroundColor={colors.borderStrong} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: gutter, paddingTop: space.sm, paddingBottom: space.md },
  card: { marginHorizontal: gutter },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1, minWidth: 0, gap: 4 },
  title: { flexDirection: "row", alignItems: "center", gap: space.sm },
  shrink: { flexShrink: 1 },
});
