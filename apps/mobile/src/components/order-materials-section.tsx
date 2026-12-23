import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Attachment,
  MaterialKind,
  OrderMaterial,
  OrderMaterialBreakdown,
} from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { pickPhoto } from "@/lib/pick-photo";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/order-materials.styles";
import { colors } from "@/styles/theme";
import { confirmDialog } from "@/components/confirm-modal";
import { EditDeleteActions } from "@/components/edit-delete-actions";

interface FabricSizeRow {
  size: string;
  quantity: string;
}

interface FabricColorGroup {
  color: string;
  attachmentId: string | null;
  imageUri: string | null;
  sizes: FabricSizeRow[];
}

function getAttachmentUrl(
  att?: { id: string; key?: string; url?: string } | null,
) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return `${API_URL}/attachments/${att.id}/file`;
}

function groupFabricBreakdowns(
  breakdowns: OrderMaterialBreakdown[],
): FabricColorGroup[] {
  const map = new Map<string, FabricColorGroup>();
  for (const b of breakdowns) {
    const existing = map.get(b.color);
    const attUrl = getAttachmentUrl(b.attachment);
    const g = existing ?? {
      color: b.color,
      attachmentId: b.attachmentId ?? null,
      imageUri: attUrl,
      sizes: [],
    };
    if (!g.attachmentId && b.attachmentId) {
      g.attachmentId = b.attachmentId;
      g.imageUri = attUrl;
    }
    g.sizes.push({ size: b.size ?? "", quantity: String(b.quantity) });
    map.set(b.color, g);
  }
  return [...map.values()];
}

export function OrderMaterialsSection({
  orderId,
  kind,
}: {
  orderId: string;
  kind: MaterialKind;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const isFabric = kind === "FABRIC";
  const otherKind: MaterialKind = isFabric ? "ACCESSORY" : "FABRIC";

  // Quick-link modals (work from BOTH steps)
  // linkingClothColor now carries the parent fabric's material id so we can
  // pass clothMaterialId when linking/unlinking from the fabric side.
  const [linkingClothColor, setLinkingClothColor] = useState<{
    color: string;
    materialId: string;
  } | null>(null);

  const [linkingBreakdown, setLinkingBreakdown] = useState<{
    id: string;
    label: string;
    currentClothColor: string | null;
  } | null>(null);
  const [customLinkClothColor, setCustomLinkClothColor] = useState("");

  const { data: items, isLoading } = useQuery({
    queryKey: ["order-materials", orderId, kind],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=${kind}`),
  });

  const { data: otherItems } = useQuery({
    queryKey: ["order-materials", orderId, otherKind],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(
        `/orders/${orderId}/materials?kind=${otherKind}`,
      ),
  });

  // Map of clothColor (lowercase) -> total garment pieces across all fabrics in this order
  const clothPiecesByColor = useMemo(() => {
    const source = isFabric ? items : otherItems;
    const map = new Map<string, { label: string; pieces: number }>();
    for (const om of source ?? []) {
      for (const b of om.breakdowns ?? []) {
        const clean = b.color.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        const prev = map.get(key) ?? { label: clean, pieces: 0 };
        prev.pieces += Number(b.quantity) || 0;
        map.set(key, prev);
      }
    }
    return map;
  }, [isFabric, items, otherItems]);

  const availableClothColors = useMemo(
    () => [...clothPiecesByColor.values()],
    [clothPiecesByColor],
  );

  // Includes the parent accessory's clothMaterialId so the fabric-side modal
  // can distinguish "linked to THIS fabric" vs "linked to some other fabric".
  const allAccessoryBreakdowns = useMemo(() => {
    const source = isFabric ? otherItems : items;
    return (source ?? []).flatMap((om) =>
      (om.breakdowns ?? []).map((b) => ({
        breakdown: b,
        materialName: om.material?.name ?? om.customName ?? "إكسسوار",
        unit: om.unit,
        clothMaterialId: om.clothMaterialId ?? null,
      })),
    );
  }, [isFabric, items, otherItems]);

  const linkBreakdown = useMutation({
    mutationFn: (vars: {
      breakdownId: string;
      clothColor: string | null;
      clothMaterialId?: string | null;
    }) =>
      apiFetch(`/orders/${orderId}/materials/breakdowns/${vars.breakdownId}`, {
        method: "PATCH",
        body: {
          clothColor: vars.clothColor,
          ...(vars.clothMaterialId !== undefined
            ? { clothMaterialId: vars.clothMaterialId }
            : {}),
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
      setLinkingBreakdown(null);
      setCustomLinkClothColor("");
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر تحديث الربط",
      ),
  });

  // Quick edit/delete image directly on a saved color card
  const updateSavedColorImage = useMutation({
    mutationFn: async (vars: {
      orderMaterialId: string;
      color: string;
      localUri: string | null;
    }) => {
      let attachmentId: string | null = null;
      if (vars.localUri) {
        const uploaded = (await uploadAttachment(
          vars.localUri,
          "ORDER_MATERIAL",
          vars.orderMaterialId,
        )) as Attachment;
        attachmentId = uploaded.id;
      }
      await apiFetch(
        `/orders/${orderId}/materials/${vars.orderMaterialId}/color-image`,
        {
          method: "PATCH",
          body: { color: vars.color, attachmentId },
        },
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر تحديث صورة اللون",
      ),
  });

  const handleSavedColorImagePress = (
    orderMaterialId: string,
    color: string,
    hasImage: boolean,
  ) => {
    const pickAndSave = async () => {
      const uri = await pickPhoto();
      if (uri) {
        updateSavedColorImage.mutate({
          orderMaterialId,
          color,
          localUri: uri,
        });
      }
    };

    if (!hasImage) {
      pickAndSave();
      return;
    }

    Alert.alert(`صورة اللون: ${color}`, "اختر إجراء", [
      { text: "تغيير الصورة", onPress: pickAndSave },
      {
        text: "حذف الصورة",
        onPress: () => {
          void confirmDialog({
            title: "حذف الصورة",
            message: `هل تريد حذف صورة اللون ${color}؟`,
            confirmText: "حذف",
            cancelText: "تراجع",
            tone: "danger",
            onConfirm: async () => {
              await updateSavedColorImage
                .mutateAsync({ orderMaterialId, color, localUri: null })
                .catch(() => {});
            },
          });
        },
      },
      { text: "إلغاء", style: "cancel" },
    ]);
  };

  const remove = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/orders/${orderId}/materials/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
    },
    onError: (err) =>
      Alert.alert("خطأ", err instanceof ApiError ? err.message : "تعذر الحذف"),
  });

  const confirmDelete = (om: OrderMaterial) => {
    const name = om.material?.name ?? om.customName ?? "المادة";
    void confirmDialog({
      title: "حذف المادة",
      message: `هل تريد حذف ${name}؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await remove.mutateAsync(om.id).catch(() => {});
      },
    });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>
          {isFabric ? "أنواع الأقمشة المعتمدة" : "إكسسوارات الطلب"} (
          {items?.length ?? 0})
        </Text>
        <Pressable
          style={styles.addBtn}
          onPress={() =>
            router.push(
              `/(app)/orders/${orderId}/${isFabric ? "fabric-form" : "accessory-form"}` as any,
            )
          }
        >
          <Ionicons
            name="add-circle-outline"
            size={16}
            color={colors.primary}
          />
          <Text style={styles.addBtnText}>
            {isFabric ? "إضافة نوع قماش" : "إضافة إكسسوار"}
          </Text>
        </Pressable>
      </View>
      {isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (items?.length ?? 0) === 0 ? (
        <Text style={styles.empty}>
          {isFabric
            ? "لم يتم إضافة أقمشة لهذا الطلب بعد"
            : "لم يتم إضافة إكسسوارات لهذا الطلب بعد"}
        </Text>
      ) : (
        (items ?? []).map((om) => {
          const grouped =
            isFabric && om.breakdowns?.length
              ? groupFabricBreakdowns(om.breakdowns)
              : [];

          return (
            <View key={om.id} style={styles.itemCard}>
              <View style={styles.itemTop}>
                <Text style={styles.itemTitle}>
                  {om.material?.name ?? om.customName}
                </Text>

                <View style={styles.qtyPill}>
                  <Text style={styles.qtyPillText}>
                    {om.quantity} {om.unit}
                  </Text>
                </View>
              </View>

              {/* Breakdown display with per-color images */}
              {om.breakdowns && om.breakdowns.length > 0 ? (
                <View style={styles.specBox}>
                  {isFabric ? (
                    grouped.map((g) => {
                      // Only count accessories whose parent fabric is THIS one,
                      // or unlinked-by-material accessories with a matching color.
                      const linkedAccs = allAccessoryBreakdowns.filter(
                        (a) =>
                          a.breakdown.clothColor?.trim().toLowerCase() ===
                            g.color.trim().toLowerCase() &&
                          (!a.clothMaterialId || a.clothMaterialId === om.id),
                      );
                      const colorSum = g.sizes.reduce(
                        (s, x) => s + (Number(x.quantity) || 0),
                        0,
                      );
                      return (
                        <View key={g.color} style={styles.displayColorRow}>
                          <View style={styles.rowBetween}>
                            <View style={styles.colorTitleRow}>
                              <Pressable
                                style={styles.colorThumbBtnSmall}
                                onPress={() =>
                                  handleSavedColorImagePress(
                                    om.id,
                                    g.color,
                                    Boolean(g.imageUri),
                                  )
                                }
                              >
                                {g.imageUri ? (
                                  <Image
                                    source={{ uri: g.imageUri }}
                                    style={styles.colorThumbImg}
                                  />
                                ) : (
                                  <Ionicons
                                    name="camera-outline"
                                    size={15}
                                    color={colors.textMuted}
                                  />
                                )}
                              </Pressable>
                              <Text style={styles.specLabel}>
                                {g.color} ({colorSum} قطعة)
                              </Text>
                            </View>

                            <View style={styles.colorActionsRow}>
                              <Pressable
                                style={styles.iconBtn}
                                onPress={() =>
                                  router.push(
                                    `/(app)/orders/${orderId}/fabric-form?materialId=${om.id}&color=${encodeURIComponent(g.color)}` as any,
                                  )
                                }
                              >
                                <Ionicons
                                  name="create-outline"
                                  size={16}
                                  color={colors.primary}
                                />
                              </Pressable>

                              <Pressable
                                style={styles.linkActionPill}
                                onPress={() =>
                                  setLinkingClothColor({
                                    color: g.color,
                                    materialId: om.id,
                                  })
                                }
                              >
                                <Ionicons
                                  name="link-outline"
                                  size={13}
                                  color={colors.primary}
                                />
                                <Text style={styles.linkActionText}>
                                  إكسسوارات ({linkedAccs.length})
                                </Text>
                              </Pressable>
                            </View>
                          </View>

                          <View style={styles.chipWrap}>
                            {g.sizes.map((s) => (
                              <View key={s.size} style={styles.miniPill}>
                                <Text style={styles.miniPillText}>
                                  {s.size} ({s.quantity})
                                </Text>
                              </View>
                            ))}
                          </View>

                          {linkedAccs.length > 0 ? (
                            <View style={styles.linkedAccWrap}>
                              {linkedAccs.map((a) => (
                                <Pressable
                                  key={a.breakdown.id}
                                  style={styles.linkedBadge}
                                  onPress={() =>
                                    setLinkingClothColor({
                                      color: g.color,
                                      materialId: om.id,
                                    })
                                  }
                                >
                                  <Ionicons
                                    name="link"
                                    size={11}
                                    color={colors.primary}
                                  />
                                  <Text style={styles.linkedBadgeText}>
                                    {a.materialName} ({a.breakdown.color}:{" "}
                                    {a.breakdown.quantity} {a.unit})
                                  </Text>
                                </Pressable>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      );
                    })
                  ) : (
                    <View style={{ gap: 8 }}>
                      {om.breakdowns.map((b) => {
                        const imgUrl = getAttachmentUrl(b.attachment);
                        const perPiece = Number(b.qtyPerPiece ?? 0);
                        const pieces =
                          clothPiecesByColor.get(
                            b.clothColor?.trim().toLowerCase() ?? "",
                          )?.pieces ?? 0;

                        return (
                          <View key={b.id} style={styles.accBreakdownCard}>
                            <Pressable
                              style={styles.colorThumbBtnSmall}
                              onPress={() =>
                                handleSavedColorImagePress(
                                  om.id,
                                  b.color,
                                  Boolean(imgUrl),
                                )
                              }
                            >
                              {imgUrl ? (
                                <Image
                                  source={{ uri: imgUrl }}
                                  style={styles.colorThumbImg}
                                />
                              ) : (
                                <Ionicons
                                  name="camera-outline"
                                  size={15}
                                  color={colors.textMuted}
                                />
                              )}
                            </Pressable>

                            <View style={{ flex: 1, gap: 4 }}>
                              <View style={styles.rowBetween}>
                                <Text style={styles.specLabel}>{b.color}</Text>
                                <Text style={styles.qtyPillText}>
                                  المطلوب: {b.quantity} {om.unit}
                                </Text>
                              </View>

                              <Text style={styles.specText}>
                                {perPiece > 0
                                  ? pieces > 0
                                    ? `${perPiece} لكل قطعة × ${pieces} قطعة`
                                    : `${perPiece} لكل قطعة (بانتظار كميات القماش)`
                                  : `${b.quantity} ${om.unit}`}
                              </Text>

                              <Pressable
                                style={[
                                  styles.clothTag,
                                  !b.clothColor && styles.clothTagUnlinked,
                                ]}
                                onPress={() => {
                                  setCustomLinkClothColor(b.clothColor ?? "");
                                  setLinkingBreakdown({
                                    id: b.id,
                                    label: `${om.material?.name ?? om.customName} — ${b.color}`,
                                    currentClothColor: b.clothColor ?? null,
                                  });
                                }}
                              >
                                <Ionicons
                                  name="link-outline"
                                  size={11}
                                  color={
                                    b.clothColor
                                      ? colors.primary
                                      : colors.textMuted
                                  }
                                />
                                <Text
                                  style={[
                                    styles.clothTagText,
                                    !b.clothColor && {
                                      color: colors.textMuted,
                                    },
                                  ]}
                                >
                                  {b.clothColor
                                    ? `قماش: ${b.clothColor}`
                                    : "ربط بلون قماش"}
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : null}

              {om.note ? (
                <View style={styles.specBox}>
                  <Text style={styles.specLabel}>المواصفات والملاحظات</Text>
                  <Text style={styles.specText}>{om.note}</Text>
                </View>
              ) : null}

              {/* Unified Edit / Delete Actions */}
              <EditDeleteActions
                onEdit={() =>
                  router.push(
                    (isFabric
                      ? `/(app)/orders/${orderId}/fabric-form?materialId=${om.id}`
                      : `/(app)/orders/${orderId}/accessory-form?materialId=${om.id}`) as any,
                  )
                }
                onDelete={() => confirmDelete(om)}
                disabled={remove.isPending}
              />
            </View>
          );
        })
      )}

      {/* Modal 1 (Cloth Step): Link / Unlink accessories for a specific cloth color */}
      <Modal
        visible={Boolean(linkingClothColor)}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkingClothColor(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setLinkingClothColor(null)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>
                إكسسوارات لون القماش: {linkingClothColor?.color}
              </Text>
              <Pressable onPress={() => setLinkingClothColor(null)}>
                <Ionicons name="close" size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            {allAccessoryBreakdowns.length === 0 ? (
              <Text style={styles.empty}>
                لا توجد إكسسوارات مضافة لهذا الطلب بعد
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 320 }}>
                <View style={{ gap: 8 }}>
                  {allAccessoryBreakdowns.map((a) => {
                    const isLinkedHere =
                      a.breakdown.clothColor?.trim().toLowerCase() ===
                        linkingClothColor?.color.trim().toLowerCase() &&
                      a.clothMaterialId === linkingClothColor?.materialId;
                    const linkedElsewhere =
                      Boolean(a.breakdown.clothColor) && !isLinkedHere;

                    return (
                      <Pressable
                        key={a.breakdown.id}
                        style={[
                          styles.modalOptionRow,
                          isLinkedHere && styles.modalOptionRowActive,
                        ]}
                        disabled={linkBreakdown.isPending}
                        onPress={() =>
                          linkBreakdown.mutate({
                            breakdownId: a.breakdown.id,
                            clothColor: isLinkedHere
                              ? null
                              : (linkingClothColor?.color ?? null),
                            clothMaterialId: isLinkedHere
                              ? null
                              : (linkingClothColor?.materialId ?? null),
                          })
                        }
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.specLabel}>
                            {a.materialName} — {a.breakdown.color} (
                            {a.breakdown.qtyPerPiece ?? a.breakdown.quantity}{" "}
                            لكل قطعة)
                          </Text>
                          {linkedElsewhere ? (
                            <Text style={styles.specText}>
                              مرتبط حالياً بقماش: {a.breakdown.clothColor} (اضغط
                              للنقل هنا)
                            </Text>
                          ) : null}
                        </View>
                        <Ionicons
                          name={isLinkedHere ? "checkbox" : "square-outline"}
                          size={22}
                          color={
                            isLinkedHere ? colors.primary : colors.textMuted
                          }
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal 2 (Accessories Step): Quick-edit clothColor for a saved accessory breakdown */}
      <Modal
        visible={Boolean(linkingBreakdown)}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkingBreakdown(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setLinkingBreakdown(null)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>ربط بلون القماش</Text>
              <Pressable onPress={() => setLinkingBreakdown(null)}>
                <Ionicons name="close" size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
            <Text style={styles.specText}>{linkingBreakdown?.label}</Text>

            {availableClothColors.length > 0 ? (
              <View style={styles.chipWrap}>
                {availableClothColors.map((cc) => {
                  const active =
                    customLinkClothColor.trim().toLowerCase() ===
                    cc.label.toLowerCase();
                  return (
                    <Pressable
                      key={cc.label}
                      style={[styles.chip, active && styles.chipSel]}
                      onPress={() => setCustomLinkClothColor(cc.label)}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextSel]}
                      >
                        {cc.label} ({cc.pieces} قطعة)
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <TextInput
              style={styles.input}
              placeholder="اكتب لون القماش أو اتركه فارغاً لإلغاء الربط"
              placeholderTextColor={colors.textMuted}
              value={customLinkClothColor}
              onChangeText={setCustomLinkClothColor}
              textAlign="right"
            />

            <View style={styles.row}>
              {linkingBreakdown?.currentClothColor ? (
                <Pressable
                  style={styles.smallSoftBtn}
                  disabled={linkBreakdown.isPending}
                  onPress={() =>
                    linkingBreakdown &&
                    linkBreakdown.mutate({
                      breakdownId: linkingBreakdown.id,
                      clothColor: null,
                      clothMaterialId: null,
                    })
                  }
                >
                  <Text style={styles.addBtnText}>إلغاء الربط</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={[styles.submit, { flex: 1 }]}
                disabled={linkBreakdown.isPending}
                onPress={() =>
                  linkingBreakdown &&
                  linkBreakdown.mutate({
                    breakdownId: linkingBreakdown.id,
                    clothColor: customLinkClothColor.trim() || null,
                  })
                }
              >
                <Text style={styles.submitText}>حفظ الربط</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
