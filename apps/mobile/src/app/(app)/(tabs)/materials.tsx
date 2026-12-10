import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MaterialActivityModal } from "@/components/material-activity-modal";
import { Material, MaterialKind } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/materials.styles";

const KIND_PILL_LABELS: Record<MaterialKind, string> = {
  FABRIC: "قماش",
  ACCESSORY: "إكسسوار",
  ACCESSORY_ASSEMBLY: "تركيب إكسسوار",
};

type FilterKey =
  "ALL" | "FABRIC" | "ACCESSORY" | "THREADS" | "BUTTONS" | "NEEDLES";

const FILTER_TABS: Array<{
  key: FilterKey;
  label: string;
  kind?: MaterialKind;
  keyword?: string;
}> = [
  { key: "FABRIC", label: "أقمشة", kind: "FABRIC" },
  { key: "ACCESSORY", label: "إكسسوارات", kind: "ACCESSORY" },
];

function resolveUrl(url: string) {
  return url.startsWith("http") ? url : `${API_URL}${url}`;
}

function resolveImg(
  att?: { id?: string; url?: string | null; key?: string | null } | null,
) {
  if (!att) return null;
  if (att.url) return resolveUrl(att.url);
  if (att.key)
    return resolveUrl(`/uploads/${att.key.replace(/^\/?uploads\//, "")}`);
  if (att.id) return resolveUrl(`/attachments/${att.id}/file`);
  return null;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export default function MaterialsTab() {
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();

  const moreBtnRef = useRef<View>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTop, setMenuTop] = useState(120);

  const openMoreMenu = () => {
    if (moreBtnRef.current?.measureInWindow) {
      moreBtnRef.current.measureInWindow((_x, y, _width, height) => {
        setMenuTop(y + height + 6);
        setMenuOpen(true);
      });
    } else {
      setMenuTop(insets.top + 56);
      setMenuOpen(true);
    }
  };

  const [activityTarget, setActivityTarget] = useState<{
    materialId: string;
    materialName: string;
    variantId?: string | null;
    variantColor?: string | null;
    initialTab?: "reservations" | "movements" | "adjustments";
  } | null>(null);

  const [filterKey, setFilterKey] = useState<FilterKey>("ALL");
  const [search, setSearch] = useState("");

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

  const deleteMaterial = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/materials/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["materials"] });
      qc.invalidateQueries({ queryKey: ["material-activity"] });
    },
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

        <View ref={moreBtnRef} collapsable={false}>
          <Pressable style={styles.moreBtn} onPress={openMoreMenu}>
            <Ionicons name="ellipsis-vertical" size={16} color="#334155" />
          </Pressable>
        </View>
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
            const totalReserved = round3(
              variants.reduce((sum, v) => sum + (v.reservedTotalQty ?? 0), 0),
            );
            const totalCut = round3(
              variants.reduce((sum, v) => sum + (v.cutTotalQty ?? 0), 0),
            );

            return (
              <View style={styles.card}>
                {/* Card Header */}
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
                </View>

                {/* Grouped #DBEAFE Color Variants Container */}
                {variants.length > 0 ? (
                  <View style={styles.variantsBox}>
                    {variants.map((v, idx) => {
                      const thumb = resolveImg(v.attachment ?? item.attachment);
                      const reservedOrders = v.reservedOrderCount ?? 0;
                      const reservedQty = round3(v.reservedTotalQty ?? 0);
                      const cutQty = round3(v.cutTotalQty ?? 0);

                      const dimPart =
                        v.height != null || v.width != null
                          ? `${v.height ?? "—"} × ${v.width ?? "—"}`
                          : null;
                      const metaParts = [
                        dimPart,
                        v.pieceCount != null ? `${v.pieceCount} قطع` : null,
                      ].filter(Boolean);

                      return (
                        <Pressable
                          key={v.id}
                          style={[
                            styles.variantItem,
                            idx > 0 && styles.variantItemDivider,
                          ]}
                          onPress={() =>
                            setActivityTarget({
                              materialId: item.id,
                              materialName: item.name,
                              variantId: v.id,
                              variantColor: v.color,
                            })
                          }
                        >
                          <View style={styles.variantMainRow}>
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
                                  {v.colorNum != null
                                    ? `#${v.colorNum} — `
                                    : ""}
                                  {v.color}
                                </Text>

                                {metaParts.length > 0 ? (
                                  <Text
                                    style={styles.variantMetaText}
                                    numberOfLines={1}
                                  >
                                    {metaParts.join(" • ")}
                                  </Text>
                                ) : null}

                                {reservedOrders > 0 || cutQty > 0 ? (
                                  <Text
                                    style={styles.reservedLinkText}
                                    numberOfLines={1}
                                  >
                                    {reservedOrders > 0
                                      ? `محجوز: ${reservedQty} ${item.unit}`
                                      : ""}
                                    {cutQty > 0
                                      ? `${reservedOrders > 0 ? " • " : ""}مقصوص: ${cutQty} ${item.unit}`
                                      : ""}
                                  </Text>
                                ) : null}
                              </View>
                            </View>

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

                              {item.kind === "FABRIC" ? (
                                <Pressable
                                  style={{
                                    marginTop: 4,
                                    paddingHorizontal: 8,
                                    paddingVertical: 3,
                                    borderRadius: 6,
                                    backgroundColor: "#EFF6FF",
                                    borderWidth: 1,
                                    borderColor: "#BFDBFE",
                                  }}
                                  onPress={() =>
                                    setActivityTarget({
                                      materialId: item.id,
                                      materialName: item.name,
                                      variantId: v.id,
                                      variantColor: v.color,
                                      initialTab: "adjustments",
                                    })
                                  }
                                >
                                  <Text
                                    style={{
                                      fontSize: 10.5,
                                      fontWeight: "700",
                                      color: "#1D4ED8",
                                    }}
                                  >
                                    تسوية
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>
                          {item.kind === "FABRIC" &&
                          ((v.originalRollsCount ?? 0) > 0 ||
                            (v.currentRollsCount ?? 0) > 0 ||
                            v.originalWeight != null ||
                            v.currentWeight != null ||
                            v.originalMeters != null ||
                            v.currentMeters != null) ? (
                            <View style={styles.rollsChipsRow}>
                              {(v.originalRollsCount ?? 0) > 0 ||
                              (v.currentRollsCount ?? 0) > 0 ? (
                                <View style={styles.rollChip}>
                                  <Text style={styles.rollChipText}>
                                    الرولات: {v.currentRollsCount ?? 0} (أصلي:{" "}
                                    {v.originalRollsCount ?? 0})
                                  </Text>
                                </View>
                              ) : null}

                              {v.originalWeight != null ||
                              v.currentWeight != null ? (
                                <View style={styles.rollChip}>
                                  <Text style={styles.rollChipText}>
                                    الوزن: {v.currentWeight ?? "—"} كغ (أصلي:{" "}
                                    {v.originalWeight ?? "—"})
                                  </Text>
                                </View>
                              ) : null}

                              {v.originalMeters != null ||
                              v.currentMeters != null ? (
                                <View style={styles.rollChip}>
                                  <Text style={styles.rollChipText}>
                                    الأمتار: {v.currentMeters ?? "—"} م (أصلي:{" "}
                                    {v.originalMeters ?? "—"})
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.variantsBox}>
                    <Pressable
                      style={styles.variantItem}
                      onPress={() =>
                        setActivityTarget({
                          materialId: item.id,
                          materialName: item.name,
                        })
                      }
                    >
                      <View style={styles.variantMainRow}>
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
                      </View>
                    </Pressable>
                  </View>
                )}

                {/* Card Footer */}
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
                      <Text style={styles.historyPillText} numberOfLines={1}>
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
        initialTab={activityTarget?.initialTab ?? "reservations"}
        onClose={() => setActivityTarget(null)}
      />

      {/* Anchored 3-Dots Dropdown Popover */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuOpen(false)}
        >
          <View style={[styles.menuPopover, { top: menuTop, right: 16 }]}>
            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && styles.menuItemPressed,
              ]}
              onPress={() => {
                setMenuOpen(false);
                router.push("/material-form" as any);
              }}
            >
              <Text style={styles.menuItemText}>إضافة مادة</Text>
            </Pressable>

            <View style={styles.menuDivider} />

            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && styles.menuItemPressed,
              ]}
              onPress={() => {
                setMenuOpen(false);
                router.push("/accessory-prep-form" as any);
              }}
            >
              <Text style={styles.menuItemText}>تجهيز الاكسسوار</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
