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
import { OrderDetail, ProductionBoard } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { STEP_LABELS } from "@/lib/step-labels";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { styles } from "@/styles/cutting-step.styles";
import { colors } from "@/styles/theme";

/**
 * Same content as the old OrderProductionScreen, inside the expanded card.
 * Colors / sizes / quantities are entered in the Cloth step, so the old
 * "add / update line" form is gone from here.
 */
export function CuttingStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const qc = useQueryClient();

  // Active inline action per line
  const [activeAction, setActiveAction] = useState<{
    lineId: string;
    mode: "CUT" | "HOLD";
  } | null>(null);
  const [actionQty, setActionQty] = useState("");
  const [actionReason, setActionReason] = useState("");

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
    qc.invalidateQueries({ queryKey: ["order", id] });
  };

  const recordCutting = useMutation({
    mutationFn: (vars: { orderLineId: string; quantity: number }) =>
      apiFetch(`/orders/${id}/cutting`, {
        method: "POST",
        body: {
          entries: [{ orderLineId: vars.orderLineId, quantity: vars.quantity }],
        },
      }),
    onSuccess: () => {
      setActiveAction(null);
      setActionQty("");
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "لا يمكن تسجيل القص",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const createHold = useMutation({
    mutationFn: (vars: {
      orderLineId: string;
      quantity: number;
      reason: string;
    }) =>
      apiFetch(`/orders/${id}/holds`, {
        method: "POST",
        body: {
          orderLineId: vars.orderLineId,
          stage: "CUTTING",
          quantity: vars.quantity,
          reason: vars.reason,
        },
      }),
    onSuccess: () => {
      setActiveAction(null);
      setActionQty("");
      setActionReason("");
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر تسجيل التعليق",
      );
    },
  });

  const resolveHold = useMutation({
    mutationFn: (holdId: string) =>
      apiFetch(`/holds/${holdId}/resolve`, {
        method: "POST",
        body: { resolutionNote: "تم الحل" },
      }),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("خطأ", err instanceof ApiError ? err.message : "تعذر الحل");
    },
  });

  if (isLoading) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="CUTTING" />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !board) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="CUTTING" />
        <Text style={styles.errorText}>
          {error instanceof ApiError
            ? `خطأ ${error.status}: ${error.message}`
            : "تعذر تحميل بيانات الإنتاج"}
        </Text>
        <Pressable style={styles.saveBtn} onPress={() => refetch()}>
          <Text style={styles.btnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const { orderedQty, cutQty, openHoldQty } = board.totals;
  const pct = orderedQty > 0 ? Math.round((cutQty / orderedQty) * 100) : 0;

  return (
    <View style={panelStyles.panel}>
      <StepHeader orderId={id} stepType="CUTTING" />

      {/* SUMMARY */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryTitleRow}>
            <View style={styles.summaryIcon}>
              <Ionicons name="cut-outline" size={20} color={colors.primary} />
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.summaryTitle}>ملخص إنجاز عمليات القص</Text>
              <Text style={styles.summarySub}>
                تم قص {cutQty} من أصل {orderedQty} قطعة
              </Text>
            </View>
          </View>
          <View style={styles.percentPill}>
            <Text style={styles.percentText}>
              {pct}% <Text style={styles.percentLabel}>منجز</Text>
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>إجمالي المطلوب</Text>
            <Text style={styles.statValue}>{orderedQty} قطعة</Text>
          </View>
          <View style={[styles.statBox, styles.statBoxCut]}>
            <Text style={styles.statLabelCut}>تم قصها</Text>
            <Text style={styles.statValueCut}>{cutQty} قطعة</Text>
          </View>
        </View>

        {openHoldQty > 0 ? (
          <Text style={styles.holdNote}>معلق: {openHoldQty} قطعة</Text>
        ) : null}
      </View>

      {/* LINES */}
      {board.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        board.lines.map((line) => {
          const isCutting =
            activeAction?.lineId === line.id && activeAction.mode === "CUT";
          const isHolding =
            activeAction?.lineId === line.id && activeAction.mode === "HOLD";

          return (
            <View key={line.id} style={styles.lineCard}>
              <View style={styles.lineHeader}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={styles.lineTitle}>تسجيل دفعة قص سريعة</Text>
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
                <Pressable
                  style={[styles.plusBtn, isCutting && styles.plusBtnActive]}
                  onPress={() => {
                    setActionQty("");
                    setActiveAction(
                      isCutting ? null : { lineId: line.id, mode: "CUT" },
                    );
                  }}
                >
                  <Ionicons
                    name={isCutting ? "close" : "add"}
                    size={20}
                    color="#fff"
                  />
                </Pressable>
              </View>

              <View style={styles.lineDivider} />

              <View style={styles.lineStats}>
                <View style={styles.lineStatCell}>
                  <Text style={styles.lineStatLabel}>العدد الكلي</Text>
                  <Text style={styles.lineStatValue}>
                    {line.orderedQty} قطع
                  </Text>
                </View>
                <View style={styles.lineStatDivider} />
                <View style={styles.lineStatCell}>
                  <Text style={styles.lineStatLabel}>تم قصه</Text>
                  <Text style={styles.lineStatValueCut}>{line.cutQty} قطع</Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.meta}>
                  المتبقي للقص: {line.remainingToCut}
                </Text>
                {line.openHoldQty > 0 ? (
                  <Text style={styles.metaHold}>معلق: {line.openHoldQty}</Text>
                ) : null}
                <Pressable
                  style={styles.holdLink}
                  onPress={() => {
                    setActionQty("");
                    setActionReason("");
                    setActiveAction(
                      isHolding ? null : { lineId: line.id, mode: "HOLD" },
                    );
                  }}
                >
                  <Text style={styles.holdLinkText}>
                    {isHolding ? "إلغاء" : "تعليق نقص"}
                  </Text>
                </Pressable>
              </View>

              {isCutting ? (
                <View style={styles.row}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="الكمية المقصوصة"
                    placeholderTextColor={colors.textMuted}
                    value={actionQty}
                    onChangeText={setActionQty}
                    keyboardType="numeric"
                    textAlign="right"
                  />
                  <Pressable
                    style={[
                      styles.saveBtn,
                      (!Number(actionQty) || recordCutting.isPending) && {
                        opacity: 0.5,
                      },
                    ]}
                    disabled={!Number(actionQty) || recordCutting.isPending}
                    onPress={() =>
                      recordCutting.mutate({
                        orderLineId: line.id,
                        quantity: Number(actionQty),
                      })
                    }
                  >
                    <Text style={styles.btnText}>حفظ</Text>
                  </Pressable>
                </View>
              ) : null}

              {isHolding ? (
                <View style={{ gap: 8 }}>
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="العدد الناقص"
                      placeholderTextColor={colors.textMuted}
                      value={actionQty}
                      onChangeText={setActionQty}
                      keyboardType="numeric"
                      textAlign="right"
                    />
                    <TextInput
                      style={[styles.input, { flex: 2 }]}
                      placeholder="السبب (مثال: نقص قماش)"
                      placeholderTextColor={colors.textMuted}
                      value={actionReason}
                      onChangeText={setActionReason}
                      textAlign="right"
                    />
                  </View>
                  <Pressable
                    style={[
                      styles.dangerBtn,
                      (!Number(actionQty) ||
                        !actionReason.trim() ||
                        createHold.isPending) && { opacity: 0.5 },
                    ]}
                    disabled={
                      !Number(actionQty) ||
                      !actionReason.trim() ||
                      createHold.isPending
                    }
                    onPress={() =>
                      createHold.mutate({
                        orderLineId: line.id,
                        quantity: Number(actionQty),
                        reason: actionReason.trim(),
                      })
                    }
                  >
                    <Text style={styles.btnText}>تأكيد التعليق</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })
      )}

      {/* OPEN HOLDS */}
      {board.openHolds.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>
            القطع المعلقة ({board.openHolds.length})
          </Text>
          {board.openHolds.map((h) => (
            <View key={h.id} style={styles.holdCard}>
              <View style={styles.holdTop}>
                <Text style={styles.holdTitle}>
                  {h.quantity} × {h.orderLine.color} ({h.orderLine.size})
                </Text>
                <Text style={styles.meta}>{STEP_LABELS[h.stage]}</Text>
              </View>
              <Text style={styles.meta}>السبب: {h.reason}</Text>
              <Pressable
                style={[
                  styles.resolveBtn,
                  resolveHold.isPending && { opacity: 0.5 },
                ]}
                disabled={resolveHold.isPending}
                onPress={() => resolveHold.mutate(h.id)}
              >
                <Text style={styles.btnText}>تم الحل</Text>
              </Pressable>
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
