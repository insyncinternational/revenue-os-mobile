import { ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LEAD_STATUSES, leadStatusLabel, leadStatusOf, type LeadStatus } from "@/features/contacts/enquiry";
import { useCachedContact, useContactField, useWorkspaceMembers } from "@/features/contacts/useContacts";
import { t } from "@/i18n";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme/ThemeProvider";
import { gutter, radius, space } from "@/theme/tokens";
import { Check, ICON_STROKE, X } from "@/ui/icons";
import { IconButton } from "@/ui/IconButton";
import { PressableScale } from "@/ui/PressableScale";
import { SkeletonList } from "@/ui/Skeleton";
import { Text } from "@/ui/Text";

type Choice = { key: string; label: string; detail?: string | null; pick: () => void };

/** A contact's lead status or owner, picked from a list (a sheet: any number of members fits). */
export default function ContactField() {
  const { id: raw, field } = useLocalSearchParams<{ id: string; field: "status" | "owner" }>();
  const id = Number(raw) || 0;
  const { colors } = useTheme();
  const contact = useCachedContact(id);
  const members = useWorkspaceMembers(field === "owner");
  const save = useContactField(id);
  const c = contact.data;

  const done = () => {
    haptics.selection();
    router.back();
  };
  let current: string;
  let choices: Choice[];
  if (field === "owner") {
    const ownerId = c?.owner?.id ?? c?.owner_ids?.[0] ?? c?.owner_id ?? null;
    current = ownerId ? String(ownerId) : "none";
    choices = [
      { key: "none", label: t("contacts.noOwner"), pick: () => save.mutate({ field: "owner", value: null, name: "" }) },
      ...(members.data ?? []).map((m) => ({
        key: String(m.id),
        label: m.name?.trim() || m.email,
        detail: m.name?.trim() ? m.email : null,
        pick: () => save.mutate({ field: "owner", value: m.id, name: m.name?.trim() || m.email }),
      })),
    ];
  } else {
    const status = leadStatusOf(c);
    current = status ?? "none";
    choices = [null, ...LEAD_STATUSES].map((s: LeadStatus | null) => ({ key: s ?? "none", label: leadStatusLabel(s), pick: () => save.mutate({ field: "status", value: s }) }));
  }

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text variant="headline" accessibilityRole="header">
          {field === "owner" ? t("contacts.pickOwner") : t("contacts.pickStatus")}
        </Text>
        <IconButton icon={X} label={t("common.close")} onPress={() => router.back()} />
      </View>
      {field === "owner" && members.isPending ? (
        <View style={styles.list}>
          <SkeletonList rows={4} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} accessibilityRole="radiogroup">
          {choices.map((x) => {
            const on = x.key === current;
            return (
              <PressableScale
                key={x.key}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={x.label}
                onPress={() => {
                  if (!on) x.pick();
                  done();
                }}
                scaleTo={0.985}
                style={[styles.row, { backgroundColor: on ? colors.primarySubtle : colors.surface, borderColor: on ? colors.primaryBorder : colors.border }]}
              >
                <View style={styles.flex}>
                  <Text variant="callout" weight={on ? "semibold" : "medium"} numberOfLines={1}>
                    {x.label}
                  </Text>
                  {x.detail ? (
                    <Text variant="footnote" tone="muted" numberOfLines={1}>
                      {x.detail}
                    </Text>
                  ) : null}
                </View>
                {on ? <Check size={18} color={colors.primary} strokeWidth={ICON_STROKE + 0.5} /> : null}
              </PressableScale>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: gutter, paddingRight: space.sm, paddingTop: space.md },
  list: { paddingHorizontal: gutter, paddingBottom: space.huge, gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.lg, borderWidth: 1 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});
