import { Alert, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PhotoGallery } from "@/components/photo-gallery";
import {
  FulfillmentSummary,
  OrderDetail,
  OrderStepStatus,
  OrderStepType,
  ProductionBoard,
  WorkshopBatch,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { STEP_LABELS } from "@/lib/step-labels";
import { styles } from "@/styles/step-header.styles";
import { colors } from "@/styles/theme";
import { StepNote } from "./step-note";

interface StepHeaderProps {
  orderId: string;
  stepType: OrderStepType;
  /** Hide the step's photo gallery (e.g. the accessories list has its own photos) */
  hidePhotos?: boolean;
}

const STEP_STAGE_INDEX: Record<OrderStepType, number> = {
  PATTERN: 1,
  SAMPLE: 2,
  ACCESSORIES: 3,
  CLOTH: 4,
  CUTTING: 5,
  WORKSHOP: 6,
  IRONING: 7,
  ACCESSORY_FITTING: 8,
  FINAL_CHECK: 9,
  DELIVERY: 10,
};

export function StepHeader({ orderId, stepType, hidePhotos }: StepHeaderProps) {
  const qc = useQueryClient();
  const stageIdx = STEP_STAGE_INDEX[stepType];

  const { data: order } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
  });

  const { data: board } = useQuery({
    queryKey: ["production", orderId],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${orderId}/production`),
    enabled: Boolean(orderId) && stageIdx >= 5,
  });

  const { data: batches } = useQuery({
    queryKey: ["order-batches", orderId],
    queryFn: () =>
      apiFetch<WorkshopBatch[]>(`/orders/${orderId}/workshop-batches`),
    enabled: Boolean(orderId) && stageIdx >= 7,
  });

  const { data: fulfillment } = useQuery({
    queryKey: ["fulfillment", orderId],
    queryFn: () =>
      apiFetch<FulfillmentSummary>(`/orders/${orderId}/fulfillment`),
    enabled: Boolean(orderId) && stageIdx >= 7,
  });

  const updateStep = useMutation({
    mutationFn: (status: OrderStepStatus) =>
      apiFetch(`/orders/${orderId}/steps/${stepType}`, {
        method: "PATCH",
        body: { status },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (err) => {
      Alert.alert(
        "لا يمكن تحديث الحالة",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const currentStep = order?.steps.find((s) => s.type === stepType);
  const isDone = currentStep?.status === "DONE";
  const isSkipped = currentStep?.status === "SKIPPED";
  // كوي / تركيب إكسسوارات: قد يُطبَّق أحدهما أو كلاهما، فيمكن تجاوز غير المطلوب
  const canSkip = stepType === "IRONING" || stepType === "ACCESSORY_FITTING";

  // Carry-over warnings from previous stages
  const pendingFromPrevious: string[] = [];

  if (stageIdx > 5 && board) {
    for (const line of board.lines) {
      if (line.remainingToCut > 0) {
        pendingFromPrevious.push(
          `القص: متبقي ${line.remainingToCut} قطعة من ${line.color} (${line.size}) لم تُقص بعد`,
        );
      }
    }
    for (const hold of board.openHolds) {
      pendingFromPrevious.push(
        `معلق (${STEP_LABELS[hold.stage]}): ${hold.quantity} × ${hold.orderLine.color} (${hold.orderLine.size}) — ${hold.reason}`,
      );
    }
  }

  if (stageIdx > 6 && batches) {
    for (const b of batches) {
      if (b.remainingQty > 0) {
        pendingFromPrevious.push(
          `المشغل (${b.workshop.name}): متبقي ${b.remainingQty} قطعة من ${b.orderLine.color} (${b.orderLine.size}) لم تُستلم بعد`,
        );
      }
    }
  }

  if (stageIdx >= 9 && fulfillment) {
    const applies = (t: OrderStepType) =>
      fulfillment.steps.find((s) => s.type === t)?.status !== "SKIPPED";
    for (const l of fulfillment.lines) {
      if (applies("IRONING") && l.ironedQty < l.orderedQty) {
        pendingFromPrevious.push(
          `الكوي: ${l.orderedQty - l.ironedQty} قطعة من ${l.color} (${l.size}) لم تُكوَ بعد`,
        );
      }
      if (applies("ACCESSORY_FITTING") && l.fittedQty < l.orderedQty) {
        pendingFromPrevious.push(
          `تركيب الإكسسوارات: ${l.orderedQty - l.fittedQty} قطعة من ${l.color} (${l.size}) لم يُركَّب عليها بعد`,
        );
      }
      if (stageIdx === 10 && l.readyForQcQty > 0) {
        pendingFromPrevious.push(
          `الفحص النهائي: ${l.readyForQcQty} قطعة من ${l.color} (${l.size}) بانتظار الفحص`,
        );
      }
    }
  }

  const busy = updateStep.isPending;

  return (
    <View style={styles.wrap}>
      {currentStep ? (
        <>
          <View style={styles.actionsRow}>
            {/* Main action (first child = right side) */}
            {isSkipped ? null : (
              <Pressable
                style={[
                  styles.actionBtn,
                  isDone ? styles.actionBtnNeutral : styles.actionBtnComplete,
                  busy && styles.actionBtnDisabled,
                ]}
                disabled={busy}
                onPress={() =>
                  updateStep.mutate(isDone ? "IN_PROGRESS" : "DONE")
                }
              >
                {isDone ? null : (
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={colors.onPrimary}
                  />
                )}
                <Text
                  style={[
                    styles.actionText,
                    isDone && styles.actionTextNeutral,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {isDone ? "إعادة فتح المرحلة" : "تحديد كمكتمل"}
                </Text>
              </Pressable>
            )}

            {/* Skip / re-enable (ironing & accessory fitting only) */}
            {canSkip && !isDone ? (
              <Pressable
                style={[
                  styles.actionBtn,
                  isSkipped ? styles.actionBtnPrimary : styles.actionBtnNeutral,
                  busy && styles.actionBtnDisabled,
                ]}
                disabled={busy}
                onPress={() =>
                  updateStep.mutate(isSkipped ? "NOT_STARTED" : "SKIPPED")
                }
              >
                <Text
                  style={[
                    styles.actionText,
                    !isSkipped && styles.actionTextNeutral,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {isSkipped ? "تفعيل المرحلة" : "غير مطلوب"}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {hidePhotos ? null : (
            <View style={styles.photosCard}>
              <PhotoGallery
                entityType="ORDER_STEP"
                entityId={currentStep.id}
                label={`صور ${STEP_LABELS[stepType]}`}
              />
            </View>
          )}

          <StepNote
            orderId={orderId}
            stepType={stepType}
            initial={currentStep.note}
          />
        </>
      ) : null}

      {pendingFromPrevious.length > 0 ? (
        <View style={styles.warningCard}>
          <Text style={styles.warningTitle}>
            تنبيه: عناصر متبقية من مراحل سابقة ({pendingFromPrevious.length})
          </Text>
          {pendingFromPrevious.map((msg, i) => (
            <Text key={i} style={styles.warningItem}>
              • {msg}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
