import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { MaterialActivityModal } from "@/components/material-activity-modal";
import { Material, MaterialKind } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/materials.styles";

const KIND_PILL_LABELS: Record<MaterialKind, string> = {
  FABRIC: "قماش",
  ACCESSORY: "إكسسوار",
};

type FilterKey =
  "ALL" | "FABRIC" | "ACCESSORY" | "THREADS" | "BUTTONS" | "NEEDLES";

const FILTER_TABS: Array<{
  key: FilterKey;
  label: string;
  kind?: MaterialKind;
  keyword?: string;
}> = [
  { key: "ALL", label: "الكل" },
  { key: "FABRIC", label: "أقمشة", kind: "FABRIC" },
  { key: "ACCESSORY", label: "إكسسوارات", kind: "ACCESSORY" },
  { key: "THREADS", label: "خيوط", kind: "ACCESSORY", keyword: "خيط" },
  { key: "BUTTONS", label: "أزرار", kind: "ACCESSORY", keyword: "زر" },
  { key: "NEEDLES", label: "إبر", kind: "ACCESSORY", keyword: "إبر" },
];

function resolveImg(att?: { url?: string; key?: string } | null) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return att.key ? `${API_URL}/uploads/${att.key}` : null;
}

export default function MaterialsTab() {
  const router = useRouter();
  const qc = useQueryClient();

  const [activityTarget, setActivityTarget] = useState<{
    materialId: string;
    materialName: string;
    variantId?: string | null;
    variantColor?: string | null;
  } | null>(null);

  const [filterKey, setFilterKey] = useState<FilterKey>("ALL");
  const [search, setSearch] = useState("");
  const [activeMoveKey, setActiveMoveKey] = useState<string | null>(null);
  const [moveQty, setMoveQty] = useState("");

  const activeTab =
    FILTER_TABS.find((t) => t.key === filterKey) ?? FILTER_TABS[0];

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["materials", activeTab.kind ?? "ALL", search.trim()],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (activeTab.kind) qs.set("kind", activeTab.kind);
      if (search.trim()) qs.set("search", search.trim());
      const q = qs.toString();
      return apiFetch<Material[]>(`/materials${q ? `?${q}` : ""}`);
    },
  });

  const filteredMaterials = useMemo(() => {
    const list = data ?? [];
    if (!activeTab.keyword) return list;
    const kw = activeTab.keyword.toLowerCase();
    return list.filter((m) => m.name.toLowerCase().includes(kw));
  }, [data, activeTab.keyword]);

  const recordMovement = useMutation({
    mutationFn: (vars: {
      materialId: string;
      variantId?: string;
      type: "IN" | "OUT";
      quantity: number;
    }) =>
      apiFetch(`/materials/${vars.materialId}/movements`, {
        method: "POST",
        body: {
          type: vars.type,
          quantity: vars.quantity,
          ...(vars.variantId ? { variantId: vars.variantId } : {}),
        },
      }),
    onSuccess: () => {
      setMoveQty("");
      setActiveMoveKey(null);
      qc.invalidateQueries({ queryKey: ["materials"] });
      qc.invalidateQueries({ queryKey: ["material-activity"] });
    },
    onError: (err) => {
      Alert.alert(
        "تعذر تحديث المخزون",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const deleteMaterial = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/materials/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["materials"] }),
    onError: (err) =>
      Alert.alert("خطأ", err instanceof ApiError ? err.message : "تعذر الحذف"),
  });

  const confirmDelete = (item: Material) => {
    Alert.alert("حذف المادة", `هل تريد حذف "${item.name}" من المخزون؟`, [
      { text: "إلغاء", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: () => deleteMaterial.mutate(item.id),
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>المخزون</Text>

        <Pressable
          style={styles.addBtn}
          onPress={() => router.push("/material-form" as any)}
        >
          <Text style={styles.addBtnText}>إضافة مادة</Text>
        </Pressable>
      </View>

      {/* Search & Filter Chips */}
      <View style={styles.controlsWrap}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="بحث عن مادة أو لون..."
            placeholderTextColor="rgba(96, 88, 80, 0.7)"
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color="#64748B" />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScrollContent}
        >
          {FILTER_TABS.map((tab) => {
            const active = filterKey === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilterKey(tab.key)}
              >
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <ActivityIndicator
          style={{ marginTop: 48 }}
          size="large"
          color="#1D4ED8"
        />
      ) : (
        <FlatList
          data={filteredMaterials}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>لا توجد مواد في المخزون بعد</Text>
          }
          renderItem={({ item }) => {
            const variants = item.variants ?? [];
            const legacyKey = `mat:${item.id}`;
            const legacyOpen = activeMoveKey === legacyKey;
            const totalReserved = variants.reduce(
              (sum, v) => sum + (v.reservedTotalQty ?? 0),
              0,
            );
            const totalCut =
              Math.round(
                variants.reduce((sum, v) => sum + (v.cutTotalQty ?? 0), 0) *
                  1000,
              ) / 1000;

            return (
              <View style={styles.card}>
                {/* Card Header: Title + Kind Pill on Row 1, Supplier on Row 2 */}
                <View style={styles.cardHeaderGroup}>
                  <View style={styles.cardHeadRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.name}
                    </Text>

                    <View style={styles.kindPill}>
                      <Text style={styles.kindPillText}>
                        {KIND_PILL_LABELS[item.kind]}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.supplierRow}>
                    <Ionicons
                      name="storefront-outline"
                      size={13}
                      color="#9A9088"
                    />
                    <Text style={styles.supplierText} numberOfLines={1}>
                      المورد: {item.supplier?.trim() || "غير محدد"}
                    </Text>
                  </View>

                  {Array.isArray(item.rolls) && item.rolls.length > 0 ? (
                    <View style={styles.supplierRow}>
                      <Ionicons
                        name="layers-outline"
                        size={13}
                        color="#9A9088"
                      />
                      <Text style={styles.supplierText} numberOfLines={1}>
                        أثواب القماش: {item.rolls.join(" + ")} ={" "}
                        {Math.round(
                          item.rolls.reduce((s, r) => s + (Number(r) || 0), 0) *
                            1000,
                        ) / 1000}{" "}
                        {item.unit} ({item.rolls.length} رول)
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Grouped #DBEAFE Color Variants Container */}
                {variants.length > 0 ? (
                  <View style={styles.variantsBox}>
                    {variants.map((v, idx) => {
                      const rowKey = `var:${v.id}`;
                      const isOpen = activeMoveKey === rowKey;
                      const thumb = resolveImg(v.attachment);
                      const reservedOrders = v.reservedOrderCount ?? 0;

                      const dimPart =
                        v.height != null || v.width != null
                          ? `${v.height ?? "—"} × ${v.width ?? "—"}`
                          : null;
                      const metaParts = [
                        dimPart,
                        v.pieceCount != null ? `${v.pieceCount} قطع` : null,
                        v.edgeSpace != null ? `طرف: ${v.edgeSpace}` : null,
                      ].filter(Boolean);

                      const hasRolls =
                        Array.isArray(v.rolls) && v.rolls.length > 0;
                      const rollsSum = hasRolls
                        ? Math.round(
                            v.rolls.reduce((s, r) => s + (Number(r) || 0), 0) *
                              1000,
                          ) / 1000
                        : 0;

                      return (
                        <View
                          key={v.id}
                          style={[
                            styles.variantItem,
                            idx > 0 && styles.variantItemDivider,
                          ]}
                        >
                          <Pressable
                            style={styles.variantMainRow}
                            onPress={() => {
                              setMoveQty("");
                              setActiveMoveKey(isOpen ? null : rowKey);
                            }}
                          >
                            {/* Far Right: 34x34 Framed Photo + Color Name (+ Reservation link) */}
                            <View style={styles.variantRightGroup}>
                              <View style={styles.variantThumb}>
                                {thumb ? (
                                  <Image
                                    source={{ uri: thumb }}
                                    style={styles.variantThumbImg}
                                  />
                                ) : (
                                  <Ionicons
                                    name="color-palette-outline"
                                    size={16}
                                    color="#9A9088"
                                  />
                                )}
                              </View>

                              <View style={styles.variantNameCol}>
                                <Text
                                  style={styles.variantColor}
                                  numberOfLines={1}
                                >
                                  {v.color}
                                </Text>

                                {metaParts.length > 0 ? (
                                  <Text
                                    style={styles.variantPriceText}
                                    numberOfLines={1}
                                  >
                                    {metaParts.join(" • ")}
                                  </Text>
                                ) : null}

                                {hasRolls ? (
                                  <Text
                                    style={styles.variantPriceText}
                                    numberOfLines={2}
                                  >
                                    الأثواب:{" "}
                                    {v.rolls
                                      .map((r) => `${r} ${item.unit}`)
                                      .join("، ")}{" "}
                                    • المجموع: {rollsSum} {item.unit}
                                  </Text>
                                ) : null}

                                {reservedOrders > 0 ||
                                (v.cutTotalQty ?? 0) > 0 ? (
                                  <Pressable
                                    hitSlop={4}
                                    onPress={() =>
                                      setActivityTarget({
                                        materialId: item.id,
                                        materialName: item.name,
                                        variantId: v.id,
                                        variantColor: v.color,
                                      })
                                    }
                                  >
                                    <Text
                                      style={styles.reservedLinkText}
                                      numberOfLines={2}
                                    >
                                      {reservedOrders > 0
                                        ? `محجوز: ${reservedOrders} طلب (${v.reservedTotalQty ?? 0} ${item.unit})`
                                        : ""}
                                      {(v.cutTotalQty ?? 0) > 0
                                        ? `${reservedOrders > 0 ? " • " : ""}مقصوص: ${v.cutTotalQty} ${item.unit}`
                                        : ""}
                                    </Text>
                                  </Pressable>
                                ) : null}
                              </View>
                            </View>

                            {/* Far Left: "120 متر" + "18$ / متر" horizontally */}
                            <View style={styles.variantLeftGroup}>
                              <Text
                                style={styles.variantQtyText}
                                numberOfLines={1}
                              >
                                {v.currentStock} {item.unit}
                              </Text>

                              {v.unitCostMinor != null ? (
                                <Text
                                  style={styles.variantPriceText}
                                  numberOfLines={1}
                                >
                                  {v.unitCostMinor}$ / {item.unit}
                                </Text>
                              ) : null}
                            </View>
                          </Pressable>

                          {isOpen ? (
                            <View style={styles.moveRow}>
                              <TextInput
                                style={styles.moveInput}
                                placeholder={`الكمية (${item.unit})`}
                                placeholderTextColor="#9A9088"
                                value={moveQty}
                                onChangeText={setMoveQty}
                                keyboardType="decimal-pad"
                              />
                              <Pressable
                                style={styles.moveInBtn}
                                disabled={
                                  !Number(moveQty) || recordMovement.isPending
                                }
                                onPress={() =>
                                  recordMovement.mutate({
                                    materialId: item.id,
                                    variantId: v.id,
                                    type: "IN",
                                    quantity: Number(moveQty),
                                  })
                                }
                              >
                                <Text style={styles.moveBtnText}>+ إدخال</Text>
                              </Pressable>
                              <Pressable
                                style={styles.moveOutBtn}
                                disabled={
                                  !Number(moveQty) || recordMovement.isPending
                                }
                                onPress={() =>
                                  recordMovement.mutate({
                                    materialId: item.id,
                                    variantId: v.id,
                                    type: "OUT",
                                    quantity: Number(moveQty),
                                  })
                                }
                              >
                                <Text style={styles.moveBtnText}>- إخراج</Text>
                              </Pressable>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.variantsBox}>
                    <View style={styles.variantItem}>
                      <Pressable
                        style={styles.variantMainRow}
                        onPress={() => {
                          setMoveQty("");
                          setActiveMoveKey(legacyOpen ? null : legacyKey);
                        }}
                      >
                        <Text
                          style={[
                            styles.variantColor,
                            styles.variantColorLegacy,
                          ]}
                          numberOfLines={1}
                        >
                          {item.color || "الرصيد العام"}
                        </Text>

                        <View style={styles.variantLeftGroup}>
                          <Text style={styles.variantQtyText}>
                            {item.currentStock} {item.unit}
                          </Text>
                          {item.unitCostMinor != null ? (
                            <Text style={styles.variantPriceText}>
                              {item.unitCostMinor}$ / {item.unit}
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>

                      {legacyOpen ? (
                        <View style={styles.moveRow}>
                          <TextInput
                            style={styles.moveInput}
                            placeholder={`الكمية (${item.unit})`}
                            placeholderTextColor="#9A9088"
                            value={moveQty}
                            onChangeText={setMoveQty}
                            keyboardType="decimal-pad"
                          />
                          <Pressable
                            style={styles.moveInBtn}
                            disabled={
                              !Number(moveQty) || recordMovement.isPending
                            }
                            onPress={() =>
                              recordMovement.mutate({
                                materialId: item.id,
                                type: "IN",
                                quantity: Number(moveQty),
                              })
                            }
                          >
                            <Text style={styles.moveBtnText}>+ إدخال</Text>
                          </Pressable>
                          <Pressable
                            style={styles.moveOutBtn}
                            disabled={
                              !Number(moveQty) || recordMovement.isPending
                            }
                            onPress={() =>
                              recordMovement.mutate({
                                materialId: item.id,
                                type: "OUT",
                                quantity: Number(moveQty),
                              })
                            }
                          >
                            <Text style={styles.moveBtnText}>- إخراج</Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  </View>
                )}

                {/* Card Footer: Right = History/Delete, Left = "< تعديل الكميات والأسعار" */}
                <View style={styles.cardFooter}>
                  <View style={styles.footerRightGroup}>
                    <Pressable
                      style={styles.historyPillBtn}
                      onPress={() =>
                        setActivityTarget({
                          materialId: item.id,
                          materialName: item.name,
                        })
                      }
                    >
                      <Ionicons name="time-outline" size={13} color="#1D4ED8" />
                      <Text style={styles.historyPillText}>
                        {totalReserved > 0 || totalCut > 0
                          ? `محجوز (${totalReserved} ${item.unit})${
                              totalCut > 0
                                ? ` • مقصوص (${totalCut} ${item.unit})`
                                : ""
                            }`
                          : "السجل"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.deleteIconBtn}
                      onPress={() => confirmDelete(item)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={13}
                        color="#A90A0A"
                      />
                    </Pressable>
                  </View>

                  <Pressable
                    style={styles.editLinkBtn}
                    onPress={() =>
                      router.push({
                        pathname: "/material-form",
                        params: { materialId: item.id },
                      } as any)
                    }
                  >
                    <Text style={styles.editLinkText}>
                      تعديل الكميات والأسعار
                    </Text>
                    <Ionicons name="chevron-back" size={16} color="#1D4ED8" />
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <MaterialActivityModal
        visible={activityTarget !== null}
        materialId={activityTarget?.materialId ?? null}
        materialName={activityTarget?.materialName ?? ""}
        variantId={activityTarget?.variantId ?? null}
        variantColor={activityTarget?.variantColor ?? null}
        onClose={() => setActivityTarget(null)}
      />
    </View>
  );
}
