import { View } from "react-native";

import { OrderMaterialsSection } from "@/components/order-materials-section";
import { StepHeader } from "@/components/step-header";
import { OrderDetail } from "@/lib/api";
import { styles } from "@/styles/step-panel.styles";

/** Same content as the old AccessoriesScreen, inside the expanded card. */
export function AccessoriesStepPanel({ order }: { order: OrderDetail }) {
  return (
    <View style={styles.panel}>
      <StepHeader orderId={order.id} stepType="ACCESSORIES" hidePhotos />
      <OrderMaterialsSection orderId={order.id} kind="ACCESSORY" />
    </View>
  );
}
