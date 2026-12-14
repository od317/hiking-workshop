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
import { styles } from "@/styles/finishing-step.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

type StageType = "IRONING" | "ACCESSORY_FITTING";
type IroningSubTab = "IRONING" | "PACKAGING";

interface LineDraft {
  qty: string;
  price: string;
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
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});

  const activeStage = stage === "IRONING" ? subTab : "ACCESSORY_FITTING";
  const endpoint =
    activeStage === "IRONING"
      ? "ironing"
      : activeStage === "PACKAGING"
        ? "packaging"
        : "accessory-fitting";
  const readyLabel =
    activeStage === "IRONING"
      ? "المستلم للكوي:"
      : activeStage === "PACKAGING"
        ? "المستلم للامبلاج:"
        : "المستلم للتركيب:";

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
        <StepHeader orderId={id} stepType={stage} hidePhotos />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType={stage} hidePhotos />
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
      <StepHeader orderId={id} stepType={stage} hidePhotos />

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
          {/* 2-TAB SWITCHER FOR كوي | امبلاج */}
          {stage === "IRONING" ? (
            <View style={{ flexDirection: "row-reverse", gap: 8 }}>
              {(
                [
                  { key: "IRONING", label: `كوي (${ironedTotal})` },
                  { key: "PACKAGING", label: `امبلاج (${packagedTotal})` },
                ] as const
              ).map((tab) => {
                const active = subTab === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    style={[
                      styles.cancelBtn,
                      {
                        flex: 1,
                        minHeight: 36,
                        paddingVertical: 7,
                        backgroundColor: active
                          ? colors.primary
                          : colors.surface,
                        borderColor: active ? colors.primary : colors.rowStroke,
                      },
                    ]}
                    onPress={() => setSubTab(tab.key)}
                  >
                    <Text
                      style={[
                        styles.cancelText,
                        active && { color: colors.onPrimary },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* SUMMARY CARD */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryTotalWrap}>
              <Text style={styles.summaryText}>{readyLabel}</Text>
              <Text style={styles.summaryValue}>
                {receivedTotal} / {orderedTotal} قطعة
              </Text>
            </View>

            <View style={styles.summaryDoneWrap}>
              <Text style={styles.summaryText}>المنجز:</Text>
              <Text style={styles.summaryDoneValue}>{doneTotal} قطعة</Text>
            </View>
          </View>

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
          ) : (
            workableLines.map((line) => {
              const doneQty = doneOf(line);
              const receivedQty = line.workshopOutputQty ?? 0;
              const availableQty = availableOf(line);
              const remainingOrdered = Math.max(0, line.orderedQty - doneQty);
              const complete = doneQty >= line.orderedQty;
              const draft = getDraft(line.id);
              const qtyNum = Number(draft.qty);
              const willAutoFill = qtyNum > availableQty;
              const exceedsOrdered = qtyNum > remainingOrdered;
              const canSave =
                qtyNum > 0 && !exceedsOrdered && !record.isPending;

              return (
                <View key={`${activeStage}-${line.id}`} style={styles.card}>
                  <View style={styles.lineMetaRow}>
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

                    <View style={styles.pillsRow}>
                      <View style={styles.availPill}>
                        <Text style={styles.availPillText}>
                          متبقي {remainingOrdered}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.progressPill,
                          complete && styles.progressPillDone,
                        ]}
                      >
                        <Text style={styles.progressText}>
                          {doneQty} / {line.orderedQty}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.fieldRow}>
                    <View style={styles.field}>
                      <Text style={styles.label}>العدد</Text>
                      <TextInput
                        style={styles.input}
                        placeholder={`حتى ${remainingOrdered}`}
                        placeholderTextColor={colors.textMuted}
                        value={draft.qty}
                        onChangeText={(v) =>
                          updateDraft(line.id, { qty: digitsOnly(v) })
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
                              updateDraft(line.id, { price: digitsOnly(v) })
                            }
                            keyboardType="number-pad"
                            textAlign="center"
                          />
                          <Text style={styles.currencySuffix}>ل.س</Text>
                        </View>
                      </View>
                    ) : null}
                  </View>

                  {exceedsOrdered ? (
                    <Text style={styles.hintError}>
                      العدد المتبقي من الطلب هو {remainingOrdered} قطعة فقط
                    </Text>
                  ) : willAutoFill ? (
                    <Text style={styles.warningText}>
                      سيتم إكمال المراحل السابقة تلقائياً لـ{" "}
                      {qtyNum - availableQty} قطعة (المستلم من الخياطة:{" "}
                      {receivedQty})
                    </Text>
                  ) : null}

                  <View style={styles.actionsRow}>
                    <Pressable
                      style={[styles.saveBtn, !canSave && { opacity: 0.5 }]}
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
                        {record.isPending ? "جاري الحفظ..." : "تأكيد"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.cancelBtn}
                      onPress={() =>
                        setDrafts((prev) => ({
                          ...prev,
                          [draftKey(line.id)]: EMPTY_DRAFT,
                        }))
                      }
                    >
                      <Text style={styles.cancelText}>إلغاء</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </>
      )}
    </View>
  );
}
