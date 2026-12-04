import { StyleSheet, View } from "react-native";
import { aiApi } from "@/api/ai";
import { usePlanDecision, useLeaPlans } from "@/features/ai/useAi";
import { LeaCards } from "@/features/lea/LeaCards";
import { LeaChat, type LeaAnswer } from "@/features/lea/LeaChat";
import { t } from "@/i18n";
import { useActiveBaseId } from "@/session/workspace";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import { Button } from "@/ui/Button";
import { Text } from "@/ui/Text";

/**
 * Ask Lea about this workspace: who to call, what's waiting, how a campaign is doing. Plans she proposes for a
 * goal that fell behind wait above the chat for a yes. Actions she suggests are confirmed on the web.
 */
export default function LeaScreen() {
  const baseId = useActiveBaseId() ?? 0;
  const ask = async (messages: { role: "user" | "assistant"; content: string }[]): Promise<LeaAnswer> => {
    const r = await aiApi.leaChat(baseId, messages);
    const cards = (r.cards ?? []).filter(Boolean);
    const webOnly = r.action && r.action.type !== "navigate";
    return {
      reply: r.reply,
      choices: r.choices?.options.map((o) => o.label).slice(0, 4),
      extra:
        cards.length || webOnly ? (
          <View style={styles.extra}>
            {cards.length ? <LeaCards cards={cards} /> : null}
            {webOnly ? (
              <Text variant="caption" tone="muted">
                {t("lea.onWeb")}
              </Text>
            ) : null}
          </View>
        ) : undefined,
    };
  };
  return <LeaChat ask={ask} intro={t("lea.intro")} starters={[t("lea.start1"), t("lea.start2"), t("lea.start3")]} header={<Plans />} />;
}

/** Plans Lea proposed, waiting for a yes. */
function Plans() {
  const { colors } = useTheme();
  const plans = useLeaPlans();
  const decide = usePlanDecision();
  const list = plans.data ?? [];
  if (!list.length) return null;
  return (
    <View style={styles.plans}>
      {list.map((p) => (
        <View key={p.id} style={[styles.plan, { backgroundColor: colors.primarySubtle, borderColor: colors.primaryBorder }]}>
          <Text variant="callout" weight="semibold">
            {t("lea.suggests", { goal: p.goal })}
          </Text>
          {p.proposal_reason ? (
            <Text variant="footnote" tone="secondary">
              {p.proposal_reason}
            </Text>
          ) : null}
          {p.steps.slice(0, 5).map((s, i) => (
            <Text key={i} variant="footnote">{`${i + 1}. ${s.title}`}</Text>
          ))}
          <View style={styles.buttons}>
            <Button label={t("lea.confirmPlan")} size="sm" loading={decide.isPending && decide.variables?.id === p.id && decide.variables.confirm} onPress={() => decide.mutate({ id: p.id, confirm: true })} />
            <Button label={t("lea.dismissPlan")} size="sm" variant="ghost" onPress={() => decide.mutate({ id: p.id, confirm: false })} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  extra: { gap: space.sm, alignSelf: "stretch" },
  plans: { gap: space.sm },
  plan: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.xs + 2 },
  buttons: { flexDirection: "row", gap: space.sm, marginTop: space.xs },
});
