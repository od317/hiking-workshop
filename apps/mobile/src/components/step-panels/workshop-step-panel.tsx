import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { StepHeader } from "@/components/step-header";
import {
  OrderDetail,
  ProductionBoard,
  Workshop,
  WorkshopBatch,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";
import { styles } from "@/styles/workshop-step.styles";

type BatchRow = WorkshopBatch & {
  receipts?: Array<{
    id: string;
    quantity: number;
    note?: string | null;
    createdAt: string;
  }>;
};

interface SendDraft {
  workshopId: string | null;
  workshopInput: string;
  sentQty: string;
  ratePerPiece: string;
  note: string;
}

const EMPTY_DRAFT: SendDraft = {
  workshopId: null,
  workshopInput: "",
  sentQty: "",
  ratePerPiece: "",
  note: "",
};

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

export function WorkshopStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const qc = useQueryClient();

  // Per-line send batch draft
  const [drafts, setDrafts] = useState<Record<string, SendDraft>>({});

  // Receive form (one batch open at a time)
  const [receivingBatchId, setReceivingBatchId] = useState<string | null>(null);
  const [receiveQty, setReceiveQty] = useState("");
  const [receiveNote, setReceiveNote] = useState("");

  const { data: batches } = useQuery({
    queryKey: ["order-batches", id],
    queryFn: () => apiFetch<BatchRow[]>(`/orders/${id}/workshop-batches`),
  });

  const {
    data: board,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["production", id],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${id}/production`),
  });

  const { data: workshops = [] } = useQuery({
    queryKey: ["workshops"],
    queryFn: () => apiFetch<Workshop[]>("/workshops"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["order-batches", id] });
    qc.invalidateQueries({ queryKey: ["workshops"] });
    qc.invalidateQueries({ queryKey: ["order", id] });
  };

  const getDraft = (lineId: string): SendDraft => drafts[lineId] ?? EMPTY_DRAFT;

  const updateDraft = (lineId: string, patch: Partial<SendDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [lineId]: { ...(prev[lineId] ?? EMPTY_DRAFT), ...patch },
    }));
  };

  const createWorkshop = useMutation({
    mutationFn: (vars: { lineId: string; name: string }) =>
      apiFetch<Workshop>("/workshops", {
        method: "POST",
        body: { name: vars.name },
      }),
    onSuccess: (created, vars) => {
      qc.invalidateQueries({ queryKey: ["workshops"] });
      updateDraft(vars.lineId, {
        workshopId: created.id,
        workshopInput: created.name,
      });
    },
    onError: (err) => {
      Alert.alert(
        "تعذر إضافة المشغل",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const sendBatch = useMutation({
    mutationFn: (vars: {
      orderLineId: string;
      workshopId: string;
      sentQty: number;
      ratePerPieceMinor: number;
      note?: string;
    }) =>
      apiFetch(`/orders/${id}/workshop-batches`, {
        method: "POST",
        body: {
          orderLineId: vars.orderLineId,
          workshopId: vars.workshopId,
          sentQty: vars.sentQty,
          ratePerPieceMinor: vars.ratePerPieceMinor,
          note: vars.note,
        },
      }),
    onSuccess: (_data, vars) => {
      setDrafts((prev) => ({ ...prev, [vars.orderLineId]: EMPTY_DRAFT }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الإرسال",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const receiveBatch = useMutation({
    mutationFn: (vars: { batchId: string; quantity: number }) =>
      apiFetch(`/workshop-batches/${vars.batchId}/receive`, {
        method: "POST",
        body: {
          quantity: vars.quantity,
          note: receiveNote.trim() || undefined,
        },
      }),
    onSuccess: () => {
      setReceivingBatchId(null);
      setReceiveQty("");
      setReceiveNote("");
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الاستلام",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  if (isLoading) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="WORKSHOP" hidePhotos />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !board) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="WORKSHOP" hidePhotos />
        <Text style={styles.errorText}>
          {error instanceof ApiError
            ? `خطأ ${error.status}: ${error.message}`
            : "تعذر تحميل بيانات الإنتاج"}
        </Text>
        <Pressable style={styles.saveBtn} onPress={() => refetch()}>
          <Text style={styles.saveBtnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const list = batches ?? [];
  const orderedTotal = board.totals.orderedQty;
  const sentTotal = list.reduce((s, b) => s + b.sentQty, 0);
  const receivedTotal = list.reduce((s, b) => s + b.receivedQty, 0);

  return (
    <View style={panelStyles.panel}>
      {/* Step Note Only (Photos Hidden) */}
      <StepHeader orderId={id} stepType="WORKSHOP" hidePhotos />

      {/* SUMMARY CARD */}
      <View style={styles.summaryCard}>
        <Text style={styles.summaryText}>
          تم استلام {receivedTotal} من أصل {orderedTotal} قطعة
        </Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>المطلوب</Text>
            <Text style={styles.statValue}>{orderedTotal}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>المسلّم للخياطة</Text>
            <Text style={styles.statValue}>{sentTotal}</Text>
          </View>
          <View style={[styles.statBox, styles.statBoxAccent]}>
            <Text style={styles.statLabel}>المستلم والمكتمل</Text>
            <Text style={styles.statValueAccent}>{receivedTotal}</Text>
          </View>
        </View>
      </View>

      {/* SEND BATCH CARDS (one per color / size) */}
      {board.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        board.lines.map((line) => {
          const sentForLine = list
            .filter((b) => b.orderLineId === line.id)
            .reduce((s, b) => s + b.sentQty, 0);
          const available = Math.max(0, line.cutQty - sentForLine);
          const draft = getDraft(line.id);

          const matchedWorkshop =
            workshops.find((w) => w.id === draft.workshopId) ??
            workshops.find(
              (w) =>
                w.name.trim().toLowerCase() ===
                draft.workshopInput.trim().toLowerCase(),
            );

          const canSend =
            Boolean(matchedWorkshop) &&
            Number(draft.sentQty) > 0 &&
            available > 0 &&
            !sendBatch.isPending;

          return (
            <View key={line.id} style={styles.card}>
              {/* Header */}
              <View style={styles.cardHeader}>
                <View style={styles.headerTextCol}>
                  <Text style={styles.cardTitle}>تسليم دفعة للخياطة</Text>
                  <View style={styles.subRow}>
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: colorDot(line.color) },
                      ]}
                    />
                    <Text style={styles.sub}>
                      {line.color} - مقاس {line.size}
                    </Text>
                  </View>
                </View>

                <View style={styles.availPill}>
                  <Text style={styles.availPillText}>العدد {available}</Text>
                </View>
              </View>

              {available > 0 ? (
                <>
                  <View style={styles.divider} />

                  {/* Soft-Blue Inner Form */}
                  <View style={styles.formBox}>
                    <View style={styles.fieldRow}>
                      <View style={styles.field}>
                        <Text style={styles.label}>العدد</Text>
                        <TextInput
                          style={[styles.input, { textAlign: "center" }]}
                          placeholder={`حتى ${available}`}
                          placeholderTextColor={colors.textMuted}
                          value={draft.sentQty}
                          onChangeText={(v) =>
                            updateDraft(line.id, { sentQty: digitsOnly(v) })
                          }
                          keyboardType="number-pad"
                          textAlign="center"
                        />
                      </View>

                      <View style={styles.field}>
                        <Text style={styles.label}>اجر القطعة</Text>
                        <View style={styles.currencyInputWrap}>
                          <TextInput
                            style={styles.currencyInputInner}
                            placeholder="0"
                            placeholderTextColor={colors.textMuted}
                            value={draft.ratePerPiece}
                            onChangeText={(v) =>
                              updateDraft(line.id, {
                                ratePerPiece: digitsOnly(v),
                              })
                            }
                            keyboardType="number-pad"
                            textAlign="center"
                          />
                          <Text style={styles.currencySuffix}>ل.س</Text>
                        </View>
                      </View>
                    </View>

                    <Text style={styles.label}>اسم المشغل :</Text>
                    <View style={styles.workshopRow}>
                      <TextInput
                        style={[styles.inputSoft, { flex: 1 }]}
                        placeholder="----"
                        placeholderTextColor={colors.textMuted}
                        value={draft.workshopInput}
                        onChangeText={(v) =>
                          updateDraft(line.id, {
                            workshopInput: v,
                            workshopId: null,
                          })
                        }
                        textAlign="right"
                      />

                      <Pressable
                        style={[
                          styles.addWorkshopBtn,
                          (!draft.workshopInput.trim() ||
                            createWorkshop.isPending) && { opacity: 0.5 },
                        ]}
                        disabled={
                          !draft.workshopInput.trim() ||
                          createWorkshop.isPending
                        }
                        onPress={() => {
                          const clean = draft.workshopInput.trim();
                          if (!clean) return;
                          createWorkshop.mutate({
                            lineId: line.id,
                            name: clean,
                          });
                        }}
                      >
                        <Text style={styles.addWorkshopBtnText}>
                          إضافة مشغل
                        </Text>
                      </Pressable>
                    </View>

                    {workshops.length > 0 ? (
                      <View style={styles.chipWrap}>
                        {workshops.map((w) => {
                          const active = matchedWorkshop?.id === w.id;
                          return (
                            <Pressable
                              key={w.id}
                              style={[styles.chip, active && styles.chipActive]}
                              onPress={() =>
                                updateDraft(line.id, {
                                  workshopId: w.id,
                                  workshopInput: w.name,
                                })
                              }
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  active && styles.chipTextActive,
                                ]}
                              >
                                {w.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}

                    <Text style={styles.label}>ملاحظات التسليم (اختياري):</Text>
                    <TextInput
                      style={styles.inputSoft}
                      placeholder="أضف ملاحظة حول جودة الخياطة أو التشطيب..."
                      placeholderTextColor={colors.textMuted}
                      value={draft.note}
                      onChangeText={(v) => updateDraft(line.id, { note: v })}
                      textAlign="right"
                    />
                  </View>

                  <View style={styles.saveRow}>
                    <Pressable
                      style={[styles.saveBtn, !canSend && { opacity: 0.5 }]}
                      disabled={!canSend}
                      onPress={() => {
                        if (!matchedWorkshop) return;
                        sendBatch.mutate({
                          orderLineId: line.id,
                          workshopId: matchedWorkshop.id,
                          sentQty: Number(draft.sentQty),
                          ratePerPieceMinor: Number(draft.ratePerPiece) || 0,
                          note: draft.note.trim() || undefined,
                        });
                      }}
                    >
                      <Ionicons
                        name="checkmark"
                        size={16}
                        color={colors.onPrimary}
                      />
                      <Text style={styles.saveBtnText}>
                        {sendBatch.isPending ? "جاري الحفظ..." : "حفظ"}
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </View>
          );
        })
      )}

      {/* SENT BATCHES + RECEIVE */}
      {list.length > 0 ? (
        <Text style={styles.sectionTitle}>الدفعات المرسلة ({list.length})</Text>
      ) : null}

      {list.map((b) => {
        const isReceiving = receivingBatchId === b.id;
        const done = b.remainingQty === 0;
        const st = done ? colors.status.completed : colors.status.inProgress;
        const canReceive = Number(receiveQty) > 0 && !receiveBatch.isPending;

        return (
          <View key={b.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.headerTextCol}>
                <Text style={styles.cardTitle}>{b.workshop.name}</Text>
                <View style={styles.subRow}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: colorDot(b.orderLine.color) },
                    ]}
                  />
                  <Text style={styles.sub}>
                    {b.orderLine.color} - مقاس {b.orderLine.size}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  panelStyles.statusPill,
                  { backgroundColor: st.bg, borderColor: st.border },
                ]}
              >
                <Text style={[panelStyles.statusPillText, { color: st.text }]}>
                  {done ? "مكتملة" : "قيد الخياطة"}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.batchStats}>
              <View style={styles.batchStatCell}>
                <Text style={styles.batchStatLabel}>مرسل</Text>
                <Text style={styles.batchStatValue}>{b.sentQty}</Text>
              </View>
              <View style={styles.batchStatDivider} />
              <View style={styles.batchStatCell}>
                <Text style={styles.batchStatLabel}>مستلم</Text>
                <Text style={styles.batchStatReceived}>{b.receivedQty}</Text>
              </View>
              <View style={styles.batchStatDivider} />
              <View style={styles.batchStatCell}>
                <Text style={styles.batchStatLabel}>متبقي</Text>
                <Text
                  style={
                    done ? styles.batchStatValue : styles.batchStatRemaining
                  }
                >
                  {b.remainingQty}
                </Text>
              </View>
            </View>

            <Text style={styles.meta}>
              أجر القطعة: {b.ratePerPieceMinor} ل.س
            </Text>
            {b.note ? (
              <Text style={styles.batchNote}>ملاحظة التسليم: {b.note}</Text>
            ) : null}

            {b.remainingQty > 0 ? (
              <>
                <Pressable
                  style={[
                    styles.receiveBtn,
                    isReceiving && styles.receiveBtnActive,
                  ]}
                  onPress={() => {
                    setReceiveQty("");
                    setReceiveNote("");
                    setReceivingBatchId(isReceiving ? null : b.id);
                  }}
                >
                  <Text style={styles.receiveBtnText}>
                    {isReceiving ? "إلغاء" : "استلام قطع جاهزة"}
                  </Text>
                </Pressable>

                {isReceiving ? (
                  <View style={styles.formBox}>
                    <View style={styles.field}>
                      <Text style={styles.label}>العدد المستلم</Text>
                      <TextInput
                        style={[styles.input, { textAlign: "center" }]}
                        placeholder={`حتى ${b.remainingQty}`}
                        placeholderTextColor={colors.textMuted}
                        value={receiveQty}
                        onChangeText={(v) => setReceiveQty(digitsOnly(v))}
                        keyboardType="number-pad"
                        textAlign="center"
                      />
                    </View>
                    <Text style={styles.label}>
                      ملاحظات الاستلام (اختياري):
                    </Text>
                    <TextInput
                      style={styles.inputSoft}
                      placeholder="أضف ملاحظة حول جودة الخياطة أو التشطيب..."
                      placeholderTextColor={colors.textMuted}
                      value={receiveNote}
                      onChangeText={setReceiveNote}
                      textAlign="right"
                    />
                    <View style={styles.saveRow}>
                      <Pressable
                        style={[
                          styles.saveBtn,
                          !canReceive && { opacity: 0.5 },
                        ]}
                        disabled={!canReceive}
                        onPress={() =>
                          receiveBatch.mutate({
                            batchId: b.id,
                            quantity: Number(receiveQty),
                          })
                        }
                      >
                        <Ionicons
                          name="checkmark"
                          size={16}
                          color={colors.onPrimary}
                        />
                        <Text style={styles.saveBtnText}>
                          {receiveBatch.isPending ? "جاري الحفظ..." : "حفظ"}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </>
            ) : null}

            {b.receipts && b.receipts.length > 0 ? (
              <View style={styles.receiptsBox}>
                <Text style={styles.receiptsTitle}>
                  سجل الاستلام ({b.receipts.length})
                </Text>
                {b.receipts.map((r) => (
                  <View key={r.id} style={styles.receiptRow}>
                    <View style={styles.receiptTop}>
                      <Text style={styles.receiptQty}>{r.quantity} قطعة</Text>
                      <Text style={styles.meta}>{fmtDate(r.createdAt)}</Text>
                    </View>
                    {r.note ? (
                      <Text style={styles.receiptNote}>{r.note}</Text>
                    ) : null}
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
