import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OrderSummary } from "@/lib/api";
import { apiFetch } from "@/lib/api-client";
import {
  getOrderStatus,
  getOrderThumb,
  OrderStatus,
  STATUS_META,
} from "@/lib/order-status";
import { styles } from "@/styles/orders-list.styles";
import { colors, rtl, spacing } from "@/styles/theme";

type FilterKey = "ALL" | OrderStatus;

const FILTERS: { key: Exclude<FilterKey, "ALL">; label: string }[] = [
  { key: "IN_PROGRESS", label: STATUS_META.IN_PROGRESS.label },
  { key: "COMPLETED", label: STATUS_META.COMPLETED.label },
  { key: "STOPPED", label: STATUS_META.STOPPED.label },
];

export default function OrdersListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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

  const orders = data ?? [];

  const visibleOrders = useMemo(
    () =>
      filter === "ALL"
        ? orders
        : orders.filter((o) => getOrderStatus(o.steps) === filter),
    [orders, filter],
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
        <Pressable
          hitSlop={12}
          onPress={() => (router.canGoBack() ? router.back() : undefined)}
        >
          <Ionicons name="arrow-forward" size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>طلباتي</Text>
      </View>

      {/* Search */}
      <View style={styles.searchBox}>
        <Ionicons name="search" size={22} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="ابحث برقم الطلب"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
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
            style={[styles.chipText, filter === "ALL" && styles.chipTextActive]}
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
              onRefresh={refetch}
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
                    {item.orderNumber}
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
                      style={[styles.badgeDot, { backgroundColor: status.dot }]}
                    />
                    <Text style={[styles.badgeText, { color: status.text }]}>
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

      {/* Floating add button (bottom-left, as in the design) */}
      <Pressable
        style={[
          styles.fab,
          { bottom: insets.bottom + spacing.xxl },
          rtl.leftEdge(spacing.xl),
        ]}
        onPress={() => router.push("/(app)/orders/new")}
      >
        <Ionicons name="add" size={30} color={colors.onPrimary} />
      </Pressable>
    </View>
  );
}
