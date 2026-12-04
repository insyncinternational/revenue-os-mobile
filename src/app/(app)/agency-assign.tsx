import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { agencyApi } from "@/api/agency";
import { userMessage } from "@/api/errors";
import { useAgencyAction, useAgencyClient, useAgencyClients, useAgencyTeam } from "@/features/agency/useAgency";
import { t } from "@/i18n";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import { Banner } from "@/ui/Banner";
import { Button } from "@/ui/Button";
import { Check, ICON_STROKE } from "@/ui/icons";
import { FormScreen } from "@/ui/FormScreen";
import { Input } from "@/ui/Input";
import { PressableScale } from "@/ui/PressableScale";
import { SkeletonList } from "@/ui/Skeleton";
import { Text } from "@/ui/Text";

type Option = { id: number; title: string; detail: string | null };

/**
 * Who works on what (agency admins): the clients one agency user may open, or the agency users on one client.
 * Agency users see and work only the clients they're assigned; admins see every client anyway.
 */
export default function AgencyAssign() {
  const { mode, userId: rawUser, clientId: rawClient, name = "" } = useLocalSearchParams<{ mode: "member" | "client"; userId?: string; clientId?: string; name?: string }>();
  const userId = Number(rawUser) || 0;
  const clientId = Number(rawClient) || 0;
  const { colors } = useTheme();
  const [q, setQ] = useState("");
  const team = useAgencyTeam();
  const clients = useAgencyClients(mode === "member" ? q : "", "all");
  const client = useAgencyClient(mode === "client" ? clientId : 0);
  const [picked, setPicked] = useState<Set<number> | null>(null);

  const member = team.data?.members.find((m) => m.user_id === userId);
  const initial = mode === "member" ? (member ? new Set(member.client_ids) : null) : client.data ? new Set(client.data.staff.map((s) => s.id)) : null;
  const chosen = picked ?? initial;
  const options: Option[] =
    mode === "member"
      ? (clients.data?.pages ?? []).flatMap((p) => p.clients).map((c) => ({ id: c.id, title: c.business_name || c.name, detail: c.email }))
      : (team.data?.members ?? []).filter((m) => m.role === "agency_user" && m.active).map((m) => ({ id: m.user_id, title: m.name || m.email || "", detail: m.name ? m.email : null }));
  const loading = !chosen || (mode === "member" ? clients.isPending : team.isPending);
  // Without this a failed load (or someone removed meanwhile) would leave the skeleton up for good.
  const loadFailed = mode === "member" ? team.error ?? clients.error : client.error ?? team.error;
  const gone = mode === "member" && !!team.data && !member;
  const retry = () => {
    void team.refetch();
    if (mode === "member") void clients.refetch();
    else void client.refetch();
  };

  const save = useAgencyAction((agencyId, ids: number[]) => (mode === "member" ? agencyApi.setMemberClients(agencyId, userId, ids) : agencyApi.setClientStaff(agencyId, clientId, ids)), {
    success: () => t("agency.assign.saved"),
    onDone: () => router.back(),
  });
  const toggle = (id: number) => {
    haptics.selection();
    setPicked(() => {
      const next = new Set(chosen ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const title = mode === "member" ? t("agency.assign.clientsFor", { name }) : t("agency.assign.staffFor", { name });

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FormScreen
        topInset={false}
        sheetTitle={title}
        sticky={<Button label={t("common.save")} size="lg" fullWidth disabled={!chosen || !picked} loading={save.isPending} onPress={() => chosen && save.mutate([...chosen])} />}
      >
        <Text variant="footnote" tone="muted">
          {mode === "member" ? t("agency.assign.memberHint") : t("agency.assign.clientHint")}
        </Text>
        {save.error ? <Banner message={userMessage(save.error)} /> : null}
        {mode === "member" ? <Input placeholder={t("agency.assign.search")} value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} /> : null}
        {loading && (loadFailed || gone) ? (
          <View style={styles.failed}>
            <Banner message={gone ? t("agency.assign.gone") : userMessage(loadFailed)} />
            {gone ? null : <Button label={t("common.retry")} variant="secondary" onPress={retry} />}
          </View>
        ) : loading ? (
          <SkeletonList rows={4} />
        ) : options.length === 0 ? (
          <Text variant="callout" tone="secondary">
            {mode === "member" ? t("agency.assign.noClients") : t("agency.assign.noStaff")}
          </Text>
        ) : (
          <View style={styles.list} accessibilityRole="list">
            {options.map((o) => {
              const on = chosen?.has(o.id) ?? false;
              return (
                <PressableScale
                  key={o.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={o.title}
                  onPress={() => toggle(o.id)}
                  scaleTo={0.985}
                  style={[styles.row, { backgroundColor: on ? colors.primarySubtle : colors.surface, borderColor: on ? colors.primaryBorder : colors.border }]}
                >
                  <View style={styles.flex}>
                    <Text variant="callout" weight={on ? "semibold" : "medium"} numberOfLines={1}>
                      {o.title}
                    </Text>
                    {o.detail ? (
                      <Text variant="footnote" tone="muted" numberOfLines={1}>
                        {o.detail}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.box, { borderColor: on ? colors.primary : colors.borderStrong, backgroundColor: on ? colors.primary : "transparent" }]}>
                    {on ? <Check size={14} color={colors.onPrimary} strokeWidth={ICON_STROKE + 1} /> : null}
                  </View>
                </PressableScale>
              );
            })}
          </View>
        )}
        {mode === "member" && clients.hasNextPage ? <Button label={t("common.seeAll")} variant="ghost" loading={clients.isFetchingNextPage} onPress={() => void clients.fetchNextPage()} /> : null}
      </FormScreen>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  failed: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.lg, borderWidth: 1 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
