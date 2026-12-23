import { Alert, Image, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { CollapsibleCard } from "@/components/collapsible-card";
import { confirmDialog } from "@/components/confirm-modal";
import { StepHeader } from "@/components/step-header";
import {
  Attachment,
  FulfillmentLine,
  FulfillmentSummary,
  OrderDetail,
  OrderMaterial,
  OrderMaterialBreakdown,
  ProductionBoard,
  ProductionLine,
} from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { pickPhoto } from "@/lib/pick-photo";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/cloth-step-panel.styles";
import { colors } from "@/styles/theme";
import { SendBackAction } from "../send-back-action";

const FABRIC_FORM_PATH = "/(app)/orders/[id]/fabric-form";
const HEADERS = ["المقاس", "المطلوب", "المقصوص", "المسلم"];

const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();
const round3 = (n: number) => Math.round(n * 1000) / 1000;

interface TableRow {
  id: string;
  size: string;
  required: number;
  prepared: number;
  delivered: number;
  qtyPerPiece: number | null;
  stockUsedQty: number | null;
}

interface ColorCard {
  key: string;
  color: string;
  width: number | null;
  height: number | null;
  edgeSpace: number | null;
  pieceCount: number | null;
  photoUrl: string | null;
  unit: string;
  totalReserved: number;
  cutConsumed: number;
  rows: TableRow[];
  fabric?: OrderMaterial;
}

const dimKey = (b: {
  color: string;
  width?: string | number | null;
  height?: string | number | null;
}) =>
  `${norm(b.color)}|${b.width != null ? Number(b.width) : ""}|${b.height != null ? Number(b.height) : ""}`;

function resolveColorPhoto(b: OrderMaterialBreakdown): string | null {
  const att = b.attachment ?? b.materialVariant?.attachment;
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return att.key ? `${API_URL}/uploads/${att.key}` : null;
}

/** Build cards using Fabric Breakdowns for sizes, merging Production (cut), Fulfillment (delivered), and per-size consumption. */
/** Build cards using Fabric Breakdowns for sizes, merging Production (cut), Fulfillment (delivered), and per-size consumption. */
function buildCards(
  lines: ProductionLine[],
  fulfillmentLines: FulfillmentLine[],
  fabrics: OrderMaterial[],
): ColorCard[] {
  const cards: ColorCard[] = [];

  for (const f of fabrics) {
    const breakdownsByEntry = new Map<string, OrderMaterialBreakdown[]>();
    for (const b of f.breakdowns ?? []) {
      const color = b.color.trim();
      if (!color) continue;
      const key = dimKey(b);
      const arr = breakdownsByEntry.get(key) ?? [];
      arr.push(b);
      breakdownsByEntry.set(key, arr);
    }

    if (breakdownsByEntry.size === 0) {
      const fallbackColor = f.customColor ?? f.material?.color ?? "بدون لون";
      cards.push({
        key: `${f.id}|${norm(fallbackColor)}`,
        color: fallbackColor,
        width: null,
        height: null,
        edgeSpace: null,
        pieceCount: null,
        photoUrl: null,
        unit: f.material?.unit ?? f.unit ?? "متر",
        totalReserved: 0,
        cutConsumed: 0,
        rows: [],
        fabric: f,
      });
      continue;
    }

    for (const [entryKey, breakdowns] of breakdownsByEntry.entries()) {
      const first = breakdowns[0];
      const colorName = first.color.trim();
      const colorLower = norm(colorName);
      const width = first.width != null ? Number(first.width) : null;
      const height = first.height != null ? Number(first.height) : null;
      const edgeSpace =
        first.edgeSpace != null ? Number(first.edgeSpace) : null;
      const pieceCount =
        first.pieceCount != null ? Number(first.pieceCount) : null;
      const photoUrl = breakdowns.map(resolveColorPhoto).find(Boolean) ?? null;

      let totalReserved = 0;
      let cutConsumed = 0;

      const rows: TableRow[] = breakdowns.map((b) => {
        const size = b.size ?? "";
        const prodMatch = lines.find(
          (l) => norm(l.color) === colorLower && norm(l.size) === norm(size),
        );
        const fulfillMatch = fulfillmentLines.find(
          (l) => norm(l.color) === colorLower && norm(l.size) === norm(size),
        );

        const required = Number(b.quantity);
        const prepared = prodMatch?.cutQty ?? 0;
        const perPiece =
          b.qtyPerPiece != null && Number(b.qtyPerPiece) > 0
            ? Number(b.qtyPerPiece)
            : b.stockUsedQty != null && required > 0
              ? round3(Number(b.stockUsedQty) / required)
              : null;
        const stockUsed =
          b.stockUsedQty != null
            ? Number(b.stockUsedQty)
            : perPiece != null
              ? round3(required * perPiece)
              : null;

        if (stockUsed != null) totalReserved += stockUsed;
        if (perPiece != null && prepared > 0) {
          cutConsumed += Math.min(prepared, required) * perPiece;
        }

        return {
          id: b.id ?? `${f.id}-${entryKey}-${size}`,
          size,
          required,
          prepared,
          delivered: fulfillMatch?.deliveredQty ?? 0,
          qtyPerPiece: perPiece,
          stockUsedQty: stockUsed,
        };
      });

      cards.push({
        key: `${f.id}|${entryKey}`,
        color: colorName,
        width,
        height,
        edgeSpace,
        pieceCount,
        photoUrl,
        unit: f.material?.unit ?? f.unit ?? "متر",
        totalReserved: round3(totalReserved),
        cutConsumed: round3(cutConsumed),
        rows,
        fabric: f,
      });
    }
  }

  return cards;
}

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

  const { data: fulfillment } = useQuery({
    queryKey: ["fulfillment", orderId],
    queryFn: () =>
      apiFetch<FulfillmentSummary>(`/orders/${orderId}/fulfillment`),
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
        .filter((b) => {
          const list = b.clothColors?.length
            ? b.clothColors
            : b.clothColor
              ? [b.clothColor]
              : [];
          return list.some((c) => norm(c) === norm(color));
        })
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
      if (!card.fabric) return;

      const targetDimKey = dimKey({
        color: card.color,
        width: card.width,
        height: card.height,
      });

      const remaining = (card.fabric.breakdowns ?? [])
        .filter((b) => dimKey(b) !== targetDimKey)
        .map((b) => ({
          color: b.color,
          size: b.size,
          width: b.width != null ? Number(b.width) : null,
          height: b.height != null ? Number(b.height) : null,
          edgeSpace: b.edgeSpace != null ? Number(b.edgeSpace) : null,
          pieceCount: b.pieceCount != null ? Number(b.pieceCount) : null,
          quantity: Number(b.quantity),
          qtyPerPiece: b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null,
          stockUsedQty: b.stockUsedQty != null ? Number(b.stockUsedQty) : null,
          attachmentId: b.attachmentId ?? null,
          materialVariantId: b.materialVariantId ?? null,
        }));

      // Recompute variantUsages from remaining rows so stock is refunded,
      // but only when the warehouse fabric's unit is meters. Non-meter
      // fabrics (e.g. كغ) record per-piece consumption in meters without
      // deducting from warehouse stock, so there is nothing to refund.
      const unitLower = (card.unit ?? "").trim().toLowerCase();
      const stockIsInMeters =
        unitLower === "متر" ||
        unitLower === "م" ||
        unitLower === "m" ||
        unitLower === "meter" ||
        unitLower === "meters";

      const usageMap = new Map<string, number>();
      if (stockIsInMeters) {
        for (const b of remaining) {
          if (b.materialVariantId && b.stockUsedQty && b.stockUsedQty > 0) {
            usageMap.set(
              b.materialVariantId,
              round3((usageMap.get(b.materialVariantId) ?? 0) + b.stockUsedQty),
            );
          }
        }
      }
      const variantUsages = [...usageMap.entries()].map(
        ([variantId, quantity]) => ({ variantId, quantity }),
      );

      const url = `/orders/${orderId}/materials/${card.fabric.id}`;
      if (remaining.length === 0) {
        await apiFetch(url, { method: "DELETE" });
      } else {
        await apiFetch(url, {
          method: "PATCH",
          body: { breakdowns: remaining, variantUsages },
        });
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["production", orderId] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", orderId] });
      qc.invalidateQueries({ queryKey: ["order-batches", orderId] });
      qc.invalidateQueries({ queryKey: ["fulfillment", orderId] });
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
      qc.invalidateQueries({ queryKey: ["workshops"] });
      qc.invalidateQueries({ queryKey: ["materials"] });
      qc.invalidateQueries({ queryKey: ["orders", "today"] });
    },
    onError: (err) =>
      Alert.alert(
        "تعذر الحذف",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  const syncQuantities = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${orderId}/materials/sync-quantities`, {
        method: "POST",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["production", orderId] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", orderId] });
      qc.invalidateQueries({ queryKey: ["order-batches", orderId] });
      qc.invalidateQueries({ queryKey: ["fulfillment", orderId] });
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
      qc.invalidateQueries({ queryKey: ["workshops"] });
      qc.invalidateQueries({ queryKey: ["orders", "today"] });
      Alert.alert(
        "تمت المزامنة",
        "تمت مطابقة جميع المراحل التالية مع كميات القماش.",
      );
    },
    onError: (err) =>
      Alert.alert(
        "تعذرت المزامنة",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  const confirmRemove = (card: ColorCard) => {
    const hasActivity = card.rows.some(
      (r) => r.prepared > 0 || r.delivered > 0,
    );
    void confirmDialog({
      title: "حذف اللون",
      message: hasActivity
        ? `سيتم حذف اللون ${card.color} وجميع سجلاته من كل المراحل (القص، المشاغل، الكوي، الفحص، والتسليم). هل أنت متأكد؟`
        : `حذف مقاسات اللون ${card.color}؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await removeColor.mutateAsync(card).catch(() => {});
      },
    });
  };

  const cards = buildCards(
    board?.lines ?? [],
    fulfillment?.lines ?? [],
    fabrics,
  );

  return (
    <View style={styles.panel}>
      <StepHeader orderId={orderId} stepType="CLOTH" hidePhotos />

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>الأقمشة المعتمدة</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <SendBackAction order={order} stepType="CLOTH" />
          {cards.length > 0 ? (
            <Pressable
              style={[
                styles.addBtn,
                syncQuantities.isPending && styles.disabled,
              ]}
              disabled={syncQuantities.isPending}
              onPress={() => syncQuantities.mutate()}
            >
              <Ionicons
                name="sync-outline"
                size={15}
                color={colors.cloth.addText}
              />
              <Text style={styles.addBtnText}>
                {syncQuantities.isPending ? "جاري..." : "مزامنة"}
              </Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.addBtn} onPress={() => openForm()}>
            <Ionicons
              name="add-circle-outline"
              size={15}
              color={colors.cloth.addText}
            />
            <Text style={styles.addBtnText}>إضافة قماش</Text>
          </Pressable>
        </View>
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

        const fabricName =
          card.fabric?.material?.name ??
          card.fabric?.customName ??
          "قماش غير معروف";
        const totalReq = card.rows.reduce((s, r) => s + r.required, 0);
        const totalCut = card.rows.reduce((s, r) => s + r.prepared, 0);
        const isFullyCut = totalReq > 0 && totalCut >= totalReq;

        return (
          <CollapsibleCard
            key={card.key}
            title={`اللون ${i + 1}: ${card.color}${
              card.height != null || card.width != null
                ? ` (${card.height ?? "—"} × ${card.width ?? "—"})`
                : ""
            }`}
            subtitle={`${fabricName} • المقاسات ${card.rows.length} • القص ${totalCut}/${totalReq}`}
            dotColor={colorDot(card.color)}
            completed={isFullyCut}
            completedLabel="تم القص بالكامل"
            defaultExpanded={false}
          >

            <View style={styles.mediaRow}>
              {card.photoUrl ? (
                <Pressable onPress={edit}>
                  <Image
                    source={{ uri: card.photoUrl }}
                    style={styles.photoThumb}
                  />
                </Pressable>
              ) : card.fabric ? (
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

            {/* Reserved stock + cut status strip */}
            {(() => {
              const totalReq = card.rows.reduce((s, r) => s + r.required, 0);
              const totalCut = card.rows.reduce((s, r) => s + r.prepared, 0);
              const isFullyCut = totalReq > 0 && totalCut >= totalReq;
              const isPartiallyCut = totalCut > 0 && totalCut < totalReq;

              const statusPalette = isFullyCut
                ? colors.status.completed
                : isPartiallyCut
                  ? colors.status.inProgress
                  : colors.status.stopped;

              const statusLabel = isFullyCut
                ? "تم القص بالكامل"
                : isPartiallyCut
                  ? `مقصوص جزئياً (${totalCut}/${totalReq})`
                  : "غير مقصوص";

              return (
                <View style={styles.statusBar}>
                  <View style={styles.reserveInfo}>
                    <Ionicons
                      name="cube-outline"
                      size={14}
                      color={colors.primary}
                    />
                    <Text style={styles.reserveText}>
                      {card.totalReserved > 0
                        ? `محجوز: ${card.totalReserved} ${card.unit}`
                        : "غير محدد من المخزون"}
                    </Text>
                    {card.cutConsumed > 0 ? (
                      <Text style={styles.reserveSubText}>
                        (مقصوص: {card.cutConsumed} {card.unit})
                      </Text>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.cutStatusPill,
                      { backgroundColor: statusPalette.bg },
                    ]}
                  >
                    <View
                      style={[
                        styles.cutStatusDot,
                        { backgroundColor: statusPalette.dot },
                      ]}
                    />
                    <Text
                      style={[
                        styles.cutStatusText,
                        { color: statusPalette.text },
                      ]}
                    >
                      {statusLabel}
                    </Text>
                  </View>
                </View>
              );
            })()}

            {card.rows.length > 0 ? (
              <View style={styles.table}>
                <View style={[styles.tableRow, styles.tableHead]}>
                  {HEADERS.map((h) => (
                    <Text key={h} style={[styles.cell, styles.headText]}>
                      {h}
                    </Text>
                  ))}
                </View>

                {card.rows.map((r, rowIdx) => {
                  const isLast = rowIdx === card.rows.length - 1;
                  return (
                    <View
                      key={r.id}
                      style={[styles.tableRow, isLast && styles.tableRowLast]}
                    >
                      <View style={[styles.cell, { alignItems: "center" }]}>
                        <Text style={styles.sizeText}>{r.size}</Text>
                        {r.qtyPerPiece != null ? (
                          <Text style={styles.perPieceSub}>
                            {r.qtyPerPiece} {card.unit}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={[styles.cell, styles.requiredText]}>
                        {r.required}
                      </Text>
                      <Text style={[styles.cell, styles.preparedText]}>
                        {r.prepared}
                      </Text>
                      <Text style={[styles.cell, styles.deliveredText]}>
                        {r.delivered}
                      </Text>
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
              {card.fabric ? (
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
          </CollapsibleCard>
        );
      })}
    </View>
  );
}
