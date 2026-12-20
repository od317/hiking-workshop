import { useCallback, useDeferredValue, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { StepHeader } from "@/components/step-header";
import { AccessoryPrepTab } from "@/components/step-panels/accessory-prep-tab";
import { TabSwitcher } from "@/components/tab-switcher";
import { OrderDetail, OrderMaterial } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { styles } from "@/styles/accessories-step.styles";
import { colors } from "@/styles/theme";

type AccessoriesTab = "LIST" | "PREP";

function getAttachmentUrl(att?: { id: string; url?: string } | null) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return `${API_URL}/attachments/${att.id}/file`;
}

const fmt = (v: string | number | null | undefined) => String(Number(v) || 0);

export function AccessoriesStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const router = useRouter();
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<AccessoriesTab>("LIST");
  const shownTab = useDeferredValue(subTab);
  const [prepOpened, setPrepOpened] = useState(false);

  const changeTab = useCallback((tab: AccessoriesTab) => {
    setSubTab(tab);
    if (tab === "PREP") setPrepOpened(true);
  }, []);

  const {
    data: items,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["order-materials", id, "ACCESSORY"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${id}/materials?kind=ACCESSORY`),
  });

  const remove = useMutation({
    mutationFn: (materialId: string) =>
      apiFetch(`/orders/${id}/materials/${materialId}`, { method: "DELETE" }),
    onMutate: async (materialId) => {
      const queryKey = ["order-materials", id, "ACCESSORY"];
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<OrderMaterial[]>(queryKey);
      qc.setQueryData<OrderMaterial[]>(
        queryKey,
        (old) => old?.filter((item) => item.id !== materialId),
      );
      return { previous };
    },
    onError: (err, _materialId, context) => {
      if (context?.previous) {
        qc.setQueryData(["order-materials", id, "ACCESSORY"], context.previous);
      }
      const msg = err instanceof ApiError ? err.message : "تعذر الحذف";
      if (Platform.OS === "web") window.alert(msg);
      else Alert.alert("خطأ", msg);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["order-materials", id] });
      qc.invalidateQueries({ queryKey: ["order-accessory-prep", id] });
    },
  });

  const goAdd = useCallback(
    () => router.push(`/(app)/orders/${id}/accessory-form` as any),
    [id, router],
  );
  const goEdit = useCallback(
    (materialId: string) =>
      router.push(
        `/(app)/orders/${id}/accessory-form?materialId=${materialId}` as any,
      ),
    [id, router],
  );

  const confirmDelete = useCallback(
    (om: OrderMaterial) => {
      const name = om.material?.name ?? om.customName ?? "الإكسسوار";
      if (Platform.OS === "web") {
        if (window.confirm(`هل تريد حذف ${name}؟`)) remove.mutate(om.id);
        return;
      }
      Alert.alert("حذف الإكسسوار", `هل تريد حذف ${name}؟`, [
        { text: "إلغاء", style: "cancel" },
        {
          text: "حذف",
          style: "destructive",
          onPress: () => remove.mutate(om.id),
        },
      ]);
    },
    [remove.mutate],
  );

  const list = useMemo(() => {
    if (!items) return null;
    return (
      <>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>
            الاكسسوارات المطلوبة ({items.length})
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
          <Text style={styles.empty}>
            لم يتم إضافة إكسسوارات لهذا الطلب بعد
          </Text>
        ) : (
          items.map((om) => {
            const name = om.material?.name ?? om.customName ?? "إكسسوار";
            const breakdowns = om.breakdowns ?? [];
            const thumbUri =
              breakdowns
                .map((b) => getAttachmentUrl(b.attachment))
                .find(Boolean) ?? null;
            return (
              <View key={om.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.thumb}>
                    {thumbUri ? (
                      <Image
                        source={{ uri: thumbUri }}
                        style={styles.thumbImg}
                      />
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

                {breakdowns.length > 0 ? (
                  <View style={styles.colorsList}>
                    {breakdowns.map((b) => {
                      const linkedList = b.clothColors?.length
                        ? b.clothColors
                        : b.clothColor
                          ? [b.clothColor]
                          : [];
                      return (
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
                              {linkedList.length > 0
                                ? `مرتبط بقماش: ${linkedList.join("، ")}`
                                : "غير مرتبط بعد (احتياطي)"}
                            </Text>
                          </View>
                          <View style={styles.qtyPill}>
                            <Text style={styles.qtyPillText}>
                              {fmt(b.quantity)} {om.unit}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {om.note ? <Text style={styles.note}>{om.note}</Text> : null}

                <View style={styles.footerWrap}>
                  <View style={styles.divider} />
                  <View style={styles.footer}>
                    <Pressable
                      style={[styles.footerBtn, styles.editBtn]}
                      hitSlop={6}
                      onPress={() => goEdit(om.id)}
                    >
                      <Text style={styles.editText}>تعديل</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.footerBtn, styles.deleteBtn]}
                      hitSlop={6}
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
      </>
    );
  }, [confirmDelete, goAdd, goEdit, items]);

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

      <TabSwitcher
        value={subTab}
        onChange={changeTab}
        tabs={[
          { key: "LIST", label: `الإكسسوارات (${items.length})` },
          { key: "PREP", label: "تجهيز الإكسسوار" },
        ]}
      />

      {prepOpened && (
        <View
          style={{
            display: shownTab === "PREP" ? "flex" : "none",
            gap: 10,
          }}
        >
          <AccessoryPrepTab orderId={id} />
        </View>
      )}
      <View
        style={{
          display: shownTab === "LIST" ? "flex" : "none",
          gap: 10,
        }}
      >
        {list}
      </View>
    </View>
  );
}
