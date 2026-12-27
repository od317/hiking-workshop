import { useCallback, useDeferredValue, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { confirmDialog } from "@/components/confirm-modal";
import { StepActionsBar } from "@/components/step-actions-menu";
import { AccessoryPrepTab } from "@/components/step-panels/accessory-prep-tab";
import { TabSwitcher } from "@/components/tab-switcher";
import { OrderDetail, OrderMaterial } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles } from "@/styles/accessories-step.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

type AccessoriesTab = "LIST" | "PREP";

function getAttachmentUrl(att?: { id: string; url?: string } | null) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return `${API_URL}/attachments/${att.id}/file`;
}

const fmt = (v: string | number | null | undefined) => String(Number(v) || 0);

function AccessoryItemCard({
  om,
  onEdit,
  onDelete,
  defaultExpanded = false,
}: {
  om: OrderMaterial;
  onEdit: (materialId: string) => void;
  onDelete: (om: OrderMaterial) => void;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const name = om.material?.name ?? om.customName ?? "إكسسوار";
  const breakdowns = om.breakdowns ?? [];
  const thumbUri =
    breakdowns.map((b) => getAttachmentUrl(b.attachment)).find(Boolean) ?? null;

  return (
    <View style={styles.card}>
      <Pressable
        style={styles.cardHeader}
        onPress={() => setExpanded((prev) => !prev)}
      >
        {/* Right: 44x44 thumbnail */}
        <View style={styles.thumb}>
          {thumbUri ? (
            <Image source={{ uri: thumbUri }} style={styles.thumbImg} />
          ) : (
            <Ionicons name="image-outline" size={20} color={colors.textMuted} />
          )}
        </View>

        {/* Middle (right-aligned): title + quantity */}
        <View style={styles.cardInfo}>
          <Text style={styles.cardName} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.qtyLabel} numberOfLines={1}>
            الكمية:{" "}
            <Text style={styles.qtyValue}>
              {fmt(om.quantity)} {om.unit}
            </Text>
          </Text>
        </View>

        {/* Left: collapse/expand chevron */}
        <View style={styles.chevronWrap}>
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={18}
            color="#64748B"
          />
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.cardBody}>
          {om.note ? <Text style={styles.note}>{om.note}</Text> : null}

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
                    {/* Right: color dot */}
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: colorDot(b.color) },
                      ]}
                    />

                    {/* Middle: color name + linked cloth */}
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

                    {/* Left: quantity pill */}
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

          <View style={styles.footerWrap}>
            <View style={styles.divider} />
            <View style={styles.footer}>
              <Pressable
                style={[styles.footerBtn, styles.deleteBtn]}
                hitSlop={6}
                onPress={() => onDelete(om)}
              >
                <Text style={styles.deleteText}>حذف</Text>
              </Pressable>
              <Pressable
                style={[styles.footerBtn, styles.editBtn]}
                hitSlop={6}
                onPress={() => onEdit(om.id)}
              >
                <Text style={styles.editText}>تعديل</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function AccessoriesStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const router = useRouter();
  const qc = useQueryClient();
  const accessoriesStep = order.steps.find((s) => s.type === "ACCESSORIES");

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
      qc.setQueryData<OrderMaterial[]>(queryKey, (old) =>
        old?.filter((item) => item.id !== materialId),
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
      void confirmDialog({
        title: "حذف الإكسسوار",
        message: `هل تريد حذف ${name}؟`,
        confirmText: "حذف",
        cancelText: "تراجع",
        tone: "danger",
        onConfirm: async () => {
          await remove.mutateAsync(om.id).catch(() => {});
        },
      });
    },
    [remove.mutateAsync],
  );

  const list = useMemo(() => {
    if (!items) return null;
    return (
      <>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>
            قائمة الإكسسوارات ({items.length})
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
          items.map((om) => (
            <AccessoryItemCard
              key={om.id}
              om={om}
              onEdit={goEdit}
              onDelete={confirmDelete}
              defaultExpanded={false}
            />
          ))
        )}
      </>
    );
  }, [confirmDelete, goAdd, goEdit, items]);

  if (isLoading) {
    return (
      <View style={panelStyles.panel}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !items) {
    return (
      <View style={panelStyles.panel}>
        <Text style={styles.errorText}>
          {error instanceof ApiError ? error.message : "تعذر التحميل"}
        </Text>
        <Pressable style={styles.retryBtn} onPress={() => refetch()}>
          <Text style={styles.editText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const skipped = accessoriesStep?.status === "SKIPPED";
  const totalBreakdowns = items.reduce(
    (sum, om) => sum + (om.breakdowns?.length ?? 0),
    0,
  );

  return (
    <View style={panelStyles.panel}>
      {!skipped ? (
        <TabSwitcher
          value={subTab}
          onChange={changeTab}
          tabs={[
            { key: "LIST", label: `الإكسسوارات (${items.length})` },
            { key: "PREP", label: "تجهيز الإكسسوار" },
          ]}
        />
      ) : null}

      {/* SUMMARY CARD */}
      <View style={local.summaryCard}>
        <View style={local.summaryHeader}>
          <View style={local.summaryTopRow}>
            <Text style={local.summaryTitle} numberOfLines={1}>
              ملخص الإكسسوارات
            </Text>
            {accessoriesStep ? (
              <View style={local.summaryActionsWrap}>
                <StepActionsBar step={accessoriesStep} />
              </View>
            ) : null}
          </View>

          <View style={local.summarySubRow}>
            <Text style={local.summarySub}>
              {items.length > 0
                ? `${items.length} صنف إكسسوار · ${totalBreakdowns} لون`
                : "لم يتم إضافة إكسسوارات بعد"}
            </Text>
          </View>
        </View>
      </View>

      {skipped ? (
        <Text style={styles.empty}>
          هذه المرحلة غير مطلوبة لهذا الطلب. يمكنك إلغاء التخطي من القائمة.
        </Text>
      ) : (
        <>
          {prepOpened ? (
            <View
              style={{
                display: shownTab === "PREP" ? "flex" : "none",
                gap: 10,
              }}
            >
              <AccessoryPrepTab orderId={id} />
            </View>
          ) : null}
          <View
            style={{
              display: shownTab === "LIST" ? "flex" : "none",
              gap: 12,
            }}
          >
            {list}
          </View>
        </>
      )}
    </View>
  );
}

const local = StyleSheet.create({
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  summaryHeader: {
    width: "100%",
    gap: 4,
  },
  summaryTopRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  summaryTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "right",
    writingDirection: "rtl",
  },
  summaryActionsWrap: {
    flexShrink: 0,
  },
  summarySubRow: {
    width: "100%",
    flexDirection: rtl.row,
    justifyContent: "flex-start",
  },
  summarySub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "right",
    writingDirection: "rtl",
  },
});
