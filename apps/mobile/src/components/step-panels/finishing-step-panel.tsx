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

const STAGE_CONFIG: Record<
  StageType,
  { endpoint: string; readyLabel: string }
> = {
  IRONING: {
    endpoint: "ironing",
    readyLabel: "المستلم للكوي:",
  },
  ACCESSORY_FITTING: {
    endpoint: "accessory-fitting",
    readyLabel: "المستلم للتركيب:",
  },
};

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
  const cfg = STAGE_CONFIG[stage];
  const qc = useQueryClient();

  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});

  const getDraft = (lineId: string): LineDraft => drafts[lineId] ?? EMPTY_DRAFT;

  const updateDraft = (lineId: string, patch: Partial<LineDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [lineId]: { ...(prev[lineId] ?? EMPTY_DRAFT), ...patch },
    }));
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["fulfillment", id],
    queryFn: () => apiFetch<FulfillmentSummary>(`/orders/${id}/fulfillment`),
  });

  const record = useMutation({
    mutationFn: (vars: { lineId: string; quantity: number }) =>
      apiFetch(`/orders/${id}/${cfg.endpoint}`, {
        method: "POST",
        body: {
          orderLineId: vars.lineId,
          quantity: vars.quantity,
        },
      }),
    onSuccess: (_data, vars) => {
      setDrafts((prev) => ({ ...prev, [vars.lineId]: EMPTY_DRAFT }));
      qc.invalidateQueries({ queryKey: ["fulfillment", id] });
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
    stage === "IRONING" ? l.ironedQty : l.fittedQty;

  const availableOf = (l: FulfillmentLine) =>
    stage === "IRONING"
      ? (l.availableForIroningQty ??
        Math.max(0, (l.workshopOutputQty ?? 0) - l.ironedQty))
      : (l.availableForFittingQty ??
        Math.max(0, (l.workshopOutputQty ?? 0) - l.fittedQty));

  const orderedTotal = data.lines.reduce((s, l) => s + l.orderedQty, 0);
  const receivedTotal = data.lines.reduce(
    (s, l) => s + (l.workshopOutputQty ?? 0),
    0,
  );
  const doneTotal = data.lines.reduce((s, l) => s + doneOf(l), 0);

  // Only show lines that currently have pieces available to work on
  const workableLines = data.lines.filter((line) => availableOf(line) > 0);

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
          {/* SUMMARY CARD */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryTotalWrap}>
              <Text style={styles.summaryText}>{cfg.readyLabel}</Text>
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
                لم يتم استلام أي قطع من الخياطة بعد — استلم القطع من مرحلة
                الخياطة أولاً.
              </Text>
            </View>
          ) : workableLines.length === 0 ? (
            <Text style={styles.empty}>
              {doneTotal >= orderedTotal && orderedTotal > 0
                ? "تم إنجاز جميع القطع في هذه المرحلة"
                : "تم إنجاز جميع القطع المستلمة حتى الآن — بانتظار استلام دفعات إضافية من الخياطة"}
            </Text>
          ) : (
            workableLines.map((line) => {
              const doneQty = doneOf(line);
              const receivedQty = line.workshopOutputQty ?? 0;
              const availableQty = availableOf(line);
              const complete = doneQty >= line.orderedQty;
              const draft = getDraft(line.id);
              const qtyNum = Number(draft.qty);
              const exceedsAvailable = qtyNum > availableQty;
              const canSave =
                qtyNum > 0 && !exceedsAvailable && !record.isPending;

              return (
                <View key={line.id} style={styles.card}>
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
                          متاح {availableQty}
                        </Text>
                      </View>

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
                          {doneQty} / {receivedQty}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.fieldRow}>
                    <View style={styles.field}>
                      <Text style={styles.label}>العدد</Text>
                      <TextInput
                        style={styles.input}
                        placeholder={`حتى ${availableQty}`}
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

                  {exceedsAvailable ? (
                    <Text style={styles.hintError}>
                      المتاح حالياً من الخياطة هو {availableQty} قطعة فقط
                    </Text>
                  ) : null}

                  <View style={styles.actionsRow}>
                    <Pressable
                      style={[styles.saveBtn, !canSave && { opacity: 0.5 }]}
                      disabled={!canSave}
                      onPress={() =>
                        record.mutate({ lineId: line.id, quantity: qtyNum })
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
                          [line.id]: EMPTY_DRAFT,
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
