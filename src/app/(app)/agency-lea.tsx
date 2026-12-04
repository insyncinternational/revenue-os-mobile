import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { agencyApi } from "@/api/agency";
import { AGENCY_LEA_PATHS } from "@/features/agency/agency";
import { openAgencyClient } from "@/features/agency/navigate";
import { useAgencyAction, useAgencyCan, useAgencyId } from "@/features/agency/useAgency";
import { LeaChat, type LeaAnswer } from "@/features/lea/LeaChat";
import { getIntlLocale, t } from "@/i18n";
import { confirm } from "@/lib/confirm";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import type { AgencyLeaReply } from "@/types/agency";
import { Button } from "@/ui/Button";
import { ChevronRight, ICON_STROKE } from "@/ui/icons";
import { PressableScale } from "@/ui/PressableScale";
import { Text } from "@/ui/Text";

type Gift = { client_id: number; client_name: string; lead_credits: number; ai_tokens?: number };

/** "500 lead credits", "2,000 AI tokens", or both. Exact numbers: this is what leaves the pool. */
function giftText(g: Gift): string {
  const fmt = (n: number) => new Intl.NumberFormat(getIntlLocale()).format(n);
  const credits = g.lead_credits > 0 ? t("agencyLea.credits", { count: fmt(g.lead_credits) }) : "";
  const tokens = (g.ai_tokens ?? 0) > 0 ? t("agencyLea.tokens", { count: fmt(g.ai_tokens ?? 0) }) : "";
  return credits && tokens ? t("agencyLea.both", { credits, tokens }) : credits || tokens;
}

/**
 * Ask Lea about the agency: which clients need attention, who is low on credits, how the month went. When she
 * suggests giving credits, nothing moves until you say yes.
 */
export default function AgencyLeaScreen() {
  const agencyId = useAgencyId();
  const canCredits = useAgencyCan("manage_credits");
  const ask = async (messages: { role: "user" | "assistant"; content: string }[]): Promise<LeaAnswer> => {
    const r = await agencyApi.leaChat(agencyId, messages);
    const hasExtra = (r.clients?.length ?? 0) > 0 || !!r.action;
    return { reply: r.reply, extra: hasExtra ? <Extra reply={r} canCredits={canCredits} /> : undefined };
  };
  return <LeaChat ask={ask} intro={t("agencyLea.intro")} starters={[t("agencyLea.start1"), t("agencyLea.start2"), t("agencyLea.start3")]} />;
}

function Extra({ reply, canCredits }: { reply: AgencyLeaReply; canCredits: boolean }) {
  const { colors } = useTheme();
  const a = reply.action;
  // Through the shared agency action so the pool, the client's balance and the activity log reload after.
  const allocate = useAgencyAction(
    (agencyId, g: Gift) => agencyApi.allocate(agencyId, { client_id: g.client_id, lead_credits: g.lead_credits, ai_tokens: g.ai_tokens || undefined, note: "Lea" }),
    { success: (_r, g) => t("agencyLea.givenWhat", { what: giftText(g), name: g.client_name }) }
  );
  const give = async (g: Gift) => {
    const ok = await confirm(t("agencyLea.giveWhatAsk", { what: giftText(g), name: g.client_name }), t("agencyLea.give"), t("common.cancel"));
    if (ok) allocate.mutate(g);
  };
  const path = a?.type === "navigate" ? AGENCY_LEA_PATHS[a.data.section] : undefined;
  return (
    <View style={styles.extra}>
      {reply.clients?.length ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {reply.clients.slice(0, 6).map((c) => (
            <PressableScale key={c.id} onPress={() => openAgencyClient(c.id)} accessibilityRole="button" accessibilityLabel={c.name} scaleTo={0.98} style={styles.row}>
              <View style={styles.flex}>
                <Text variant="footnote" weight="semibold" numberOfLines={1}>
                  {c.name}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {t("agencyLea.clientLine", { leads: c.leads, credits: c.credits_balance })}
                </Text>
              </View>
              <ChevronRight size={16} color={colors.textSubtle} strokeWidth={ICON_STROKE} />
            </PressableScale>
          ))}
        </View>
      ) : null}
      {a?.type === "give_credits" && (a.data.lead_credits > 0 || (a.data.ai_tokens ?? 0) > 0) ? (
        canCredits ? (
          <Button label={t("agencyLea.giveWhat", { what: giftText(a.data), name: a.data.client_name })} size="sm" loading={allocate.isPending} disabled={allocate.isSuccess} onPress={() => void give(a.data)} />
        ) : (
          <Text variant="caption" tone="muted">
            {t("agencyLea.askAdmin")}
          </Text>
        )
      ) : null}
      {a?.type === "navigate" && path ? <Button label={a.data.label} size="sm" variant="secondary" onPress={() => router.push(path)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  extra: { gap: space.sm, alignSelf: "stretch" },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});

