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
import { styles } from "@/styles/workshop-step.styles";
import { colors } from "@/styles/theme";

// The API already returns each batch's receipts (quantity, note, date)
type BatchRow = WorkshopBatch & {
  receipts?: Array<{
    id: string;
    quantity: number;
    note?: string | null;
    createdAt: string;
  }>;
};

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

/**
 * Same content as the old OrderWorkshopsScreen, inside the expanded card.
 * Send a batch from a line's card, receive pieces from the batch list.
 */
export function WorkshopStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const qc = useQueryClient();

  // Send form (one line open at a time)
  const [sendLineId, setSendLineId] = useState<string | null>(null);
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [sentQty, setSentQty] = useState("");
  const [ratePerPiece, setRatePerPiece] = useState("");
  const [sendNote, setSendNote] = useState("");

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

  const { data: workshops } = useQuery({
    queryKey: ["workshops"],
    queryFn: () => apiFetch<Workshop[]>("/workshops"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["order-batches", id] });
    qc.invalidateQueries({ queryKey: ["workshops"] });
    qc.invalidateQueries({ queryKey: ["order", id] });
  };

  const sendBatch = useMutation({
    mutationFn: (vars: { orderLineId: string }) =>
      apiFetch(`/orders/${id}/workshop-batches`, {
        method: "POST",
        body: {
          orderLineId: vars.orderLineId,
          workshopId,
          sentQty: Number(sentQty),
          ratePerPieceMinor: Number(ratePerPiece) || 0,
          note: sendNote.trim() || undefined,
        },
      }),
    onSuccess: () => {
      setSendLineId(null);
      setSentQty("");
      setRatePerPiece("");
      setSendNote("");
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
        <StepHeader orderId={id} stepType="WORKSHOP" />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !board) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="WORKSHOP" />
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
      <StepHeader orderId={id} stepType="WORKSHOP" />

      {/* SUMMARY */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryIcon}>
            <Ionicons name="shirt-outline" size={20} color={colors.primary} />
          </View>
          <Text style={styles.summaryText}>
            تم استلام {receivedTotal} من أصل {orderedTotal} قطعة
          </Text>
        </View>
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>المطلوب</Text>
            <Text style={styles.statValue}>{orderedTotal}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>المُرسل للخياطة</Text>
            <Text style={styles.statValue}>{sentTotal}</Text>
          </View>
          <View style={[styles.statBox, styles.statBoxAccent]}>
            <Text style={styles.statLabel}>المستلم والمكتمل</Text>
            <Text style={styles.statValueAccent}>{receivedTotal}</Text>
          </View>
        </View>
      </View>

      {/* SEND: one card per color / size */}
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
          const isOpen = sendLineId === line.id;
          const canSend =
            Boolean(workshopId) && Number(sentQty) > 0 && !sendBatch.isPending;

          return (
            <View key={line.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={styles.cardTitle}>إرسال دفعة للمشغل</Text>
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
                <View style={styles.headerActions}>
                  <View style={styles.availPill}>
                    <Text style={styles.availPillText}>متاح {available}</Text>
                  </View>
                  {available > 0 ? (
                    <Pressable
                      style={[styles.plusBtn, isOpen && styles.plusBtnActive]}
                      onPress={() => {
                        setSentQty("");
                        setRatePerPiece("");
                        setSendNote("");
                        setSendLineId(isOpen ? null : line.id);
                      }}
                    >
                      <Ionicons
                        name={isOpen ? "close" : "add"}
                        size={20}
                        color="#fff"
                      />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {isOpen ? (
                <View style={styles.formBox}>
                  <Text style={styles.label}>المشغل:</Text>
                  <View style={styles.chipWrap}>
                    {(workshops ?? []).map((w) => {
                      const active = w.id === workshopId;
                      return (
                        <Pressable
                          key={w.id}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => setWorkshopId(w.id)}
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

                  <View style={styles.fieldRow}>
                    <View style={styles.field}>
                      <Text style={styles.label}>العدد</Text>
                      <TextInput
                        style={styles.input}
                        placeholder={`حتى ${available}`}
                        placeholderTextColor={colors.textMuted}
                        value={sentQty}
                        onChangeText={setSentQty}
                        keyboardType="numeric"
                        textAlign="center"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>أجر القطعة</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                        value={ratePerPiece}
                        onChangeText={setRatePerPiece}
                        keyboardType="numeric"
                        textAlign="center"
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>ملاحظات (اختياري):</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="أضف ملاحظة للمشغل..."
                    placeholderTextColor={colors.textMuted}
                    value={sendNote}
                    onChangeText={setSendNote}
                    textAlign="right"
                  />

                  <Pressable
                    style={[styles.saveBtn, !canSend && { opacity: 0.5 }]}
                    disabled={!canSend}
                    onPress={() => sendBatch.mutate({ orderLineId: line.id })}
                  >
                    <Text style={styles.saveBtnText}>
                      {sendBatch.isPending ? "جاري الإرسال..." : "إرسال للمشغل"}
                    </Text>
                    <Ionicons name="checkmark" size={16} color="#fff" />
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })
      )}

      {/* SENT BATCHES + RECEIVE */}
      <Text style={styles.sectionTitle}>الدفعات المرسلة ({list.length})</Text>

      {list.map((b) => {
        const isReceiving = receivingBatchId === b.id;
        const done = b.remainingQty === 0;
        const st = done ? colors.status.completed : colors.status.inProgress;
        const canReceive = Number(receiveQty) > 0 && !receiveBatch.isPending;

        return (
          <View key={b.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={{ flexShrink: 1 }}>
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

            <Text style={styles.meta}>أجر القطعة: {b.ratePerPieceMinor}</Text>
            {b.note ? <Text style={styles.batchNote}>{b.note}</Text> : null}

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
                        style={styles.input}
                        placeholder={`حتى ${b.remainingQty}`}
                        placeholderTextColor={colors.textMuted}
                        value={receiveQty}
                        onChangeText={setReceiveQty}
                        keyboardType="numeric"
                        textAlign="center"
                      />
                    </View>
                    <Text style={styles.label}>
                      ملاحظات الاستلام (اختياري):
                    </Text>
                    <TextInput
                      style={styles.input}
                      placeholder="أضف ملاحظة حول جودة الخياطة أو التشطيب..."
                      placeholderTextColor={colors.textMuted}
                      value={receiveNote}
                      onChangeText={setReceiveNote}
                      textAlign="right"
                    />
                    <Pressable
                      style={[styles.saveBtn, !canReceive && { opacity: 0.5 }]}
                      disabled={!canReceive}
                      onPress={() =>
                        receiveBatch.mutate({
                          batchId: b.id,
                          quantity: Number(receiveQty),
                        })
                      }
                    >
                      <Text style={styles.saveBtnText}>
                        {receiveBatch.isPending ? "جاري الحفظ..." : "حفظ"}
                      </Text>
                      <Ionicons name="checkmark" size={16} color="#fff" />
                    </Pressable>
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
