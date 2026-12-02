import { Alert, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PhotoGallery } from "@/components/photo-gallery";
import { OrderDetail, OrderStepStatus, OrderStepType } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { STEP_LABELS } from "@/lib/step-labels";
import { styles } from "@/styles/step-header.styles";
import { colors } from "@/styles/theme";
import { StepNote } from "./step-note";

interface StepHeaderProps {
  orderId: string;
  stepType: OrderStepType;
  hidePhotos?: boolean;
}

export function StepHeader({ orderId, stepType, hidePhotos }: StepHeaderProps) {
  const qc = useQueryClient();

  const { data: order } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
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
  const canSkip = stepType === "IRONING" || stepType === "ACCESSORY_FITTING";
  const busy = updateStep.isPending;

  if (!currentStep) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.actionsRow}>
        {isSkipped ? null : (
          <Pressable
            style={[
              styles.actionBtn,
              isDone ? styles.actionBtnNeutral : styles.actionBtnComplete,
              busy && styles.actionBtnDisabled,
            ]}
            disabled={busy}
            onPress={() => updateStep.mutate(isDone ? "IN_PROGRESS" : "DONE")}
          >
            {isDone ? null : (
              <Ionicons
                name="checkmark-circle"
                size={18}
                color={colors.onPrimary}
              />
            )}
            <Text
              style={[styles.actionText, isDone && styles.actionTextNeutral]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {isDone ? "إعادة فتح المرحلة" : "تحديد كمكتمل"}
            </Text>
          </Pressable>
        )}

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
    </View>
  );
}
