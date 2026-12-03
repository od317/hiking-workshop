import { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  FulfillmentSummary,
  OrderDetail,
  OrderStep,
  OrderStepType,
  ProductionBoard,
  WorkshopBatch,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { buildUpstreamPending, getSendBackTargets } from "@/lib/step-carryover";
import { STEP_LABELS } from "@/lib/step-labels";
import { styles } from "@/styles/step-flow-bar.styles";
import { colors, spacing } from "@/styles/theme";

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

export function StepFlowBar({
  order,
  step,
  onOpenStep,
}: {
  order: OrderDetail;
  step: OrderStep;
  onOpenStep?: (stepType: OrderStepType) => void;
}) {
  const orderId = order.id;
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();

  const [carryOpen, setCarryOpen] = useState(true);
  const [reworkOpen, setReworkOpen] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");

  // Send-back modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [targetStage, setTargetStage] = useState<OrderStepType | null>(null);
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");

  const stepIndex = order.steps.findIndex((s) => s.type === step.type);
  const targets = useMemo(
    () => getSendBackTargets(order.steps, step.type),
    [order.steps, step.type],
  );

  const canReceiveRework = step.type !== "PATTERN" && step.type !== "SAMPLE";
  const needsBoard = canReceiveRework || stepIndex > 0;
  const needsBatches =
    stepIndex > 0 &&
    order.steps.slice(0, stepIndex).some((s) => s.type === "WORKSHOP");
  const needsFulfillment =
    stepIndex > 0 &&
    order.steps
      .slice(0, stepIndex)
      .some(
        (s) =>
          s.type === "IRONING" ||
          s.type === "ACCESSORY_FITTING" ||
          s.type === "FINAL_CHECK",
      );

  const { data: board } = useQuery({
    queryKey: ["production", orderId],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${orderId}/production`),
    enabled: needsBoard,
  });

  const { data: batches } = useQuery({
    queryKey: ["order-batches", orderId],
    queryFn: () =>
      apiFetch<WorkshopBatch[]>(`/orders/${orderId}/workshop-batches`),
    enabled: needsBatches,
  });

  const { data: fulfillment } = useQuery({
    queryKey: ["fulfillment", orderId],
    queryFn: () =>
      apiFetch<FulfillmentSummary>(`/orders/${orderId}/fulfillment`),
    enabled: needsFulfillment,
  });

  const upstreamGroups = useMemo(
    () =>
      buildUpstreamPending({
        steps: order.steps,
        currentType: step.type,
        board,
        batches,
        fulfillment,
      }),
    [order.steps, step.type, board, batches, fulfillment],
  );

  const incomingReworks = useMemo(
    () =>
      canReceiveRework
        ? (board?.openHolds ?? []).filter((h) => h.stage === step.type)
        : [],
    [board?.openHolds, canReceiveRework, step.type],
  );

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["production", orderId] });
    qc.invalidateQueries({ queryKey: ["order", orderId] });
    qc.invalidateQueries({ queryKey: ["orders", "today"] });
  };

  const sendBack = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${orderId}/holds`, {
        method: "POST",
        body: {
          orderLineId: selectedLineId,
          fromStage: step.type,
          stage: targetStage,
          quantity: Number(qty),
          reason: reason.trim(),
        },
      }),
    onSuccess: () => {
      setModalOpen(false);
      setReason("");
      setQty("1");
      invalidateAll();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر إرجاع القطع",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const resolveRework = useMutation({
    mutationFn: (holdId: string) =>
      apiFetch(`/holds/${holdId}/resolve`, {
        method: "POST",
        body: { resolutionNote: resolutionNote.trim() || undefined },
      }),
    onSuccess: () => {
      setResolvingId(null);
      setResolutionNote("");
      invalidateAll();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الإغلاق",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const lines = board?.lines ?? [];
  const canShowSendBack = targets.length > 0 && lines.length > 0;

  const openModal = () => {
    setSelectedLineId(lines[0]?.id ?? null);
    setTargetStage(targets[targets.length - 1] ?? null);
    setQty("1");
    setReason("");
    setModalOpen(true);
  };

  const selectedLine = lines.find((l) => l.id === selectedLineId);
  const qtyNum = Number(qty) || 0;
  const maxQty = selectedLine?.orderedQty ?? 0;
  const exceedsQty = Boolean(selectedLine) && qtyNum > maxQty;
  const canSubmit =
    Boolean(selectedLineId) &&
    Boolean(targetStage) &&
    qtyNum > 0 &&
    !exceedsQty &&
    reason.trim().length > 0 &&
    !sendBack.isPending;

  if (
    upstreamGroups.length === 0 &&
    incomingReworks.length === 0 &&
    !canShowSendBack
  ) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {/* 1. Upstream Pending Carry-Over */}
      {upstreamGroups.length > 0 ? (
        <View style={styles.carryCard}>
          <Pressable
            style={styles.carryHeader}
            onPress={() => setCarryOpen((v) => !v)}
          >
            <View style={styles.carryHeaderMain}>
              <Ionicons
                name="warning-outline"
                size={16}
                color={colors.warning.icon}
              />
              <Text style={styles.carryTitle}>
                متبقي من مراحل سابقة ({upstreamGroups.length})
              </Text>
            </View>
            <Ionicons
              name={carryOpen ? "chevron-up" : "chevron-down"}
              size={16}
              color={colors.warning.title}
            />
          </Pressable>

          {carryOpen ? (
            <View style={styles.carryBody}>
              {upstreamGroups.map((g) => (
                <Pressable
                  key={g.step}
                  style={styles.carryRow}
                  disabled={!onOpenStep}
                  onPress={() => onOpenStep?.(g.step)}
                >
                  <View style={styles.carryRowTop}>
                    <View style={styles.carryStageWrap}>
                      <View
                        style={[
                          styles.carryDot,
                          g.hasRework && styles.carryDotDanger,
                        ]}
                      />
                      <Text style={styles.carryStageLabel}>{g.label}</Text>
                    </View>
                    {onOpenStep ? (
                      <Text style={styles.carryJumpText}>عرض المرحلة</Text>
                    ) : null}
                  </View>

                  <Text style={styles.carrySummary}>{g.summary}</Text>

                  {g.details.map((d, idx) => (
                    <Text key={idx} style={styles.carryDetail}>
                      • {d}
                    </Text>
                  ))}
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* 2. Incoming Send-Back / Rework Tickets for THIS Step */}
      {incomingReworks.length > 0 ? (
        <View style={styles.reworkSection}>
          <Pressable
            style={[styles.reworkHeader, { justifyContent: "space-between" }]}
            onPress={() => setReworkOpen((v) => !v)}
          >
            <View style={styles.carryHeaderMain}>
              <Ionicons
                name="return-up-back-outline"
                size={16}
                color={colors.dangerText}
              />
              <Text style={styles.reworkHeaderTitle}>
                قطع مرتجعة للتعديل في هذه المرحلة ({incomingReworks.length})
              </Text>
            </View>
            <Ionicons
              name={reworkOpen ? "chevron-up" : "chevron-down"}
              size={16}
              color={colors.dangerText}
            />
          </Pressable>

          {reworkOpen
            ? incomingReworks.map((h) => {
                const isResolving = resolvingId === h.id;
                return (
                  <View key={h.id} style={styles.reworkCard}>
                    <View style={styles.reworkTopRow}>
                      <View style={styles.reworkLineInfo}>
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: colorDot(h.orderLine.color) },
                          ]}
                        />
                        <Text style={styles.reworkLineText} numberOfLines={1}>
                          {h.orderLine.color} - مقاس {h.orderLine.size}
                        </Text>
                      </View>

                      <View style={styles.qtyBadge}>
                        <Text style={styles.qtyBadgeText}>
                          {h.quantity} قطعة
                        </Text>
                      </View>
                    </View>

                    {h.fromStage ? (
                      <Text style={styles.reworkFromText}>
                        مرجعة من مرحلة: {STEP_LABELS[h.fromStage]}
                      </Text>
                    ) : null}

                    <View style={styles.reworkNoteBox}>
                      <Text style={styles.reworkNoteText}>{h.reason}</Text>
                    </View>

                    {isResolving ? (
                      <View style={styles.resolveRow}>
                        <TextInput
                          style={styles.resolveInput}
                          placeholder="ملاحظة الحل (اختياري)..."
                          placeholderTextColor={colors.textMuted}
                          value={resolutionNote}
                          onChangeText={setResolutionNote}
                          textAlign="right"
                        />
                        <Pressable
                          style={[
                            styles.resolveBtn,
                            resolveRework.isPending && { opacity: 0.5 },
                          ]}
                          disabled={resolveRework.isPending}
                          onPress={() => resolveRework.mutate(h.id)}
                        >
                          <Text style={styles.resolveBtnText}>تأكيد</Text>
                        </Pressable>
                        <Pressable
                          style={styles.resolveCancelBtn}
                          onPress={() => {
                            setResolvingId(null);
                            setResolutionNote("");
                          }}
                        >
                          <Text style={styles.resolveCancelText}>إلغاء</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        style={styles.resolveBtn}
                        onPress={() => {
                          setResolutionNote("");
                          setResolvingId(h.id);
                        }}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={15}
                          color={colors.onPrimary}
                        />
                        <Text style={styles.resolveBtnText}>تمت المعالجة</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })
            : null}
        </View>
      ) : null}

      {/* 3. Send-Back Action Button */}
      {canShowSendBack ? (
        <Pressable style={styles.sendBackBtn} onPress={openModal}>
          <Ionicons
            name="return-up-back-outline"
            size={16}
            color={colors.dangerText}
          />
          <Text style={styles.sendBackBtnText}>
            إرجاع قطع لمرحلة سابقة للتعديل
          </Text>
        </Pressable>
      ) : null}

      {/* 4. Send-Back Modal */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, spacing.lg) },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>إرجاع قطع لمرحلة سابقة</Text>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => setModalOpen(false)}
              >
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              {/* Pick Color & Size */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>اختر اللون والمقاس</Text>
                <View style={styles.chipsWrap}>
                  {lines.map((l) => {
                    const active = l.id === selectedLineId;
                    return (
                      <Pressable
                        key={l.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setSelectedLineId(l.id)}
                      >
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: colorDot(l.color) },
                          ]}
                        />
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}
                        >
                          {l.color} - {l.size}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Pick Target Earlier Step (excludes PATTERN & SAMPLE) */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>إرجاع إلى مرحلة</Text>
                <View style={styles.chipsWrap}>
                  {targets.map((t) => {
                    const active = t === targetStage;
                    return (
                      <Pressable
                        key={t}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setTargetStage(t)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}
                        >
                          {STEP_LABELS[t]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Quantity */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  عدد القطع {maxQty > 0 ? `(حتى ${maxQty})` : ""}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="1"
                  placeholderTextColor={colors.textMuted}
                  value={qty}
                  onChangeText={(v) => setQty(digitsOnly(v))}
                  keyboardType="number-pad"
                  textAlign="center"
                />
                {exceedsQty ? (
                  <Text style={styles.errorHint}>
                    الحد الأقصى لهذا المقاس هو {maxQty} قطعة
                  </Text>
                ) : null}
              </View>

              {/* Note */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>ملاحظة التعديل المطلوب *</Text>
                <TextInput
                  style={styles.textarea}
                  placeholder="اكتب سبب الإرجاع والتعديل المطلوب..."
                  placeholderTextColor={colors.textMuted}
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  textAlign="right"
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                style={[styles.submitBtn, !canSubmit && { opacity: 0.5 }]}
                disabled={!canSubmit}
                onPress={() => sendBack.mutate()}
              >
                <Ionicons
                  name="return-up-back-outline"
                  size={17}
                  color={colors.onPrimary}
                />
                <Text style={styles.submitBtnText}>
                  {sendBack.isPending ? "جاري الإرسال..." : "إرسال للتعديل"}
                </Text>
              </Pressable>

              <Pressable
                style={styles.cancelModalBtn}
                onPress={() => setModalOpen(false)}
              >
                <Text style={styles.cancelModalText}>إلغاء</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
