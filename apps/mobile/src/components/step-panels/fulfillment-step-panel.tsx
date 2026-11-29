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
import { FulfillmentLine, FulfillmentSummary, OrderDetail } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { styles } from "@/styles/fulfillment-step.styles";
import { colors } from "@/styles/theme";

type Stage = "FINAL_CHECK" | "DELIVERY";
type ActionMode = "QC" | "DELIVER" | "RETURN";

const CONFIRM_LABEL: Record<ActionMode, string> = {
  QC: "تأكيد وحفظ الفحص",
  DELIVER: "تأكيد وحفظ التسليم",
  RETURN: "تأكيد وحفظ المرتجع",
};

/**
 * Same content as the old OrderDeliveryScreen, inside the expanded card.
 * FINAL_CHECK: quality checks. DELIVERY: deliveries and returns.
 */
export function FulfillmentStepPanel({
  order,
  stage,
}: {
  order: OrderDetail;
  stage: Stage;
}) {
  const id = order.id;
  const qc = useQueryClient();
  const isCheck = stage === "FINAL_CHECK";
  const defaultMode: ActionMode = isCheck ? "QC" : "DELIVER";

  const [active, setActive] = useState<{
    lineId: string;
    mode: ActionMode;
  } | null>(null);
  const [qty, setQty] = useState("");
  const [rejectedQty, setRejectedQty] = useState("0");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["fulfillment", id],
    queryFn: () => apiFetch<FulfillmentSummary>(`/orders/${id}/fulfillment`),
  });

  const invalidate = () => {
    setActive(null);
    setQty("");
    setRejectedQty("0");
    qc.invalidateQueries({ queryKey: ["fulfillment", id] });
    qc.invalidateQueries({ queryKey: ["order", id] });
  };

  const runAction = useMutation({
    mutationFn: async (vars: { lineId: string; mode: ActionMode }) => {
      const n = Number(qty);
      if (vars.mode === "QC") {
        return apiFetch(`/orders/${id}/quality-checks`, {
          method: "POST",
          body: {
            orderLineId: vars.lineId,
            passedQty: n,
            rejectedQty: Number(rejectedQty) || 0,
          },
        });
      }
      if (vars.mode === "DELIVER") {
        return apiFetch(`/orders/${id}/deliveries`, {
          method: "POST",
          body: { items: [{ orderLineId: vars.lineId, quantity: n }] },
        });
      }
      return apiFetch(`/orders/${id}/returns`, {
        method: "POST",
        body: {
          items: [
            { orderLineId: vars.lineId, quantity: n, disposition: "REPAIR" },
          ],
        },
      });
    },
    onSuccess: invalidate,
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

  // Group the lines by color, keeping the server order
  const groups = new Map<string, FulfillmentLine[]>();
  for (const l of data.lines) {
    const g = groups.get(l.color) ?? [];
    g.push(l);
    groups.set(l.color, g);
  }

  const canSubmit = (mode: ActionMode) =>
    !runAction.isPending &&
    (mode === "QC"
      ? Number(qty) + (Number(rejectedQty) || 0) > 0
      : Number(qty) > 0);

  return (
    <View style={panelStyles.panel}>
      <StepHeader orderId={id} stepType={stage} />

      <View style={styles.sectionRow}>
        <Ionicons
          name={isCheck ? "checkmark-circle-outline" : "cube-outline"}
          size={18}
          color={colors.primary}
        />
        <Text style={styles.sectionText}>
          {isCheck
            ? "القسم الأول: الفحص النهائي"
            : "القسم الثاني: التسليم والمرتجع"}
        </Text>
      </View>

      {data.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        [...groups.entries()].map(([color, lines]) => {
          const orderedSum = lines.reduce((s, l) => s + l.orderedQty, 0);
          const checkedSum = lines.reduce(
            (s, l) => s + l.qcPassedQty + l.qcRejectedQty,
            0,
          );
          const deliveredSum = lines.reduce((s, l) => s + l.deliveredQty, 0);
          const activeLine = lines.find((l) => l.id === active?.lineId);

          return (
            <View key={color} style={styles.colorCard}>
              <View style={styles.colorHeader}>
                <View style={styles.colorTitleRow}>
                  <View
                    style={[styles.dot, { backgroundColor: colorDot(color) }]}
                  />
                  <Text style={styles.colorTitle}>
                    {color} ({orderedSum} قطع)
                  </Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {isCheck ? `${checkedSum} مفحوصة` : `${deliveredSum} مسلّمة`}
                  </Text>
                </View>
              </View>

              <View style={styles.sizeWrap}>
                {lines.map((l) => {
                  const isActive = l.id === active?.lineId;
                  return (
                    <Pressable
                      key={l.id}
                      style={[
                        styles.sizeCard,
                        isActive && styles.sizeCardActive,
                      ]}
                      onPress={() => {
                        setQty("");
                        setRejectedQty("0");
                        setActive(
                          isActive ? null : { lineId: l.id, mode: defaultMode },
                        );
                      }}
                    >
                      <Text style={styles.sizeTitle}>مقاس {l.size}</Text>
                      {isCheck ? (
                        <>
                          <Text style={styles.sizeLine}>
                            فحص: {l.qcPassedQty + l.qcRejectedQty} | ناجح:{" "}
                            {l.qcPassedQty}
                          </Text>
                          <Text
                            style={
                              l.qcRejectedQty > 0
                                ? styles.sizeLineDanger
                                : styles.sizeLine
                            }
                          >
                            مرفوض: {l.qcRejectedQty}
                          </Text>
                          <Text style={styles.sizeLine}>
                            بانتظار: {l.readyForQcQty}
                          </Text>
                          <Text style={styles.sizeLineGood}>
                            جاهز: {l.readyToDeliverQty}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text style={styles.sizeLineGood}>
                            جاهز: {l.readyToDeliverQty}
                          </Text>
                          <Text style={styles.sizeLineStrong}>
                            مسلّم: {l.deliveredQty}
                          </Text>
                          <Text
                            style={
                              l.returnedQty > 0
                                ? styles.sizeLineDanger
                                : styles.sizeLine
                            }
                          >
                            مرتجع: {l.returnedQty}
                          </Text>
                          <Text style={styles.sizeLine}>
                            مطلوب: {l.orderedQty}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  );
                })}
              </View>

              {active && activeLine ? (
                <View style={styles.formBox}>
                  <Text style={styles.formTitle}>
                    {color} - مقاس {activeLine.size}
                  </Text>

                  {!isCheck ? (
                    <View style={styles.segment}>
                      {(
                        [
                          ["DELIVER", "تسليم"],
                          ["RETURN", "مرتجع"],
                        ] as const
                      ).map(([mode, label]) => (
                        <Pressable
                          key={mode}
                          style={[
                            styles.segmentItem,
                            active.mode === mode && styles.segmentItemActive,
                          ]}
                          onPress={() => {
                            setQty("");
                            setActive({ lineId: active.lineId, mode });
                          }}
                        >
                          <Text
                            style={[
                              styles.segmentText,
                              active.mode === mode && styles.segmentTextActive,
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}

                  {active.mode === "QC" ? (
                    <View style={styles.fieldRow}>
                      <View style={styles.field}>
                        <Text style={styles.label}>الناجح</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="0"
                          placeholderTextColor={colors.textMuted}
                          value={qty}
                          onChangeText={setQty}
                          keyboardType="numeric"
                          textAlign="center"
                        />
                      </View>
                      <View style={styles.field}>
                        <Text style={styles.label}>المرفوض</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="0"
                          placeholderTextColor={colors.textMuted}
                          value={rejectedQty}
                          onChangeText={setRejectedQty}
                          keyboardType="numeric"
                          textAlign="center"
                        />
                      </View>
                    </View>
                  ) : (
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
                      {active.mode === "RETURN" ? (
                        <Text style={styles.hint}>
                          القطع المرتجعة تعود للإصلاح ثم للفحص من جديد
                        </Text>
                      ) : null}
                    </View>
                  )}

                  <View style={styles.actionsRow}>
                    <Pressable
                      style={[
                        styles.saveBtn,
                        !canSubmit(active.mode) && { opacity: 0.5 },
                      ]}
                      disabled={!canSubmit(active.mode)}
                      onPress={() =>
                        runAction.mutate({
                          lineId: active.lineId,
                          mode: active.mode,
                        })
                      }
                    >
                      <Text style={styles.saveBtnText}>
                        {runAction.isPending
                          ? "جاري الحفظ..."
                          : CONFIRM_LABEL[active.mode]}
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
                        setRejectedQty("0");
                        setActive(null);
                      }}
                    >
                      <Text style={styles.cancelText}>إلغاء</Text>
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
