import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack } from "expo-router";
import { userMessage } from "@/api/errors";
import { durationText, needsAttention, shareText, slaText } from "@/features/team/team";
import { useTeamReport } from "@/features/team/useTeam";
import { getIntlLocale, t } from "@/i18n";
import { count } from "@/lib/format";
import { useOnline } from "@/query/useOnline";
import { gutter, space } from "@/theme/tokens";
import type { TeamMember } from "@/types/team";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Card } from "@/ui/Card";
import { ListRow } from "@/ui/ListRow";
import { Screen } from "@/ui/Screen";
import { Divider, SectionHeader } from "@/ui/Section";
import { SegmentedControl } from "@/ui/SegmentedControl";
import { SkeletonList } from "@/ui/Skeleton";
import { ErrorState, OfflineBanner } from "@/ui/States";
import { Text } from "@/ui/Text";

type Days = 7 | 30 | 90;

/**
 * How the team follows up on the leads they're given (the web's Reports → Team): who was contacted, how fast, who
 * slipped, and what each person did. A manager sees everyone; anyone else sees their own numbers.
 */
export default function TeamReportScreen() {
  const online = useOnline();
  const locale = getIntlLocale();
  const [days, setDays] = useState<Days>(30);
  const report = useTeamReport(days);
  const r = report.data;

  return (
    <>
      <Stack.Screen options={{ title: r?.scope === "me" ? t("team.titleMe") : t("team.title") }} />
      <Screen refreshing={report.isRefetching} onRefresh={() => void report.refetch()}>
        {!online ? <OfflineBanner /> : null}
        <View style={styles.controls}>
          <SegmentedControl<`${Days}`>
            size="sm"
            value={`${days}`}
            onChange={(v) => setDays(Number(v) as Days)}
            options={[
              { key: "7", label: t("today.last7") },
              { key: "30", label: t("today.last30") },
              { key: "90", label: t("today.last90") },
            ]}
          />
        </View>
        {!r ? (
          report.isError ? (
            <ErrorState offline={!online} message={online ? userMessage(report.error) : undefined} onRetry={() => void report.refetch()} />
          ) : (
            <View style={styles.pad}>
              <SkeletonList rows={6} />
            </View>
          )
        ) : (
          <>
            <View style={[styles.pad, styles.grid]}>
              {[
                { label: t("team.assigned"), value: count(r.totals.assigned, locale), fact: t("team.stillWaiting", { n: count(r.totals.waiting, locale) }) },
                { label: t("team.contacted"), value: shareText(r.totals.contacted, r.totals.assigned), fact: t("team.people", { n: count(r.totals.contacted, locale) }) },
                { label: t("team.inTime", { time: slaText(r.settings.sla_hours) }), value: shareText(r.totals.contacted_in_time, r.totals.assigned), fact: t("team.median", { time: durationText(r.totals.median_first_contact_minutes) }) },
                { label: t("team.late"), value: count(r.totals.overdue, locale), fact: t("team.overdueTasks", { n: count(r.totals.overdue_tasks, locale) }), warn: r.totals.overdue > 0 },
                { label: t("team.attempts"), value: count(r.totals.attempts, locale), fact: t("team.oneTry", { n: count(r.totals.one_attempt_only ?? 0, locale) }) },
                { label: t("team.held"), value: count(r.totals.meetings_held, locale), fact: t("team.bookedWon", { booked: count(r.totals.meetings_booked, locale), won: count(r.totals.won, locale) }) },
              ].map((s) => (
                <Card key={s.label} style={styles.stat}>
                  <Text variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit tone={s.warn ? "danger" : "default"}>
                    {s.value}
                  </Text>
                  <Text variant="footnote" weight="semibold" numberOfLines={2}>
                    {s.label}
                  </Text>
                  <Text variant="caption" tone="muted" numberOfLines={1}>
                    {s.fact}
                  </Text>
                </Card>
              ))}
            </View>
            <Text variant="footnote" tone="muted" style={styles.note}>
              {t("team.note")}
            </Text>
            <SectionHeader title={r.scope === "team" ? t("team.byPerson") : t("team.you")} count={r.scope === "team" ? r.members.length : undefined} />
            <Card padded={false} style={styles.card}>
              {r.members.length === 0 ? (
                <ListRow title={t("team.nobody")} />
              ) : (
                [...r.members]
                  .sort((a, b) => Number(needsAttention(b)) - Number(needsAttention(a)) || b.assigned - a.assigned)
                  .map((m, i) => (
                    <View key={m.user_id}>
                      {i > 0 ? <Divider inset={gutter + 36 + space.md} /> : null}
                      <MemberRow member={m} locale={locale} />
                    </View>
                  ))
              )}
            </Card>
            <View style={styles.footer} />
          </>
        )}
      </Screen>
    </>
  );
}

/** One person: their follow-up line, what they did, and a flag when something slipped. */
function MemberRow({ member: m, locale }: { member: TeamMember; locale: string }) {
  const flags = [
    m.overdue > 0 ? t("team.flagLate", { n: m.overdue }) : null,
    m.overdue_tasks > 0 ? t("team.flagTasks", { n: m.overdue_tasks }) : null,
    m.meetings_need_outcome > 0 ? t("team.flagOutcome", { n: m.meetings_need_outcome }) : null,
  ].filter((x): x is string => Boolean(x));
  return (
    <View>
      <ListRow
        title={m.name}
        subtitle={t("team.memberLine", { contacted: count(m.contacted, locale), assigned: count(m.assigned, locale), median: durationText(m.median_first_contact_minutes), held: count(m.meetings_held, locale), won: count(m.won, locale) })}
        subtitleLines={2}
        leading={<Avatar name={m.name} size={36} />}
      />
      <View style={styles.more}>
        <Text variant="footnote" tone="muted">
          {t("team.activityLine", { calls: count(m.activity.calls, locale), messages: count(m.activity.messages, locale), notes: count(m.activity.notes, locale) })}
        </Text>
        {flags.length ? (
          <View style={styles.flags}>
            {flags.map((f) => (
              <Badge key={f} label={f} tone="warning" />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: gutter, paddingTop: space.sm },
  pad: { paddingHorizontal: gutter, paddingTop: space.lg },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  stat: { width: "48%", flexGrow: 1, gap: 2 },
  note: { paddingHorizontal: gutter, paddingTop: space.sm },
  card: { marginHorizontal: gutter },
  more: { gap: space.sm, paddingStart: gutter + 36 + space.md, paddingEnd: gutter, paddingBottom: space.md, marginTop: -space.xs },
  flags: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  footer: { height: space.huge },
});
