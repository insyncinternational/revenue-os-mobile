import { ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { callsApi } from "@/api/calls";
import { userMessage } from "@/api/errors";
import { dial } from "@/features/contacts/callFollowUp";
import { getIntlLocale, t } from "@/i18n";
import { relativeTime } from "@/lib/format";
import { keys } from "@/query/keys";
import { useActiveBaseId, useCan } from "@/session/workspace";
import { useTheme } from "@/theme/ThemeProvider";
import { gutter, radius, space } from "@/theme/tokens";
import { Button } from "@/ui/Button";
import { Phone, RefreshCw, X } from "@/ui/icons";
import { IconButton } from "@/ui/IconButton";
import { SkeletonList } from "@/ui/Skeleton";
import { ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { useToast } from "@/ui/Toast";

/**
 * Before a call: why now, the goal, an opening line, questions to ask and how to answer likely objections. Made by
 * the workspace's own AI key (no credits) and kept 6 hours on the server; Refresh makes a new one.
 */
export default function CallBrief() {
  const { leadId: raw, name = "", phone = "" } = useLocalSearchParams<{ leadId: string; name?: string; phone?: string }>();
  const leadId = Number(raw) || 0;
  const baseId = useActiveBaseId() ?? 0;
  const { colors } = useTheme();
  const locale = getIntlLocale();
  const qc = useQueryClient();
  const canRefresh = useCan("contacts_create");
  const key = keys.contacts.brief(baseId, leadId);
  const brief = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => callsApi.brief(baseId, leadId, false, signal),
    enabled: baseId > 0 && leadId > 0,
    staleTime: 30 * 60_000,
    retry: false,
    meta: { persist: false },
  });
  const toast = useToast();
  const remake = useMutation({
    mutationFn: () => callsApi.brief(baseId, leadId, true),
    onSuccess: (fresh) => qc.setQueryData(key, fresh),
    onError: (e) => toast.show(userMessage(e), { kind: "error" }),
  });
  const b = brief.data;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="headline" accessibilityRole="header" numberOfLines={1}>
            {t("brief.title")}
          </Text>
          {name ? (
            <Text variant="footnote" tone="muted" numberOfLines={1}>
              {name}
            </Text>
          ) : null}
        </View>
        {b && canRefresh ? <IconButton icon={RefreshCw} label={t("brief.refresh")} disabled={remake.isPending} onPress={() => remake.mutate()} /> : null}
        <IconButton icon={X} label={t("common.close")} onPress={() => router.back()} />
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {brief.isPending || remake.isPending ? (
          <View style={styles.gap}>
            <Text variant="footnote" tone="muted">
              {t("brief.making")}
            </Text>
            <SkeletonList rows={5} />
          </View>
        ) : !b ? (
          <ErrorState message={userMessage(brief.error)} onRetry={() => void brief.refetch()} />
        ) : (
          <>
            {b.call_goal ? <Section label={t("brief.goal")} items={[b.call_goal]} /> : null}
            {b.suggested_opening ? (
              <View style={[styles.quote, { backgroundColor: colors.primarySubtle, borderColor: colors.primaryBorder }]}>
                <Text variant="caption" tone="muted">
                  {t("brief.opening")}
                </Text>
                <Text variant="body" selectable>
                  {b.suggested_opening}
                </Text>
              </View>
            ) : null}
            {b.signals.length ? <Section label={t("brief.whyNow")} items={b.signals.map((s) => [s.title, s.why_now].filter(Boolean).join(": "))} /> : null}
            {b.person_summary ? <Section label={t("brief.person")} items={[b.person_summary]} /> : null}
            {b.company_brief ? <Section label={t("brief.company")} items={[b.company_brief]} /> : null}
            {b.discovery_questions?.length ? <Section label={t("brief.questions")} items={b.discovery_questions} bullets /> : null}
            {b.likely_objections?.length ? (
              <View style={styles.gap}>
                <Text variant="caption" tone="muted">
                  {t("brief.objections")}
                </Text>
                {b.likely_objections.map((o, i) => (
                  <View key={i} style={[styles.card, { backgroundColor: colors.surface }]}>
                    <Text variant="callout" weight="semibold" selectable>
                      {o.objection}
                    </Text>
                    <Text variant="body" tone="secondary" selectable>
                      {o.response}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {b.pain_points?.length ? <Section label={t("brief.painPoints")} items={b.pain_points} bullets /> : null}
            {b.to_confirm?.length ? <Section label={t("brief.toConfirm")} items={b.to_confirm} bullets /> : null}
            <Text variant="footnote" tone="subtle">
              {t("brief.made", { when: relativeTime(b.generated_at, locale) })}
            </Text>
            {phone ? <Button label={t("contacts.call")} icon={Phone} size="lg" fullWidth onPress={() => dial(phone, leadId, name)} /> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ label, items, bullets }: { label: string; items: string[]; bullets?: boolean }) {
  return (
    <View style={styles.block}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      {items.map((x, i) => (
        <Text key={i} variant="body" selectable>
          {bullets ? `• ${x}` : x}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingLeft: gutter, paddingRight: space.sm, paddingTop: space.md, paddingBottom: space.sm },
  flex: { flex: 1, minWidth: 0 },
  list: { paddingHorizontal: gutter, paddingBottom: space.huge, gap: space.lg },
  gap: { gap: space.sm },
  block: { gap: 4 },
  quote: { borderRadius: radius.lg, borderWidth: 1, padding: space.md, gap: 4 },
  card: { borderRadius: radius.lg, padding: space.md, gap: 4 },
});
