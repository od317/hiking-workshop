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

import { CollapsibleCard } from "@/components/collapsible-card";
import { FulfillmentLine, FulfillmentSummary, OrderDetail } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles } from "@/styles/fulfillment-step.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

type Stage = "FINAL_CHECK" | "DELIVERY";
type ActionMode = "QC" | "DELIVER" | "RETURN";

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

const returnableOf = (l: FulfillmentLine) =>
  Math.max(0, l.deliveredQty - l.returnedQty);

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

  const [active, setActive] = useState<{
    lineId: string;
    mode: ActionMode;
  } | null>(null);
  const [qty, setQty] = useState("");
  const [rejectedQty, setRejectedQty] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["fulfillment", id],
    queryFn: () => apiFetch<FulfillmentSummary>(`/orders/${id}/fulfillment`),
  });

  const invalidate = () => {
    setActive(null);
    setQty("");
    setRejectedQty("");
    qc.invalidateQueries({ queryKey: ["fulfillment", id] });
    qc.invalidateQueries({ queryKey: ["workshop-summary", id] });
    qc.invalidateQueries({ queryKey: ["production", id] });
    qc.invalidateQueries({ queryKey: ["order", id] });
    qc.invalidateQueries({ queryKey: ["orders", "today"] });
  };

  const runAction = useMutation({
    mutationFn: async (vars: {
      lineId: string;
      mode: ActionMode;
      autoCompletePrevious?: boolean;
    }) => {
      const n = Number(qty) || 0;
      if (vars.mode === "QC") {
        return apiFetch(`/orders/${id}/quality-checks`, {
          method: "POST",
          body: {
            orderLineId: vars.lineId,
            passedQty: n,
            rejectedQty: Number(rejectedQty) || 0,
            ...(vars.autoCompletePrevious
              ? { autoCompletePrevious: true }
              : {}),
          },
        });
      }
      if (vars.mode === "DELIVER") {
        return apiFetch(`/orders/${id}/deliveries`, {
          method: "POST",
          body: {
            items: [{ orderLineId: vars.lineId, quantity: n }],
            ...(vars.autoCompletePrevious
              ? { autoCompletePrevious: true }
              : {}),
          },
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
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={panelStyles.panel}>
        <Text style={styles.errorText}>
          {error instanceof ApiError ? error.message : "تعذر التحميل"}
        </Text>
        <Pressable style={styles.saveBtn} onPress={() => refetch()}>
          <Text style={styles.saveBtnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const ironingApplies =
    data.steps?.find((s) => s.type === "IRONING")?.status !== "SKIPPED";
  const fittingApplies =
    data.steps?.find((s) => s.type === "ACCESSORY_FITTING")?.status !==
    "SKIPPED";

  const totalIroned = data.lines.reduce((s, l) => s + l.ironedQty, 0);
  const totalFitted = data.lines.reduce((s, l) => s + l.fittedQty, 0);
  const totalReadyForQc = data.lines.reduce((s, l) => s + l.readyForQcQty, 0);
  const totalChecked = data.lines.reduce(
    (s, l) => s + l.qcPassedQty + l.qcRejectedQty,
    0,
  );
  const totalPassed = data.lines.reduce((s, l) => s + l.qcPassedQty, 0);

  let blockerMessage: string | null = null;
  if (isCheck && totalReadyForQc === 0 && totalChecked === 0) {
    blockerMessage =
      "لا توجد قطع جاهزة للفحص من المراحل السابقة بعد — يمكنك إدخال العدد هنا وسيتم إكمال المراحل السابقة تلقائياً.";
  } else if (!isCheck && totalPassed === 0) {
    blockerMessage =
      "لا توجد قطع ناجحة من الفحص النهائي بعد — يمكنك التسليم هنا وسيتم إكمال المراحل السابقة تلقائياً.";
  }

  // Only include lines the user can actually act on in this stage
  // Only include lines the user can still act on in this stage
  const workableLines = data.lines.filter((l) =>
    isCheck
      ? l.qcPassedQty + l.qcRejectedQty < l.orderedQty || l.readyForQcQty > 0
      : l.deliveredQty < l.orderedQty ||
        l.readyToDeliverQty > 0 ||
        returnableOf(l) > 0,
  );

  // Group lines by color while preserving server order
  const groups = new Map<string, FulfillmentLine[]>();
  for (const l of data.lines) {
    const g = groups.get(l.color) ?? [];
    g.push(l);
    groups.set(l.color, g);
  }

  return (
    <View style={panelStyles.panel}>
      {blockerMessage ? (
        <View style={styles.warningBanner}>
          <Ionicons
            name="information-circle-outline"
            size={16}
            color={colors.warning.icon}
          />
          <Text style={styles.warningText}>{blockerMessage}</Text>
        </View>
      ) : null}

      {data.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        <>
          {workableLines.length === 0 && !blockerMessage ? (
          <Text style={styles.empty}>
            {isCheck
              ? "لا توجد قطع بانتظار الفحص حالياً"
              : "لا توجد قطع متاحة للتسليم حالياً"}
          </Text>
          ) : null}
          {[...groups.entries()].map(([color, lines]) => {
            const orderedSum = lines.reduce((s, l) => s + l.orderedQty, 0);
            const checkedSum = lines.reduce(
              (s, l) => s + l.qcPassedQty + l.qcRejectedQty,
              0,
            );
            const deliveredSum = lines.reduce(
              (s, l) => s + l.deliveredQty,
              0,
            );
            const activeLine = lines.find((l) => l.id === active?.lineId);

          const readyForActive =
            active && activeLine
              ? active.mode === "QC"
                ? activeLine.readyForQcQty
                : active.mode === "DELIVER"
                  ? activeLine.readyToDeliverQty
                  : returnableOf(activeLine)
              : 0;

          const maxForActive =
            active && activeLine
              ? active.mode === "QC"
                ? Math.max(
                    activeLine.readyForQcQty,
                    activeLine.orderedQty -
                      (activeLine.qcPassedQty + activeLine.qcRejectedQty),
                  )
                : active.mode === "DELIVER"
                  ? Math.max(
                      activeLine.readyToDeliverQty,
                      activeLine.orderedQty - activeLine.deliveredQty,
                    )
                  : returnableOf(activeLine)
              : 0;

          const enteredTotal =
            active?.mode === "QC"
              ? (Number(qty) || 0) + (Number(rejectedQty) || 0)
              : Number(qty) || 0;

          const willAutoFill =
            Boolean(active) &&
            active?.mode !== "RETURN" &&
            enteredTotal > readyForActive;
          const exceedsMax = Boolean(active) && enteredTotal > maxForActive;
          const canSubmit =
            Boolean(active) &&
            enteredTotal > 0 &&
            !exceedsMax &&
            !runAction.isPending;

          return (
            <View key={color} style={styles.colorCard}>
              {/* Color Header */}
              <View style={styles.colorHeader}>
                <View style={styles.colorTitleRow}>
                  <View
                    style={[styles.dot, { backgroundColor: colorDot(color) }]}
                  />
                  <Text style={styles.colorTitle} numberOfLines={1}>
                    {color} ({orderedSum} قطع)
                  </Text>
                </View>

                <Text style={styles.groupMetaText}>
                  {isCheck ? `${checkedSum} مفحوصة` : `${deliveredSum} مسلّمة`}
                </Text>
              </View>

              {/* Size Cards */}
              <View style={styles.sizeWrap}>
                {lines.map((l) => {
                  const isActive = l.id === active?.lineId;
                  const checkedCount = l.qcPassedQty + l.qcRejectedQty;
                  const isDone = isCheck
                    ? checkedCount >= l.orderedQty && l.readyForQcQty <= 0
                    : l.deliveredQty >= l.orderedQty &&
                      l.readyToDeliverQty <= 0;
                  const canAct = workableLines.some((line) => line.id === l.id);
                  const initialMode: ActionMode = isCheck
                    ? "QC"
                    : l.deliveredQty < l.orderedQty || l.readyToDeliverQty > 0
                      ? "DELIVER"
                      : "RETURN";

                  return (
                    <CollapsibleCard
                      key={l.id}
                      title={`مقاس ${l.size}`}
                      subtitle={
                        isCheck
                          ? `بانتظار: ${l.readyForQcQty} • فحص: ${checkedCount} • جاهز: ${l.qcPassedQty}`
                          : `مسلّم: ${l.deliveredQty} • مرتجع: ${l.returnedQty} • جاهز: ${l.readyToDeliverQty}`
                      }
                      dotColor={colorDot(color)}
                      completed={isDone}
                      completedLabel={isCheck ? "مكتملة" : "مسلّمة"}
                      defaultExpanded={false}
                      onToggle={(nextExpanded) => {
                        if (nextExpanded) {
                          setQty("");
                          setRejectedQty("");
                          setActive(
                            canAct ? { lineId: l.id, mode: initialMode } : null,
                          );
                        } else if (!nextExpanded && isActive) {
                          setQty("");
                          setRejectedQty("");
                          setActive(null);
                        }
                      }}
                    >
                      {isCheck ? (
                        <>
                          <Text style={styles.sizeLineBlue}>
                            بانتظار: {l.readyForQcQty}
                          </Text>
                          <Text style={styles.sizeLine}>
                            فحص: {checkedCount}
                          </Text>
                          <Text style={styles.sizeLine}>
                            تعديل: {l.qcRejectedQty}
                          </Text>
                          <Text style={styles.sizeLineStrong}>
                            جاهز: {l.qcPassedQty}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text style={styles.sizeLine}>
                            مسلّم: {l.deliveredQty}
                          </Text>
                          <Text
                            style={
                              l.returnedQty > 0
                                ? styles.sizeLineDanger
                                : styles.sizeLineBlue
                            }
                          >
                            مرتجع: {l.returnedQty}
                          </Text>
                          <Text style={styles.sizeLineStrong}>
                            جاهز: {l.readyToDeliverQty}
                          </Text>
                        </>
                      )}
                    </CollapsibleCard>
                  );
                })}
              </View>

              {/* Inline Action Form */}
              {active && activeLine ? (
                <View style={styles.formBox}>
                  <View style={styles.formHeaderRow}>
                    <Text style={styles.formTitle}>
                      {color} - مقاس {activeLine.size}
                    </Text>

                    <View style={styles.availPill}>
                      <Text style={styles.availPillText}>
                        متاح {maxForActive}
                      </Text>
                    </View>
                  </View>

                  {!isCheck ? (
                    <View style={styles.segment}>
                      {(
                        [
                          [
                            "DELIVER",
                            "تسليم",
                            activeLine.deliveredQty < activeLine.orderedQty ||
                              activeLine.readyToDeliverQty > 0,
                          ],
                          ["RETURN", "مرتجع", returnableOf(activeLine) > 0],
                        ] as const
                      ).map(([mode, label, enabled]) => (
                        <Pressable
                          key={mode}
                          disabled={!enabled}
                          style={[
                            styles.segmentItem,
                            active.mode === mode && styles.segmentItemActive,
                            !enabled && { opacity: 0.4 },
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
                        <Text style={styles.label}>الجاهز</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="0"
                          placeholderTextColor={colors.textMuted}
                          value={qty}
                          onChangeText={(v) => setQty(digitsOnly(v))}
                          keyboardType="number-pad"
                          textAlign="center"
                        />
                      </View>

                      <View style={styles.field}>
                        <Text style={styles.label}>تعديل</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="0"
                          placeholderTextColor={colors.textMuted}
                          value={rejectedQty}
                          onChangeText={(v) => setRejectedQty(digitsOnly(v))}
                          keyboardType="number-pad"
                          textAlign="center"
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={styles.field}>
                      <Text style={styles.label}>العدد</Text>
                      <TextInput
                        style={styles.input}
                        placeholder={
                          maxForActive > 0 ? `حتى ${maxForActive}` : "0"
                        }
                        placeholderTextColor={colors.textMuted}
                        value={qty}
                        onChangeText={(v) => setQty(digitsOnly(v))}
                        keyboardType="number-pad"
                        textAlign="center"
                      />
                      {active.mode === "RETURN" ? (
                        <Text style={styles.hint}>
                          القطع المرتجعة تعود للإصلاح ثم للفحص من جديد
                        </Text>
                      ) : null}
                    </View>
                  )}

                  {exceedsMax ? (
                    <Text style={styles.hintError}>
                      {active.mode === "QC"
                        ? `المتاح للفحص حالياً هو ${maxForActive} قطعة فقط`
                        : active.mode === "DELIVER"
                          ? `الجاهز للتسليم حالياً هو ${maxForActive} قطعة فقط`
                          : `الحد الأقصى للمرتجع هو ${maxForActive} قطعة`}
                    </Text>
                  ) : null}

                  {!exceedsMax && willAutoFill ? (
                    <Text style={styles.warningText}>
                      سيتم إكمال المراحل السابقة تلقائياً لـ{" "}
                      {enteredTotal - readyForActive} قطعة
                    </Text>
                  ) : null}

                  <View style={styles.actionsRow}>
                    <Pressable
                      style={[styles.saveBtn, !canSubmit && { opacity: 0.5 }]}
                      disabled={!canSubmit}
                      onPress={() =>
                        runAction.mutate({
                          lineId: active.lineId,
                          mode: active.mode,
                          autoCompletePrevious: willAutoFill,
                        })}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color={colors.onPrimary}
                      />
                      <Text style={styles.saveBtnText}>
                        {runAction.isPending ? "جاري الحفظ..." : "تأكيد"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.cancelBtn}
                      onPress={() => {
                        setQty("");
                        setRejectedQty("");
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
        }
        </>
      )}
    </View>
  );
}
