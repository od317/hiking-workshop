import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { StepHeader } from "@/components/step-header";
import { OrderDetail, OrderMaterial } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { styles } from "@/styles/accessories-step.styles";
import { colors } from "@/styles/theme";

function getAttachmentUrl(att?: { id: string; url?: string } | null) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return `${API_URL}/attachments/${att.id}/file`;
}

/** "100.000" -> "100", "2.5" -> "2.5" */
const fmt = (v: string | number | null | undefined) => String(Number(v) || 0);

/**
 * Accessories step: the list of accessories the order needs, one card per
 * accessory with its colors, and edit / delete. Adding and editing happen in
 * the accessory-form screen.
 */
export function AccessoriesStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const router = useRouter();
  const qc = useQueryClient();

  const {
    data: items,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    // Same key as the accessory form, so saving there refreshes this list
    queryKey: ["order-materials", id, "ACCESSORY"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${id}/materials?kind=ACCESSORY`),
  });

  const remove = useMutation({
    mutationFn: (materialId: string) =>
      apiFetch(`/orders/${id}/materials/${materialId}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["order-materials", id] });
    },
    onError: (err) =>
      Alert.alert("خطأ", err instanceof ApiError ? err.message : "تعذر الحذف"),
  });

  const goAdd = () => router.push(`/(app)/orders/${id}/accessory-form` as any);

  const goEdit = (materialId: string) =>
    router.push(
      `/(app)/orders/${id}/accessory-form?materialId=${materialId}` as any,
    );

  const confirmDelete = (om: OrderMaterial) => {
    const name = om.material?.name ?? om.customName ?? "الإكسسوار";
    Alert.alert("حذف الإكسسوار", `هل تريد حذف ${name}؟`, [
      { text: "إلغاء", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: () => remove.mutate(om.id),
      },
    ]);
  };

  if (isLoading) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="ACCESSORIES" hidePhotos />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !items) {
    return (
      <View style={panelStyles.panel}>
        <StepHeader orderId={id} stepType="ACCESSORIES" hidePhotos />
        <Text style={styles.errorText}>
          {error instanceof ApiError ? error.message : "تعذر التحميل"}
        </Text>
        <Pressable style={styles.retryBtn} onPress={() => refetch()}>
          <Text style={styles.editText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={panelStyles.panel}>
      <StepHeader orderId={id} stepType="ACCESSORIES" hidePhotos />

      {/* List header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>
          قائمة الاكسسوارات المطلوبة ({items.length})
        </Text>
        <Pressable style={styles.addBtn} hitSlop={6} onPress={goAdd}>
          <Ionicons
            name="add-circle-outline"
            size={16}
            color={colors.primary}
          />
          <Text style={styles.addBtnText} numberOfLines={1}>
            إضافة اكسسوار
          </Text>
        </Pressable>
      </View>

      {items.length === 0 ? (
        <Text style={styles.empty}>لم يتم إضافة إكسسوارات لهذا الطلب بعد</Text>
      ) : (
        items.map((om) => {
          const name = om.material?.name ?? om.customName ?? "إكسسوار";
          const breakdowns = om.breakdowns ?? [];
          // Card thumbnail: the first color that has a photo
          const thumbUri =
            breakdowns
              .map((b) => getAttachmentUrl(b.attachment))
              .find(Boolean) ?? null;
          const deleting = remove.isPending && remove.variables === om.id;

          return (
            <View key={om.id} style={styles.card}>
              {/* Name, total quantity, thumbnail */}
              <View style={styles.cardTop}>
                <View style={styles.thumb}>
                  {thumbUri ? (
                    <Image source={{ uri: thumbUri }} style={styles.thumbImg} />
                  ) : (
                    <Ionicons
                      name="image-outline"
                      size={20}
                      color={colors.textMuted}
                    />
                  )}
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName} numberOfLines={2}>
                    {name}
                  </Text>
                  <Text style={styles.qtyLabel}>
                    الكمية:{" "}
                    <Text style={styles.qtyValue}>
                      {fmt(om.quantity)} {om.unit}
                    </Text>
                  </Text>
                </View>
              </View>

              {/* One row per color */}
              {breakdowns.length > 0 ? (
                <View style={styles.colorsList}>
                  {breakdowns.map((b) => (
                    <View key={b.id} style={styles.colorRow}>
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: colorDot(b.color) },
                        ]}
                      />
                      <View style={styles.colorInfo}>
                        <Text style={styles.colorName} numberOfLines={1}>
                          {b.color}
                        </Text>
                        <Text style={styles.colorSub} numberOfLines={2}>
                          {b.clothColor
                            ? `مرتبط بقماش ${b.clothColor}`
                            : "غير مرتبط بعد (احتياطي)"}
                        </Text>
                      </View>
                      <View style={styles.qtyPill}>
                        <Text style={styles.qtyPillText}>
                          {fmt(b.quantity)} {om.unit}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              {om.note ? <Text style={styles.note}>{om.note}</Text> : null}

              <View style={styles.footerWrap}>
                <View style={styles.divider} />

                {/* Edit (right) + delete */}
                <View style={styles.footer}>
                  <Pressable
                    style={[styles.footerBtn, styles.editBtn]}
                    hitSlop={6}
                    onPress={() => goEdit(om.id)}
                  >
                    <Text style={styles.editText}>تعديل</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.footerBtn,
                      styles.deleteBtn,
                      deleting && styles.btnDisabled,
                    ]}
                    hitSlop={6}
                    disabled={deleting}
                    onPress={() => confirmDelete(om)}
                  >
                    <Text style={styles.deleteText}>حذف</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
