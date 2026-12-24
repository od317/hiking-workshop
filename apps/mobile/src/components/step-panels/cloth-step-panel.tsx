import { useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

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
  breakdown: OrderMaterialBreakdown;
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
  templateBreakdown?: OrderMaterialBreakdown;
}

interface BreakdownPayload {
  color: string;
  size: string | null;
  width: number | null;
  height: number | null;
  edgeSpace: number | null;
  pieceCount: number | null;
  quantity: number;
  qtyPerPiece: number | null;
  stockUsedQty: number | null;
  attachmentId: string | null;
  materialVariantId: string | null;
}

interface DraftSizeRow {
  localId: string;
  size: string;
  qtyText: string;
  prepared: number;
  delivered: number;
  qtyPerPiece: number | null;
  original?: OrderMaterialBreakdown;
  isNew?: boolean;
}

const dimKey = (b: {
  color: string;
  width?: string | number | null;
  height?: string | number | null;
}) =>
  `${norm(b.color)}|${b.width != null ? Number(b.width) : ""}|${b.height != null ? Number(b.height) : ""}`;

function toBreakdownPayload(b: OrderMaterialBreakdown): BreakdownPayload {
  return {
    color: b.color,
    size: b.size ?? null,
    width: b.width != null ? Number(b.width) : null,
    height: b.height != null ? Number(b.height) : null,
    edgeSpace: b.edgeSpace != null ? Number(b.edgeSpace) : null,
    pieceCount: b.pieceCount != null ? Number(b.pieceCount) : null,
    quantity: Number(b.quantity),
    qtyPerPiece: b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null,
    stockUsedQty: b.stockUsedQty != null ? Number(b.stockUsedQty) : null,
    attachmentId: b.attachmentId ?? null,
    materialVariantId: b.materialVariantId ?? null,
  };
}

function computeVariantUsages(breakdowns: BreakdownPayload[], unit: string) {
  const unitLower = (unit ?? "").trim().toLowerCase();
  const stockIsInMeters =
    unitLower === "متر" ||
    unitLower === "م" ||
    unitLower === "m" ||
    unitLower === "meter" ||
    unitLower === "meters";

  const usageMap = new Map<string, number>();
  if (stockIsInMeters) {
    for (const b of breakdowns) {
      if (b.materialVariantId && b.stockUsedQty && b.stockUsedQty > 0) {
        usageMap.set(
          b.materialVariantId,
          round3((usageMap.get(b.materialVariantId) ?? 0) + b.stockUsedQty),
        );
      }
    }
  }
  return [...usageMap.entries()].map(([variantId, quantity]) => ({
    variantId,
    quantity,
  }));
}

function invalidateClothRelatedQueries(qc: QueryClient, orderId: string) {
  qc.invalidateQueries({ queryKey: ["production", orderId] });
  qc.invalidateQueries({ queryKey: ["workshop-summary", orderId] });
  qc.invalidateQueries({ queryKey: ["order-batches", orderId] });
  qc.invalidateQueries({ queryKey: ["fulfillment", orderId] });
  qc.invalidateQueries({ queryKey: ["order", orderId] });
  qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
  qc.invalidateQueries({ queryKey: ["workshops"] });
  qc.invalidateQueries({ queryKey: ["materials"] });
  qc.invalidateQueries({ queryKey: ["orders", "today"] });
}

function resolveColorPhoto(b: OrderMaterialBreakdown): string | null {
  const att = b.attachment ?? b.materialVariant?.attachment;
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return att.key ? `${API_URL}/uploads/${att.key}` : null;
}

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
          breakdown: b,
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
        templateBreakdown: first,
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

/** Inline editable sizes & quantities table per color card */
function ColorSizesTable({
  card,
  isSaving,
  onSave,
}: {
  card: ColorCard;
  isSaving: boolean;
  onSave: (rows: DraftSizeRow[]) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);
  const [showAddRow, setShowAddRow] = useState(false);
  const [drafts, setDrafts] = useState<DraftSizeRow[]>([]);

  // Quick-add fields
  const [newSize, setNewSize] = useState("");
  const [newQty, setNewQty] = useState("");
  const [newPerPiece, setNewPerPiece] = useState("");

  const canEdit = Boolean(card.fabric);
  const defaultPerPiece =
    card.rows.find((r) => r.qtyPerPiece != null)?.qtyPerPiece ?? null;
  const tracksPerPiece = defaultPerPiece != null;

  const enterEditMode = (focusId: string | null, openAdd: boolean) => {
    if (!canEdit) return;
    setDrafts(
      card.rows.map((r) => ({
        localId: r.id,
        size: r.size,
        qtyText: String(r.required),
        prepared: r.prepared,
        delivered: r.delivered,
        qtyPerPiece: r.qtyPerPiece,
        original: r.breakdown,
      })),
    );
    setFocusedRowId(focusId);
    setShowAddRow(openAdd);
    setNewSize("");
    setNewQty("");
    setNewPerPiece(defaultPerPiece != null ? String(defaultPerPiece) : "");
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setShowAddRow(false);
    setFocusedRowId(null);
    setDrafts([]);
    setNewSize("");
    setNewQty("");
  };

  const updateRowQty = (localId: string, nextText: string) => {
    const cleaned = nextText.replace(/[^0-9]/g, "");
    setDrafts((prev) =>
      prev.map((d) => (d.localId === localId ? { ...d, qtyText: cleaned } : d)),
    );
  };

  const stepRowQty = (localId: string, delta: number) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.localId !== localId) return d;
        const current = parseInt(d.qtyText, 10) || 0;
        const next = Math.max(1, current + delta);
        return { ...d, qtyText: String(next) };
      }),
    );
  };

  const removeRow = (row: DraftSizeRow) => {
    if (drafts.length <= 1) {
      Alert.alert(
        "لا يمكن الحذف",
        "لحذف آخر مقاس، استخدم زر حذف اللون بالكامل في الأسفل.",
      );
      return;
    }

    const doRemove = () =>
      setDrafts((prev) => prev.filter((d) => d.localId !== row.localId));

    if (row.prepared > 0 || row.delivered > 0) {
      void confirmDialog({
        title: "حذف المقاس",
        message: `المقاس "${row.size}" لديه كميات مقصوصة أو مسلمة (${row.prepared} مقصوص). هل تريد حذفه؟`,
        confirmText: "حذف",
        cancelText: "تراجع",
        tone: "danger",
        onConfirm: async () => {
          doRemove();
        },
      });
    } else {
      doRemove();
    }
  };

  const buildPendingNewRow = (
    existingList: DraftSizeRow[],
  ): { row?: DraftSizeRow; error?: string } => {
    const trimmedSize = newSize.trim();
    const trimmedQty = newQty.trim();

    if (!trimmedSize && !trimmedQty) return {};
    if (!trimmedSize) return { error: "أدخل اسم المقاس الجديد." };

    const parsedQty = parseInt(trimmedQty, 10);
    if (!parsedQty || parsedQty <= 0) {
      return { error: "أدخل كمية صحيحة أكبر من صفر للمقاس الجديد." };
    }

    if (existingList.some((r) => norm(r.size) === norm(trimmedSize))) {
      return {
        error: `المقاس "${trimmedSize}" موجود بالفعل في هذا اللون، عدّل كميته مباشرة من الجدول.`,
      };
    }

    const parsedPerPiece = newPerPiece.trim()
      ? Number(newPerPiece.replace(",", "."))
      : null;
    if (
      parsedPerPiece != null &&
      (Number.isNaN(parsedPerPiece) || parsedPerPiece <= 0)
    ) {
      return { error: "قيمة استهلاك القطعة غير صحيحة." };
    }

    return {
      row: {
        localId: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        size: trimmedSize,
        qtyText: String(parsedQty),
        prepared: 0,
        delivered: 0,
        qtyPerPiece: tracksPerPiece ? parsedPerPiece : null,
        isNew: true,
      },
    };
  };

  const appendNewRowToList = () => {
    const { row, error } = buildPendingNewRow(drafts);
    if (error) {
      Alert.alert("تنبيه", error);
      return;
    }
    if (!row) return;

    setDrafts((prev) => [...prev, row]);
    setNewSize("");
    setNewQty("");
  };

  const handleSave = async () => {
    let finalRows = [...drafts];

    // If user typed a new size & qty and tapped Save directly, include it automatically
    if (showAddRow && (newSize.trim() || newQty.trim())) {
      const { row, error } = buildPendingNewRow(finalRows);
      if (error) {
        Alert.alert("تنبيه", error);
        return;
      }
      if (row) finalRows.push(row);
    }

    if (finalRows.length === 0) {
      Alert.alert("تنبيه", "أضف مقاساً واحداً على الأقل.");
      return;
    }

    const invalidRow = finalRows.find((r) => {
      const q = parseInt(r.qtyText, 10);
      return !q || q <= 0;
    });
    if (invalidRow) {
      Alert.alert(
        "كمية غير صالحة",
        `الرجاء إدخال كمية أكبر من صفر للمقاس "${invalidRow.size}".`,
      );
      return;
    }

    const executeSave = async () => {
      try {
        await onSave(finalRows);
        cancelEdit();
      } catch {
        // Error alert is handled in mutation onError
      }
    };

    const belowCut = finalRows.filter(
      (r) => (parseInt(r.qtyText, 10) || 0) < r.prepared,
    );
    if (belowCut.length > 0) {
      void confirmDialog({
        title: "الكمية أقل من المقصوص",
        message: `المقاس (${belowCut.map((r) => r.size).join("، ")}) كميته المطلوبة أقل من الكمية المقصوصة فعلياً. هل تريد الحفظ؟`,
        confirmText: "حفظ",
        cancelText: "تراجع",
        onConfirm: executeSave,
      });
      return;
    }

    await executeSave();
  };

  // --- READ MODE ---
  if (!editing) {
    return (
      <View>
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

                  {/* Tapping the required quantity opens quick inline editing */}
                  <View style={[styles.cell, { alignItems: "center" }]}>
                    <Pressable
                      disabled={!canEdit}
                      onPress={() => enterEditMode(r.id, false)}
                      style={({ pressed }) => [
                        inlineStyles.qtyPill,
                        pressed && inlineStyles.pressed,
                      ]}
                      hitSlop={6}
                    >
                      <Text style={styles.requiredText}>{r.required}</Text>
                      {canEdit ? (
                        <Ionicons
                          name="create-outline"
                          size={12}
                          color={colors.primary}
                        />
                      ) : null}
                    </Pressable>
                  </View>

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

        {canEdit ? (
          <View style={inlineStyles.quickBar}>
            <Pressable
              style={({ pressed }) => [
                inlineStyles.quickAddBtn,
                pressed && inlineStyles.pressed,
              ]}
              onPress={() => enterEditMode(null, true)}
            >
              <Ionicons
                name="add-circle-outline"
                size={15}
                color={colors.primary}
              />
              <Text style={inlineStyles.quickAddText}>إضافة مقاس</Text>
            </Pressable>

            {card.rows.length > 0 ? (
              <Pressable
                style={({ pressed }) => [
                  inlineStyles.quickEditBtn,
                  pressed && inlineStyles.pressed,
                ]}
                onPress={() => enterEditMode(null, false)}
              >
                <Ionicons
                  name="create-outline"
                  size={14}
                  color={colors.cloth.linkHint}
                />
                <Text style={inlineStyles.quickEditText}>تعديل الكميات</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }

  // --- INLINE EDIT MODE ---
  return (
    <View style={inlineStyles.editContainer}>
      {drafts.length > 0 ? (
        <View style={styles.table}>
          <View style={[styles.tableRow, styles.tableHead]}>
            <Text style={[styles.cell, styles.headText]}>المقاس</Text>
            <Text style={[inlineStyles.qtyColHead, styles.headText]}>
              المطلوب
            </Text>
            <Text style={[inlineStyles.miniCol, styles.headText]}>المقصوص</Text>
            <View style={inlineStyles.delCol} />
          </View>

          {drafts.map((row, idx) => {
            const isLast = idx === drafts.length - 1;
            const parsedQty = parseInt(row.qtyText, 10) || 0;
            const isBelowCut = parsedQty < row.prepared;

            return (
              <View
                key={row.localId}
                style={[styles.tableRow, isLast && styles.tableRowLast]}
              >
                <View style={[styles.cell, { alignItems: "center" }]}>
                  <Text style={styles.sizeText}>{row.size}</Text>
                  {row.isNew ? (
                    <Text style={inlineStyles.newBadge}>جديد</Text>
                  ) : row.qtyPerPiece != null ? (
                    <Text style={styles.perPieceSub}>
                      {row.qtyPerPiece} {card.unit}
                    </Text>
                  ) : null}
                </View>

                <View style={inlineStyles.stepperWrap}>
                  <Pressable
                    style={inlineStyles.stepBtn}
                    onPress={() => stepRowQty(row.localId, -1)}
                    hitSlop={4}
                  >
                    <Ionicons name="remove" size={14} color="#334155" />
                  </Pressable>

                  <TextInput
                    value={row.qtyText}
                    onChangeText={(t) => updateRowQty(row.localId, t)}
                    keyboardType="number-pad"
                    selectTextOnFocus
                    autoFocus={focusedRowId === row.localId}
                    style={[
                      inlineStyles.qtyInput,
                      isBelowCut && inlineStyles.qtyInputWarn,
                    ]}
                  />

                  <Pressable
                    style={inlineStyles.stepBtn}
                    onPress={() => stepRowQty(row.localId, 1)}
                    hitSlop={4}
                  >
                    <Ionicons name="add" size={14} color="#334155" />
                  </Pressable>
                </View>

                <Text style={[inlineStyles.miniCol, styles.preparedText]}>
                  {row.prepared}
                </Text>

                <Pressable
                  style={inlineStyles.delCol}
                  onPress={() => removeRow(row)}
                  hitSlop={6}
                >
                  <Ionicons name="trash-outline" size={15} color="#DC2626" />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {showAddRow ? (
        <View style={inlineStyles.addRowBox}>
          <Text style={inlineStyles.addRowTitle}>
            مقاس جديد للون {card.color}
          </Text>
          <View style={inlineStyles.addRowInputs}>
            <TextInput
              value={newSize}
              onChangeText={setNewSize}
              placeholder="المقاس (XL, 40...)"
              placeholderTextColor="#94A3B8"
              autoFocus={focusedRowId === null}
              style={[inlineStyles.addInput, { flex: 1.3 }]}
            />
            <TextInput
              value={newQty}
              onChangeText={(t) => setNewQty(t.replace(/[^0-9]/g, ""))}
              placeholder="الكمية"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              onSubmitEditing={appendNewRowToList}
              style={[inlineStyles.addInput, { flex: 1 }]}
            />
            {tracksPerPiece ? (
              <TextInput
                value={newPerPiece}
                onChangeText={(t) => setNewPerPiece(t.replace(/[^0-9.,]/g, ""))}
                placeholder={card.unit}
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
                style={[inlineStyles.addInput, { flex: 0.9 }]}
              />
            ) : null}
            <Pressable
              style={inlineStyles.addConfirmBtn}
              onPress={appendNewRowToList}
            >
              <Ionicons name="add" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          style={inlineStyles.quickAddBtn}
          onPress={() => setShowAddRow(true)}
        >
          <Ionicons
            name="add-circle-outline"
            size={15}
            color={colors.primary}
          />
          <Text style={inlineStyles.quickAddText}>إضافة مقاس آخر</Text>
        </Pressable>
      )}

      <View style={inlineStyles.saveBar}>
        <Pressable
          style={[inlineStyles.saveBtn, isSaving && styles.disabled]}
          disabled={isSaving}
          onPress={handleSave}
        >
          <Ionicons name="checkmark" size={16} color="#FFFFFF" />
          <Text style={inlineStyles.saveBtnText}>
            {isSaving ? "جاري الحفظ..." : "حفظ التعديلات"}
          </Text>
        </Pressable>

        <Pressable
          style={[inlineStyles.cancelBtn, isSaving && styles.disabled]}
          disabled={isSaving}
          onPress={cancelEdit}
        >
          <Text style={inlineStyles.cancelBtnText}>إلغاء</Text>
        </Pressable>
      </View>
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

  const saveCardSizes = useMutation({
    mutationFn: async ({
      card,
      draftRows,
    }: {
      card: ColorCard;
      draftRows: DraftSizeRow[];
    }) => {
      if (!card.fabric) return;

      const targetDimKey = dimKey({
        color: card.color,
        width: card.width,
        height: card.height,
      });

      // Keep breakdowns belonging to other colors/dimensions on the same material
      const untouchedBreakdowns = (card.fabric.breakdowns ?? [])
        .filter((b) => dimKey(b) !== targetDimKey)
        .map(toBreakdownPayload);

      const template = card.templateBreakdown;

      const updatedCardBreakdowns: BreakdownPayload[] = draftRows.map((row) => {
        const quantity = parseInt(row.qtyText, 10);
        const perPiece = row.qtyPerPiece;
        const stockUsedQty =
          perPiece != null && perPiece > 0 ? round3(quantity * perPiece) : null;

        if (row.original) {
          const base = toBreakdownPayload(row.original);
          return {
            ...base,
            size: row.size.trim(),
            quantity,
            qtyPerPiece: perPiece,
            stockUsedQty,
          };
        }

        return {
          color: template?.color ?? card.color,
          size: row.size.trim(),
          width: card.width,
          height: card.height,
          edgeSpace: card.edgeSpace,
          pieceCount: card.pieceCount,
          quantity,
          qtyPerPiece: perPiece,
          stockUsedQty,
          attachmentId: template?.attachmentId ?? null,
          materialVariantId: template?.materialVariantId ?? null,
        };
      });

      const allBreakdowns = [...untouchedBreakdowns, ...updatedCardBreakdowns];
      const variantUsages = computeVariantUsages(allBreakdowns, card.unit);

      await apiFetch(`/orders/${orderId}/materials/${card.fabric.id}`, {
        method: "PATCH",
        body: { breakdowns: allBreakdowns, variantUsages },
      });
    },
    onSettled: () => invalidateClothRelatedQueries(qc, orderId),
    onError: (err) =>
      Alert.alert(
        "تعذر الحفظ",
        err instanceof ApiError ? err.message : "حدث خطأ أثناء حفظ المقاسات",
      ),
  });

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
        .map(toBreakdownPayload);

      const variantUsages = computeVariantUsages(remaining, card.unit);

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
    onSettled: () => invalidateClothRelatedQueries(qc, orderId),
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
      invalidateClothRelatedQueries(qc, orderId);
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

            <ColorSizesTable
              card={card}
              isSaving={saveCardSizes.isPending}
              onSave={(draftRows) =>
                saveCardSizes.mutateAsync({ card, draftRows })
              }
            />

            <View style={styles.cardDivider} />

            <View style={styles.actions}>
              <Pressable style={styles.editBtn} onPress={edit}>
                <Text style={styles.editBtnText}>تعديل القماش</Text>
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

const inlineStyles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  qtyPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  quickBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 8,
  },
  quickAddBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.primary,
    backgroundColor: "#F8FAFC",
  },
  quickAddText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primary,
  },
  quickEditBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  quickEditText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.cloth.linkHint,
  },
  editContainer: {
    gap: 8,
  },
  qtyColHead: {
    flex: 1.7,
    textAlign: "center",
  },
  miniCol: {
    flex: 0.75,
    textAlign: "center",
  },
  delCol: {
    width: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  newBadge: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.primary,
    marginTop: 1,
  },
  stepperWrap: {
    flex: 1.7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  stepBtn: {
    width: 26,
    height: 28,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyInput: {
    minWidth: 44,
    height: 28,
    paddingHorizontal: 6,
    paddingVertical: 0,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: "#FFFFFF",
    textAlign: "center",
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  qtyInputWarn: {
    borderColor: "#D97706",
    backgroundColor: "#FFFBEB",
  },
  addRowBox: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 6,
  },
  addRowTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  addRowInputs: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  addInput: {
    height: 36,
    paddingHorizontal: 8,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    fontSize: 13,
    color: "#0F172A",
    textAlign: "center",
  },
  addConfirmBtn: {
    width: 36,
    height: 36,
    borderRadius: 7,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  saveBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  cancelBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
});
