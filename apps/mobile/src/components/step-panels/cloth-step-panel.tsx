import { useState } from "react";
import { Alert, Image, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { StepHeader } from "@/components/step-header";
import {
  Attachment,
  OrderDetail,
  OrderMaterial,
  ProductionBoard,
  ProductionLine,
} from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { pickPhoto } from "@/lib/pick-photo";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/cloth-step-panel.styles";
import { colors } from "@/styles/theme";

const FABRIC_FORM_PATH = "/(app)/orders/[id]/fabric-form";
const HEADERS = ["المقاس", "المطلوب", "المجهز", "المتبقي", "الحالة"];

const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();

interface ColorCard {
  key: string;
  color: string;
  lines: ProductionLine[];
  fabric?: OrderMaterial;
}

/** One card per color of each fabric. */
function buildCards(
  lines: ProductionLine[],
  fabrics: OrderMaterial[],
): ColorCard[] {
  const cards: ColorCard[] = [];

  // 1. Build a card for each unique color in each fabric
  for (const f of fabrics) {
    const colorsInFabric = new Set(
      (f.breakdowns ?? []).map((b) => b.color.trim()),
    );

    // If a fabric has no breakdowns yet, we still want to show it as a card
    if (colorsInFabric.size === 0) {
      const fallbackColor = f.customColor ?? f.material?.color ?? "بدون لون";
      cards.push({
        key: `${f.id}|${norm(fallbackColor)}`,
        color: fallbackColor,
        lines: [],
        fabric: f,
      });
      continue;
    }

    for (const color of colorsInFabric) {
      if (!color) continue;
      cards.push({
        key: `${f.id}|${norm(color)}`,
        color: color,
        lines: [],
        fabric: f,
      });
    }
  }

  // 2. Attach the production lines to the correct card based on color
  for (const l of lines) {
    const matchingCards = cards.filter((c) => norm(c.color) === norm(l.color));

    // Attach to the card that belongs to a fabric.
    // If multiple fabrics share this color, we attach it to the first one.
    if (matchingCards.length > 0) {
      matchingCards[0].lines.push(l);
    } else {
      // If there's no fabric for this color, create a standalone card
      const existingStandalone = cards.find(
        (c) => !c.fabric && norm(c.color) === norm(l.color),
      );
      if (existingStandalone) {
        existingStandalone.lines.push(l);
      } else {
        cards.push({
          key: `standalone|${norm(l.color)}`,
          color: l.color,
          lines: [l],
        });
      }
    }
  }

  return cards;
}

/** Handles the photos block: fetches existing images and allows uploading new ones. */
function FabricPhotos({ materialId }: { materialId: string }) {
  const qc = useQueryClient();
  const queryKey = ["attachments", "ORDER_MATERIAL", materialId];

  const { data: photos } = useQuery({
    queryKey,
    queryFn: () =>
      apiFetch<Attachment[]>(
        `/attachments?entityType=ORDER_MATERIAL&entityId=${materialId}`,
      ),
  });

  const upload = useMutation({
    mutationFn: async () => {
      const uri = await pickPhoto();
      if (!uri) return;
      await uploadAttachment(uri, "ORDER_MATERIAL", materialId);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
    onError: (err) =>
      Alert.alert(
        "خطأ في الرفع",
        err instanceof ApiError ? err.message : "تعذر رفع الصورة",
      ),
  });

  return (
    <View style={styles.photoRow}>
      {(photos ?? []).map((p) => (
        <Image
          key={p.id}
          source={{ uri: `${API_URL}${p.url}` }}
          style={styles.photoThumb}
        />
      ))}
      <Pressable
        style={[styles.photoAdd, upload.isPending && styles.disabled]}
        disabled={upload.isPending}
        onPress={() => upload.mutate()}
      >
        <Ionicons
          name="camera-outline"
          size={20}
          color={colors.cloth.linkHint}
        />
        <Text style={styles.photoAddText}>
          {photos?.length ? "تغيير" : "إضافة صورة"}
        </Text>
      </Pressable>
    </View>
  );
}

export function ClothStepPanel({ order }: { order: OrderDetail }) {
  const orderId = order.id;
  const router = useRouter();
  const qc = useQueryClient();

  const { data: board } = useQuery({
    queryKey: ["production", orderId],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${orderId}/production`),
  });

  const { data: fabrics = [] } = useQuery({
    queryKey: ["order-materials", orderId, "FABRIC"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=FABRIC`),
  });

  const { data: accessories = [] } = useQuery({
    queryKey: ["order-materials", orderId, "ACCESSORY"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=ACCESSORY`),
  });

  const linkedAccessories = (color: string) =>
    accessories.flatMap((om) =>
      (om.breakdowns ?? [])
        .filter((b) => norm(b.clothColor) === norm(color))
        .map((b) => ({
          id: b.id,
          label: b.color,
          title: om.material?.name ?? om.customName ?? "إكسسوار",
        })),
    );

  const openForm = (params: Record<string, string> = {}) =>
    router.push({
      pathname: FABRIC_FORM_PATH,
      params: { id: orderId, ...params },
    } as any);

  const removeColor = useMutation({
    mutationFn: async (card: ColorCard) => {
      for (const l of card.lines) {
        await apiFetch(`/orders/${orderId}/lines/${l.id}`, {
          method: "DELETE",
        });
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["production", orderId] });
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
    },
    onError: (err) =>
      Alert.alert(
        "تعذر الحذف",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  const confirmRemove = (card: ColorCard) => {
    const hasCut = card.lines.some((l) => l.cutQty > 0);
    if (hasCut) {
      Alert.alert("لا يمكن الحذف", "تم قص قطع من هذا اللون");
      return;
    }
    Alert.alert("حذف اللون", `حذف مقاسات اللون ${card.color}؟`, [
      { text: "إلغاء", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: () => removeColor.mutate(card),
      },
    ]);
  };

  const cards = buildCards(board?.lines ?? [], fabrics);

  return (
    <View style={styles.panel}>
      <StepHeader orderId={orderId} stepType="CLOTH" hidePhotos />

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>
          أنواع الأقمشة المعتمدة ({cards.length})
        </Text>
        <Pressable style={styles.addBtn} onPress={() => openForm()}>
          <Text style={styles.addBtnText}>إضافة نوع قماش</Text>
          <Ionicons
            name="add-circle-outline"
            size={15}
            color={colors.cloth.addText}
          />
        </Pressable>
      </View>

      {cards.length === 0 ? (
        <Text style={styles.empty}>لا توجد أنواع أقمشة بعد</Text>
      ) : null}

      {cards.map((card, i) => {
        const links = linkedAccessories(card.color);
        const accessoryNames = [...new Set(links.map((l) => l.title))].join(
          "، ",
        );
        const edit = () => {
          if (!card.fabric) return;
          openForm({
            materialId: card.fabric.id,
            color: encodeURIComponent(card.color),
          });
        };

        // Get the cloth name from the fabric object
        const fabricName =
          card.fabric?.material?.name ??
          card.fabric?.customName ??
          "قماش غير معروف";

        return (
          <View key={card.key} style={styles.card}>
            <View style={styles.cardHead}>
              <View style={styles.indexBadge}>
                <Text style={styles.indexBadgeText}>{i + 1}</Text>
              </View>
              <Text style={styles.cardTitle}>
                اللون {i + 1} : {card.color}
              </Text>
              <View style={styles.swatch} />

              {/* 🟢 NEW: Display the Cloth Name right in the header */}
              <View style={styles.fabricNamePill}>
                <Text style={styles.fabricNameText}>{fabricName}</Text>
              </View>
            </View>

            <View style={styles.mediaRow}>
              {card.fabric ? (
                <FabricPhotos materialId={card.fabric.id} />
              ) : (
                <Pressable style={styles.photoAdd} onPress={edit}>
                  <Ionicons
                    name="camera-outline"
                    size={20}
                    color={colors.cloth.linkHint}
                  />
                  <Text style={styles.photoAddText}>إضافة صورة</Text>
                </Pressable>
              )}

              <Pressable style={styles.linkBox} onPress={edit}>
                {links.length > 0 ? (
                  links.map((l) => (
                    <View key={l.id} style={styles.linkField}>
                      <Text style={styles.linkLabel} numberOfLines={1}>
                        {l.label}
                      </Text>
                      <View style={styles.radio} />
                      <Ionicons
                        name="chevron-back"
                        size={12}
                        color={colors.cloth.linkHint}
                      />
                    </View>
                  ))
                ) : (
                  <View style={styles.linkField}>
                    <Text
                      style={[styles.linkLabel, styles.linkLabelEmpty]}
                      numberOfLines={1}
                    >
                      لم يُحدد إكسسوار
                    </Text>
                    <View style={styles.radio} />
                    <Ionicons
                      name="chevron-back"
                      size={12}
                      color={colors.cloth.linkHint}
                    />
                  </View>
                )}
                <Text style={styles.linkHint} numberOfLines={2}>
                  {links.length > 0
                    ? `مرتبط مع ${accessoryNames} في مرحلة الإكسسوارات`
                    : "اضغط لربط إكسسوار بهذا اللون"}
                </Text>
              </Pressable>
            </View>

            {card.lines.length > 0 ? (
              <View style={styles.table}>
                <View style={[styles.tableRow, styles.tableHead]}>
                  {HEADERS.map((h) => (
                    <Text key={h} style={[styles.cell, styles.headText]}>
                      {h}
                    </Text>
                  ))}
                </View>

                {card.lines.map((l) => {
                  const complete = l.orderedQty > 0 && l.remainingToCut === 0;
                  return (
                    <View key={l.id} style={styles.tableRow}>
                      <Text style={[styles.cell, styles.sizeText]}>
                        {l.size}
                      </Text>
                      <Text style={styles.cell}>{l.orderedQty}</Text>
                      <Text style={[styles.cell, styles.preparedText]}>
                        {l.cutQty}
                      </Text>
                      <Text style={styles.cell}>{l.remainingToCut}</Text>
                      <View style={styles.cellStatus}>
                        {complete ? (
                          <>
                            <Text style={styles.statusComplete}>مكتمل</Text>
                            <Ionicons
                              name="checkmark"
                              size={13}
                              color={colors.cloth.complete}
                            />
                          </>
                        ) : (
                          <Text style={styles.statusPending}>قيد التجهيز</Text>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.noSizes}>لم تُحدد المقاسات بعد</Text>
            )}

            <View style={styles.cardDivider} />

            <View style={styles.actions}>
              <Pressable style={styles.editBtn} onPress={edit}>
                <Text style={styles.editBtnText}>تعديل</Text>
              </Pressable>
              {card.lines.length > 0 ? (
                <Pressable
                  style={[
                    styles.deleteBtn,
                    removeColor.isPending && styles.disabled,
                  ]}
                  disabled={removeColor.isPending}
                  onPress={() => confirmRemove(card)}
                >
                  <Text style={styles.deleteBtnText}>حذف</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
