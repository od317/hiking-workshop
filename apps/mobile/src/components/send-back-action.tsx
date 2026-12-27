import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { OrderDetail, OrderStepType, ProductionBoard } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { getSendBackTargets } from "@/lib/step-carryover";
import { STEP_LABELS } from "@/lib/step-labels";
import { sendBackPalette, styles as s } from "@/styles/send-back-modal.styles";
import { colors } from "@/styles/theme";

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

export interface SendBackModalProps {
  visible: boolean;
  order: OrderDetail;
  stepType: OrderStepType | null;
  onClose: () => void;
}

export function SendBackModal({
  visible,
  order,
  stepType,
  onClose,
}: SendBackModalProps) {
  const orderId = order.id;
  const qc = useQueryClient();

  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [targetStage, setTargetStage] = useState<OrderStepType | null>(null);
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");

  const targets = useMemo(
    () => (stepType ? getSendBackTargets(order.steps, stepType) : []),
    [order.steps, stepType],
  );

  const { data: board } = useQuery({
    queryKey: ["production", orderId],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${orderId}/production`),
    enabled: visible && targets.length > 0,
  });

  const lines = board?.lines ?? [];

  useEffect(() => {
    if (!visible || !stepType) return;
    setSelectedLineId(lines[0]?.id ?? null);
    setTargetStage(targets[targets.length - 1] ?? null);
    setQty("1");
    setReason("");
  }, [visible, stepType, lines.length, targets]);

  const sendBack = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${orderId}/holds`, {
        method: "POST",
        body: {
          orderLineId: selectedLineId,
          fromStage: stepType,
          stage: targetStage,
          quantity: Number(qty),
          reason: reason.trim(),
        },
      }),
    onSuccess: () => {
      onClose();
      setReason("");
      setQty("1");
      qc.invalidateQueries({ queryKey: ["production", orderId] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", orderId] });
      qc.invalidateQueries({ queryKey: ["fulfillment", orderId] });
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["orders", "today"] });
    },
    onError: (err) => {
      Alert.alert(
        "تعذر إرجاع القطع",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const selectedLine = lines.find((l) => l.id === selectedLineId);
  const qtyNum = Number(qty) || 0;
  const maxQty = selectedLine?.orderedQty ?? 0;
  const exceedsQty = Boolean(selectedLine) && qtyNum > maxQty;
  const canSubmit =
    Boolean(stepType) &&
    Boolean(selectedLineId) &&
    Boolean(targetStage) &&
    qtyNum > 0 &&
    !exceedsQty &&
    reason.trim().length > 0 &&
    !sendBack.isPending;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => !sendBack.isPending && onClose()}
    >
      <KeyboardAvoidingView
        style={s.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => !sendBack.isPending && onClose()}
        />

        <View style={s.sheet}>
          {/* Header */}
          <View style={s.header}>
            <Text style={s.title} numberOfLines={1}>
              إرجاع قطع لمرحلة سابقة
            </Text>
            <Pressable
              style={s.closeBtn}
              disabled={sendBack.isPending}
              onPress={onClose}
            >
              <Ionicons name="close" size={18} color={sendBackPalette.ink} />
            </Pressable>
          </View>

          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Color & Size */}
            <View style={s.field}>
              <Text style={s.label}>اختر اللون والمقاس</Text>
              <View style={s.chipWrap}>
                {lines.map((l) => {
                  const active = l.id === selectedLineId;
                  return (
                    <Pressable
                      key={l.id}
                      style={[s.chip, active && s.chipActive]}
                      onPress={() => setSelectedLineId(l.id)}
                    >
                      {active ? (
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={sendBackPalette.activeText}
                        />
                      ) : null}
                      <View
                        style={[s.dot, { backgroundColor: colorDot(l.color) }]}
                      />
                      <Text style={[s.chipText, active && s.chipTextActive]}>
                        {l.color} - {l.size}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Target Stage */}
            <View style={s.field}>
              <Text style={s.label}>إرجاع إلى مرحلة</Text>
              <View style={s.chipWrap}>
                {targets.map((t) => {
                  const active = t === targetStage;
                  return (
                    <Pressable
                      key={t}
                      style={[s.chip, active && s.chipActive]}
                      onPress={() => setTargetStage(t)}
                    >
                      {active ? (
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={sendBackPalette.activeText}
                        />
                      ) : null}
                      <Text style={[s.chipText, active && s.chipTextActive]}>
                        {STEP_LABELS[t]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Quantity */}
            <View style={s.field}>
              <Text style={s.label}>
                عدد القطع {maxQty > 0 ? `(حتى ${maxQty})` : ""}
              </Text>
              <TextInput
                style={s.input}
                placeholder="1"
                placeholderTextColor={colors.textMuted}
                value={qty}
                onChangeText={(v) => setQty(digitsOnly(v))}
                keyboardType="number-pad"
                textAlign="center"
              />
              {exceedsQty ? (
                <Text style={s.errorHint}>
                  الحد الأقصى لهذا المقاس هو {maxQty} قطعة
                </Text>
              ) : null}
            </View>

            {/* Reason */}
            <View style={s.field}>
              <Text style={s.label}>ملاحظة التعديل المطلوب *</Text>
              <TextInput
                style={s.textarea}
                placeholder="اكتب سبب الإرجاع والتعديل المطلوب..."
                placeholderTextColor={colors.textMuted}
                value={reason}
                onChangeText={setReason}
                multiline
              />
            </View>
          </ScrollView>

          {/* Footer */}
          <View style={s.footer}>
            <Pressable
              style={[s.submitBtn, !canSubmit && { opacity: 0.5 }]}
              disabled={!canSubmit}
              onPress={() => sendBack.mutate()}
            >
              {sendBack.isPending ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons
                    name="return-up-back-outline"
                    size={17}
                    color="#FFFFFF"
                  />
                  <Text style={s.submitBtnText}>إرسال للتعديل</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={s.cancelBtn}
              disabled={sendBack.isPending}
              onPress={onClose}
            >
              <Text style={s.cancelBtnText}>إلغاء</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Kept for backward compatibility until individual step panels remove inline SendBackAction. */
export function SendBackAction({
  order,
  stepType,
  label = "إرجاع قطعة",
}: {
  order: OrderDetail;
  stepType: OrderStepType;
  label?: string;
}) {
  const [modalOpen, setModalOpen] = useState(false);

  const targets = useMemo(
    () => getSendBackTargets(order.steps, stepType),
    [order.steps, stepType],
  );

  const { data: board } = useQuery({
    queryKey: ["production", order.id],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${order.id}/production`),
    enabled: targets.length > 0,
  });

  if (targets.length === 0 || (board?.lines?.length ?? 0) === 0) return null;

  return (
    <>
      <Pressable style={s.inlineTriggerBtn} onPress={() => setModalOpen(true)}>
        <Text style={s.inlineTriggerText}>{label}</Text>
      </Pressable>

      <SendBackModal
        visible={modalOpen}
        order={order}
        stepType={stepType}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
