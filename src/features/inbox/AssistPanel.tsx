import { StyleSheet, View } from "react-native";
import { userMessage } from "@/api/errors";
import { t } from "@/i18n";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import type { Copilot } from "@/types/inbox";
import { Button } from "@/ui/Button";
import { Bot, ICON_STROKE, X } from "@/ui/icons";
import { IconButton } from "@/ui/IconButton";
import { Skeleton } from "@/ui/Skeleton";
import { Text } from "@/ui/Text";

type Props = {
  copilot: { data?: Copilot; isPending: boolean; error: unknown };
  /** Take over / hand back; absent when this person may not change the Reply Agent. */
  onTakeover?: (paused: boolean) => void;
  takeoverBusy?: boolean;
  onUseReply: (text: string) => void;
  onClose: () => void;
};

/**
 * The Reply Agent above the reply box: whether it may answer here (with Take over / Hand back), what the AI
 * thinks should happen next, and a suggested reply to drop into the box.
 */
export function AssistPanel({ copilot, onTakeover, takeoverBusy, onUseReply, onClose }: Props) {
  const { colors } = useTheme();
  const c = copilot.data;
  return (
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Bot size={16} color={colors.primary} strokeWidth={ICON_STROKE} />
        <Text variant="footnote" weight="semibold" style={styles.flex}>
          {t("inbox.assist")}
        </Text>
        <IconButton icon={X} label={t("common.close")} size={16} onPress={onClose} />
      </View>
      {copilot.isPending ? (
        <View style={styles.gap}>
          <Text variant="caption" tone="muted">
            {t("inbox.assistLoading")}
          </Text>
          <Skeleton width="90%" height={12} />
          <Skeleton width="70%" height={12} />
        </View>
      ) : !c ? (
        <Text variant="footnote" tone="danger">
          {userMessage(copilot.error)}
        </Text>
      ) : !c.available ? (
        <Text variant="footnote" tone="muted">
          {c.reason || t("inbox.assistNone")}
        </Text>
      ) : (
        <View style={styles.gap}>
          <View style={styles.row}>
            <Text variant="footnote" tone="secondary" style={styles.flex}>
              {c.ai_paused ? t("inbox.assistHandling") : t("inbox.assistAgentOn")}
            </Text>
            {onTakeover ? <Button label={c.ai_paused ? t("inbox.handBack") : t("inbox.takeOver")} size="sm" variant="secondary" loading={takeoverBusy} onPress={() => onTakeover(!c.ai_paused)} /> : null}
          </View>
          {c.next_action?.label ? (
            <Text variant="footnote" selectable>
              <Text variant="footnote" weight="semibold">{`${t("inbox.nextStep")}: `}</Text>
              {[c.next_action.label, c.next_action.detail].filter(Boolean).join(". ")}
            </Text>
          ) : null}
          {c.qualification?.next_question?.label ? (
            <Text variant="footnote" tone="secondary">
              {t("inbox.askAbout", { what: c.qualification.next_question.label })}
            </Text>
          ) : null}
          {c.suggested_reply?.body ? (
            <View style={[styles.reply, { backgroundColor: colors.surfaceSecondary }]}>
              <Text variant="footnote" numberOfLines={4} selectable>
                {c.suggested_reply.body}
              </Text>
              <Button label={t("inbox.useReply")} size="sm" onPress={() => onUseReply(c.suggested_reply!.body)} style={styles.use} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  reply: { borderRadius: radius.md, padding: space.sm, gap: space.sm },
  use: { alignSelf: "flex-end" },
});
