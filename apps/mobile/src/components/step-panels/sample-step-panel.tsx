import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { PhotoGallery } from "@/components/photo-gallery";
import { StepHeader } from "@/components/step-header";
import { OrderDetail } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

type SampleStatus = "PENDING" | "APPROVED" | "REJECTED";

const SAMPLE_STATUS: Record<
  SampleStatus,
  { label: string; bg: string; border: string; text: string }
> = {
  PENDING: { label: "قيد الانتظار", ...colors.status.inProgress },
  APPROVED: { label: "موافق عليها", ...colors.status.completed },
  REJECTED: {
    label: "مرفوضة",
    bg: colors.step.blocked.pillBg,
    border: colors.step.blocked.dot,
    text: colors.step.blocked.pillText,
  },
};

/**
 * Same content as the old SampleScreen, rendered inside the expanded
 * step card. It receives the order from the parent screen, so it shares
 * the already-loaded data instead of fetching again.
 */
export function SampleStepPanel({ order }: { order: OrderDetail }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [decisionNote, setDecisionNote] = useState("");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["order", order.id] });
    qc.invalidateQueries({ queryKey: ["orders"] });
  };

  const createSample = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${order.id}/samples`, {
        method: "POST",
        body: { note: note.trim() || undefined },
      }),
    onSuccess: () => {
      setNote("");
      invalidate();
    },
    onError: (err) =>
      Alert.alert(
        "لا يمكن إنشاء عينة",
        err instanceof ApiError ? err.message : "تعذر إنشاء العينة",
      ),
  });

  const decide = useMutation({
    mutationFn: (v: { sampleId: string; decision: "APPROVED" | "REJECTED" }) =>
      apiFetch(`/samples/${v.sampleId}/decision`, {
        method: "POST",
        body: { decision: v.decision, note: decisionNote.trim() || undefined },
      }),
    onSuccess: () => {
      setDecisionNote("");
      invalidate();
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حفظ القرار",
      ),
  });

  const hasPending = order.samples.some((s) => s.status === "PENDING");
  const hasApproved = order.samples.some((s) => s.status === "APPROVED");

  return (
    <View style={styles.panel}>
      <StepHeader orderId={order.id} stepType="SAMPLE" />

      <Text style={styles.sectionTitle}>
        سجل محاولات العينات ({order.samples.length})
      </Text>

      {!hasPending && !hasApproved ? (
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="ملاحظة على العينة..."
            placeholderTextColor={colors.textMuted}
            value={note}
            onChangeText={setNote}
            textAlign="right"
          />
          <Pressable
            style={[
              styles.addBtn,
              createSample.isPending && styles.addBtnDisabled,
            ]}
            disabled={createSample.isPending}
            onPress={() => createSample.mutate()}
          >
            <Ionicons
              name="add-circle-outline"
              size={18}
              color={colors.primary}
            />
            <Text style={styles.addBtnText}>إضافة محاولة</Text>
          </Pressable>
        </View>
      ) : null}

      {order.samples.length === 0 ? (
        <Text style={styles.empty}>لا توجد عينات بعد</Text>
      ) : (
        order.samples.map((s) => {
          const st = SAMPLE_STATUS[s.status];
          const isApproved = s.status === "APPROVED";
          return (
            <View
              key={s.id}
              style={[styles.itemCard, isApproved && styles.itemCardLatest]}
            >
              <View style={styles.itemHeader}>
                <View
                  style={[
                    styles.itemBadge,
                    isApproved && styles.itemBadgeLatest,
                  ]}
                >
                  <Text
                    style={[
                      styles.itemBadgeText,
                      isApproved && styles.itemBadgeTextLatest,
                    ]}
                  >
                    {s.attemptNum}
                  </Text>
                </View>
                <Text style={styles.itemTitle}>محاولة #{s.attemptNum}</Text>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: st.bg, borderColor: st.border },
                  ]}
                >
                  <Text style={[styles.statusPillText, { color: st.text }]}>
                    {st.label}
                  </Text>
                </View>
              </View>

              {s.note ? <Text style={styles.itemNote}>{s.note}</Text> : null}
              {s.decisionNote ? (
                <Text style={styles.decisionNote}>
                  ملاحظة القرار: {s.decisionNote}
                </Text>
              ) : null}

              <PhotoGallery
                entityType="SAMPLE"
                entityId={s.id}
                label="صور العينة"
              />

              {s.status === "PENDING" ? (
                <View style={styles.decisionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="ملاحظة الموافقة أو الرفض (اختياري)"
                    placeholderTextColor={colors.textMuted}
                    value={decisionNote}
                    onChangeText={setDecisionNote}
                    textAlign="right"
                  />
                  <View style={styles.decisionRow}>
                    <Pressable
                      style={[
                        styles.decisionBtn,
                        { backgroundColor: colors.status.completed.dot },
                        decide.isPending && styles.decisionBtnDisabled,
                      ]}
                      disabled={decide.isPending}
                      onPress={() =>
                        decide.mutate({ sampleId: s.id, decision: "APPROVED" })
                      }
                    >
                      <Text style={styles.decisionBtnText}>موافقة الزبون</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.decisionBtn,
                        { backgroundColor: colors.step.blocked.dot },
                        decide.isPending && styles.decisionBtnDisabled,
                      ]}
                      disabled={decide.isPending}
                      onPress={() =>
                        decide.mutate({ sampleId: s.id, decision: "REJECTED" })
                      }
                    >
                      <Text style={styles.decisionBtnText}>رفض</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}
