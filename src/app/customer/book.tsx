import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { portalApi } from "@/api/portal";
import { ApiError, userMessage } from "@/api/errors";
import { slotsByDay, splitMeetings } from "@/portal/portal";
import { portalToken } from "@/portal/portalSession";
import { usePortalAction, usePortalSlots } from "@/portal/usePortal";
import { confirm } from "@/lib/confirm";
import { getIntlLocale, t } from "@/i18n";
import { dateTime, timeOfDay } from "@/lib/format";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, space } from "@/theme/tokens";
import { Banner } from "@/ui/Banner";
import { Button } from "@/ui/Button";
import { useCelebrate } from "@/ui/Celebrate";
import { Chip } from "@/ui/Chip";
import { FormScreen } from "@/ui/FormScreen";
import { CalendarCheck } from "@/ui/icons";
import { PressableScale } from "@/ui/PressableScale";
import { SkeletonList } from "@/ui/Skeleton";
import { Text } from "@/ui/Text";

/** Book a time from the business's free slots, or move an appointment to another (`?reschedule=id`). */
export default function BookSheet() {
  const { colors } = useTheme();
  const locale = getIntlLocale();
  const celebrate = useCelebrate();
  const reschedule = Number(useLocalSearchParams<{ reschedule?: string }>().reschedule) || 0;
  const slots = usePortalSlots();
  const days = useMemo(() => slotsByDay(slots.data?.slots ?? []), [slots.data]);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const activeDay = day ?? days[0]?.day ?? null;
  const times = days.find((d) => d.day === activeDay)?.slots ?? [];
  const title = reschedule ? t("portal.appt.reschedule") : t("portal.quick.book");

  /** Already booked: offer to move the booking they have to the time they picked. Slot taken: show fresh times. */
  const onBookError = (e: unknown, startsAt: string): boolean => {
    const code = e instanceof ApiError ? e.code : null;
    if (code === "slot_taken") {
      setSlot(null);
      void slots.refetch();
      return false;
    }
    if (code !== "already_booked" || reschedule) return false;
    void portalApi
      .meetings(portalToken())
      .then(async ({ meetings }) => {
        const current = splitMeetings(meetings, Date.now()).upcoming[0];
        if (!current?.starts_at) return;
        const yes = await confirm(
          t("portal.book.alreadyBooked", { when: dateTime(current.starts_at, locale), next: dateTime(startsAt, locale) }),
          t("portal.book.moveIt"),
          t("common.cancel"),
        );
        if (yes) move.mutate({ id: current.id, startsAt });
      })
      .catch(() => undefined);
    return true;
  };

  const move = usePortalAction((token, v: { id: number; startsAt: string }) => portalApi.reschedule(token, v.id, v.startsAt), {
    success: t("portal.book.moved"),
    onDone: () => {
      celebrate();
      router.back();
    },
  });

  const book = usePortalAction((token, startsAt: string) => (reschedule ? portalApi.reschedule(token, reschedule, startsAt) : portalApi.book(token, startsAt)), {
    success: reschedule ? t("portal.book.moved") : t("portal.book.booked"),
    onDone: () => {
      celebrate();
      router.back();
    },
    onError: onBookError,
  });

  const dayLabel = (key: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${key}T12:00:00`));

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FormScreen
        topInset={false}
        sheetTitle={title}
        sticky={
          <Button
            label={slot ? t("portal.book.confirm", { when: `${dayLabel(activeDay ?? "")} ${timeOfDay(slot, locale)}` }) : t("portal.book.pick")}
            icon={CalendarCheck}
            size="lg"
            fullWidth
            disabled={!slot}
            loading={book.isPending || move.isPending}
            onPress={() => slot && book.mutate(slot)}
          />
        }
      >
        {book.error && !(book.error instanceof ApiError && book.error.code === "already_booked") ? <Banner message={userMessage(book.error)} /> : null}
        {slots.isPending ? (
          <SkeletonList rows={4} />
        ) : slots.isError ? (
          <Banner message={userMessage(slots.error)} />
        ) : days.length === 0 ? (
          <Banner kind="info" message={t("portal.book.none")} />
        ) : (
          <>
            <Text variant="subhead" tone="muted">
              {t("portal.book.day")}
            </Text>
            <View style={styles.chips}>
              {days.map((d) => (
                <Chip
                  key={d.day}
                  label={dayLabel(d.day)}
                  selected={d.day === activeDay}
                  onPress={() => {
                    setDay(d.day);
                    setSlot(null);
                  }}
                />
              ))}
            </View>
            <Text variant="subhead" tone="muted">
              {t("portal.book.time")}
            </Text>
            <View style={styles.grid}>
              {times.map((s) => {
                const on = s === slot;
                return (
                  <PressableScale
                    key={s}
                    onPress={() => setSlot(s)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.time, { backgroundColor: on ? colors.primaryFill : colors.surface, borderColor: on ? colors.primaryFill : colors.border }]}
                  >
                    <Text variant="callout" weight="semibold" numeric style={{ color: on ? colors.onPrimary : colors.text }}>
                      {timeOfDay(s, locale)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </>
        )}
      </FormScreen>
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  time: { width: "31%", flexGrow: 1, alignItems: "center", paddingVertical: space.md, borderRadius: radius.md, borderWidth: 1 },
});
