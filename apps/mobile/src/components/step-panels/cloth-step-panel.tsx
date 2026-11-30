import { View } from "react-native";

import { ClothMatrix } from "@/components/cloth-matrix";
import { OrderMaterialsSection } from "@/components/order-materials-section";
import { StepHeader } from "@/components/step-header";
import { OrderDetail } from "@/lib/api";
import { styles } from "@/styles/step-panel.styles";

/** Same content as the old ClothScreen, inside the expanded card. */
export function ClothStepPanel({ order }: { order: OrderDetail }) {
  return (
    <View style={styles.panel}>
      <StepHeader orderId={order.id} stepType="CLOTH" hidePhotos />
      <OrderMaterialsSection orderId={order.id} kind="FABRIC" />
      <ClothMatrix orderId={order.id} />
    </View>
  );
}
