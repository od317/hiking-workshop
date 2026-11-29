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
import { FulfillmentSummary, OrderDetail } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { styles } from "@/styles/finishing-step.styles";
import { colors } from "@/styles/theme";

type StageType = "IRONING" | "ACCESSORY_FITTING";

const STAGE_CONFIG: Record<
  StageType,
  { endpoint: string; title: string; confirm: string }
> = {
  IRONING: {
    endpoint: "ironing",
    title: "تسجيل دفعة كوي",
    confirm: "تأكيد وحفظ دفعة الكوي",
  },
  ACCESSORY_FITTING: {
    endpoint: "accessory-fitting",
    title: "تسجيل دفعة تركيب",
    confirm: "تأكيد وحفظ دفعة التركيب",
  },
};

const fmtTime = (d: Date) => {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const h12 = String(h % 12 || 12).padStart(2, "0");
  return `${h12}:${m} ${h < 12 ? "ص" : "م"}`;
};

/**
 * Same content as the old OrderFinishingScreen, inside the expanded card.
 * Used for both IRONING and ACCESSORY_FITTING (pass `stage`).
 */
export function FinishingStepPanel({
  order,
  stage,
}: {
  order: OrderDetail;
  stage: StageType;
}) {
  const id = order.id;
  const cfg = STAGE_CONFIG[stage];
  const qc = useQueryClient();

  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [qty, setQty] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["fulfillment", id],
    queryFn: () => apiFetch<FulfillmentSummary>(`/orders/${id}/fulfillment`),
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
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType={stage} />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType={stage} />
        <Text style={styles.errorText}>
          {error instanceof ApiError ? error.message : "تعذر التحميل"}
        </Text>
        <Pressable style={styles.saveBtn} onPress={() => refetch()}>
          <Text style={styles.saveBtnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const skipped =
    data.steps.find((s) => s.type === stage)?.status === "SKIPPED";

  const doneOf = (l: (typeof data.lines)[number]) =>
    stage === "IRONING" ? l.ironedQty : l.fittedQty;
  const orderedTotal = data.lines.reduce((s, l) => s + l.orderedQty, 0);
  const doneTotal = data.lines.reduce((s, l) => s + doneOf(l), 0);

  return (
    <View style={panelStyles.panel}>
      <StepHeader orderId={id} stepType={stage} />

      {skipped ? (
        <Text style={styles.empty}>
          هذه المرحلة غير مطلوبة لهذا الطلب. اضغط «تفعيل المرحلة» إن احتجتها.
        </Text>
      ) : data.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        <>
          {/* SUMMARY */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryText}>
              إجمالي المطلوب كلياً:{" "}
              <Text style={styles.summaryValue}>{orderedTotal} قطعة</Text>
            </Text>
            <Text style={styles.summaryDone}>
              المنجز:{" "}
              <Text style={styles.summaryDoneValue}>{doneTotal} قطعة</Text>
            </Text>
          </View>

          {/* LINES */}
          {data.lines.map((line) => {
            const doneQty = doneOf(line);
            const isOpen = activeLineId === line.id;
            const complete = doneQty >= line.orderedQty;
            const canSave = Number(qty) > 0 && !record.isPending;

            return (
              <View key={line.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={{ flexShrink: 1 }}>
                    <Text style={styles.cardTitle}>{cfg.title}</Text>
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
                    <View
                      style={[
                        styles.progressPill,
                        complete && styles.progressPillDone,
                      ]}
                    >
                      <Text
                        style={[
                          styles.progressText,
                          complete && styles.progressTextDone,
                        ]}
                      >
                        {doneQty} / {line.orderedQty}
                      </Text>
                    </View>
                    <Pressable
                      style={[styles.plusBtn, isOpen && styles.plusBtnActive]}
                      onPress={() => {
                        setQty("");
                        setActiveLineId(isOpen ? null : line.id);
                      }}
                    >
                      <Ionicons
                        name={isOpen ? "close" : "add"}
                        size={20}
                        color="#fff"
                      />
                    </Pressable>
                  </View>
                </View>

                {isOpen ? (
                  <View style={styles.formBox}>
                    <View style={styles.field}>
                      <Text style={styles.label}>العدد</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="الكمية"
                        placeholderTextColor={colors.textMuted}
                        value={qty}
                        onChangeText={setQty}
                        keyboardType="numeric"
                        textAlign="center"
                      />
                    </View>

                    <View style={styles.timeRow}>
                      <View style={styles.timeLabelRow}>
                        <Ionicons
                          name="time-outline"
                          size={14}
                          color={colors.textMuted}
                        />
                        <Text style={styles.timeLabel}>
                          توقيت العملية المسجل:
                        </Text>
                      </View>
                      <Text style={styles.timeValue}>
                        اليوم {fmtTime(new Date())} (تلقائي)
                      </Text>
                    </View>

                    <View style={styles.actionsRow}>
                      <Pressable
                        style={[styles.saveBtn, !canSave && { opacity: 0.5 }]}
                        disabled={!canSave}
                        onPress={() => record.mutate(line.id)}
                      >
                        <Text style={styles.saveBtnText}>
                          {record.isPending ? "جاري الحفظ..." : cfg.confirm}
                        </Text>
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={16}
                          color="#fff"
                        />
                      </Pressable>
                      <Pressable
                        style={styles.cancelBtn}
                        onPress={() => {
                          setQty("");
                          setActiveLineId(null);
                        }}
                      >
                        <Text style={styles.cancelText}>إلغاء</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}
