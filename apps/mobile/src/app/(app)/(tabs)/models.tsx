import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ModelSummary, ModelsResponse } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/models.styles";
import { colors } from "@/styles/theme";

function fullImg(url?: string | null) {
  if (!url) return null;
  return url.startsWith("http") ? url : `${API_URL}${url}`;
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export default function ModelsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const [seasonFilter, setSeasonFilter] = useState<string>("ALL");

  const queryParams = new URLSearchParams();
  if (search.trim()) queryParams.set("search", search.trim());
  if (seasonFilter !== "ALL") queryParams.set("season", seasonFilter);
  const qs = queryParams.toString();

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ["models", search.trim(), seasonFilter],
    queryFn: () =>
      apiFetch<ModelsResponse>(`/orders/models${qs ? `?${qs}` : ""}`),
  });

  const models = data?.models ?? [];
  const seasons = data?.seasons ?? [];

  const createFromModel = (m: ModelSummary) => {
    router.push({
      pathname: "/(app)/orders/new",
      params: {
        sourceOrderId: m.id,
        sourceOrderNumber: m.orderNumber,
        title: m.title ?? "",
        season: m.season ?? "",
        customerId: m.customer.id,
      },
    } as any);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.screenTitle}>الموديلات ({models.length})</Text>

        <Pressable
          style={styles.addBtn}
          onPress={() => router.push("/(app)/orders/new")}
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.addBtnText}>موديل جديد</Text>
        </Pressable>
      </View>

      {/* Search + Season Filter */}
      <View style={styles.controlsWrap}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="ابحث برقم الموديل، الاسم، الزبون، أو القماش..."
            placeholderTextColor="#9A9088"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch("")} hitSlop={6}>
              <Ionicons name="close-circle" size={18} color="#64748B" />
            </Pressable>
          ) : null}
        </View>

        {seasons.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScrollContent}
          >
            <Pressable
              style={[
                styles.filterChip,
                seasonFilter === "ALL" && styles.filterChipActive,
              ]}
              onPress={() => setSeasonFilter("ALL")}
            >
              <Text
                style={[
                  styles.filterText,
                  seasonFilter === "ALL" && styles.filterTextActive,
                ]}
              >
                الكل
              </Text>
            </Pressable>
            {seasons.map((s) => {
              const active = seasonFilter === s;
              return (
                <Pressable
                  key={s}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setSeasonFilter(active ? "ALL" : s)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      active && styles.filterTextActive,
                    ]}
                  >
                    {s}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Models List */}
      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {isLoading ? (
          <ActivityIndicator
            style={styles.loader}
            size="large"
            color="#1D4ED8"
          />
        ) : isError ? (
          <Text style={styles.errorText}>
            {error instanceof ApiError ? error.message : "تعذر تحميل الموديلات"}
          </Text>
        ) : models.length === 0 ? (
          <Text style={styles.empty}>
            {search.trim() || seasonFilter !== "ALL"
              ? "لا يوجد موديل مطابق للبحث"
              : "لا توجد موديلات مسجلة بعد"}
          </Text>
        ) : (
          models.map((m) => {
            const thumbUri = fullImg(m.imageUrl);
            const hasRepeats = m.repeatCount > 0;
            return (
              <Pressable
                key={m.id}
                style={({ pressed }) => [
                  styles.card,
                  pressed && styles.cardPressed,
                ]}
                onPress={() => router.push(`/(app)/models/${m.id}` as any)}
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.thumb}>
                    {thumbUri ? (
                      <Image
                        source={{ uri: thumbUri }}
                        style={styles.thumbImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons
                        name="shirt-outline"
                        size={26}
                        color="#1D4ED8"
                      />
                    )}
                  </View>

                  <View style={styles.cardInfo}>
                    <View style={styles.cardHeadRow}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {m.title?.trim() || `موديل ${m.orderNumber}`}
                      </Text>

                      <View
                        style={[styles.badge, hasRepeats && styles.badgeRepeat]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            hasRepeats && styles.badgeRepeatText,
                          ]}
                        >
                          {hasRepeats
                            ? `مكرر ${m.repeatCount} ${m.repeatCount === 1 ? "مرة" : "مرات"}`
                            : "أصلي"}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metaRow}>
                      <Text style={[styles.metaText, styles.orderNumberText]}>
                        {m.orderNumber}
                      </Text>
                      <Text style={styles.metaText}>•</Text>
                      <Text style={styles.metaText}>{m.customer.name}</Text>
                      {m.season ? (
                        <>
                          <Text style={styles.metaText}>•</Text>
                          <Text style={styles.metaText}>{m.season}</Text>
                        </>
                      ) : null}
                    </View>

                    <View style={styles.metaRow}>
                      <Ionicons
                        name="calendar-outline"
                        size={12}
                        color="#605850"
                      />
                      <Text style={styles.metaText}>
                        آخر طلب: {fmtDate(m.lastRunAt)}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Fabrics / Colors / Specs Chips */}
                {/* {m.fabricNames.length > 0 ||
                m.colors.length > 0 ||
                m.patternCount > 0 ||
                m.sampleCount > 0 ? (
                  <View style={styles.tagsWrap}>
                    {m.fabricNames.slice(0, 3).map((name) => (
                      <View key={name} style={styles.tagChip}>
                        <Text style={styles.tagChipText}>{name}</Text>
                      </View>
                    ))}
                    {m.colors.length > 0 ? (
                      <View style={styles.tagChip}>
                        <Text style={styles.tagChipText}>
                          {m.colors.length} ألوان
                        </Text>
                      </View>
                    ) : null}
                    {m.patternCount > 0 ? (
                      <View style={styles.tagChip}>
                        <Text style={styles.tagChipText}>
                          {m.patternCount} باترون
                        </Text>
                      </View>
                    ) : null}
                    {m.sampleCount > 0 ? (
                      <View style={styles.tagChip}>
                        <Text style={styles.tagChipText}>
                          {m.sampleCount} مسطرة
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null} */}

                {/* Totals Strip Across Original + Repeats */}
                {/* <View style={styles.tintBox}>
                  <View style={styles.statsRow}>
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>التشغيلات</Text>
                      <Text style={[styles.statValue, styles.statValuePrimary]}>
                        {m.totalRuns}
                      </Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>المطلوب</Text>
                      <Text style={styles.statValue}>
                        {m.totalOrderedPieces}
                      </Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>المقصوص</Text>
                      <Text style={styles.statValue}>{m.totalCutPieces}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>المسلّم</Text>
                      <Text style={[styles.statValue, styles.statValueOk]}>
                        {m.totalDeliveredPieces}
                      </Text>
                    </View>
                  </View>
                </View> */}

                {/* Card Footer: Direct Create-From-Model + Details */}
                <View style={styles.cardFooter}>
                  <Pressable
                    style={styles.cloneBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      createFromModel(m);
                    }}
                  >
                    <Text style={styles.cloneBtnText}>إنشاء من الموديل</Text>
                  </Pressable>

                  <Pressable
                    style={styles.detailsBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      router.push(`/(app)/models/${m.id}` as any);
                    }}
                  >
                    <Text style={styles.detailsBtnText}>التفاصيل</Text>
                    <Ionicons name="chevron-back" size={14} color="#1D4ED8" />
                  </Pressable>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
