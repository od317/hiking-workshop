import { useMemo, useState } from "react";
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

import { StepActionsBar } from "@/components/step-actions-menu";
import { TabSwitcher } from "@/components/tab-switcher";
import { FulfillmentLine, FulfillmentSummary, OrderDetail } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { groupStyles } from "@/styles/cutting-groups.styles";
import { styles } from "@/styles/fulfillment-step.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

type Stage = "FINAL_CHECK" | "DELIVERY";
type ActionMode = "QC" | "DELIVER" | "RETURN";
type GroupBy = "COLOR" | "SIZE";

interface LineGroup {
  key: string;
  label: string;
  orderedSum: number;
  doneSum: number;
  lines: FulfillmentLine[];
}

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
  const currentStep = order.steps.find((s) => s.type === stage);

  const [groupBy, setGroupBy] = useState<GroupBy>("COLOR");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [expandedLines, setExpandedLines] = useState<Record<string, boolean>>(
    {},
  );
  const [modeMap, setModeMap] = useState<Record<string, ActionMode>>({});
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});
  const [rejectedMap, setRejectedMap] = useState<Record<string, string>>({});

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["fulfillment", id],
    queryFn: () => apiFetch<FulfillmentSummary>(`/orders/${id}/fulfillment`),
  });

  const groups = useMemo<LineGroup[]>(() => {
    const rawLines = data?.lines ?? [];
    if (rawLines.length === 0) return [];

    const map = new Map<string, LineGroup>();

    for (const l of rawLines) {
      const key =
        groupBy === "COLOR"
          ? l.color.trim() || "بدون لون"
          : l.size.trim() || "بدون مقاس";
      const label = groupBy === "COLOR" ? key : `مقاس ${key}`;
      const doneSum = isCheck
        ? l.qcPassedQty + l.qcRejectedQty
        : l.deliveredQty;
      const existing = map.get(key);

      if (existing) {
        existing.orderedSum += l.orderedQty;
        existing.doneSum += doneSum;
        existing.lines.push(l);
      } else {
        map.set(key, {
          key,
          label,
          orderedSum: l.orderedQty,
          doneSum,
          lines: [l],
        });
      }
    }

    return Array.from(map.values());
  }, [data?.lines, isCheck, groupBy]);

  const clearLineDraft = (lineId: string) => {
    setQtyMap((prev) => ({ ...prev, [lineId]: "" }));
    setRejectedMap((prev) => ({ ...prev, [lineId]: "" }));
  };

  const invalidate = (lineId: string) => {
    clearLineDraft(lineId);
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
      quantity: number;
      rejectedQty?: number;
      autoCompletePrevious?: boolean;
    }) => {
      if (vars.mode === "QC") {
        return apiFetch(`/orders/${id}/quality-checks`, {
          method: "POST",
          body: {
            orderLineId: vars.lineId,
            passedQty: vars.quantity,
            rejectedQty: vars.rejectedQty ?? 0,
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
            items: [{ orderLineId: vars.lineId, quantity: vars.quantity }],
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
            {
              orderLineId: vars.lineId,
              quantity: vars.quantity,
              disposition: "REPAIR",
            },
          ],
        },
      });
    },
    onSuccess: (_data, vars) => invalidate(vars.lineId),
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

  const skipped =
    data.steps?.find((s) => s.type === stage)?.status === "SKIPPED";

  const orderedTotal = data.lines.reduce((s, l) => s + l.orderedQty, 0);
  const totalReadyForQc = data.lines.reduce((s, l) => s + l.readyForQcQty, 0);
  const totalChecked = data.lines.reduce(
    (s, l) => s + l.qcPassedQty + l.qcRejectedQty,
    0,
  );
  const totalPassed = data.lines.reduce((s, l) => s + l.qcPassedQty, 0);
  const totalReadyToDeliver = data.lines.reduce(
    (s, l) => s + l.readyToDeliverQty,
    0,
  );
  const totalDelivered = data.lines.reduce((s, l) => s + l.deliveredQty, 0);

  let blockerMessage: string | null = null;
  if (!skipped && isCheck && totalReadyForQc === 0 && totalChecked === 0) {
    blockerMessage =
      "لا توجد قطع جاهزة للفحص من المراحل السابقة بعد — يمكنك إدخال العدد هنا وسيتم إكمال المراحل السابقة تلقائياً.";
  } else if (!skipped && !isCheck && totalPassed === 0) {
    blockerMessage =
      "لا توجد قطع ناجحة من الفحص النهائي بعد — يمكنك التسليم هنا وسيتم إكمال المراحل السابقة تلقائياً.";
  }

  const workableLines = data.lines.filter((l) =>
    isCheck
      ? l.qcPassedQty + l.qcRejectedQty < l.orderedQty || l.readyForQcQty > 0
      : l.deliveredQty < l.orderedQty ||
        l.readyToDeliverQty > 0 ||
        returnableOf(l) > 0,
  );

  return (
    <View style={panelStyles.panel}>
      {/* SUMMARY CARD */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryHeader}>
          <View style={styles.summaryTopRow}>
            <Text style={styles.summaryTitle} numberOfLines={1}>
              {isCheck ? "ملخص عمليات الفحص النهائي" : "ملخص عمليات التسليم"}
            </Text>
            {currentStep ? (
              <View style={styles.summaryActionsWrap}>
                <StepActionsBar step={currentStep} />
              </View>
            ) : null}
          </View>

          <View style={styles.summarySubRow}>
            <Text style={styles.summarySub}>
              {isCheck
                ? `تم فحص ${totalChecked} من أصل ${orderedTotal} مطلوب`
                : `تم تسليم ${totalDelivered} من أصل ${orderedTotal} مطلوب`}
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBoxTotal}>
            <Text style={styles.statLabel}>
              {isCheck ? "بانتظار الفحص" : "جاهز للتسليم"}
            </Text>
            <Text style={styles.statValue}>
              {isCheck ? totalReadyForQc : totalReadyToDeliver} قطعة
            </Text>
          </View>

          <View style={styles.statBoxDone}>
            <Text style={styles.statLabel}>
              {isCheck ? "ناجح (جاهز)" : "تم تسليمها"}
            </Text>
            <Text style={styles.statValueDone}>
              {isCheck ? totalPassed : totalDelivered} قطعة
            </Text>
          </View>
        </View>
      </View>

      {skipped ? (
        <Text style={styles.empty}>
          هذه المرحلة غير مطلوبة لهذا الطلب. يمكنك إلغاء التخطي من القائمة.
        </Text>
      ) : data.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        <>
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

          {workableLines.length === 0 && !blockerMessage ? (
            <Text style={styles.empty}>
              {isCheck
                ? "لا توجد قطع بانتظار الفحص حالياً"
                : "لا توجد قطع متاحة للتسليم حالياً"}
            </Text>
          ) : null}

          {/* GROUPING SWITCHER */}
          {groups.length > 0 ? (
            <TabSwitcher
              value={groupBy}
              onChange={setGroupBy}
              tabs={[
                { key: "COLOR", label: "حسب اللون" },
                { key: "SIZE", label: "حسب المقاس" },
              ]}
            />
          ) : null}

          {/* GROUPS (BY COLOR OR SIZE) */}
          {groups.map((group) => {
            const groupKey = `${stage}:${groupBy}:${group.key}`;
            const isGroupOpen = Boolean(expandedGroups[groupKey]);

            return (
              <View key={groupKey} style={groupStyles.colorCard}>
                <Pressable
                  style={groupStyles.colorHeader}
                  onPress={() =>
                    setExpandedGroups((prev) => ({
                      ...prev,
                      [groupKey]: !prev[groupKey],
                    }))
                  }
                >
                  <View style={groupStyles.headerRight}>
                    {groupBy === "COLOR" ? (
                      <View
                        style={[
                          groupStyles.dot,
                          { backgroundColor: colorDot(group.key) },
                        ]}
                      />
                    ) : (
                      <Ionicons
                        name="resize-outline"
                        size={16}
                        color={colors.primary}
                      />
                    )}
                    <View style={groupStyles.titleCol}>
                      <Text style={groupStyles.colorTitle} numberOfLines={1}>
                        {group.label}
                      </Text>
                      <Text style={groupStyles.lastCutText} numberOfLines={1}>
                        {group.lines.length}{" "}
                        {groupBy === "COLOR" ? "مقاس" : "لون"}
                      </Text>
                    </View>
                  </View>

                  <View style={groupStyles.headerLeft}>
                    <View style={groupStyles.countChip}>
                      <Text style={groupStyles.countChipText}>
                        {group.doneSum} / {group.orderedSum}
                      </Text>
                    </View>
                    <Ionicons
                      name={isGroupOpen ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={colors.textSecondary}
                    />
                  </View>
                </Pressable>

                {isGroupOpen ? (
                  <View style={groupStyles.sizesStack}>
                    {group.lines.map((l) => {
                      const lineKey = `${stage}:${groupBy}:${l.id}`;
                      const isLineOpen = Boolean(expandedLines[lineKey]);

                      const checkedCount = l.qcPassedQty + l.qcRejectedQty;
                      const deliverEnabled =
                        l.deliveredQty < l.orderedQty ||
                        l.readyToDeliverQty > 0;
                      const returnEnabled = returnableOf(l) > 0;
                      const canAct = isCheck
                        ? checkedCount < l.orderedQty || l.readyForQcQty > 0
                        : deliverEnabled || returnEnabled;

                      const isDone = isCheck
                        ? checkedCount >= l.orderedQty && l.readyForQcQty <= 0
                        : l.deliveredQty >= l.orderedQty &&
                          l.readyToDeliverQty <= 0;

                      const defaultMode: ActionMode = isCheck
                        ? "QC"
                        : deliverEnabled
                          ? "DELIVER"
                          : "RETURN";
                      const rawMode = modeMap[l.id] ?? defaultMode;
                      const mode: ActionMode =
                        !isCheck &&
                        rawMode === "DELIVER" &&
                        !deliverEnabled &&
                        returnEnabled
                          ? "RETURN"
                          : !isCheck &&
                              rawMode === "RETURN" &&
                              !returnEnabled &&
                              deliverEnabled
                            ? "DELIVER"
                            : rawMode;

                      const qtyValue = qtyMap[l.id] ?? "";
                      const rejectedValue = rejectedMap[l.id] ?? "";
                      const qtyNum = Number(qtyValue) || 0;
                      const rejectedNum = Number(rejectedValue) || 0;

                      const readyForActive =
                        mode === "QC"
                          ? l.readyForQcQty
                          : mode === "DELIVER"
                            ? l.readyToDeliverQty
                            : returnableOf(l);

                      const maxForActive =
                        mode === "QC"
                          ? Math.max(
                              l.readyForQcQty,
                              l.orderedQty - checkedCount,
                            )
                          : mode === "DELIVER"
                            ? Math.max(
                                l.readyToDeliverQty,
                                l.orderedQty - l.deliveredQty,
                              )
                            : returnableOf(l);

                      const enteredTotal =
                        mode === "QC" ? qtyNum + rejectedNum : qtyNum;
                      const willAutoFill =
                        mode !== "RETURN" && enteredTotal > readyForActive;
                      const exceedsMax = enteredTotal > maxForActive;
                      const canSubmit =
                        canAct &&
                        enteredTotal > 0 &&
                        !exceedsMax &&
                        !runAction.isPending;

                      return (
                        <View key={lineKey} style={groupStyles.sizeCard}>
                          <Pressable
                            style={groupStyles.sizeHeader}
                            onPress={() =>
                              setExpandedLines((prev) => ({
                                ...prev,
                                [lineKey]: !prev[lineKey],
                              }))
                            }
                          >
                            {groupBy === "COLOR" ? (
                              <Text
                                style={groupStyles.sizeTitle}
                                numberOfLines={1}
                              >
                                مقاس {l.size}
                              </Text>
                            ) : (
                              <View style={groupStyles.headerRight}>
                                <View
                                  style={[
                                    groupStyles.dot,
                                    { backgroundColor: colorDot(l.color) },
                                  ]}
                                />
                                <Text
                                  style={groupStyles.sizeTitle}
                                  numberOfLines={1}
                                >
                                  {l.color}
                                </Text>
                              </View>
                            )}

                            <View style={groupStyles.headerLeft}>
                              <Text
                                style={[
                                  groupStyles.sizeMeta,
                                  isDone && styles.completeMeta,
                                ]}
                              >
                                {isCheck
                                  ? isDone
                                    ? `مكتملة · ${checkedCount}/${l.orderedQty}`
                                    : `بانتظار ${l.readyForQcQty} · فحص ${checkedCount}`
                                  : isDone
                                    ? `مسلّمة · ${l.deliveredQty}/${l.orderedQty}`
                                    : `جاهز ${l.readyToDeliverQty} · مسلّم ${l.deliveredQty}`}
                              </Text>
                              <Ionicons
                                name={
                                  isLineOpen ? "chevron-up" : "chevron-down"
                                }
                                size={15}
                                color={colors.textSecondary}
                              />
                            </View>
                          </Pressable>

                          {isLineOpen ? (
                            <View
                              style={[groupStyles.sizeBody, styles.sizeBodyPad]}
                            >
                              {/* Per-size stats bar */}
                              <View style={styles.lineStatsBar}>
                                {isCheck ? (
                                  <>
                                    <View style={styles.lineStatCell}>
                                      <Text
                                        style={styles.lineStatLabel}
                                        numberOfLines={1}
                                      >
                                        بانتظار
                                      </Text>
                                      <Text style={styles.lineStatValueBlue}>
                                        {l.readyForQcQty}
                                      </Text>
                                    </View>
                                    <View style={styles.lineStatDivider} />
                                    <View style={styles.lineStatCell}>
                                      <Text
                                        style={styles.lineStatLabel}
                                        numberOfLines={1}
                                      >
                                        فحص
                                      </Text>
                                      <Text style={styles.lineStatValue}>
                                        {checkedCount}
                                      </Text>
                                    </View>
                                    <View style={styles.lineStatDivider} />
                                    <View style={styles.lineStatCell}>
                                      <Text
                                        style={styles.lineStatLabel}
                                        numberOfLines={1}
                                      >
                                        تعديل
                                      </Text>
                                      <Text
                                        style={
                                          l.qcRejectedQty > 0
                                            ? styles.lineStatValueDanger
                                            : styles.lineStatValue
                                        }
                                      >
                                        {l.qcRejectedQty}
                                      </Text>
                                    </View>
                                    <View style={styles.lineStatDivider} />
                                    <View style={styles.lineStatCell}>
                                      <Text
                                        style={styles.lineStatLabel}
                                        numberOfLines={1}
                                      >
                                        جاهز
                                      </Text>
                                      <Text style={styles.lineStatValueDone}>
                                        {l.qcPassedQty}
                                      </Text>
                                    </View>
                                  </>
                                ) : (
                                  <>
                                    <View style={styles.lineStatCell}>
                                      <Text
                                        style={styles.lineStatLabel}
                                        numberOfLines={1}
                                      >
                                        مسلّم
                                      </Text>
                                      <Text style={styles.lineStatValue}>
                                        {l.deliveredQty}
                                      </Text>
                                    </View>
                                    <View style={styles.lineStatDivider} />
                                    <View style={styles.lineStatCell}>
                                      <Text
                                        style={styles.lineStatLabel}
                                        numberOfLines={1}
                                      >
                                        مرتجع
                                      </Text>
                                      <Text
                                        style={
                                          l.returnedQty > 0
                                            ? styles.lineStatValueDanger
                                            : styles.lineStatValueBlue
                                        }
                                      >
                                        {l.returnedQty}
                                      </Text>
                                    </View>
                                    <View style={styles.lineStatDivider} />
                                    <View style={styles.lineStatCell}>
                                      <Text
                                        style={styles.lineStatLabel}
                                        numberOfLines={1}
                                      >
                                        جاهز
                                      </Text>
                                      <Text style={styles.lineStatValueDone}>
                                        {l.readyToDeliverQty}
                                      </Text>
                                    </View>
                                  </>
                                )}
                              </View>

                              {/* Inline Action Form */}
                              {canAct ? (
                                <>
                                  <View style={styles.formHeaderRow}>
                                    <Text style={styles.formTitle}>
                                      {isCheck
                                        ? "تسجيل نتيجة الفحص"
                                        : mode === "DELIVER"
                                          ? "تسجيل تسليم"
                                          : "تسجيل مرتجع"}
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
                                          ["DELIVER", "تسليم", deliverEnabled],
                                          ["RETURN", "مرتجع", returnEnabled],
                                        ] as const
                                      ).map(([optMode, label, enabled]) => (
                                        <Pressable
                                          key={optMode}
                                          disabled={!enabled}
                                          style={[
                                            styles.segmentItem,
                                            mode === optMode &&
                                              styles.segmentItemActive,
                                            !enabled && { opacity: 0.4 },
                                          ]}
                                          onPress={() => {
                                            clearLineDraft(l.id);
                                            setModeMap((prev) => ({
                                              ...prev,
                                              [l.id]: optMode,
                                            }));
                                          }}
                                        >
                                          <Text
                                            style={[
                                              styles.segmentText,
                                              mode === optMode &&
                                                styles.segmentTextActive,
                                            ]}
                                          >
                                            {label}
                                          </Text>
                                        </Pressable>
                                      ))}
                                    </View>
                                  ) : null}

                                  {mode === "QC" ? (
                                    <View style={styles.fieldRow}>
                                      <View style={styles.field}>
                                        <Text style={styles.label}>الجاهز</Text>
                                        <TextInput
                                          style={styles.input}
                                          placeholder="0"
                                          placeholderTextColor={
                                            colors.textMuted
                                          }
                                          value={qtyValue}
                                          onChangeText={(v) =>
                                            setQtyMap((prev) => ({
                                              ...prev,
                                              [l.id]: digitsOnly(v),
                                            }))
                                          }
                                          keyboardType="number-pad"
                                        />
                                      </View>

                                      <View style={styles.field}>
                                        <Text style={styles.label}>تعديل</Text>
                                        <TextInput
                                          style={styles.input}
                                          placeholder="0"
                                          placeholderTextColor={
                                            colors.textMuted
                                          }
                                          value={rejectedValue}
                                          onChangeText={(v) =>
                                            setRejectedMap((prev) => ({
                                              ...prev,
                                              [l.id]: digitsOnly(v),
                                            }))
                                          }
                                          keyboardType="number-pad"
                                        />
                                      </View>
                                    </View>
                                  ) : (
                                    <View style={styles.field}>
                                      <Text style={styles.label}>العدد</Text>
                                      <TextInput
                                        style={styles.input}
                                        placeholder={
                                          maxForActive > 0
                                            ? `حتى ${maxForActive}`
                                            : "0"
                                        }
                                        placeholderTextColor={colors.textMuted}
                                        value={qtyValue}
                                        onChangeText={(v) =>
                                          setQtyMap((prev) => ({
                                            ...prev,
                                            [l.id]: digitsOnly(v),
                                          }))
                                        }
                                        keyboardType="number-pad"
                                      />
                                      {mode === "RETURN" ? (
                                        <Text style={styles.hint}>
                                          القطع المرتجعة تعود للإصلاح ثم للفحص
                                          من جديد
                                        </Text>
                                      ) : null}
                                    </View>
                                  )}

                                  {exceedsMax ? (
                                    <Text style={styles.hintError}>
                                      {mode === "QC"
                                        ? `المتاح للفحص حالياً هو ${maxForActive} قطعة فقط`
                                        : mode === "DELIVER"
                                          ? `الجاهز للتسليم حالياً هو ${maxForActive} قطعة فقط`
                                          : `الحد الأقصى للمرتجع هو ${maxForActive} قطعة`}
                                    </Text>
                                  ) : willAutoFill ? (
                                    <Text style={styles.inlineWarningText}>
                                      سيتم إكمال المراحل السابقة تلقائياً لـ{" "}
                                      {enteredTotal - readyForActive} قطعة
                                    </Text>
                                  ) : null}

                                  <View style={styles.actionsRow}>
                                    <Pressable
                                      style={[
                                        styles.saveBtn,
                                        !canSubmit && { opacity: 0.5 },
                                      ]}
                                      disabled={!canSubmit}
                                      onPress={() =>
                                        runAction.mutate({
                                          lineId: l.id,
                                          mode,
                                          quantity: qtyNum,
                                          rejectedQty: rejectedNum,
                                          autoCompletePrevious: willAutoFill,
                                        })
                                      }
                                    >
                                      <Ionicons
                                        name="checkmark-circle-outline"
                                        size={18}
                                        color={colors.onPrimary}
                                      />
                                      <Text style={styles.saveBtnText}>
                                        {runAction.isPending
                                          ? "جاري الحفظ..."
                                          : "تأكيد"}
                                      </Text>
                                    </Pressable>

                                    <Pressable
                                      style={styles.cancelBtn}
                                      onPress={() => {
                                        clearLineDraft(l.id);
                                        setExpandedLines((prev) => ({
                                          ...prev,
                                          [lineKey]: false,
                                        }));
                                      }}
                                    >
                                      <Text style={styles.cancelText}>
                                        إلغاء
                                      </Text>
                                    </Pressable>
                                  </View>
                                </>
                              ) : null}
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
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
