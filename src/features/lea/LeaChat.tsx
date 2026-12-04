import { useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardChatScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { userMessage } from "@/api/errors";
import { Composer } from "@/features/inbox/Composer";
import { t } from "@/i18n";
import { useTheme } from "@/theme/ThemeProvider";
import { gutter, radius, space } from "@/theme/tokens";
import { Chip } from "@/ui/Chip";
import { Sparkles, ICON_STROKE } from "@/ui/icons";
import { Text } from "@/ui/Text";
import { plainLea } from "./leaText";

/** `failed` marks an error shown in the chat: it isn't Lea's words, so it never goes back to her as history. */
export type LeaTurn = { role: "user" | "assistant"; content: string; extra?: ReactNode; choices?: string[]; failed?: boolean };
export type LeaAnswer = { reply: string; extra?: ReactNode; choices?: string[] };

/** Lea's limit per message, and how much of the conversation goes back with each question. */
const MAX = 4000;
const HISTORY = 20;

/**
 * A chat with Lea: questions on the right, answers on the left with any records or choices under them, the box
 * pinned above the keyboard. `ask` sends the conversation so far and resolves to Lea's answer.
 */
export function LeaChat({ ask, intro, starters, header }: { ask: (messages: { role: "user" | "assistant"; content: string }[]) => Promise<LeaAnswer>; intro: string; starters: string[]; header?: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [turns, setTurns] = useState<LeaTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [composerHeight, setComposerHeight] = useState(64);

  const send = async (text: string) => {
    const q = text.trim().slice(0, MAX);
    if (!q || busy) return;
    const next: LeaTurn[] = [...turns, { role: "user", content: q }];
    setTurns(next);
    setBusy(true);
    try {
      // The server refuses any message over MAX, and Lea's own answers can be longer: clip each one going back.
      const history = next.filter((m) => !m.failed).slice(-HISTORY).map(({ role, content }) => ({ role, content: content.slice(0, MAX) }));
      const a = await ask(history);
      setTurns((now) => [...now, { role: "assistant", content: plainLea(a.reply) || t("lea.empty"), extra: a.extra, choices: a.choices }]);
    } catch (e) {
      setTurns((now) => [...now, { role: "assistant", content: userMessage(e), failed: true }]);
    }
    setBusy(false);
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <KeyboardChatScrollView
        ref={scroll}
        style={styles.fill}
        contentContainerStyle={[styles.thread, { paddingBottom: composerHeight + space.lg }]}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: turns.length > 0 })}
      >
        {header}
        {turns.length === 0 ? (
          <View style={styles.intro}>
            <View style={[styles.mark, { backgroundColor: colors.primarySubtle }]}>
              <Sparkles size={22} color={colors.primary} strokeWidth={ICON_STROKE} />
            </View>
            <Text variant="callout" tone="secondary" align="center">
              {intro}
            </Text>
            <View style={styles.chips}>
              {starters.map((s) => (
                <Chip key={s} label={s} onPress={() => void send(s)} />
              ))}
            </View>
          </View>
        ) : null}
        {turns.map((m, i) => (
          <View key={i} style={[styles.turn, m.role === "user" ? styles.mine : styles.theirs]}>
            <View style={[styles.bubble, m.role === "user" ? { backgroundColor: colors.primaryFill } : { backgroundColor: colors.surface }]}>
              <Text variant="body" selectable style={m.role === "user" ? { color: colors.onPrimary } : undefined}>
                {m.content}
              </Text>
            </View>
            {m.extra}
            {m.choices?.length && i === turns.length - 1 ? (
              <View style={styles.chips}>
                {m.choices.map((c) => (
                  <Chip key={c} label={c} onPress={() => void send(c)} />
                ))}
              </View>
            ) : null}
          </View>
        ))}
        {busy ? (
          <Text variant="footnote" tone="muted" style={styles.thinking}>
            {t("lea.thinking")}
          </Text>
        ) : null}
      </KeyboardChatScrollView>
      <KeyboardStickyView style={styles.sticky} offset={{ closed: 0, opened: insets.bottom }}>
        <Composer onSend={(text) => void send(text)} maxLength={MAX} disabled={busy} placeholder={t("lea.placeholder")} onHeight={setComposerHeight} />
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  thread: { paddingHorizontal: gutter, paddingTop: space.lg, gap: space.md },
  intro: { alignItems: "center", gap: space.md, paddingTop: space.xl, paddingHorizontal: space.md },
  mark: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, justifyContent: "flex-start" },
  turn: { gap: space.sm, maxWidth: "92%" },
  mine: { alignSelf: "flex-end", alignItems: "flex-end" },
  theirs: { alignSelf: "flex-start" },
  bubble: { borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm + 2 },
  thinking: { paddingLeft: space.xs },
  sticky: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
