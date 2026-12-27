import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { StepActionsBar } from "@/components/step-actions-menu";
import { TabSwitcher } from "@/components/tab-switcher";
import {
  FulfillmentLine,
  FulfillmentSummary,
  OrderDetail,
  OrderStep,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { groupStyles } from "@/styles/cutting-groups.styles";
import { styles } from "@/styles/finishing-step.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

type StageType = "IRONING" | "ACCESSORY_FITTING";
type IroningSubTab = "IRONING" | "PACKAGING";
type GroupBy = "COLOR" | "SIZE";

interface LineDraft {
  qty: string;
  price: string;
}

interface LineGroup {
  key: string;
  label: string;
  orderedQty: number;
  doneQty: number;
  lines: FulfillmentLine[];
}

const EMPTY_DRAFT: LineDraft = { qty: "", price: "" };

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

export function FinishingStepPanel({
  order,
  stage,
}: {
  order: OrderDetail;
  stage: StageType;
}) {
  const id = order.id;
  const qc = useQueryClient();

  const [subTab, setSubTab] = useState<IroningSubTab>("IRONING");
  const [groupBy, setGroupBy] = useState<GroupBy>("COLOR");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [expandedLines, setExpandedLines] = useState<Record<string, boolean>>(
    {},
  );
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});

  const activeStage = stage === "IRONING" ? subTab : "ACCESSORY_FITTING";
  const endpoint =
    activeStage === "IRONING"
      ? "ironing"
      : activeStage === "PACKAGING"
        ? "packaging"
        : "accessory-fitting";

  const summaryTitle =
    activeStage === "IRONING"
      ? "ملخص عمليات الكوي"
      : activeStage === "PACKAGING"
        ? "ملخص عمليات الامبلاج"
        : "ملخص تركيب الإكسسوارات";

  const readyLabel =
    activeStage === "IRONING"
      ? "المستلم للكوي"
      : activeStage === "PACKAGING"
        ? "المستلم للامبلاج"
        : "المستلم للتركيب";

  const draftKey = (lineId: string) => `${activeStage}:${lineId}`;
  const getDraft = (lineId: string): LineDraft =>
    drafts[draftKey(lineId)] ?? EMPTY_DRAFT;

  const updateDraft = (lineId: string, patch: Partial<LineDraft>) => {
    const k = draftKey(lineId);
    setDrafts((prev) => ({
      ...prev,
      [k]: { ...(prev[k] ?? EMPTY_DRAFT), ...patch },
    }));
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["fulfillment", id],
    queryFn: () => apiFetch<FulfillmentSummary>(`/orders/${id}/fulfillment`),
  });

  const doneOf = (l: FulfillmentLine) =>
    activeStage === "IRONING"
      ? l.ironedQty
      : activeStage === "PACKAGING"
        ? (l.packagedQty ?? 0)
        : l.fittedQty;

  const availableOf = (l: FulfillmentLine) =>
    activeStage === "IRONING"
      ? (l.availableForIroningQty ??
        Math.max(0, (l.workshopOutputQty ?? 0) - l.ironedQty))
      : activeStage === "PACKAGING"
        ? (l.availableForPackagingQty ??
          Math.max(0, (l.workshopOutputQty ?? 0) - (l.packagedQty ?? 0)))
        : (l.availableForFittingQty ??
          Math.max(0, (l.workshopOutputQty ?? 0) - l.fittedQty));

  const groups = useMemo<LineGroup[]>(() => {
    const rawLines = data?.lines ?? [];
    if (rawLines.length === 0) return [];

    const map = new Map<string, LineGroup>();

    for (const line of rawLines) {
      const key =
        groupBy === "COLOR"
          ? line.color.trim() || "بدون لون"
          : line.size.trim() || "بدون مقاس";
      const label = groupBy === "COLOR" ? key : `مقاس ${key}`;
      const doneQty =
        activeStage === "IRONING"
          ? line.ironedQty
          : activeStage === "PACKAGING"
            ? (line.packagedQty ?? 0)
            : line.fittedQty;

      const existing = map.get(key);
      if (existing) {
        existing.orderedQty += line.orderedQty;
        existing.doneQty += doneQty;
        existing.lines.push(line);
      } else {
        map.set(key, {
          key,
          label,
          orderedQty: line.orderedQty,
          doneQty,
          lines: [line],
        });
      }
    }

    return Array.from(map.values());
  }, [data?.lines, activeStage, groupBy]);

  const record = useMutation({
    mutationFn: (vars: {
      lineId: string;
      quantity: number;
      autoCompletePrevious?: boolean;
    }) =>
      apiFetch(`/orders/${id}/${endpoint}`, {
        method: "POST",
        body: {
          orderLineId: vars.lineId,
          quantity: vars.quantity,
          ...(vars.autoCompletePrevious ? { autoCompletePrevious: true } : {}),
        },
      }),
    onSuccess: (_data, vars) => {
      setDrafts((prev) => ({ ...prev, [draftKey(vars.lineId)]: EMPTY_DRAFT }));
      qc.invalidateQueries({ queryKey: ["fulfillment", id] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", id] });
      qc.invalidateQueries({ queryKey: ["production", id] });
      qc.invalidateQueries({ queryKey: ["order", id] });
      qc.invalidateQueries({ queryKey: ["orders", "today"] });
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

  const orderStep = order.steps.find((s) => s.type === stage);
  const summaryStep = data.steps.find((s) => s.type === stage);
  const currentStep: OrderStep | undefined = orderStep
    ? summaryStep
      ? { ...orderStep, status: summaryStep.status }
      : orderStep
    : (summaryStep as OrderStep | undefined);

  const skipped = currentStep?.status === "SKIPPED";

  const orderedTotal = data.lines.reduce((s, l) => s + l.orderedQty, 0);
  const receivedTotal = data.lines.reduce(
    (s, l) => s + (l.workshopOutputQty ?? 0),
    0,
  );
  const doneTotal = data.lines.reduce((s, l) => s + doneOf(l), 0);

  const ironedTotal = data.lines.reduce((s, l) => s + l.ironedQty, 0);
  const packagedTotal = data.lines.reduce(
    (s, l) => s + (l.packagedQty ?? 0),
    0,
  );

  const workableLines = data.lines.filter(
    (line) => doneOf(line) < line.orderedQty,
  );

  return (
    <View style={panelStyles.panel}>
      {stage === "IRONING" && !skipped && data.lines.length > 0 ? (
        <TabSwitcher
          value={subTab}
          onChange={setSubTab}
          tabs={[
            { key: "IRONING", label: `كوي (${ironedTotal})` },
            { key: "PACKAGING", label: `امبلاج (${packagedTotal})` },
          ]}
        />
      ) : null}

      {/* SUMMARY CARD */}
      <View style={local.summaryCard}>
        <View style={local.summaryHeader}>
          <View style={local.summaryTopRow}>
            <Text style={local.summaryTitle} numberOfLines={1}>
              {summaryTitle}
            </Text>
            {currentStep ? (
              <View style={local.summaryActionsWrap}>
                <StepActionsBar step={currentStep} />
              </View>
            ) : null}
          </View>

          <View style={local.summarySubRow}>
            <Text style={local.summarySub}>
              تم إنجاز {doneTotal} من أصل {orderedTotal} مطلوب
            </Text>
          </View>
        </View>

        <View style={local.statsRow}>
          <View style={local.statBox}>
            <Text style={local.statLabel}>{readyLabel}</Text>
            <Text style={local.statValue}>
              {receivedTotal} / {orderedTotal} قطعة
            </Text>
          </View>

          <View style={local.statBoxDone}>
            <Text style={local.statLabel}>المنجز</Text>
            <Text style={local.statValueDone}>{doneTotal} قطعة</Text>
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
          {receivedTotal === 0 ? (
            <View style={styles.warningBanner}>
              <Ionicons
                name="information-circle-outline"
                size={16}
                color={colors.warning.icon}
              />
              <Text style={styles.warningText}>
                لم يتم استلام أي قطع من الخياطة بعد — يمكنك إدخال العدد هنا
                وسيتم إكمال المراحل السابقة تلقائياً.
              </Text>
            </View>
          ) : null}

          {workableLines.length === 0 ? (
            <Text style={styles.empty}>تم إنجاز جميع القطع في هذه المرحلة</Text>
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
            const groupKey = `${activeStage}:${groupBy}:${group.key}`;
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
                        {group.doneQty} / {group.orderedQty}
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
                    {group.lines.map((line) => {
                      const lineKey = `${activeStage}:${groupBy}:${line.id}`;
                      const isLineOpen = Boolean(expandedLines[lineKey]);
                      const doneQty = doneOf(line);
                      const receivedQty = line.workshopOutputQty ?? 0;
                      const availableQty = availableOf(line);
                      const remainingOrdered = Math.max(
                        0,
                        line.orderedQty - doneQty,
                      );
                      const complete = doneQty >= line.orderedQty;
                      const draft = getDraft(line.id);
                      const qtyNum = Number(draft.qty);
                      const willAutoFill = qtyNum > availableQty;
                      const exceedsOrdered = qtyNum > remainingOrdered;
                      const canSave =
                        qtyNum > 0 && !exceedsOrdered && !record.isPending;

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
                                مقاس {line.size}
                              </Text>
                            ) : (
                              <View style={groupStyles.headerRight}>
                                <View
                                  style={[
                                    groupStyles.dot,
                                    { backgroundColor: colorDot(line.color) },
                                  ]}
                                />
                                <Text
                                  style={groupStyles.sizeTitle}
                                  numberOfLines={1}
                                >
                                  {line.color}
                                </Text>
                              </View>
                            )}

                            <View style={groupStyles.headerLeft}>
                              <Text
                                style={[
                                  groupStyles.sizeMeta,
                                  complete && local.completeMeta,
                                ]}
                              >
                                {complete
                                  ? `مكتملة · ${doneQty}/${line.orderedQty}`
                                  : `متبقي ${remainingOrdered} · ${doneQty}/${line.orderedQty}`}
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
                              style={[groupStyles.sizeBody, local.sizeBodyPad]}
                            >
                              <View style={styles.fieldRow}>
                                <View style={styles.field}>
                                  <Text style={styles.label}>العدد</Text>
                                  <TextInput
                                    style={styles.input}
                                    placeholder={`حتى ${remainingOrdered}`}
                                    placeholderTextColor={colors.textMuted}
                                    value={draft.qty}
                                    onChangeText={(v) =>
                                      updateDraft(line.id, {
                                        qty: digitsOnly(v),
                                      })
                                    }
                                    keyboardType="number-pad"
                                    textAlign="center"
                                  />
                                </View>

                                {stage === "IRONING" ? (
                                  <View style={styles.field}>
                                    <Text style={styles.label}>سعر القطعة</Text>
                                    <View style={styles.currencyInputWrap}>
                                      <TextInput
                                        style={styles.currencyInputInner}
                                        placeholder="0"
                                        placeholderTextColor={colors.textMuted}
                                        value={draft.price}
                                        onChangeText={(v) =>
                                          updateDraft(line.id, {
                                            price: digitsOnly(v),
                                          })
                                        }
                                        keyboardType="number-pad"
                                        textAlign="center"
                                      />
                                      <Text style={styles.currencySuffix}>
                                        ل.س
                                      </Text>
                                    </View>
                                  </View>
                                ) : null}
                              </View>

                              {exceedsOrdered ? (
                                <Text style={styles.hintError}>
                                  العدد المتبقي من الطلب هو {remainingOrdered}{" "}
                                  قطعة فقط
                                </Text>
                              ) : willAutoFill ? (
                                <Text style={local.inlineWarningText}>
                                  سيتم إكمال المراحل السابقة تلقائياً لـ{" "}
                                  {qtyNum - availableQty} قطعة (المستلم من
                                  الخياطة: {receivedQty})
                                </Text>
                              ) : null}

                              <View style={styles.actionsRow}>
                                <Pressable
                                  style={[
                                    styles.saveBtn,
                                    !canSave && { opacity: 0.5 },
                                  ]}
                                  disabled={!canSave}
                                  onPress={() =>
                                    record.mutate({
                                      lineId: line.id,
                                      quantity: qtyNum,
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
                                    {record.isPending
                                      ? "جاري الحفظ..."
                                      : "تأكيد"}
                                  </Text>
                                </Pressable>

                                <Pressable
                                  style={styles.cancelBtn}
                                  onPress={() => {
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [draftKey(line.id)]: EMPTY_DRAFT,
                                    }));
                                    setExpandedLines((prev) => ({
                                      ...prev,
                                      [lineKey]: false,
                                    }));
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

const local = StyleSheet.create({
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  summaryHeader: {
    width: "100%",
    gap: 4,
  },
  summaryTopRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  summaryTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  summaryActionsWrap: {
    flexShrink: 0,
  },
  summarySubRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  summarySub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
  statsRow: {
    width: "100%",
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  statBox: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.45)",
  },
  statBoxDone: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "#E9F1F7",
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    textAlign: "center",
  },
  statValueDone: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.ok,
    textAlign: "center",
  },
  sizeBodyPad: {
    paddingTop: 10,
    gap: 10,
  },
  inlineWarningText: {
    width: "100%",
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.warning.title,
    writingDirection: "rtl",
  },
  completeMeta: {
    color: colors.ok,
  },
});
