import { Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { AccessoriesStepPanel } from "@/components/step-panels/accessories-step-panel";
import { PatternStepPanel } from "@/components/step-panels/pattern-step-panel";
import { SampleStepPanel } from "@/components/step-panels/sample-step-panel";
import { OrderDetail, OrderStep } from "@/lib/api";
import { getStepRoute } from "@/lib/step-labels";
import { styles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

/**
 * Content of an expanded step card.
 *
 * To convert another step: build `<XxxStepPanel order={order} />` from that
 * step's screen, then add a `case` below. Steps without a panel yet show a
 * button that opens their existing full screen, so nothing is lost.
 */
export function StepPanel({
  order,
  step,
}: {
  order: OrderDetail;
  step: OrderStep;
}) {
  const router = useRouter();

  switch (step.type) {
    case "PATTERN":
      return <PatternStepPanel order={order} />;

    case "SAMPLE":
      return <SampleStepPanel order={order} />;

    case "ACCESSORIES":
      return <AccessoriesStepPanel order={order} />;

    default:
      return (
        <Pressable
          style={styles.openBtn}
          onPress={() => router.push(getStepRoute(order.id, step.type) as any)}
        >
          <Text style={styles.openBtnText}>فتح المرحلة</Text>
          <Ionicons name="chevron-back" size={16} color={colors.primary} />
        </Pressable>
      );
  }
}
