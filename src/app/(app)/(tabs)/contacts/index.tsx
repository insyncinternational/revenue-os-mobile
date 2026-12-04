import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams } from "expo-router";
import type { ContactFilter } from "@/api/contacts";
import { userMessage } from "@/api/errors";
import { fullName, withLetters, type LetterRow } from "@/features/contacts/contact";
import { ContactRow } from "@/features/contacts/ContactRow";
import { RecentContacts } from "@/features/contacts/RecentContacts";
import { useContactList, useRecentContacts } from "@/features/contacts/useContacts";
import { getIntlLocale, t } from "@/i18n";
import { count } from "@/lib/format";
import { openContact, openContactForm } from "@/lib/navigate";
import { useDebounced } from "@/lib/useDebounced";
import { useOnline } from "@/query/useOnline";
import { useCan, useWorkspaceAccess } from "@/session/workspace";
import { useTheme } from "@/theme/ThemeProvider";
import { gutter, space } from "@/theme/tokens";
import type { Contact } from "@/types/contact";
import { Chip, FilterChips } from "@/ui/Chip";
import { showDialog } from "@/ui/Dialog";
import { LEAD_SOURCES, leadSourceLabel } from "@/features/contacts/enquiry";
import { ListFilter, Lock, Users } from "@/ui/icons";
import { SearchBar } from "@/ui/SearchBar";
import { Divider } from "@/ui/Section";
import { PullRefresh } from "@/ui/PullRefresh";
import { DelayedFallback, SkeletonList } from "@/ui/Skeleton";
import { EmptyState, ErrorState, OfflineBanner } from "@/ui/States";
import { ListReveal } from "@/ui/ListReveal";
import { TabHeader } from "@/ui/TabHeader";
import { Text } from "@/ui/Text";
import { StatusBarScrim, useStatusBarScrim } from "@/ui/StatusBarScrim";
import { useRefreshOffset } from "@/ui/Screen";

/**
 * Contacts are leads, which belong to no lockable module (backend services/users/moduleAccess.ts), so the list
 * is never hidden by a plan lock — only by the role (contacts_read).
 */
export default function ContactsScreen() {
  const access = useWorkspaceAccess().data;
  const canCreate = useCan("contacts_create");
  // Hidden only once access has loaded and says no (useCan is false while it loads).
  return <ContactList canCreate={canCreate} hidden={access ? !access.capabilities.contacts_read : false} />;
}

function ContactList({ canCreate, hidden }: { canCreate: boolean; hidden: boolean }) {
  const refreshOffset = useRefreshOffset();
  const { colors } = useTheme();
  const scrim = useStatusBarScrim();
  const online = useOnline();
  const locale = getIntlLocale();
  // Links can open a filter ("?view=phone" from Today's "not called yet" suggestion).
  const { view: asked } = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<ContactFilter["view"]>(() => askedView(asked) ?? "all");
  const [seenAsked, setSeenAsked] = useState(asked);
  if (asked !== seenAsked) {
    setSeenAsked(asked);
    const next = askedView(asked);
    if (next) setView(next);
  }
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search, 300);
  const [source, setSource] = useState<LeadSource | null>(null);
  const filter = useMemo<ContactFilter>(() => ({ view, search: debounced, source }), [view, debounced, source]);
  const list = useContactList(filter);
  const open = useCallback((c: Contact) => openContact(c.id), []);
  // A–Z with a letter heading per run; the recently active get a row up top. (Not sticky: FlashList's sticky
  // offset, needed to keep a heading clear of the status bar, pushes the whole list down by that much.)
  const { rows } = useMemo(() => withLetters(list.items, fullName), [list.items]);
  const showRecent = view === "all" && !debounced && !source;
  const recent = useRecentContacts(!hidden);

  if (hidden) return <EmptyState area="contacts" icon={Lock} title={t("state.notAllowedTitle")} message={t("state.notAllowedMessage")} />;

  const filtered = debounced || view !== "all" || source;
  const pickSource = () =>
    showDialog({
      title: t("contacts.cameInThrough"),
      actions: [
        ...SOURCE_CHOICES.map((s) => ({ label: leadSourceLabel(s)!, onPress: () => setSource(s) })),
        ...(source ? [{ label: t("contacts.anySource"), onPress: () => setSource(null) }] : []),
        { label: t("common.cancel"), style: "cancel" as const },
      ],
    });
  const empty = list.isPending ? (
    <DelayedFallback>
      <SkeletonList rows={9} bare />
    </DelayedFallback>
  ) : list.isError ? (
    <ErrorState offline={!online} message={online ? userMessage(list.error) : undefined} onRetry={() => void list.refetch()} />
  ) : (
    <EmptyState area="contacts"
      icon={Users}
      title={filtered ? t("inbox.emptyFilter") : t("contacts.emptyTitle")}
      message={debounced ? t("contacts.emptySearch") : filtered ? undefined : t("contacts.emptyMessage")}
    />
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      {!online ? <OfflineBanner /> : null}
      <FlashList
        onScroll={scrim.onScroll}
        scrollEventThrottle={32}
        data={rows}
        keyExtractor={(r) => r.key}
        getItemType={(r) => r.type}
        contentInsetAdjustmentBehavior="never"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshControl={<PullRefresh busy={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} progressViewOffset={refreshOffset} />}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        ItemSeparatorComponent={RowDivider}
        ListHeaderComponent={
          <View style={styles.header}>
            <TabHeader action={canCreate ? { label: t("contacts.add"), onPress: () => openContactForm() } : undefined} area="contacts"
              title={t("tabs.contacts")}
              summary={list.isPending ? null : `${count(list.total, locale)} ${view === "mine" ? t("contacts.totalMine") : view === "phone" ? t("contacts.totalPhone") : t("contacts.totalAll")}`}
            />
            <View style={styles.pad}>
              <SearchBar value={search} onChangeText={setSearch} placeholder={t("contacts.search")} />
            </View>
            <FilterChips
              value={view}
              onChange={setView}
              options={[
                { key: "all", label: t("contacts.all") },
                { key: "mine", label: t("contacts.mine") },
                { key: "phone", label: t("contacts.withPhone") },
              ]}
              extra={<Chip label={source ? leadSourceLabel(source)! : t("contacts.source")} icon={ListFilter} selected={source != null} onPress={pickSource} />}
            />
            {showRecent ? <RecentContacts contacts={recent.data ?? []} locale={locale} onOpen={open} /> : null}
          </View>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={list.isFetchingNextPage ? <SkeletonList rows={2} /> : <View style={styles.footer} />}
        renderItem={({ item, index }) =>
          item.type === "letter" ? (
            <LetterHeading letter={item.letter} />
          ) : (
            <ListReveal index={index}>
              <ContactRow contact={item.contact} locale={locale} onPress={open} />
            </ListReveal>
          )
        }
      />
      <StatusBarScrim shown={scrim.shown} />
    </View>
  );
}

type LeadSource = (typeof LEAD_SOURCES)[number];
/** The ways in people filter by (the rest are rare: API, Google Sheet, prospecting). */
const SOURCE_CHOICES: LeadSource[] = ["website_form", "website_chat", "whatsapp", "social_dm", "meta_lead_ad", "phone_call", "manual", "import", "other"];

/** Stable separator (an inline one remounted every divider on each render); only between two contacts. */
function RowDivider({ leadingItem, trailingItem }: { leadingItem?: LetterRow<Contact>; trailingItem?: LetterRow<Contact> }) {
  if (leadingItem?.type !== "contact" || trailingItem?.type !== "contact") return null;
  return <Divider inset={gutter + 46 + space.md} />;
}

/** The letter above its names. */
function LetterHeading({ letter }: { letter: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.letter, { backgroundColor: colors.background }]} accessibilityRole="header">
      <Text variant="footnote" weight="bold" style={{ color: colors.textMuted }}>
        {letter}
      </Text>
    </View>
  );
}

function askedView(v: string | undefined): ContactFilter["view"] | null {
  return v === "all" || v === "mine" || v === "phone" ? v : null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { gap: space.md, paddingBottom: space.sm },
  pad: { paddingHorizontal: gutter },
  footer: { height: 96 },
  letter: { paddingHorizontal: gutter, paddingTop: space.sm, paddingBottom: space.xxs },
});
