import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { FulfillmentSummary } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { StepHeader } from "@/components/step-header";
import { rtl } from "@/styles/theme";

type StageType = "IRONING" | "ACCESSORY_FITTING";

const STAGE_CONFIG: Record<
  StageType,
  { endpoint: string; action: string; doneLabel: string }
> = {
  IRONING: { endpoint: "ironing", action: "تسجيل كوي", doneLabel: "مكوي" },
  ACCESSORY_FITTING: {
    endpoint: "accessory-fitting",
    action: "تسجيل تركيب",
    doneLabel: "تم تركيب الإكسسوارات",
  },
};

export default function OrderFinishingScreen() {
  const { id, step } = useLocalSearchParams<{ id: string; step?: StageType }>();
  const stage: StageType = step === "ACCESSORY_FITTING" ? step : "IRONING";
  const cfg = STAGE_CONFIG[stage];
  const qc = useQueryClient();

  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [qty, setQty] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["fulfillment", id],
    queryFn: () => apiFetch<FulfillmentSummary>(`/orders/${id}/fulfillment`),
    enabled: Boolean(id),
  });

  const record = useMutation({
    mutationFn: (lineId: string) =>
      apiFetch(`/orders/${id}/${cfg.endpoint}`, {
        method: "POST",
        body: { orderLineId: lineId, quantity: Number(qty) },
      }),
    onSuccess: () => {
      setActiveLineId(null);
      setQty("");
      qc.invalidateQueries({ queryKey: ["fulfillment", id] });
      qc.invalidateQueries({ queryKey: ["order", id] });
    },
    onError: (err) => {
      Alert.alert(
        "لا يمكن التنفيذ",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  if (isLoading) {
    return <ActivityIndicator style={{ marginTop: 40 }} size="large" />;
  }

  if (isError || !data) {
    return (
      <View style={{ padding: 24, alignItems: "center", gap: 12 }}>
        <Text style={{ color: "#dc2626" }}>
          {error instanceof ApiError ? error.message : "تعذر التحميل"}
        </Text>
        <Pressable style={styles.confirmBtn} onPress={() => refetch()}>
          <Text style={styles.btnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const skipped =
    data.steps.find((s) => s.type === stage)?.status === "SKIPPED";

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StepHeader orderId={id} stepType={stage} />
      {skipped ? (
        <Text style={styles.empty}>
          هذه المرحلة غير مطلوبة لهذا الطلب. اضغط «تفعيل المرحلة» إن احتجتها.
        </Text>
      ) : data.lines.length === 0 ? (
        <Text style={styles.empty}>أضف أسطر الإنتاج أولاً من شاشة القص</Text>
      ) : (
        data.lines.map((line) => {
          const doneQty = stage === "IRONING" ? line.ironedQty : line.fittedQty;
          const isOpen = activeLineId === line.id;
          return (
            <View key={line.id} style={styles.card}>
              <Text style={styles.title}>
                {line.color} — مقاس {line.size} (مطلوب: {line.orderedQty})
              </Text>
              <Text style={styles.meta}>
                {cfg.doneLabel}: {doneQty}
              </Text>
              <Pressable
                style={[styles.actionChip, isOpen && styles.actionChipActive]}
                onPress={() => {
                  setQty("");
                  setActiveLineId(isOpen ? null : line.id);
                }}
              >
                <Text
                  style={[styles.chipText, isOpen && styles.chipTextActive]}
                >
                  {cfg.action}
                </Text>
              </Pressable>
              {isOpen ? (
                <View style={styles.row}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="الكمية"
                    value={qty}
                    onChangeText={setQty}
                    keyboardType="numeric"
                    textAlign="right"
                  />
                  <Pressable
                    style={styles.confirmBtn}
                    disabled={record.isPending}
                    onPress={() => record.mutate(line.id)}
                  >
                    <Text style={styles.btnText}>حفظ</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, backgroundColor: "#f9fafb", flexGrow: 1 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: "700" },
  meta: { fontSize: 13, color: "#4b5563" },
  actionChip: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: "center",
  },
  actionChipActive: { backgroundColor: "#111827", borderColor: "#111827" },
  chipText: { fontSize: 13, fontWeight: "600", color: "#111827" },
  chipTextActive: { color: "#fff" },
  row: { flexDirection: rtl.row, gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#fff",
  },
  confirmBtn: {
    backgroundColor: "#2563eb",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  empty: { textAlign: "center", marginTop: 40, color: "#6b7280" },
});
