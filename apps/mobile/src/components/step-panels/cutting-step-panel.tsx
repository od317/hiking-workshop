import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { OrderDetail, ProductionBoard } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles } from "@/styles/cutting-step.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

type LineMode = "TOTAL" | "CUT";

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

export function CuttingStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const qc = useQueryClient();

  // Active mode per line: "CUT" (اضافة للقص) or "TOTAL" (اضافة للعدد الكلي)
  const [modeMap, setModeMap] = useState<Record<string, LineMode>>({});
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});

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

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["production", id] });
    qc.invalidateQueries({ queryKey: ["workshop-summary", id] });
    qc.invalidateQueries({ queryKey: ["fulfillment", id] });
    qc.invalidateQueries({ queryKey: ["order", id] });
    qc.invalidateQueries({ queryKey: ["orders", "today"] });
  };

  const recordCutting = useMutation({
    mutationFn: (vars: { orderLineId: string; quantity: number }) =>
      apiFetch(`/orders/${id}/cutting`, {
        method: "POST",
        body: {
          entries: [{ orderLineId: vars.orderLineId, quantity: vars.quantity }],
        },
      }),
    onSuccess: (_data, vars) => {
      setQtyMap((prev) => ({ ...prev, [vars.orderLineId]: "" }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "لا يمكن تسجيل القص",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const updateOrderedQty = useMutation({
    mutationFn: (vars: {
      orderLineId: string;
      color: string;
      size: string;
      orderedQty: number;
    }) =>
      apiFetch(`/orders/${id}/lines`, {
        method: "POST",
        body: {
          lines: [
            {
              color: vars.color,
              size: vars.size,
              orderedQty: vars.orderedQty,
            },
          ],
        },
      }),
    onSuccess: (_data, vars) => {
      setQtyMap((prev) => ({ ...prev, [vars.orderLineId]: "" }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر تعديل العدد الكلي",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  if (isLoading) {
    return (
      <View style={panelStyles.panel}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !board) {
    return (
      <View style={panelStyles.panel}>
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

  const { orderedQty, cutQty } = board.totals;
  const isBusy = recordCutting.isPending || updateOrderedQty.isPending;

  return (
    <View style={panelStyles.panel}>
      {/* SUMMARY CARD */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryHeader}>
          <Text style={styles.summaryTitle}>ملخص إنجاز عمليات القص</Text>
          <Text style={styles.summarySub}>
            تم قص {cutQty} من أصل {orderedQty} قطعة
          </Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBoxTotal}>
            <Text style={styles.statLabel}>إجمالي المطلوب</Text>
            <Text style={styles.statValue}>{orderedQty} قطعة</Text>
          </View>

          <View style={styles.statBoxCut}>
            <Text style={styles.statLabelCut}>تم قصها</Text>
            <Text style={styles.statValueCut}>{cutQty} قطعة</Text>
          </View>
        </View>
      </View>

      {/* CUTTING BATCH CARDS */}
      {board.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        board.lines.map((line) => {
          const mode: LineMode = modeMap[line.id] ?? "CUT";
          const qtyValue = qtyMap[line.id] ?? "";
          const numVal = Number(qtyValue);

          const handleSave = () => {
            if (!numVal || numVal <= 0) return;

            if (mode === "CUT") {
              recordCutting.mutate({
                orderLineId: line.id,
                quantity: numVal,
              });
            } else {
              updateOrderedQty.mutate({
                orderLineId: line.id,
                color: line.color,
                size: line.size,
                orderedQty: numVal,
              });
            }
          };

          return (
            <View key={line.id} style={styles.lineCard}>
              {/* Header */}
              <View style={styles.lineHeader}>
                <Text style={styles.lineTitle}>دفعة قص </Text>
                <View style={styles.lineSubRow}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: colorDot(line.color) },
                    ]}
                  />
                  <Text style={styles.lineSub}>
                    {line.color} - مقاس {line.size}
                  </Text>
                </View>
              </View>

              <View style={styles.lineDivider} />

              {/* Toggleable Stats Bar */}
              <View style={styles.lineStatsBar}>
                <Pressable
                  style={[
                    styles.lineStatCell,
                    mode === "TOTAL" && styles.lineStatCellActive,
                  ]}
                  onPress={() => {
                    setModeMap((prev) => ({ ...prev, [line.id]: "TOTAL" }));
                    setQtyMap((prev) => ({
                      ...prev,
                      [line.id]: String(line.orderedQty),
                    }));
                  }}
                >
                  <Text
                    style={[
                      styles.lineStatLabel,
                      mode === "TOTAL" && styles.lineStatLabelActive,
                    ]}
                  >
                    العدد الكلي
                  </Text>
                  <Text
                    style={[
                      styles.lineStatValue,
                      mode === "TOTAL" && styles.lineStatValueActive,
                    ]}
                  >
                    {line.orderedQty} قطع
                  </Text>
                </Pressable>

                <View style={styles.lineStatDivider} />

                <Pressable
                  style={[
                    styles.lineStatCell,
                    mode === "CUT" && styles.lineStatCellActive,
                  ]}
                  onPress={() => {
                    setModeMap((prev) => ({ ...prev, [line.id]: "CUT" }));
                    setQtyMap((prev) => ({ ...prev, [line.id]: "" }));
                  }}
                >
                  <Text
                    style={[
                      styles.lineStatLabel,
                      mode === "CUT" && styles.lineStatLabelActive,
                    ]}
                  >
                    تم قصه
                  </Text>
                  <Text
                    style={[
                      styles.lineStatValue,
                      mode === "CUT" && styles.lineStatValueActive,
                    ]}
                  >
                    {line.cutQty} قطع
                  </Text>
                </Pressable>
              </View>

              {/* Inline Input + Save */}
              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>
                  {mode === "TOTAL" ? "تعديل العدد الكلي :" : "اضافة للقص :"}
                </Text>

                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    placeholder="----"
                    placeholderTextColor={colors.textMuted}
                    value={qtyValue}
                    onChangeText={(v) =>
                      setQtyMap((prev) => ({
                        ...prev,
                        [line.id]: digitsOnly(v),
                      }))
                    }
                    keyboardType="number-pad"
                    textAlign="right"
                  />

                  <Pressable
                    style={[
                      styles.saveBtn,
                      (!numVal || isBusy) && { opacity: 0.5 },
                    ]}
                    disabled={!numVal || isBusy}
                    onPress={handleSave}
                  >
                    <Text style={styles.saveBtnText}>حفظ</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
