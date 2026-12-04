import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { contactsApi } from "@/api/contacts";
import { userMessage } from "@/api/errors";
import { useMessagingChannels, useSendMessage } from "@/features/contacts/useContacts";
import { t } from "@/i18n";
import { haptics } from "@/lib/haptics";
import { keys } from "@/query/keys";
import { useActiveBaseId } from "@/session/workspace";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import { Banner } from "@/ui/Banner";
import { Button } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { FormScreen } from "@/ui/FormScreen";
import { Input } from "@/ui/Input";
import { SkeletonList } from "@/ui/Skeleton";
import { Text } from "@/ui/Text";
import { useToast } from "@/ui/Toast";

/**
 * Write to a contact from the workspace's own mailbox or WhatsApp Business number, so the message lands on their
 * timeline and in the shared inbox. WhatsApp allows free text only within 24 hours of their last message; after
 * that, an approved template. Without a connected account it offers the phone's own mail app or WhatsApp.
 */
export default function MessageCompose() {
  const { leadId: raw, channel: rawChannel, name = "", to = "", wa = "" } = useLocalSearchParams<{ leadId: string; channel: "email" | "whatsapp"; name?: string; to?: string; wa?: string }>();
  const leadId = Number(raw) || 0;
  const channel = rawChannel === "whatsapp" ? "whatsapp" : "email";
  const baseId = useActiveBaseId() ?? 0;
  const { colors } = useTheme();
  const toast = useToast();
  const channels = useMessagingChannels(true);
  const send = useSendMessage(leadId);
  const mailboxes = channels.data?.email ? channels.data.email_accounts : [];
  const numbers = channels.data?.whatsapp ? channels.data.whatsapp_accounts : [];
  const [fromEmail, setFromEmail] = useState<string | null>(null);
  const [numberId, setNumberId] = useState<number | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [template, setTemplate] = useState<string | null>(null);
  const from = fromEmail ?? mailboxes[0]?.email_address ?? null;
  const number = numbers.find((n) => n.integration_id === numberId) ?? numbers[0] ?? null;
  const options = useQuery({
    queryKey: keys.contacts.whatsappOptions(baseId, leadId, number?.integration_id ?? null),
    queryFn: ({ signal }) => contactsApi.whatsappOptions(baseId, leadId, number?.integration_id, signal),
    enabled: channel === "whatsapp" && !!number && baseId > 0,
    staleTime: 60_000,
    meta: { persist: false },
  });
  const templates = (options.data?.templates ?? []).filter((x) => !x.unavailable);
  const picked = templates.find((x) => `${x.name}:${x.language}` === template) ?? null;
  const freeText = channel === "email" || options.data?.window_open === true;
  const title = channel === "email" ? t("compose.emailTitle") : t("compose.whatsappTitle");
  const fallback = channel === "email" ? (to ? `mailto:${to}` : null) : wa || null;

  const submit = () => {
    const text = body.trim();
    if (channel === "email") {
      if (!from || !text) return;
      send.mutate({ channel, from_email: from, subject: subject.trim() || undefined, body: text }, { onSuccess: sent });
      return;
    }
    if (!number) return;
    if (freeText) {
      if (!text) return;
      send.mutate({ channel, body: text, whatsapp_integration_id: number.integration_id, whatsapp_account_id: number.account_id }, { onSuccess: sent });
    } else if (picked) {
      send.mutate(
        { channel, body: picked.preview?.trim() || picked.name, whatsapp_integration_id: number.integration_id, whatsapp_account_id: number.account_id, whatsapp_template_name: picked.name, whatsapp_template_language: picked.language },
        { onSuccess: sent }
      );
    }
  };
  const sent = () => {
    toast.show(t("compose.sent"), { kind: "success" });
    router.back();
  };

  const noAccount = channels.data && (channel === "email" ? !mailboxes.length : !numbers.length);
  const canSend = channel === "email" ? !!from && !!body.trim() : !!number && (freeText ? !!body.trim() : !!picked);

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FormScreen
        topInset={false}
        sheetTitle={title}
        sticky={!noAccount && channels.data ? <Button label={t("compose.send")} size="lg" fullWidth disabled={!canSend} loading={send.isPending} onPress={submit} /> : undefined}
      >
        {name ? (
          <Text variant="subhead" tone="muted">
            {t("compose.to", { name })}
          </Text>
        ) : null}
        {channels.isPending ? <SkeletonList rows={3} /> : null}
        {channels.error ? <Banner message={userMessage(channels.error)} /> : null}
        {send.error ? <Banner message={userMessage(send.error)} /> : null}

        {noAccount ? (
          <>
            <Banner kind="info" message={channel === "email" ? t("compose.noMailbox") : t("compose.noWhatsApp")} />
            {fallback ? (
              <Button label={channel === "email" ? t("compose.openMailApp") : t("compose.openWhatsApp")} fullWidth onPress={() => void Linking.openURL(fallback).then(() => router.back())} />
            ) : null}
          </>
        ) : null}

        {channel === "email" && mailboxes.length ? (
          <>
            {mailboxes.length > 1 ? (
              <Field label={t("compose.from")}>
                <View style={styles.wrap}>
                  {mailboxes.map((m) => (
                    <Chip key={m.email_address} label={m.email_address} selected={from === m.email_address} onPress={() => {
                      haptics.selection();
                      setFromEmail(m.email_address);
                    }} />
                  ))}
                </View>
              </Field>
            ) : (
              <Text variant="footnote" tone="muted">
                {t("compose.fromOne", { from: from ?? "" })}
              </Text>
            )}
            <Input label={t("compose.subject")} value={subject} onChangeText={setSubject} autoCapitalize="sentences" />
            <Input label={t("compose.message")} value={body} onChangeText={setBody} multiline autoCapitalize="sentences" style={styles.body} />
          </>
        ) : null}

        {channel === "whatsapp" && numbers.length ? (
          <>
            {numbers.length > 1 ? (
              <Field label={t("compose.fromNumber")}>
                <View style={styles.wrap}>
                  {numbers.map((n) => (
                    <Chip key={n.integration_id} label={n.phone_display || n.verified_name || n.account_id} selected={number?.integration_id === n.integration_id} onPress={() => {
                      haptics.selection();
                      setNumberId(n.integration_id);
                      setTemplate(null);
                    }} />
                  ))}
                </View>
              </Field>
            ) : null}
            {options.isPending ? <SkeletonList rows={2} /> : null}
            {options.error ? <Banner message={userMessage(options.error)} /> : null}
            {options.data ? (
              freeText ? (
                <Input label={t("compose.message")} value={body} onChangeText={setBody} multiline autoCapitalize="sentences" style={styles.body} />
              ) : (
                <>
                  <Banner kind="info" message={t("compose.windowClosed")} />
                  {templates.length ? (
                    <Field label={t("compose.template")}>
                      <View style={styles.wrap}>
                        {templates.map((x) => {
                          const k = `${x.name}:${x.language}`;
                          return <Chip key={k} label={`${x.name.replace(/_/g, " ")} · ${x.language}`} selected={template === k} onPress={() => {
                            haptics.selection();
                            setTemplate(k);
                          }} />;
                        })}
                      </View>
                    </Field>
                  ) : (
                    <Text variant="callout" tone="secondary">
                      {t("compose.noTemplates")}
                    </Text>
                  )}
                  {picked?.preview ? (
                    <View style={[styles.preview, { backgroundColor: colors.surface }]}>
                      <Text variant="body" selectable>
                        {picked.preview}
                      </Text>
                    </View>
                  ) : null}
                </>
              )
            ) : null}
          </>
        ) : null}
      </FormScreen>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  body: { minHeight: 140, textAlignVertical: "top" },
  preview: { borderRadius: radius.lg, padding: space.md },
});
