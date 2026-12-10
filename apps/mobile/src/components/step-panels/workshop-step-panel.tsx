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

import { SendBackAction } from "@/components/send-back-action";
import { StepHeader } from "@/components/step-header";
import {
  OrderDetail,
  Workshop,
  WorkshopSection,
  WorkshopSummary,
  WorkshopTransferTarget,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";
import { styles } from "@/styles/workshop-step.styles";

type ReceiveDestination = "READY" | "SEWING" | "BUTTONHOLES" | "NEXT_STEP";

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

  const [section, setSection] = useState<WorkshopSection>("SEWING");
  const [drafts, setDrafts] = useState<Record<string, SendDraft>>({});
  const [receivingBatchId, setReceivingBatchId] = useState<string | null>(null);
  const [receiveQty, setReceiveQty] = useState("");
  const [receiveNote, setReceiveNote] = useState("");
  const [receiveDest, setReceiveDest] = useState<ReceiveDestination>("READY");

  const [transferQtyByLine, setTransferQtyByLine] = useState<
    Record<string, string>
  >({});

  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>(
    {},
  );
  const toggleCard = (key: string) =>
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }));

  const {
    data: summary,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["workshop-summary", id],
    queryFn: () => apiFetch<WorkshopSummary>(`/orders/${id}/workshop-summary`),
  });

  const { data: workshops = [] } = useQuery({
    queryKey: ["workshops"],
    queryFn: () => apiFetch<Workshop[]>("/workshops"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["workshop-summary", id] });
    qc.invalidateQueries({ queryKey: ["order-batches", id] });
    qc.invalidateQueries({ queryKey: ["production", id] });
    qc.invalidateQueries({ queryKey: ["fulfillment", id] });
    qc.invalidateQueries({ queryKey: ["workshops"] });
    qc.invalidateQueries({ queryKey: ["order", id] });
    qc.invalidateQueries({ queryKey: ["orders", "today"] });
  };

  const draftKey = (lineId: string) => `${section}:${lineId}`;
  const getDraft = (lineId: string): SendDraft =>
    drafts[draftKey(lineId)] ?? EMPTY_DRAFT;
  const updateDraft = (lineId: string, patch: Partial<SendDraft>) => {
    const key = draftKey(lineId);
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? EMPTY_DRAFT), ...patch },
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
          section,
          sentQty: vars.sentQty,
          ratePerPieceMinor: vars.ratePerPieceMinor,
          note: vars.note,
        },
      }),
    onSuccess: (_data, vars) => {
      setDrafts((prev) => ({
        ...prev,
        [draftKey(vars.orderLineId)]: EMPTY_DRAFT,
      }));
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
    mutationFn: (vars: {
      batchId: string;
      quantity: number;
      destination: ReceiveDestination;
    }) =>
      apiFetch(`/workshop-batches/${vars.batchId}/receive`, {
        method: "POST",
        body: {
          quantity: vars.quantity,
          destination: vars.destination,
          note: receiveNote.trim() || undefined,
        },
      }),
    onSuccess: () => {
      setReceivingBatchId(null);
      setReceiveQty("");
      setReceiveNote("");
      setReceiveDest("READY");
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الاستلام",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const transferPieces = useMutation({
    mutationFn: (vars: {
      orderLineId: string;
      toTarget: WorkshopTransferTarget;
      quantity: number;
      fromPool?: "AVAILABLE" | "READY";
    }) =>
      apiFetch(`/orders/${id}/workshop-transfers`, {
        method: "POST",
        body: {
          orderLineId: vars.orderLineId,
          fromSection: section,
          fromPool: vars.fromPool ?? "READY",
          toTarget: vars.toTarget,
          quantity: vars.quantity,
        },
      }),
    onSuccess: (_data, vars) => {
      setTransferQtyByLine((prev) => ({ ...prev, [vars.orderLineId]: "" }));
      setDrafts((prev) => ({
        ...prev,
        [draftKey(vars.orderLineId)]: EMPTY_DRAFT,
      }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر النقل",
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

  if (isError || !summary) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="WORKSHOP" hidePhotos />
        <Text style={styles.errorText}>
          {error instanceof ApiError
            ? `خطأ ${error.status}: ${error.message}`
            : "تعذر تحميل بيانات المشاغل"}
        </Text>
        <Pressable style={styles.saveBtn} onPress={() => refetch()}>
          <Text style={styles.saveBtnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const isSewing = section === "SEWING";
  const otherSection: WorkshopSection = isSewing ? "BUTTONHOLES" : "SEWING";
  const sectionLabel = isSewing ? "خياطة و تجميع" : "عراوي";
  const otherSectionLabel = isSewing ? "عراوي" : "خياطة و تجميع";

  const getStats = (line: WorkshopSummary["lines"][number]) =>
    isSewing ? line.sewing : line.buttonholes;

  const sewingActiveCount = summary.lines.reduce(
    (s, l) =>
      s + l.sewing.availableToSend + l.sewing.atWorkshop + l.sewing.ready,
    0,
  );
  const buttonholesActiveCount = summary.lines.reduce(
    (s, l) =>
      s +
      l.buttonholes.availableToSend +
      l.buttonholes.atWorkshop +
      l.buttonholes.ready,
    0,
  );

  const availTotal = summary.lines.reduce(
    (s, l) => s + getStats(l).availableToSend,
    0,
  );
  const atWorkshopTotal = summary.lines.reduce(
    (s, l) => s + getStats(l).atWorkshop,
    0,
  );
  const readyTotal = summary.lines.reduce((s, l) => s + getStats(l).ready, 0);
  const nextStepTotal = summary.lines.reduce((s, l) => s + l.sentToNextStep, 0);

  const sectionBatches = summary.batches.filter(
    (b) => (b.section ?? "SEWING") === section,
  );
  const sendableLines = summary.lines.filter(
    (l) => getStats(l).availableToSend > 0,
  );
  const readyLines = summary.lines.filter((l) => getStats(l).ready > 0);

  return (
    <View style={panelStyles.panel}>
      <View style={styles.sectionActionRow}>
        <SendBackAction order={order} stepType="WORKSHOP" />
      </View>

      {/* 2-SECTION SWITCHER: خياطة و تجميع | عراوي */}
      <View style={{ flexDirection: "row-reverse", gap: 8 }}>
        {(
          [
            {
              key: "SEWING" as WorkshopSection,
              label: `خياطة و تجميع (${sewingActiveCount})`,
            },
            {
              key: "BUTTONHOLES" as WorkshopSection,
              label: `عراوي (${buttonholesActiveCount})`,
            },
          ] as const
        ).map((tab) => {
          const active = section === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[
                styles.chip,
                { flex: 1, alignItems: "center", paddingVertical: 8 },
                active && styles.chipActive,
              ]}
              onPress={() => {
                setSection(tab.key);
                setReceivingBatchId(null);
              }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* SECTION SUMMARY CARD */}
      <View style={styles.summaryCard}>
        <Text style={styles.summaryText}>
          {sectionLabel} — تم إرسال {nextStepTotal} قطعة للمرحلة التالية
        </Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>متوفر للإرسال</Text>
            <Text style={styles.statValue}>{availTotal}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>عند المشغل</Text>
            <Text style={styles.statValue}>{atWorkshopTotal}</Text>
          </View>
          <View style={[styles.statBox, styles.statBoxAccent]}>
            <Text style={styles.statLabel}>جاهز</Text>
            <Text style={styles.statValueAccent}>{readyTotal}</Text>
          </View>
        </View>
      </View>

      {/* READY PIECES: MOVE TO OTHER SECTION OR SEND TO NEXT STEP */}
      {readyLines.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>
            قطع جاهزة في {sectionLabel} ({readyTotal})
          </Text>
          {readyLines.map((line) => {
            const st = getStats(line);
            const qtyStr = transferQtyByLine[line.id] ?? String(st.ready);
            const qtyNum = Number(qtyStr) || 0;
            const validQty =
              qtyNum > 0 && qtyNum <= st.ready && !transferPieces.isPending;

            return (
              <View key={`ready-${line.id}`} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.headerTextCol}>
                    <Text style={styles.cardTitle}>
                      {line.color} - مقاس {line.size}
                    </Text>
                  </View>
                  <View style={styles.availPill}>
                    <Text style={styles.availPillText}>جاهز {st.ready}</Text>
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>العدد المراد نقله / إرساله</Text>
                  <TextInput
                    style={[styles.input, { textAlign: "center" }]}
                    placeholder={`حتى ${st.ready}`}
                    placeholderTextColor={colors.textMuted}
                    value={qtyStr}
                    onChangeText={(v) =>
                      setTransferQtyByLine((prev) => ({
                        ...prev,
                        [line.id]: digitsOnly(v),
                      }))
                    }
                    keyboardType="number-pad"
                    textAlign="center"
                  />
                </View>

                <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                  <Pressable
                    style={[
                      styles.receiveBtn,
                      { flex: 1 },
                      !validQty && { opacity: 0.5 },
                    ]}
                    disabled={!validQty}
                    onPress={() =>
                      transferPieces.mutate({
                        orderLineId: line.id,
                        toTarget: otherSection,
                        quantity: qtyNum,
                      })
                    }
                  >
                    <Text style={styles.receiveBtnText}>
                      نقل إلى {otherSectionLabel}
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.saveBtn,
                      { flex: 1 },
                      !validQty && { opacity: 0.5 },
                    ]}
                    disabled={!validQty}
                    onPress={() =>
                      transferPieces.mutate({
                        orderLineId: line.id,
                        toTarget: "NEXT_STEP",
                        quantity: qtyNum,
                      })
                    }
                  >
                    <Text style={styles.saveBtnText}>للمرحلة التالية</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </>
      ) : null}

      {/* SEND BATCH CARDS */}
      {summary.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : sendableLines.length === 0 &&
        sectionBatches.length === 0 &&
        readyLines.length === 0 ? (
        <Text style={styles.empty}>
          {isSewing
            ? "لا توجد قطع مقصوصة جاهزة للإرسال للخياطة بعد — سجّل القص أولاً"
            : "لا توجد قطع محوّلة إلى العراوي بعد — حوّل قطعاً من خياطة و تجميع أولاً"}
        </Text>
      ) : (
        sendableLines.map((line) => {
          const available = getStats(line).availableToSend;
          const draft = getDraft(line.id);
          const cardKey = `send:${section}:${line.id}`;
          const isExpanded = Boolean(expandedCards[cardKey]);

          const matchedWorkshop =
            workshops.find((w) => w.id === draft.workshopId) ??
            workshops.find(
              (w) =>
                w.name.trim().toLowerCase() ===
                draft.workshopInput.trim().toLowerCase(),
            );

          const qtyNum = Number(draft.sentQty) || 0;
          const canMoveBeforeSend =
            qtyNum > 0 && qtyNum <= available && !transferPieces.isPending;
          const canSend =
            Boolean(matchedWorkshop) &&
            qtyNum > 0 &&
            qtyNum <= available &&
            !sendBatch.isPending;

          return (
            <View key={cardKey} style={styles.card}>
              <Pressable
                style={styles.cardHeader}
                onPress={() => toggleCard(cardKey)}
              >
                <View style={styles.headerTextCol}>
                  <Text style={styles.cardTitle}>
                    تسليم دفعة ({sectionLabel})
                  </Text>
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

                <View
                  style={{
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <View style={styles.availPill}>
                    <Text style={styles.availPillText}>العدد {available}</Text>
                  </View>
                  <Ionicons
                    name={isExpanded ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={colors.textSecondary}
                  />
                </View>
              </Pressable>

              {isExpanded ? (
                <>
                  <View style={styles.divider} />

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
                      placeholder="أضف ملاحظة..."
                      placeholderTextColor={colors.textMuted}
                      value={draft.note}
                      onChangeText={(v) => updateDraft(line.id, { note: v })}
                    />
                  </View>

                  <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                    <Pressable
                      style={[
                        styles.receiveBtn,
                        { flex: 1 },
                        !canMoveBeforeSend && { opacity: 0.5 },
                      ]}
                      disabled={!canMoveBeforeSend}
                      onPress={() =>
                        transferPieces.mutate({
                          orderLineId: line.id,
                          toTarget: otherSection,
                          quantity: qtyNum,
                          fromPool: "AVAILABLE",
                        })
                      }
                    >
                      <Text style={styles.receiveBtnText}>
                        نقل إلى {otherSectionLabel}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.saveBtn,
                        { flex: 1 },
                        !canSend && { opacity: 0.5 },
                      ]}
                      disabled={!canSend}
                      onPress={() => {
                        if (!matchedWorkshop) return;
                        sendBatch.mutate({
                          orderLineId: line.id,
                          workshopId: matchedWorkshop.id,
                          sentQty: qtyNum,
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
                        {sendBatch.isPending ? "جاري الحفظ..." : "تسليم للمشغل"}
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </View>
          );
        })
      )}

      {/* SENT BATCHES IN THIS SECTION + RECEIVE WITH DESTINATION */}
      {sectionBatches.length > 0 ? (
        <Text style={styles.sectionTitle}>
          دفعات {sectionLabel} ({sectionBatches.length})
        </Text>
      ) : null}

      {sectionBatches.map((b) => {
        const batchKey = `batch:${b.id}`;
        const isExpanded = Boolean(expandedCards[batchKey]);
        const isReceiving = receivingBatchId === b.id;
        const done = b.remainingQty === 0;
        const st = done ? colors.status.completed : colors.status.inProgress;
        const canReceive =
          Number(receiveQty) > 0 &&
          Number(receiveQty) <= b.remainingQty &&
          !receiveBatch.isPending;

        const destOptions: Array<{
          value: ReceiveDestination;
          label: string;
        }> = [
          { value: "READY", label: "جاهز في القسم" },
          {
            value: otherSection,
            label: `غير جاهز — يحتاج ${otherSectionLabel}`,
          },
          { value: "NEXT_STEP", label: "إرسال مباشر للمرحلة التالية" },
        ];

        return (
          <View key={b.id} style={styles.card}>
            <Pressable
              style={styles.cardHeader}
              onPress={() => toggleCard(batchKey)}
            >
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
                    {b.orderLine.color} - مقاس {b.orderLine.size} (
                    {b.receivedQty}/{b.sentQty})
                  </Text>
                </View>
              </View>

              <View
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <View
                  style={[
                    panelStyles.statusPill,
                    { backgroundColor: st.bg, borderColor: st.border },
                  ]}
                >
                  <Text
                    style={[panelStyles.statusPillText, { color: st.text }]}
                  >
                    {done ? "مكتملة" : `قيد ${sectionLabel}`}
                  </Text>
                </View>
                <Ionicons
                  name={isExpanded ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={colors.textSecondary}
                />
              </View>
            </Pressable>

            {isExpanded ? (
              <>
                <View style={styles.divider} />

                <View style={styles.batchStats}>
                  <View style={styles.batchStatCell}>
                    <Text style={styles.batchStatLabel}>مرسل</Text>
                    <Text style={styles.batchStatValue}>{b.sentQty}</Text>
                  </View>
                  <View style={styles.batchStatDivider} />
                  <View style={styles.batchStatCell}>
                    <Text style={styles.batchStatLabel}>مستلم</Text>
                    <Text style={styles.batchStatReceived}>
                      {b.receivedQty}
                    </Text>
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
                        setReceiveDest("READY");
                        setReceivingBatchId(isReceiving ? null : b.id);
                      }}
                    >
                      <Text
                        style={[
                          styles.receiveBtnText,
                          isReceiving && { color: colors.dangerText },
                        ]}
                      >
                        {isReceiving ? "إلغاء" : "استلام قطع"}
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

                        <Text style={styles.label}>حالة القطع المستلمة:</Text>
                        <View style={styles.chipWrap}>
                          {destOptions.map((opt) => {
                            const active = receiveDest === opt.value;
                            return (
                              <Pressable
                                key={opt.value}
                                style={[
                                  styles.chip,
                                  active && styles.chipActive,
                                ]}
                                onPress={() => setReceiveDest(opt.value)}
                              >
                                <Text
                                  style={[
                                    styles.chipText,
                                    active && styles.chipTextActive,
                                  ]}
                                >
                                  {opt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        <Text style={styles.label}>
                          ملاحظات الاستلام (اختياري):
                        </Text>
                        <TextInput
                          style={styles.inputSoft}
                          placeholder="أضف ملاحظة..."
                          placeholderTextColor={colors.textMuted}
                          value={receiveNote}
                          onChangeText={setReceiveNote}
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
                                destination: receiveDest,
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
                          <Text style={styles.receiptQty}>
                            {r.quantity} قطعة
                          </Text>
                          <Text style={styles.meta}>
                            {fmtDate(r.createdAt)}
                          </Text>
                        </View>
                        {r.note ? (
                          <Text style={styles.receiptNote}>{r.note}</Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
