import { Linking, Platform, StyleSheet, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { authApi } from "@/api/auth";
import { t } from "@/i18n";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import { Button } from "@/ui/Button";
import { FormScreen } from "@/ui/FormScreen";
import { ArrowUpCircle, ICON_STROKE, RefreshCw } from "@/ui/icons";
import { Logo } from "@/ui/Logo";
import { Text } from "@/ui/Text";

/**
 * This app version is older than the server's minimum (GET /api/mobile/config). The same config names where the
 * new version is (store listing or install link, per platform); "Check again" re-reads it, so lowering the minimum
 * on the server lets the person straight back in.
 */
export default function UpdateRequired() {
  const { colors } = useTheme();
  // The root layout's query (same key): refetching it here also re-runs the update check.
  const config = useQuery({ queryKey: ["config"], queryFn: () => authApi.config(), staleTime: Infinity, retry: 1 });
  const urls = config.data?.update_urls;
  const url = Platform.OS === "ios" ? urls?.ios : Platform.OS === "android" ? urls?.android : null;
  return (
    <FormScreen footer={<Logo height={40} />}>
      <View style={[styles.icon, { backgroundColor: colors.primarySubtle }]}>
        <ArrowUpCircle size={26} color={colors.primary} strokeWidth={ICON_STROKE} />
      </View>
      <View style={styles.heading}>
        <Text variant="title" accessibilityRole="header">
          {t("gate.updateTitle")}
        </Text>
        <Text variant="body" tone="secondary">
          {t("gate.updateMessage")}
        </Text>
      </View>
      <View style={styles.actions}>
        {url ? <Button label={t("gate.updateNow")} icon={ArrowUpCircle} size="lg" fullWidth onPress={() => void Linking.openURL(url).catch(() => undefined)} /> : null}
        <Button label={t("gate.checkAgain")} icon={RefreshCw} variant="secondary" size="lg" fullWidth loading={config.isRefetching} onPress={() => void config.refetch()} />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  icon: { width: 56, height: 56, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  heading: { gap: space.xs },
  actions: { gap: space.sm, marginTop: space.md },
});
