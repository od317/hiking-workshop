import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  AccessoryPrepSourcePool,
  OrderAccessoryPrepItem,
  OrderAccessoryPrepSummary,
  Workshop,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

type CardActionMode = "READY" | "SEND";

interface CardDraft {
  mode: CardActionMode;
  sourcePool: AccessoryPrepSourcePool;
  qty: string;
  processName: string;
  workshopId: string | null;
  workshopInput: string;
  ratePerPiece: string;
  note: string;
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
};

const QUICK_PROCESSES = [
  "صبغ",
  "تقصير",
  "تغيير رأس",
  "تنظيف",
  "جاهز من المستودع",
];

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
      <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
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
        <Pressable style={s.primaryBtn} onPress={() => refetch()}>
          <Text style={s.primaryBtnText}>إعادة المحاولة</Text>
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
        <Text style={s.summaryTitle}>
          ملخص تجهيز الإكسسوارات (الإجمالي المطلوب: {data.totals.neededQty})
        </Text>
        <View style={s.statsGrid}>
          <View style={s.statCell}>
            <Text style={s.statLabel}>لم يُرسل</Text>
            <Text style={s.statVal}>{data.totals.notSentQty}</Text>
          </View>
          <View style={[s.statCell, s.statWarn]}>
            <Text style={s.statLabel}>قيد التجهيز</Text>
            <Text style={[s.statVal, { color: colors.status.inProgress.text }]}>
              {data.totals.inPrepQty}
            </Text>
          </View>
          <View style={[s.statCell, s.statOk]}>
            <Text style={s.statLabel}>جاهز</Text>
            <Text style={[s.statVal, { color: colors.ok }]}>
              {data.totals.readyQty}
            </Text>
          </View>
          <View style={[s.statCell, s.statDanger]}>
            <Text style={s.statLabel}>يحتاج تعديل</Text>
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

        return (
          <View key={item.key} style={s.card}>
            {/* Card Header */}
            <View style={s.cardHeader}>
              <View style={s.cardTitleCol}>
                <Text style={s.cardTitle}>{item.accessoryName}</Text>
                <View style={s.colorRow}>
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
                  <Text style={s.cardSub}>
                    لون الإكسسوار: {item.accessoryColor}
                    {item.clothColor ? ` • لقماش ${item.clothColor}` : ""}
                  </Text>
                </View>
              </View>

              <View style={s.neededPill}>
                <Text style={s.neededPillText}>
                  المطلوب {item.neededQty} {item.unit}
                </Text>
              </View>
            </View>

            {/* 4-Bucket Row for This Color */}
            <View style={s.statsGrid}>
              <View style={s.statCell}>
                <Text style={s.statLabel}>لم يُرسل</Text>
                <Text style={s.statVal}>{item.notSentQty}</Text>
              </View>
              <View style={[s.statCell, s.statWarn]}>
                <Text style={s.statLabel}>قيد التجهيز</Text>
                <Text
                  style={[s.statVal, { color: colors.status.inProgress.text }]}
                >
                  {item.inPrepQty}
                </Text>
              </View>
              <View style={[s.statCell, s.statOk]}>
                <Text style={s.statLabel}>جاهز</Text>
                <Text style={[s.statVal, { color: colors.ok }]}>
                  {item.readyQty}
                </Text>
              </View>
              <View style={[s.statCell, s.statDanger]}>
                <Text style={s.statLabel}>يحتاج تعديل</Text>
                <Text style={[s.statVal, { color: colors.dangerText }]}>
                  {item.needsFixQty}
                </Text>
              </View>
            </View>

            <View style={s.divider} />

            {/* Action Mode Switcher: إرسال لمشغل | تسجيل جاهز */}
            <View style={s.modeRow}>
              <Pressable
                style={[s.modeBtn, draft.mode === "SEND" && s.modeBtnActive]}
                onPress={() => updateDraft(item.key, { mode: "SEND" })}
              >
                <Text
                  style={[
                    s.modeText,
                    draft.mode === "SEND" && s.modeTextActive,
                  ]}
                >
                  إرسال للتجهيز (مشغل)
                </Text>
              </Pressable>

              <Pressable
                style={[s.modeBtn, draft.mode === "READY" && s.modeBtnActive]}
                onPress={() => updateDraft(item.key, { mode: "READY" })}
              >
                <Text
                  style={[
                    s.modeText,
                    draft.mode === "READY" && s.modeTextActive,
                  ]}
                >
                  تسجيل جاهز مباشرة
                </Text>
              </Pressable>
            </View>

            {/* Source Pool Switcher (only shown if there are items needing fix) */}
            {item.needsFixQty > 0 ? (
              <View style={s.modeRow}>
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

            {/* Process Name + Quick Chips */}
            <View style={s.formBox}>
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
                onChangeText={(v) => updateDraft(item.key, { processName: v })}
              />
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

              {/* Quantity & Rate Row */}
              <View style={s.fieldRow}>
                <View style={s.field}>
                  <Text style={s.label}>العدد ({item.unit})</Text>
                  <TextInput
                    style={[s.input, { textAlign: "center" }]}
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
                      style={[s.input, { textAlign: "center" }]}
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
                <>
                  <Text style={s.label}>المشغل / المصبغة:</Text>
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
                          createWorkshop.isPending) && { opacity: 0.5 },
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
                      <Text style={s.addWorkshopText}>إضافة مشغل</Text>
                    </Pressable>
                  </View>

                  {workshops.length > 0 ? (
                    <View style={s.chipWrap}>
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
                </>
              ) : null}

              <Text style={s.label}>ملاحظة (اختياري):</Text>
              <TextInput
                style={s.input}
                placeholder="أضف ملاحظة..."
                placeholderTextColor={colors.textMuted}
                value={draft.note}
                onChangeText={(v) => updateDraft(item.key, { note: v })}
              />

              {draft.mode === "SEND" ? (
                <Pressable
                  style={[s.primaryBtn, !canSubmitSend && { opacity: 0.5 }]}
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
                    size={15}
                    color={colors.onPrimary}
                  />
                  <Text style={s.primaryBtnText}>
                    {sendBatch.isPending ? "جاري الإرسال..." : "إرسال للتجهيز"}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  style={[s.primaryBtn, !canSubmitReady && { opacity: 0.5 }]}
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
                    size={16}
                    color={colors.onPrimary}
                  />
                  <Text style={s.primaryBtnText}>
                    {recordReady.isPending ? "جاري الحفظ..." : "تأكيد الجاهز"}
                  </Text>
                </Pressable>
              )}
            </View>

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
                        <View style={{ flex: 1 }}>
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
                          style={[s.statusBadge, done ? s.statOk : s.statWarn]}
                        >
                          <Text
                            style={[
                              s.statusBadgeText,
                              {
                                color: done
                                  ? colors.ok
                                  : colors.status.inProgress.text,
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
                                    style={[s.input, { textAlign: "center" }]}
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
                                    style={[s.input, { textAlign: "center" }]}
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
                                  !canReceive && { opacity: 0.5 },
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

const s = StyleSheet.create({
  wrap: { gap: spacing.md },
  centerBox: { alignItems: "center", gap: spacing.sm, paddingVertical: 16 },
  emptyText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: 20,
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.dangerText,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  summaryTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  statsGrid: {
    flexDirection: rtl.row,
    gap: 6,
  },
  statCell: {
    flex: 1,
    backgroundColor: colors.rowFill,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 2,
  },
  statWarn: {
    backgroundColor: colors.status.inProgress.bg,
    borderColor: colors.status.inProgress.border,
  },
  statOk: {
    backgroundColor: colors.status.completed.bg,
    borderColor: colors.status.completed.border,
  },
  statDanger: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerText,
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    color: colors.textSecondary,
  },
  statVal: {
    fontFamily: fonts.extraBold,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  cardHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  cardTitleCol: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  colorRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.rowStroke,
  },
  cardSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  neededPill: {
    backgroundColor: colors.rowFill,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  neededPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.primary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.rowStroke,
  },
  modeRow: {
    flexDirection: rtl.row,
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    minHeight: 34,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    backgroundColor: colors.rowFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  modeBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  modeText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.textSecondary,
  },
  modeTextActive: {
    color: colors.onPrimary,
  },
  formBox: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.textSecondary,
  },
  input: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 38,
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textPrimary,
  },
  fieldRow: {
    flexDirection: rtl.row,
    gap: 8,
  },
  field: {
    flex: 1,
    gap: 4,
  },
  workshopRow: {
    flexDirection: rtl.row,
    gap: 8,
    alignItems: "center",
  },
  addWorkshopBtn: {
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    minHeight: 38,
    justifyContent: "center",
    alignItems: "center",
  },
  addWorkshopText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.primary,
  },
  chipWrap: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.textPrimary,
  },
  chipTextActive: {
    color: colors.onPrimary,
  },
  primaryBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 40,
    paddingHorizontal: 12,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.onPrimary,
  },
  secondaryBtn: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 34,
    paddingHorizontal: 10,
  },
  secondaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.primary,
  },
  historySection: {
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.rowStroke,
  },
  subHeading: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.textPrimary,
  },
  batchBox: {
    backgroundColor: colors.rowFill,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    padding: 10,
    gap: 8,
  },
  batchHead: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  batchTitle: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.textPrimary,
  },
  batchMeta: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
  },
  receiveBox: {
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.rowStroke,
  },
  receiptsWrap: {
    gap: 3,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.rowStroke,
  },
  receiptLine: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
  },
  recordRow: {
    backgroundColor: colors.rowFill,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 2,
  },
  recordMain: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.ok,
  },
});
