import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Material, MaterialKind } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/materials.styles";
import { colors } from "@/styles/theme";

const KIND_LABELS: Record<MaterialKind, string> = {
  FABRIC: "قماش",
  ACCESSORY: "إكسسوار",
};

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

  const [filter, setFilter] = useState<MaterialKind | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [activeMoveKey, setActiveMoveKey] = useState<string | null>(null);
  const [moveQty, setMoveQty] = useState("");

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["materials", filter, search.trim()],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (filter !== "ALL") qs.set("kind", filter);
      if (search.trim()) qs.set("search", search.trim());
      const q = qs.toString();
      return apiFetch<Material[]>(`/materials${q ? `?${q}` : ""}`);
    },
  });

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
    Alert.alert("حذف المادة", `هل تريد حذف "${item.name}" من المستودع؟`, [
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
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.titleRow}>
            <View style={styles.accentBar} />
            <Text style={styles.screenTitle}>المستودع</Text>
          </View>

          <Pressable
            style={styles.addBtn}
            onPress={() => router.push("/material-form" as any)}
          >
            <Ionicons name="add" size={18} color={colors.onPrimary} />
            <Text style={styles.addBtnText}>إضافة قماش</Text>
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="بحث باسم القماش، اللون، أو المورد..."
            placeholderTextColor={colors.placeholder}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <View style={styles.filterRow}>
          {(["ALL", "FABRIC", "ACCESSORY"] as const).map((k) => {
            const active = filter === k;
            return (
              <Pressable
                key={k}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(k)}
              >
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {k === "ALL" ? "الكل" : KIND_LABELS[k]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator
          style={{ marginTop: 48 }}
          size="large"
          color={colors.primary}
        />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>لا توجد مواد في المستودع بعد</Text>
          }
          renderItem={({ item }) => {
            const variants = item.variants ?? [];
            const legacyKey = `mat:${item.id}`;
            const legacyOpen = activeMoveKey === legacyKey;

            return (
              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.cardTitle}>{item.name}</Text>
                    <View style={styles.cardMetaRow}>
                      <View style={styles.kindBadge}>
                        <Text style={styles.kindBadgeText}>
                          {KIND_LABELS[item.kind]}
                        </Text>
                      </View>
                      {item.supplier ? (
                        <Text style={styles.supplierText}>
                          المورد: {item.supplier}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.totalStockBox}>
                    <Text style={styles.totalStockVal}>
                      {item.currentStock}
                    </Text>
                    <Text style={styles.totalStockUnit}>{item.unit}</Text>
                  </View>
                </View>

                {/* Color Variants List */}
                {variants.length > 0 ? (
                  <View style={styles.variantsWrap}>
                    {variants.map((v) => {
                      const rowKey = `var:${v.id}`;
                      const isOpen = activeMoveKey === rowKey;
                      const thumb = resolveImg(v.attachment);

                      return (
                        <View key={v.id} style={styles.variantRow}>
                          <View style={styles.variantTop}>
                            <View style={styles.variantThumb}>
                              {thumb ? (
                                <Image
                                  source={{ uri: thumb }}
                                  style={styles.variantThumbImg}
                                />
                              ) : (
                                <Ionicons
                                  name="color-palette-outline"
                                  size={18}
                                  color={colors.placeholder}
                                />
                              )}
                            </View>

                            <View style={styles.variantInfo}>
                              <Text style={styles.variantColor}>{v.color}</Text>
                              {v.unitCostMinor != null ? (
                                <Text style={styles.variantSub}>
                                  السعر: {v.unitCostMinor} / {item.unit}
                                </Text>
                              ) : null}
                            </View>

                            <Pressable
                              style={styles.variantStockBtn}
                              onPress={() => {
                                setMoveQty("");
                                setActiveMoveKey(isOpen ? null : rowKey);
                              }}
                            >
                              <Text style={styles.variantStockText}>
                                {v.currentStock} {item.unit}
                              </Text>
                              <Ionicons
                                name={isOpen ? "chevron-up" : "swap-vertical"}
                                size={14}
                                color={colors.primary}
                              />
                            </Pressable>
                          </View>

                          {isOpen ? (
                            <View style={styles.moveRow}>
                              <TextInput
                                style={styles.moveInput}
                                placeholder={`الكمية (${item.unit})`}
                                placeholderTextColor={colors.placeholder}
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
                  <View style={styles.variantRow}>
                    <Pressable
                      style={styles.variantStockBtn}
                      onPress={() => {
                        setMoveQty("");
                        setActiveMoveKey(legacyOpen ? null : legacyKey);
                      }}
                    >
                      <Text style={styles.variantStockText}>
                        {legacyOpen ? "إغلاق الحركة" : "تعديل المخزون"}
                      </Text>
                    </Pressable>
                    {legacyOpen ? (
                      <View style={styles.moveRow}>
                        <TextInput
                          style={styles.moveInput}
                          placeholder={`الكمية (${item.unit})`}
                          placeholderTextColor={colors.placeholder}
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
                )}

                <View style={styles.cardFooter}>
                  <Pressable
                    style={styles.editBtn}
                    onPress={() =>
                      router.push({
                        pathname: "/material-form",
                        params: { materialId: item.id },
                      } as any)
                    }
                  >
                    <Ionicons
                      name="create-outline"
                      size={14}
                      color={colors.primary}
                    />
                    <Text style={styles.editBtnText}>تعديل</Text>
                  </Pressable>

                  <Pressable
                    style={styles.deleteBtn}
                    onPress={() => confirmDelete(item)}
                  >
                    <Ionicons name="trash-outline" size={14} color="#A90A0A" />
                    <Text style={styles.deleteBtnText}>حذف</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
