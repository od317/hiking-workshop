import { useEffect, useMemo, useState } from "react";
import {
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OrderDetail, OrderStepType, ProductionBoard } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { getSendBackTargets } from "@/lib/step-carryover";
import { STEP_LABELS } from "@/lib/step-labels";
import { styles as flowStyles } from "@/styles/step-flow-bar.styles";
import { colors, fonts, rtl, spacing } from "@/styles/theme";

const SEND_BACK_GREEN = "#019939";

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
  const insets = useSafeAreaInsets();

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
      animationType="slide"
      onRequestClose={() => !sendBack.isPending && onClose()}
    >
      <KeyboardAvoidingView
        style={flowStyles.modalBackdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            flowStyles.modalSheet,
            { paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          <View style={flowStyles.modalHeader}>
            <Text style={flowStyles.modalTitle}>إرجاع قطع لمرحلة سابقة</Text>
            <Pressable
              style={flowStyles.modalCloseBtn}
              disabled={sendBack.isPending}
              onPress={onClose}
            >
              <Ionicons name="close" size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={flowStyles.modalScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={flowStyles.fieldBlock}>
              <Text style={flowStyles.fieldLabel}>اختر اللون والمقاس</Text>
              <View style={flowStyles.chipsWrap}>
                {lines.map((l) => {
                  const active = l.id === selectedLineId;
                  return (
                    <Pressable
                      key={l.id}
                      style={[flowStyles.chip, active && flowStyles.chipActive]}
                      onPress={() => setSelectedLineId(l.id)}
                    >
                      <View
                        style={[
                          flowStyles.dot,
                          { backgroundColor: colorDot(l.color) },
                        ]}
                      />
                      <Text
                        style={[
                          flowStyles.chipText,
                          active && flowStyles.chipTextActive,
                        ]}
                      >
                        {l.color} - {l.size}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={flowStyles.fieldBlock}>
              <Text style={flowStyles.fieldLabel}>إرجاع إلى مرحلة</Text>
              <View style={flowStyles.chipsWrap}>
                {targets.map((t) => {
                  const active = t === targetStage;
                  return (
                    <Pressable
                      key={t}
                      style={[flowStyles.chip, active && flowStyles.chipActive]}
                      onPress={() => setTargetStage(t)}
                    >
                      <Text
                        style={[
                          flowStyles.chipText,
                          active && flowStyles.chipTextActive,
                        ]}
                      >
                        {STEP_LABELS[t]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={flowStyles.fieldBlock}>
              <Text style={flowStyles.fieldLabel}>
                عدد القطع {maxQty > 0 ? `(حتى ${maxQty})` : ""}
              </Text>
              <TextInput
                style={flowStyles.input}
                placeholder="1"
                placeholderTextColor={colors.textMuted}
                value={qty}
                onChangeText={(v) => setQty(digitsOnly(v))}
                keyboardType="number-pad"
                textAlign="center"
              />
              {exceedsQty ? (
                <Text style={flowStyles.errorHint}>
                  الحد الأقصى لهذا المقاس هو {maxQty} قطعة
                </Text>
              ) : null}
            </View>

            <View style={flowStyles.fieldBlock}>
              <Text style={flowStyles.fieldLabel}>
                ملاحظة التعديل المطلوب *
              </Text>
              <TextInput
                style={flowStyles.textarea}
                placeholder="اكتب سبب الإرجاع والتعديل المطلوب..."
                placeholderTextColor={colors.textMuted}
                value={reason}
                onChangeText={setReason}
                multiline
                textAlign="right"
              />
            </View>
          </ScrollView>

          <View style={flowStyles.modalFooter}>
            <Pressable
              style={[flowStyles.submitBtn, !canSubmit && { opacity: 0.5 }]}
              disabled={!canSubmit}
              onPress={() => sendBack.mutate()}
            >
              <Ionicons
                name="return-up-back-outline"
                size={17}
                color={colors.onPrimary}
              />
              <Text style={flowStyles.submitBtnText}>
                {sendBack.isPending ? "جاري الإرسال..." : "إرسال للتعديل"}
              </Text>
            </Pressable>

            <Pressable
              style={flowStyles.cancelModalBtn}
              disabled={sendBack.isPending}
              onPress={onClose}
            >
              <Text style={flowStyles.cancelModalText}>إلغاء</Text>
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
      <Pressable style={btnStyles.btn} onPress={() => setModalOpen(true)}>
        <Text style={btnStyles.text}>{label}</Text>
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

const btnStyles = StyleSheet.create({
  btn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: SEND_BACK_GREEN,
  },
  text: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.onPrimary,
  },
});
