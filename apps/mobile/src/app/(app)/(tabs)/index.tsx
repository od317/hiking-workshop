import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TodayWorkView } from "@/components/today-work-view";
import { OrderSummary } from "@/lib/api";
import { apiFetch } from "@/lib/api-client";
import {
  formatOrderNumber,
  getOrderStatus,
  getOrderThumb,
  OrderStatus,
  STATUS_META,
} from "@/lib/order-status";
import {
  buildStationsFromOrders,
  normalizeStations,
  TodayStationInput,
} from "@/lib/today-board";
import { styles } from "@/styles/orders-list.styles";
import { colors, fonts, radius, rtl, spacing } from "@/styles/theme";
import {
  GENERAL_NOTES_QUERY_KEY,
  GeneralNotesCard,
} from "@/components/general-notes-card";

type HomeTab = "TODAY" | "ORDERS";
type FilterKey = "ALL" | OrderStatus;

const FILTERS: { key: Exclude<FilterKey, "ALL">; label: string }[] = [
  { key: "IN_PROGRESS", label: STATUS_META.IN_PROGRESS.label },
  { key: "COMPLETED", label: STATUS_META.COMPLETED.label },
  { key: "STOPPED", label: STATUS_META.STOPPED.label },
];

export default function OrdersListScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [homeTab, setHomeTab] = useState<HomeTab>("TODAY");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ALL");

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["orders", search],
    queryFn: () =>
      apiFetch<OrderSummary[]>(
        search.trim()
          ? `/orders?search=${encodeURIComponent(search.trim())}`
          : "/orders",
      ),
  });

  // Uses GET /orders/today when available; falls back cleanly to order steps if not yet deployed
  const todayQuery = useQuery({
    queryKey: ["orders", "today"],
    queryFn: async () => {
      try {
        return await apiFetch<TodayStationInput[]>("/orders/today");
      } catch {
        return null;
      }
    },
    enabled: homeTab === "TODAY",
  });

  const orders = data ?? [];

  const stations = useMemo(() => {
    if (todayQuery.data) return normalizeStations(todayQuery.data);
    return buildStationsFromOrders(orders);
  }, [todayQuery.data, orders]);

  const visibleOrders = useMemo(
    () =>
      filter === "ALL"
        ? orders
        : orders.filter((o) => getOrderStatus(o.steps) === filter),
    [orders, filter],
  );

  const handleRefreshToday = () => {
    refetch();
    todayQuery.refetch();
    qc.invalidateQueries({ queryKey: GENERAL_NOTES_QUERY_KEY });
  };

  const handleRefreshOrders = () => {
    refetch();
    qc.invalidateQueries({ queryKey: GENERAL_NOTES_QUERY_KEY });
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Full-Width Top Mode Tabs */}
      <View
        style={[
          switchStyles.outer,
          { paddingTop: Math.max(insets.top, 12) + 8 },
        ]}
      >
        <View style={switchStyles.wrap}>
          {(
            [
              ["ORDERS", "طلباتي"],
              ["TODAY", "عمل اليوم"],
            ] as const
          ).map(([key, label]) => {
            const active = homeTab === key;
            return (
              <Pressable
                key={key}
                style={[switchStyles.btn, active && switchStyles.btnActive]}
                onPress={() => setHomeTab(key)}
              >
                <Text
                  style={[switchStyles.text, active && switchStyles.textActive]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* General Notes */}
      <View style={switchStyles.notesWrap}>
        <GeneralNotesCard />
      </View>

      {homeTab === "TODAY" ? (
        isLoading && todayQuery.isLoading ? (
          <ActivityIndicator
            style={styles.loader}
            size="large"
            color={colors.primary}
          />
        ) : (
          <TodayWorkView
            stations={stations}
            refreshing={isRefetching || todayQuery.isRefetching}
            onRefresh={handleRefreshToday}
          />
        )
      ) : (
        <>
          {/* Search */}
          <View style={styles.searchBox}>
            <Ionicons name="search" size={22} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              placeholder="ابحث برقم الطلب"
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />
          </View>

          {/* Filters */}
          <View style={styles.chipsRow}>
            <Pressable
              onPress={() => setFilter("ALL")}
              style={[styles.chip, filter === "ALL" && styles.chipActive]}
            >
              <Text
                style={[
                  styles.chipText,
                  filter === "ALL" && styles.chipTextActive,
                ]}
              >
                الكل ({orders.length})
              </Text>
            </Pressable>
            {FILTERS.map((f) => (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[styles.chip, filter === f.key && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    filter === f.key && styles.chipTextActive,
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* List */}
          {isLoading ? (
            <ActivityIndicator
              style={styles.loader}
              size="large"
              color={colors.primary}
            />
          ) : (
            <FlatList
              data={visibleOrders}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefetching}
                  onRefresh={handleRefreshOrders}
                  tintColor={colors.primary}
                />
              }
              ListEmptyComponent={
                <Text style={styles.empty}>لا توجد طلبات بعد</Text>
              }
              renderItem={({ item }) => {
                const status = STATUS_META[getOrderStatus(item.steps)];
                const thumb = getOrderThumb(item.orderNumber);
                return (
                  <Pressable
                    style={({ pressed }) => [
                      styles.card,
                      pressed && styles.cardPressed,
                    ]}
                    onPress={() => router.push(`/(app)/orders/${item.id}`)}
                  >
                    <View style={[styles.thumb, { backgroundColor: thumb.bg }]}>
                      <Text style={styles.thumbEmoji}>{thumb.emoji}</Text>
                    </View>

                    <View style={styles.cardBody}>
                      <Text style={styles.orderNumber} numberOfLines={1}>
                        {formatOrderNumber(item.orderNumber)}
                      </Text>
                      <Text style={styles.customer} numberOfLines={1}>
                        {item.title || item.customer.name}
                      </Text>
                      <View
                        style={[
                          styles.badge,
                          {
                            backgroundColor: status.bg,
                            borderColor: status.border,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.badgeDot,
                            { backgroundColor: status.dot },
                          ]}
                        />
                        <Text
                          style={[styles.badgeText, { color: status.text }]}
                        >
                          {status.label}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.chevron}>
                      <Ionicons
                        name="chevron-back"
                        size={18}
                        color={colors.textPrimary}
                      />
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
        </>
      )}

      {/* Floating add button */}
      <Pressable
        style={[
          styles.fab,
          { bottom: insets.bottom + spacing.xxl - 50 },
          rtl.leftEdge(spacing.xl),
        ]}
        onPress={() => router.push("/(app)/orders/new")}
      >
        <Ionicons name="add" size={30} color={colors.onPrimary} />
      </Pressable>
    </View>
  );
}

const switchStyles = StyleSheet.create({
  outer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  notesWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  wrap: {
    flexDirection: rtl.row,
    alignItems: "center",
    backgroundColor: "#DCEBFE",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    padding: 5,
    gap: 6,
  },
  btn: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  btnActive: {
    backgroundColor: colors.primary,
  },
  text: {
    fontFamily: fonts.medium,
    fontSize: 16.5,
    color: colors.textSecondary,
  },
  textActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
});
