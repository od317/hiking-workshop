import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { TabSwitcher } from "@/components/tab-switcher";
import {
  AccessoryPrepSourcePool,
  OrderAccessoryPrepItem,
  OrderAccessoryPrepSummary,
  Workshop,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles as s } from "@/styles/accessory-prep.styles";
import { colors } from "@/styles/theme";

type CardActionMode = "READY" | "SEND" | "EDIT";

interface CardDraft {
  mode: CardActionMode;
  sourcePool: AccessoryPrepSourcePool;
  qty: string;
  processName: string;
  workshopId: string | null;
  workshopInput: string;
  ratePerPiece: string;
  note: string;
  editInitialized?: boolean;
  editNotSent: string;
  editInPrep: string;
  editReady: string;
  editNeedsFix: string;
  accessoryNote: string;
}

const EMPTY_DRAFT: CardDraft = {
  mode: "SEND",
  sourcePool: "NOT_SENT",
  qty: "",
  processName: "",
  workshopId: null,
  workshopInput: "",
  ratePerPiece: "",
  note: "",
  editInitialized: false,
  editNotSent: "",
  editInPrep: "",
  editReady: "",
  editNeedsFix: "",
  accessoryNote: "",
};

const QUICK_PROCESSES = [
  "صبغ",
  "تقصير",
  "تغيير رأس",
  "تنظيف",
  "جاهز من المستودع",
];

const round3 = (n: number) => Math.round(n * 1000) / 1000;

function decimalOnly(v: string) {
  let out = "";
  let dot = false;
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if (ch === "." && !dot) {
      out += ch;
      dot = true;
    }
  }
  return out;
}

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

function notifyError(title: string, msg: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}: ${msg}`);
  } else {
    Alert.alert(title, msg);
  }
}

export function AccessoryPrepTab({ orderId }: { orderId: string }) {
  const qc = useQueryClient();

  const [drafts, setDrafts] = useState<Record<string, CardDraft>>({});
  const [receivingBatchId, setReceivingBatchId] = useState<string | null>(null);
  const [recReadyQty, setRecReadyQty] = useState("");
  const [recFixQty, setRecFixQty] = useState("");
  const [recNote, setRecNote] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["order-accessory-prep", orderId],
    queryFn: () =>
      apiFetch<OrderAccessoryPrepSummary>(`/orders/${orderId}/accessory-prep`),
  });

  const { data: workshops = [] } = useQuery({
    queryKey: ["workshops"],
    queryFn: () => apiFetch<Workshop[]>("/workshops"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["order-accessory-prep", orderId] });
    qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
    qc.invalidateQueries({ queryKey: ["workshops"] });
    qc.invalidateQueries({ queryKey: ["order", orderId] });
  };

  const getDraft = (key: string): CardDraft => drafts[key] ?? EMPTY_DRAFT;
  const updateDraft = (key: string, patch: Partial<CardDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? EMPTY_DRAFT), ...patch },
    }));
  };

  const createWorkshop = useMutation({
    mutationFn: (vars: { cardKey: string; name: string }) =>
      apiFetch<Workshop>("/workshops", {
        method: "POST",
        body: { name: vars.name },
      }),
    onSuccess: (created, vars) => {
      qc.invalidateQueries({ queryKey: ["workshops"] });
      updateDraft(vars.cardKey, {
        workshopId: created.id,
        workshopInput: created.name,
      });
    },
    onError: (err) =>
      notifyError(
        "تعذر إضافة المشغل",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  const recordReady = useMutation({
    mutationFn: (vars: {
      cardKey: string;
      item: OrderAccessoryPrepItem;
      quantity: number;
      processName: string;
      sourcePool: AccessoryPrepSourcePool;
      note?: string;
    }) =>
      apiFetch(`/orders/${orderId}/accessory-prep/ready`, {
        method: "POST",
        body: {
          orderMaterialId: vars.item.orderMaterialId,
          accessoryColor: vars.item.accessoryColor,
          clothColor: vars.item.clothColor ?? "",
          quantity: vars.quantity,
          processName: vars.processName,
          sourcePool: vars.sourcePool,
          note: vars.note,
        },
      }),
    onSuccess: (_res, vars) => {
      updateDraft(vars.cardKey, { qty: "", note: "" });
      invalidate();
    },
    onError: (err) =>
      notifyError(
        "تعذر الحفظ",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  const sendBatch = useMutation({
    mutationFn: (vars: {
      cardKey: string;
      item: OrderAccessoryPrepItem;
      workshopId: string;
      sentQty: number;
      processName: string;
      ratePerPieceMinor: number;
      sourcePool: AccessoryPrepSourcePool;
      note?: string;
    }) =>
      apiFetch(`/orders/${orderId}/accessory-prep/batches`, {
        method: "POST",
        body: {
          orderMaterialId: vars.item.orderMaterialId,
          accessoryColor: vars.item.accessoryColor,
          clothColor: vars.item.clothColor ?? "",
          workshopId: vars.workshopId,
          processName: vars.processName,
          sentQty: vars.sentQty,
          ratePerPieceMinor: vars.ratePerPieceMinor,
          sourcePool: vars.sourcePool,
          note: vars.note,
        },
      }),
    onSuccess: (_res, vars) => {
      updateDraft(vars.cardKey, { qty: "", note: "" });
      invalidate();
    },
    onError: (err) =>
      notifyError(
        "تعذر الإرسال",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  const setPrepStatus = useMutation({
    mutationFn: (vars: {
      cardKey: string;
      item: OrderAccessoryPrepItem;
      notSentQty: number;
      inPrepQty: number;
      readyQty: number;
      needsFixQty: number;
      note: string;
    }) =>
      apiFetch(`/orders/${orderId}/accessory-prep/set-status`, {
        method: "POST",
        body: {
          orderMaterialId: vars.item.orderMaterialId,
          accessoryColor: vars.item.accessoryColor,
          clothColor: vars.item.clothColor ?? "",
          notSentQty: vars.notSentQty,
          inPrepQty: vars.inPrepQty,
          readyQty: vars.readyQty,
          needsFixQty: vars.needsFixQty,
          note: vars.note,
        },
      }),
    onSuccess: (_res, vars) => {
      updateDraft(vars.cardKey, { editInitialized: false });
      invalidate();
    },
    onError: (err) =>
      notifyError(
        "تعذر تعديل الحالة",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  const receiveBatch = useMutation({
    mutationFn: (vars: {
      batchId: string;
      readyQty: number;
      needsFixQty: number;
      note?: string;
    }) =>
      apiFetch(`/accessory-prep-batches/${vars.batchId}/receive`, {
        method: "POST",
        body: {
          readyQty: vars.readyQty,
          needsFixQty: vars.needsFixQty,
          note: vars.note,
        },
      }),
    onSuccess: () => {
      setReceivingBatchId(null);
      setRecReadyQty("");
      setRecFixQty("");
      setRecNote("");
      invalidate();
    },
    onError: (err) =>
      notifyError(
        "تعذر الاستلام",
        err instanceof ApiError ? err.message : "حدث خطأ",
      ),
  });

  if (isLoading) {
    return (
      <ActivityIndicator
        color={colors.primary}
        style={{ marginVertical: 20 }}
      />
    );
  }

  if (isError || !data) {
    return (
      <View style={s.centerBox}>
        <Text style={s.errorText}>
          {error instanceof ApiError
            ? error.message
            : "تعذر تحميل بيانات التجهيز"}
        </Text>
        <Pressable style={s.retryBtn} onPress={() => refetch()}>
          <Text style={s.secondaryBtnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  if (data.items.length === 0) {
    return (
      <Text style={s.emptyText}>
        أضف الإكسسوارات في تبويب «الإكسسوارات» أولاً للبدء في تجهيزها.
      </Text>
    );
  }

  return (
    <View style={s.wrap}>
      {/* Global 4-Bucket Summary */}
      <View style={s.summaryCard}>
        <View style={s.summaryHeader}>
          <Text style={s.summaryTitle}>ملخص تجهيز الإكسسوارات</Text>
          <View style={s.neededPill}>
            <Text style={s.neededPillText}>
              المطلوب: {data.totals.neededQty}
            </Text>
          </View>
        </View>

        <View style={s.summaryStatsRow}>
          <View style={s.summaryStatBox}>
            <Text style={s.statLabel}>لم يُرسل</Text>
            <Text style={s.statVal}>{data.totals.notSentQty}</Text>
          </View>
          <View style={[s.summaryStatBox, s.summaryStatWarn]}>
            <Text style={s.statLabel}>قيد التجهيز</Text>
            <Text style={[s.statVal, { color: colors.warning.title }]}>
              {data.totals.inPrepQty}
            </Text>
          </View>
          <View style={[s.summaryStatBox, s.summaryStatOk]}>
            <Text style={s.statLabel}>جاهز</Text>
            <Text style={[s.statVal, { color: colors.ok }]}>
              {data.totals.readyQty}
            </Text>
          </View>
          <View style={[s.summaryStatBox, s.summaryStatDanger]}>
            <Text style={s.statLabel}>تعديل</Text>
            <Text style={[s.statVal, { color: colors.dangerText }]}>
              {data.totals.needsFixQty}
            </Text>
          </View>
        </View>
      </View>

      {/* Per Accessory + Cloth Color Cards */}
      {data.items.map((item) => {
        const draft = getDraft(item.key);
        const qtyNum = Number(draft.qty) || 0;
        const cleanProcess = draft.processName.trim();

        const matchedWorkshop =
          workshops.find((w) => w.id === draft.workshopId) ??
          workshops.find(
            (w) =>
              w.name.trim().toLowerCase() ===
              draft.workshopInput.trim().toLowerCase(),
          );

        const fixLimitExceeded =
          draft.sourcePool === "NEEDS_FIX" && qtyNum > item.needsFixQty;

        const canSubmitReady =
          qtyNum > 0 &&
          Boolean(cleanProcess) &&
          !fixLimitExceeded &&
          !recordReady.isPending;

        const canSubmitSend =
          qtyNum > 0 &&
          Boolean(cleanProcess) &&
          Boolean(matchedWorkshop) &&
          !fixLimitExceeded &&
          !sendBatch.isPending;

        const eNotSent = round3(Number(draft.editNotSent) || 0);
        const eInPrep = round3(Number(draft.editInPrep) || 0);
        const eReady = round3(Number(draft.editReady) || 0);
        const eNeedsFix = round3(Number(draft.editNeedsFix) || 0);
        const editSum = round3(
          eNotSent + eInPrep + eReady + eNeedsFix,
        );
        const editSumMatches =
          Math.abs(editSum - item.neededQty) <= 0.01;
        const canSubmitEdit =
          editSumMatches && !setPrepStatus.isPending;

        const handleSelectMode = (mode: CardActionMode) => {
          if (mode === "EDIT" && !draft.editInitialized) {
            updateDraft(item.key, {
              mode,
              editInitialized: true,
              editNotSent: String(item.notSentQty),
              editInPrep: String(item.inPrepQty),
              editReady: String(item.readyQty),
              editNeedsFix: String(item.needsFixQty),
              accessoryNote: item.note ?? "",
            });
          } else {
            updateDraft(item.key, { mode });
          }
        };

        const updateBalancedField = (
          field: "editReady" | "editInPrep" | "editNeedsFix",
          rawVal: string,
        ) => {
          const clean = decimalOnly(rawVal);
          const num = Number(clean) || 0;
          const nextReady =
            field === "editReady" ? num : Number(draft.editReady) || 0;
          const nextInPrep =
            field === "editInPrep" ? num : Number(draft.editInPrep) || 0;
          const nextNeedsFix =
            field === "editNeedsFix" ? num : Number(draft.editNeedsFix) || 0;
          const autoNotSent = Math.max(
            0,
            round3(
              item.neededQty - nextReady - nextInPrep - nextNeedsFix,
            ),
          );
          updateDraft(item.key, {
            [field]: clean,
            editNotSent: String(autoNotSent),
          });
        };

        return (
          <View key={item.key} style={s.card}>
            {/* Card Header */}
            <View style={s.cardHeader}>
              <View style={s.cardTitleRow}>
                <View
                  style={[
                    s.dot,
                    {
                      backgroundColor: colorDot(
                        item.clothColor ?? item.accessoryColor,
                      ),
                    },
                  ]}
                />
                <View style={s.cardTitleCol}>
                  <Text style={s.cardTitle} numberOfLines={2}>
                    {item.accessoryName}
                  </Text>
                  <Text style={s.cardSub} numberOfLines={2}>
                    لون الإكسسوار: {item.accessoryColor}
                    {item.clothColor ? ` • لقماش ${item.clothColor}` : ""}
                  </Text>
                  {item.note ? (
                    <Text style={s.cardSub} numberOfLines={2}>
                      ملاحظة: {item.note}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={s.neededPill}>
                <Text style={s.neededPillText}>
                  {item.neededQty} {item.unit}
                </Text>
              </View>
            </View>

            {/* 4-Bucket Strip */}
            <View style={s.statsBar}>
              <View style={s.statCell}>
                <Text style={s.statLabel}>لم يُرسل</Text>
                <Text style={s.statCellVal}>{item.notSentQty}</Text>
              </View>
              <View style={s.statDivider} />
              <View style={s.statCell}>
                <Text style={s.statLabel}>قيد التجهيز</Text>
                <Text style={[s.statCellVal, { color: colors.warning.title }]}>
                  {item.inPrepQty}
                </Text>
              </View>
              <View style={s.statDivider} />
              <View style={s.statCell}>
                <Text style={s.statLabel}>جاهز</Text>
                <Text style={[s.statCellVal, { color: colors.ok }]}>
                  {item.readyQty}
                </Text>
              </View>
              <View style={s.statDivider} />
              <View style={s.statCell}>
                <Text style={s.statLabel}>تعديل</Text>
                <Text style={[s.statCellVal, { color: colors.dangerText }]}>
                  {item.needsFixQty}
                </Text>
              </View>
            </View>

            <View style={s.divider} />

            {/* Action Mode Switcher (shared TabSwitcher) */}
            <TabSwitcher
              value={draft.mode}
              onChange={handleSelectMode}
              tabs={[
                { key: "SEND", label: "إرسال للتجهيز (مشغل)" },
                { key: "READY", label: "تسجيل جاهز مباشرة" },
                { key: "EDIT", label: "تعديل الحالة" },
              ]}
            />

            {draft.mode === "EDIT" ? (
              <View style={s.formBox}>
                <View style={s.chipWrap}>
                  <Pressable
                    style={s.chip}
                    onPress={() =>
                      updateDraft(item.key, {
                        editNotSent: "0",
                        editInPrep: "0",
                        editReady: String(item.neededQty),
                        editNeedsFix: "0",
                      })
                    }
                  >
                    <Text style={s.chipText}>الكل جاهز</Text>
                  </Pressable>
                  <Pressable
                    style={s.chip}
                    onPress={() =>
                      updateDraft(item.key, {
                        editNotSent: "0",
                        editInPrep: String(item.neededQty),
                        editReady: "0",
                        editNeedsFix: "0",
                      })
                    }
                  >
                    <Text style={s.chipText}>الكل قيد التجهيز</Text>
                  </Pressable>
                  <Pressable
                    style={s.chip}
                    onPress={() =>
                      updateDraft(item.key, {
                        editNotSent: "0",
                        editInPrep: "0",
                        editReady: "0",
                        editNeedsFix: String(item.neededQty),
                      })
                    }
                  >
                    <Text style={s.chipText}>الكل يحتاج تعديل</Text>
                  </Pressable>
                  <Pressable
                    style={s.chip}
                    onPress={() =>
                      updateDraft(item.key, {
                        editNotSent: String(item.neededQty),
                        editInPrep: "0",
                        editReady: "0",
                        editNeedsFix: "0",
                      })
                    }
                  >
                    <Text style={s.chipText}>الكل لم يُرسل</Text>
                  </Pressable>
                </View>

                <View style={s.fieldRow}>
                  <View style={s.field}>
                    <Text style={s.label}>جاهز ({item.unit})</Text>
                    <TextInput
                      style={[s.input, s.inputCenter]}
                      value={draft.editReady}
                      onChangeText={(v) => updateBalancedField("editReady", v)}
                      keyboardType="decimal-pad"
                      textAlign="center"
                    />
                  </View>
                  <View style={s.field}>
                    <Text style={s.label}>قيد التجهيز ({item.unit})</Text>
                    <TextInput
                      style={[s.input, s.inputCenter]}
                      value={draft.editInPrep}
                      onChangeText={(v) => updateBalancedField("editInPrep", v)}
                      keyboardType="decimal-pad"
                      textAlign="center"
                    />
                  </View>
                </View>

                <View style={s.fieldRow}>
                  <View style={s.field}>
                    <Text style={s.label}>يحتاج تعديل ({item.unit})</Text>
                    <TextInput
                      style={[s.input, s.inputCenter]}
                      value={draft.editNeedsFix}
                      onChangeText={(v) =>
                        updateBalancedField("editNeedsFix", v)
                      }
                      keyboardType="decimal-pad"
                      textAlign="center"
                    />
                  </View>
                  <View style={s.field}>
                    <Text style={s.label}>لم يُرسل ({item.unit})</Text>
                    <TextInput
                      style={[s.input, s.inputCenter]}
                      value={draft.editNotSent}
                      onChangeText={(v) =>
                        updateDraft(item.key, { editNotSent: decimalOnly(v) })
                      }
                      keyboardType="decimal-pad"
                      textAlign="center"
                    />
                  </View>
                </View>

                {!editSumMatches ? (
                  <Text style={s.errorText}>
                    المجموع الحالي ({editSum}) يجب أن يساوي المطلوب (
                    {item.neededQty} {item.unit})
                  </Text>
                ) : null}

                <View style={s.fieldBlock}>
                  <Text style={s.label}>ملاحظة الإكسسوار (تظهر في التقرير)</Text>
                  <TextInput
                    style={s.input}
                    placeholder="أضف ملاحظة خاصة بهذا الإكسسوار..."
                    placeholderTextColor={colors.textMuted}
                    value={draft.accessoryNote}
                    onChangeText={(v) =>
                      updateDraft(item.key, { accessoryNote: v })
                    }
                  />
                </View>

                <Pressable
                  style={[s.primaryBtn, !canSubmitEdit && s.btnDisabled]}
                  disabled={!canSubmitEdit}
                  onPress={() =>
                    setPrepStatus.mutate({
                      cardKey: item.key,
                      item,
                      notSentQty: eNotSent,
                      inPrepQty: eInPrep,
                      readyQty: eReady,
                      needsFixQty: eNeedsFix,
                      note: draft.accessoryNote,
                    })
                  }
                >
                  <Ionicons
                    name="save-outline"
                    size={15}
                    color={colors.onPrimary}
                  />
                  <Text style={s.primaryBtnText}>
                    {setPrepStatus.isPending
                      ? "جاري الحفظ..."
                      : "حفظ الحالة والكميات"}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
            {/* Source Pool Switcher (only if needsFixQty > 0) */}
            {item.needsFixQty > 0 ? (
              <View style={s.chipWrap}>
                <Pressable
                  style={[
                    s.chip,
                    draft.sourcePool === "NOT_SENT" && s.chipActive,
                  ]}
                  onPress={() =>
                    updateDraft(item.key, { sourcePool: "NOT_SENT" })
                  }
                >
                  <Text
                    style={[
                      s.chipText,
                      draft.sourcePool === "NOT_SENT" && s.chipTextActive,
                    ]}
                  >
                    من غير المرسل ({item.notSentQty})
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    s.chip,
                    draft.sourcePool === "NEEDS_FIX" && s.chipActive,
                  ]}
                  onPress={() =>
                    updateDraft(item.key, { sourcePool: "NEEDS_FIX" })
                  }
                >
                  <Text
                    style={[
                      s.chipText,
                      draft.sourcePool === "NEEDS_FIX" && s.chipTextActive,
                    ]}
                  >
                    من يحتاج تعديل ({item.needsFixQty})
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Form Fields */}
            <View style={s.formBox}>
              <View style={s.fieldBlock}>
                <Text style={s.label}>العملية (مثال: صبغ، تقصير...)</Text>
                <TextInput
                  style={s.input}
                  placeholder={
                    item.clothColor
                      ? `مثال: صبغ ${item.clothColor}`
                      : "اكتب العملية..."
                  }
                  placeholderTextColor={colors.textMuted}
                  value={draft.processName}
                  onChangeText={(v) =>
                    updateDraft(item.key, { processName: v })
                  }
                />
              </View>

              <View style={s.chipWrap}>
                {QUICK_PROCESSES.map((proc) => {
                  const fullProc =
                    proc === "صبغ" && item.clothColor
                      ? `صبغ ${item.clothColor}`
                      : proc;
                  const active = draft.processName.trim() === fullProc;
                  return (
                    <Pressable
                      key={proc}
                      style={[s.chip, active && s.chipActive]}
                      onPress={() =>
                        updateDraft(item.key, { processName: fullProc })
                      }
                    >
                      <Text style={[s.chipText, active && s.chipTextActive]}>
                        {fullProc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Quantity & Optional Rate */}
              <View style={s.fieldRow}>
                <View style={s.field}>
                  <Text style={s.label}>العدد ({item.unit})</Text>
                  <TextInput
                    style={[s.input, s.inputCenter]}
                    placeholder={
                      draft.sourcePool === "NEEDS_FIX"
                        ? `حتى ${item.needsFixQty}`
                        : item.notSentQty > 0
                          ? String(item.notSentQty)
                          : "0"
                    }
                    placeholderTextColor={colors.textMuted}
                    value={draft.qty}
                    onChangeText={(v) =>
                      updateDraft(item.key, { qty: decimalOnly(v) })
                    }
                    keyboardType="decimal-pad"
                    textAlign="center"
                  />
                </View>

                {draft.mode === "SEND" ? (
                  <View style={s.field}>
                    <Text style={s.label}>أجر القطعة (اختياري)</Text>
                    <TextInput
                      style={[s.input, s.inputCenter]}
                      placeholder="0 ل.س"
                      placeholderTextColor={colors.textMuted}
                      value={draft.ratePerPiece}
                      onChangeText={(v) =>
                        updateDraft(item.key, { ratePerPiece: digitsOnly(v) })
                      }
                      keyboardType="number-pad"
                      textAlign="center"
                    />
                  </View>
                ) : null}
              </View>

              {fixLimitExceeded ? (
                <Text style={s.errorText}>
                  المتاح للتعديل حالياً هو {item.needsFixQty} {item.unit} فقط
                </Text>
              ) : null}

              {/* Workshop Picker when Sending */}
              {draft.mode === "SEND" ? (
                <View style={s.fieldBlock}>
                  <Text style={s.label}>المشغل / المصبغة</Text>
                  <View style={s.workshopRow}>
                    <TextInput
                      style={[s.input, { flex: 1 }]}
                      placeholder="اسم المشغل أو المصبغة"
                      placeholderTextColor={colors.textMuted}
                      value={draft.workshopInput}
                      onChangeText={(v) =>
                        updateDraft(item.key, {
                          workshopInput: v,
                          workshopId: null,
                        })
                      }
                    />
                    <Pressable
                      style={[
                        s.addWorkshopBtn,
                        (!draft.workshopInput.trim() ||
                          createWorkshop.isPending) &&
                          s.btnDisabled,
                      ]}
                      disabled={
                        !draft.workshopInput.trim() || createWorkshop.isPending
                      }
                      onPress={() => {
                        const clean = draft.workshopInput.trim();
                        if (!clean) return;
                        createWorkshop.mutate({
                          cardKey: item.key,
                          name: clean,
                        });
                      }}
                    >
                      <Text style={s.addWorkshopText}>إضافة</Text>
                    </Pressable>
                  </View>

                  {workshops.length > 0 ? (
                    <View style={[s.chipWrap, { marginTop: 4 }]}>
                      {workshops.map((w) => {
                        const active = matchedWorkshop?.id === w.id;
                        return (
                          <Pressable
                            key={w.id}
                            style={[s.chip, active && s.chipActive]}
                            onPress={() =>
                              updateDraft(item.key, {
                                workshopId: w.id,
                                workshopInput: w.name,
                              })
                            }
                          >
                            <Text
                              style={[s.chipText, active && s.chipTextActive]}
                            >
                              {w.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={s.fieldBlock}>
                <Text style={s.label}>ملاحظة (اختياري)</Text>
                <TextInput
                  style={s.input}
                  placeholder="أضف ملاحظة..."
                  placeholderTextColor={colors.textMuted}
                  value={draft.note}
                  onChangeText={(v) => updateDraft(item.key, { note: v })}
                />
              </View>

              {draft.mode === "SEND" ? (
                <Pressable
                  style={[s.primaryBtn, !canSubmitSend && s.btnDisabled]}
                  disabled={!canSubmitSend}
                  onPress={() => {
                    if (!matchedWorkshop) return;
                    sendBatch.mutate({
                      cardKey: item.key,
                      item,
                      workshopId: matchedWorkshop.id,
                      sentQty: qtyNum,
                      processName: cleanProcess,
                      ratePerPieceMinor: Number(draft.ratePerPiece) || 0,
                      sourcePool: draft.sourcePool,
                      note: draft.note.trim() || undefined,
                    });
                  }}
                >
                  <Ionicons
                    name="send-outline"
                    size={14}
                    color={colors.onPrimary}
                  />
                  <Text style={s.primaryBtnText}>
                    {sendBatch.isPending ? "جاري الإرسال..." : "إرسال للتجهيز"}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  style={[s.primaryBtn, !canSubmitReady && s.btnDisabled]}
                  disabled={!canSubmitReady}
                  onPress={() =>
                    recordReady.mutate({
                      cardKey: item.key,
                      item,
                      quantity: qtyNum,
                      processName: cleanProcess,
                      sourcePool: draft.sourcePool,
                      note: draft.note.trim() || undefined,
                    })
                  }
                >
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={15}
                    color={colors.onPrimary}
                  />
                  <Text style={s.primaryBtnText}>
                    {recordReady.isPending ? "جاري الحفظ..." : "تأكيد الجاهز"}
                  </Text>
                </Pressable>
              )}
            </View>
              </>
            )}

            {/* Sent Batches List + Receive Form */}
            {item.batches.length > 0 ? (
              <View style={s.historySection}>
                <Text style={s.subHeading}>
                  دفعات التجهيز ({item.batches.length})
                </Text>

                {item.batches.map((b) => {
                  const isReceiving = receivingBatchId === b.id;
                  const done = b.remainingQty <= 0;
                  const rReady = Number(recReadyQty) || 0;
                  const rFix = Number(recFixQty) || 0;
                  const recSum = rReady + rFix;
                  const canReceive =
                    recSum > 0 &&
                    recSum <= b.remainingQty &&
                    !receiveBatch.isPending;

                  return (
                    <View key={b.id} style={s.batchBox}>
                      <View style={s.batchHead}>
                        <View style={s.batchInfo}>
                          <Text style={s.batchTitle}>
                            {b.workshop.name} — {b.processName}
                          </Text>
                          <Text style={s.batchMeta}>
                            مرسل: {b.sentQty} • جاهز: {b.receivedReadyQty} •
                            تعديل: {b.receivedNeedsFixQty} • متبقي:{" "}
                            {b.remainingQty}
                          </Text>
                          {b.ratePerPieceMinor > 0 ? (
                            <Text style={s.batchMeta}>
                              أجر القطعة: {b.ratePerPieceMinor} ل.س
                            </Text>
                          ) : null}
                          {b.note ? (
                            <Text style={s.batchMeta}>ملاحظة: {b.note}</Text>
                          ) : null}
                        </View>

                        <View
                          style={[
                            s.statusBadge,
                            done ? s.statusBadgeDone : s.statusBadgePending,
                          ]}
                        >
                          <Text
                            style={[
                              s.statusBadgeText,
                              {
                                color: done ? colors.ok : colors.warning.title,
                              },
                            ]}
                          >
                            {done ? "مستلمة" : `متبقي ${b.remainingQty}`}
                          </Text>
                        </View>
                      </View>

                      {!done ? (
                        <>
                          <Pressable
                            style={s.secondaryBtn}
                            onPress={() => {
                              setRecReadyQty("");
                              setRecFixQty("");
                              setRecNote("");
                              setReceivingBatchId(isReceiving ? null : b.id);
                            }}
                          >
                            <Text style={s.secondaryBtnText}>
                              {isReceiving
                                ? "إلغاء الاستلام"
                                : "استلام من التجهيز"}
                            </Text>
                          </Pressable>

                          {isReceiving ? (
                            <View style={s.receiveBox}>
                              <View style={s.fieldRow}>
                                <View style={s.field}>
                                  <Text style={s.label}>جاهز</Text>
                                  <TextInput
                                    style={[s.input, s.inputCenter]}
                                    placeholder={`حتى ${b.remainingQty}`}
                                    placeholderTextColor={colors.textMuted}
                                    value={recReadyQty}
                                    onChangeText={(v) =>
                                      setRecReadyQty(decimalOnly(v))
                                    }
                                    keyboardType="decimal-pad"
                                    textAlign="center"
                                  />
                                </View>

                                <View style={s.field}>
                                  <Text style={s.label}>يحتاج تعديل</Text>
                                  <TextInput
                                    style={[s.input, s.inputCenter]}
                                    placeholder="0"
                                    placeholderTextColor={colors.textMuted}
                                    value={recFixQty}
                                    onChangeText={(v) =>
                                      setRecFixQty(decimalOnly(v))
                                    }
                                    keyboardType="decimal-pad"
                                    textAlign="center"
                                  />
                                </View>
                              </View>

                              {recSum > b.remainingQty ? (
                                <Text style={s.errorText}>
                                  المجموع يتجاوز المتبقي للاستلام (
                                  {b.remainingQty})
                                </Text>
                              ) : null}

                              <TextInput
                                style={s.input}
                                placeholder="ملاحظة الاستلام / سبب التعديل..."
                                placeholderTextColor={colors.textMuted}
                                value={recNote}
                                onChangeText={setRecNote}
                              />

                              <Pressable
                                style={[
                                  s.primaryBtn,
                                  !canReceive && s.btnDisabled,
                                ]}
                                disabled={!canReceive}
                                onPress={() =>
                                  receiveBatch.mutate({
                                    batchId: b.id,
                                    readyQty: rReady,
                                    needsFixQty: rFix,
                                    note: recNote.trim() || undefined,
                                  })
                                }
                              >
                                <Text style={s.primaryBtnText}>
                                  {receiveBatch.isPending
                                    ? "جاري الحفظ..."
                                    : "حفظ الاستلام"}
                                </Text>
                              </Pressable>
                            </View>
                          ) : null}
                        </>
                      ) : null}

                      {b.receipts.length > 0 ? (
                        <View style={s.receiptsWrap}>
                          {b.receipts.map((r) => (
                            <Text key={r.id} style={s.receiptLine}>
                              • {fmtDate(r.createdAt)}: جاهز {r.readyQty}
                              {r.needsFixQty > 0
                                ? ` | تعديل ${r.needsFixQty}`
                                : ""}
                              {r.note ? ` — ${r.note}` : ""}
                            </Text>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Direct Ready History */}
            {item.records.length > 0 ? (
              <View style={s.historySection}>
                <Text style={s.subHeading}>
                  سجل الجاهز المباشر ({item.records.length})
                </Text>
                {item.records.map((r) => (
                  <View key={r.id} style={s.recordRow}>
                    <Text style={s.recordMain}>
                      +{r.quantity} {item.unit} — {r.processName}
                    </Text>
                    <Text style={s.batchMeta}>
                      {fmtDate(r.createdAt)}
                      {r.note ? ` • ${r.note}` : ""}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
