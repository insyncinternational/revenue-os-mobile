import { Linking, StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { callsApi } from "@/api/calls";
import { userMessage } from "@/api/errors";
import { callLength, callOutcomeLabel, callResultOf, speakerLabel, transcriptLines } from "@/features/calls/calls";
import { getIntlLocale, t } from "@/i18n";
import { dateTime } from "@/lib/format";
import { openContact } from "@/lib/navigate";
import { keys } from "@/query/keys";
import { useActiveBaseId } from "@/session/workspace";
import { useTheme } from "@/theme/ThemeProvider";
import { gutter, radius, space } from "@/theme/tokens";
import { useAreaHeaderStyle } from "@/ui/Backdrop";
import { Badge } from "@/ui/Badge";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { PlayCircle, UserRound } from "@/ui/icons";
import { Reveal } from "@/ui/Reveal";
import { Screen } from "@/ui/Screen";
import { DelayedFallback, SkeletonList } from "@/ui/Skeleton";
import { ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";

/**
 * One call's result: when and how long, what the AI made of it (summary, next step, what to do, pain points,
 * objections) and the transcript. Works for AI campaign calls and for calls logged with notes from the phone.
 */
export default function CallScreen() {
  const { id: raw, source = "campaign", name = "" } = useLocalSearchParams<{ id: string; source?: "campaign" | "notes"; name?: string }>();
  const id = Number(raw) || 0;
  const baseId = useActiveBaseId() ?? 0;
  const { colors } = useTheme();
  const locale = getIntlLocale();
  const headerStyle = useAreaHeaderStyle("contacts");
  const query = useQuery({
    queryKey: keys.contacts.call(baseId, source, id),
    queryFn: async ({ signal }) => {
      if (source === "notes") {
        const { session: s } = await callsApi.session(baseId, id, signal);
        return { leadId: s.lead_id, startedAt: s.started_at, seconds: s.duration_seconds, status: s.call_status, result: callResultOf(s.analysis), notes: s.notes?.trim() || null, transcript: s.transcript, recordingUrl: null };
      }
      const { call, analysis } = await callsApi.analysis(id, signal);
      // Only a public link opens on the phone; the server's own audio path needs the signed-in session.
      const recordingUrl = call.recording_url && /^https:\/\//.test(call.recording_url) ? call.recording_url : null;
      return { leadId: call.lead_id, startedAt: call.started_at, seconds: call.duration_seconds, status: call.status, result: callResultOf(analysis), notes: null, transcript: call.transcript, recordingUrl };
    },
    enabled: baseId > 0 && id > 0,
    staleTime: 5 * 60_000,
    meta: { persist: false },
  });
  const d = query.data;
  const lines = transcriptLines(d?.transcript);
  const r = d?.result;
  const outcome = callOutcomeLabel(r?.outcome);
  const facts = d ? [d.startedAt ? dateTime(d.startedAt, locale) : null, callLength(d.seconds)].filter(Boolean).join(" · ") : "";

  return (
    <>
      <Stack.Screen options={{ title: "", headerStyle }} />
      <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
        {!d ? (
          query.isPending ? (
            <DelayedFallback>
              <View style={styles.pad}>
                <SkeletonList rows={4} />
              </View>
            </DelayedFallback>
          ) : (
            <View style={styles.pad}>
              <ErrorState message={userMessage(query.error)} onRetry={() => void query.refetch()} />
            </View>
          )
        ) : (
          <View style={styles.body}>
            <View style={styles.head}>
              <Text variant="largeTitle" accessibilityRole="header" numberOfLines={2}>
                {name ? t("calls.with", { name }) : source === "notes" ? t("calls.loggedCall") : t("calls.aiCall")}
              </Text>
              {facts ? (
                <Text variant="callout" tone="muted">
                  {facts}
                </Text>
              ) : null}
              <View style={styles.badges}>
                <Badge label={source === "notes" ? t("calls.loggedCall") : t("calls.aiCall")} tone="neutral" />
                {outcome ? <Badge label={outcome} tone="brand" /> : null}
                {r?.qualification_score != null ? <Badge label={t("calls.score", { score: r.qualification_score })} tone="neutral" /> : null}
              </View>
              <View style={styles.actions}>
                {d.recordingUrl ? <Button label={t("calls.listen")} icon={PlayCircle} size="sm" onPress={() => void Linking.openURL(d.recordingUrl!)} /> : null}
                {d.leadId ? <Button label={t("calls.openContact")} icon={UserRound} size="sm" variant="secondary" onPress={() => openContact(d.leadId!)} /> : null}
              </View>
            </View>

            {!r && !d.notes && !lines.length ? (
              <Card>
                <Text variant="callout" tone="secondary">
                  {t("calls.noResult")}
                </Text>
              </Card>
            ) : null}

            {r?.summary || r?.next_action ? (
              <Reveal index={0}>
                <Card contentStyle={styles.gap}>
                  {r.summary ? <Block label={t("calls.summary")} text={r.summary} /> : null}
                  {r.next_action ? <Block label={t("calls.nextStep")} text={r.next_action} /> : null}
                </Card>
              </Reveal>
            ) : null}

            {r && (r.action_items.length || r.pain_points.length || r.objections.length) ? (
              <Reveal index={1}>
                <Card contentStyle={styles.gap}>
                  {r.action_items.length ? <List label={t("calls.todo")} items={r.action_items.map((a) => [a.task, a.owner, a.due].filter(Boolean).join(" · "))} /> : null}
                  {r.pain_points.length ? <List label={t("calls.painPoints")} items={r.pain_points} /> : null}
                  {r.objections.length ? <List label={t("calls.objections")} items={r.objections} /> : null}
                </Card>
              </Reveal>
            ) : null}

            {d.notes ? (
              <Card>
                <Block label={t("calls.notes")} text={d.notes} />
              </Card>
            ) : null}

            {lines.length ? (
              <View style={styles.gap}>
                <Text variant="headline" accessibilityRole="header">
                  {t("calls.transcript")}
                </Text>
                {lines.map((l, i) => {
                  const them = l.role === "user";
                  return (
                    <View key={i} style={[styles.line, { backgroundColor: them ? colors.surface : colors.surfaceSecondary, alignSelf: them ? "flex-start" : "flex-end" }]}>
                      {l.role ? (
                        <Text variant="caption" tone="muted">
                          {speakerLabel(l.role, name)}
                        </Text>
                      ) : null}
                      <Text variant="body" selectable>
                        {l.message}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        )}
      </Screen>
    </>
  );
}

function Block({ label, text }: { label: string; text: string }) {
  return (
    <View style={styles.block}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="body" selectable>
        {text}
      </Text>
    </View>
  );
}

function List({ label, items }: { label: string; items: string[] }) {
  return (
    <View style={styles.block}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      {items.map((x, i) => (
        <Text key={i} variant="body" selectable>
          {`• ${x}`}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: gutter, paddingTop: space.xl },
  body: { paddingHorizontal: gutter, gap: space.md, paddingBottom: space.xxl },
  head: { gap: space.xs + 2, paddingTop: space.md, paddingBottom: space.md },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: space.xs + 2, marginTop: space.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm },
  gap: { gap: space.md },
  block: { gap: 4 },
  line: { maxWidth: "88%", borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2 },
});
