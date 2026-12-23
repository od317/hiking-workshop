import { Alert, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PhotoGallery } from "@/components/photo-gallery";
import { OrderDetail, OrderStepStatus, OrderStepType } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { STEP_LABELS } from "@/lib/step-labels";
import { styles } from "@/styles/step-header.styles";

interface StepHeaderProps {
  orderId: string;
  stepType: OrderStepType;
  hidePhotos?: boolean;
  hideSkip?: boolean;
}

export function StepSkipAction({
  orderId,
  stepType,
  status,
}: {
  orderId: string;
  stepType: OrderStepType;
  status: OrderStepStatus;
}) {
  const qc = useQueryClient();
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

  const isDone = status === "DONE";
  const isSkipped = status === "SKIPPED";
  const canSkip = stepType === "IRONING" || stepType === "ACCESSORY_FITTING";
  const busy = updateStep.isPending;

  if (!canSkip || isDone) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.actionsRow}>
        <Pressable
          style={[
            styles.actionBtn,
            isSkipped ? styles.actionBtnPrimary : styles.actionBtnSkip,
            busy && styles.actionBtnDisabled,
          ]}
          disabled={busy}
          onPress={() =>
            updateStep.mutate(isSkipped ? "NOT_STARTED" : "SKIPPED")
          }
        >
          <Text
            style={[styles.actionText, !isSkipped && styles.actionTextSkip]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {isSkipped ? "تفعيل المرحلة" : "تخطي الخطوة"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function StepHeader({
  orderId,
  stepType,
  hidePhotos,
  hideSkip,
}: StepHeaderProps) {
  const { data: order } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${orderId}`),
    enabled: Boolean(orderId) && !(hideSkip && hidePhotos),
  });

  const currentStep = order?.steps.find((s) => s.type === stepType);

  if (!currentStep || (hideSkip && hidePhotos)) return null;

  return (
    <View style={styles.wrap}>
      {hideSkip ? null : (
        <StepSkipAction
          orderId={orderId}
          stepType={stepType}
          status={currentStep.status}
        />
      )}

      {hidePhotos ? null : (
        <View style={styles.photosCard}>
          <PhotoGallery
            entityType="ORDER_STEP"
            entityId={currentStep.id}
            label={`صور ${STEP_LABELS[stepType]}`}
          />
        </View>
      )}
    </View>
  );
}
