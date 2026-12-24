import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { StepFlowBar } from "@/components/step-flow-bar";
import { StepSkipAction } from "@/components/step-header";
import { AccessoriesStepPanel } from "@/components/step-panels/accessories-step-panel";
import { ClothStepPanel } from "@/components/step-panels/cloth-step-panel";
import { CuttingStepPanel } from "@/components/step-panels/cutting-step-panel";
import { FinishingStepPanel } from "@/components/step-panels/finishing-step-panel";
import { FulfillmentStepPanel } from "@/components/step-panels/fulfillment-step-panel";
import { PatternStepPanel } from "@/components/step-panels/pattern-step-panel";
import { SampleStepPanel } from "@/components/step-panels/sample-step-panel";
import { WorkshopStepPanel } from "@/components/step-panels/workshop-step-panel";
import { OrderDetail, OrderStep, OrderStepType } from "@/lib/api";
import { getStepRoute } from "@/lib/step-labels";
import { styles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

export function StepPanel({
  order,
  step,
  onOpenStep,
}: {
  order: OrderDetail;
  step: OrderStep;
  onOpenStep?: (stepType: OrderStepType) => void;
}) {
  const router = useRouter();

  const renderBody = () => {
    switch (step.type) {
      case "PATTERN":
        return <PatternStepPanel order={order} />;
      case "SAMPLE":
        return <SampleStepPanel step={step} order={order} />;
      case "ACCESSORIES":
        return <AccessoriesStepPanel order={order} />;
      case "CLOTH":
        return <ClothStepPanel order={order} />;
      case "CUTTING":
        return <CuttingStepPanel order={order} />;
      case "WORKSHOP":
        return <WorkshopStepPanel order={order} />;
      case "IRONING":
        return <FinishingStepPanel order={order} stage="IRONING" hideSkip />;
      case "ACCESSORY_FITTING":
        return (
          <FinishingStepPanel
            order={order}
            stage="ACCESSORY_FITTING"
            hideSkip
          />
        );
      case "FINAL_CHECK":
        return <FulfillmentStepPanel order={order} stage="FINAL_CHECK" />;
      case "DELIVERY":
        return <FulfillmentStepPanel order={order} stage="DELIVERY" />;
      default:
        return (
          <Pressable
            style={styles.openBtn}
            onPress={() =>
              router.push(getStepRoute(order.id, step.type) as any)
            }
          >
            <Text style={styles.openBtnText}>فتح المرحلة</Text>
            <Ionicons name="chevron-back" size={16} color={colors.primary} />
          </Pressable>
        );
    }
  };

  return (
    <View style={{ gap: 10 }}>
      {(step.type === "IRONING" || step.type === "ACCESSORY_FITTING") && (
        <StepSkipAction
          orderId={order.id}
          stepType={step.type}
          status={step.status}
        />
      )}
      <StepFlowBar order={order} step={step} onOpenStep={onOpenStep} />
      {renderBody()}
    </View>
  );
}
