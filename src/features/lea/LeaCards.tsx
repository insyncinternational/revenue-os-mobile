import { StyleSheet, View } from "react-native";
import { t } from "@/i18n";
import { appLinkFor } from "@/lib/links";
import { openContact, openConversation, openDeal, openWebHref } from "@/lib/navigate";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import type { LeaCard } from "@/types/ai";
import { ChevronRight, ICON_STROKE } from "@/ui/icons";
import { PressableScale } from "@/ui/PressableScale";
import { Text } from "@/ui/Text";

type Row = { key: string; title: string; detail?: string | null; open?: () => void };

/** Pure: a card's rows the app can show (records open their screen; links only when the app has that screen). */
export function leaCardRows(card: LeaCard): Row[] {
  const items = (Array.isArray((card as { items?: unknown[] }).items) ? (card as { items: unknown[] }).items : []) as Record<string, unknown>[];
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  switch (card.type) {
    case "leads":
      return items.map((x) => ({ key: `l${x.id}`, title: s(x.name) ?? "", detail: s(x.why) ?? s(x.company), open: () => openContact(Number(x.id)) }));
    case "deals":
      return items.map((x) => ({ key: `d${x.id}`, title: s(x.name) ?? "", detail: s(x.stage), open: () => openDeal(Number(x.id)) }));
    case "threads":
      return items.map((x) => ({ key: `t${x.item_id}`, title: s(x.contact_name) ?? "", detail: s(x.preview), open: () => openConversation(String(x.item_id)) }));
    case "links":
      return items.filter((x) => appLinkFor(s(x.href))).map((x) => ({ key: `h${x.href}`, title: s(x.label) ?? "", detail: s(x.hint), open: () => openWebHref(s(x.href)) }));
    default:
      return [];
  }
}

/** The records under one of Lea's answers, and a draft she wrote, in compact cards. */
export function LeaCards({ cards }: { cards: LeaCard[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {cards.map((c, i) => {
        if (c.type === "draft" && "body" in c) {
          return (
            <View key={i} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text variant="caption" tone="muted">
                {c.lead_name ? t("lea.draftFor", { name: c.lead_name }) : t("lea.draft")}
              </Text>
              {c.subject ? (
                <Text variant="footnote" weight="semibold" selectable>
                  {c.subject}
                </Text>
              ) : null}
              <Text variant="footnote" selectable>
                {c.body}
              </Text>
            </View>
          );
        }
        const rows = leaCardRows(c).filter((r) => r.title);
        if (!rows.length) return null;
        return (
          <View key={i} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {"title" in c && c.title ? (
              <Text variant="caption" tone="muted">
                {c.title}
              </Text>
            ) : null}
            {rows.slice(0, 6).map((r) => (
              <PressableScale key={r.key} onPress={r.open} disabled={!r.open} accessibilityRole="button" accessibilityLabel={r.title} scaleTo={0.98} style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="footnote" weight="semibold" numberOfLines={1}>
                    {r.title}
                  </Text>
                  {r.detail ? (
                    <Text variant="caption" tone="muted" numberOfLines={2}>
                      {r.detail}
                    </Text>
                  ) : null}
                </View>
                {r.open ? <ChevronRight size={16} color={colors.textSubtle} strokeWidth={ICON_STROKE} /> : null}
              </PressableScale>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm, alignSelf: "stretch" },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 2 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});
