import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MaterialActivity } from "@/lib/api";
import { apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/material-activity-modal.styles";
import { colors, spacing } from "@/styles/theme";

interface Props {
  visible: boolean;
  materialId: string | null;
  materialName: string;
  variantId?: string | null;
  variantColor?: string | null;
  onClose: () => void;
}

const pad = (n: number) => String(n).padStart(2, "0");

function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MaterialActivityModal({
  visible,
  materialId,
  materialName,
  variantId,
  variantColor,
  onClose,
}: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"reservations" | "movements">("reservations");

  const { data, isLoading } = useQuery({
    queryKey: ["material-activity", materialId, variantId ?? "all"],
    queryFn: () => {
      const qs = variantId ? `?variantId=${variantId}` : "";
      return apiFetch<MaterialActivity>(
        `/materials/${materialId}/activity${qs}`,
      );
    },
    enabled: visible && Boolean(materialId),
  });

  const unit = data?.material.unit ?? "متر";
  const reservations = data?.reservations ?? [];
  const movements = data?.movements ?? [];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
          onPress={() => {}}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <View style={styles.titleRow}>
                <View style={styles.accentBar} />
                <Text style={styles.title} numberOfLines={1}>
                  {materialName}
                </Text>
              </View>
              <Text style={styles.subtitle}>
                {variantColor
                  ? `تفاصيل اللون: ${variantColor}`
                  : "الحجوزات وسجل حركات المخزون"}
              </Text>
            </View>

            <Pressable style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* Tabs */}
          <View style={styles.tabsRow}>
            <Pressable
              style={[
                styles.tabBtn,
                tab === "reservations" && styles.tabBtnActive,
              ]}
              onPress={() => setTab("reservations")}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === "reservations" && styles.tabTextActive,
                ]}
              >
                حجوزات الطلبات
              </Text>
              <View
                style={[
                  styles.tabBadge,
                  tab === "reservations" && styles.tabBadgeActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabBadgeText,
                    tab === "reservations" && styles.tabBadgeTextActive,
                  ]}
                >
                  {reservations.length}
                </Text>
              </View>
            </Pressable>

            <Pressable
              style={[
                styles.tabBtn,
                tab === "movements" && styles.tabBtnActive,
              ]}
              onPress={() => setTab("movements")}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === "movements" && styles.tabTextActive,
                ]}
              >
                سجل الحركات
              </Text>
              <View
                style={[
                  styles.tabBadge,
                  tab === "movements" && styles.tabBadgeActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabBadgeText,
                    tab === "movements" && styles.tabBadgeTextActive,
                  ]}
                >
                  {movements.length}
                </Text>
              </View>
            </Pressable>
          </View>

          {isLoading ? (
            <ActivityIndicator
              style={styles.loader}
              size="large"
              color={colors.primary}
            />
          ) : (
            <ScrollView contentContainerStyle={styles.scrollContent}>
              {tab === "reservations" ? (
                reservations.length === 0 ? (
                  <Text style={styles.emptyText}>
                    لا توجد طلبات حاجزة من هذا القماش حالياً
                  </Text>
                ) : (
                  reservations.map((res) => {
                    const palette =
                      res.cutStatus === "CUT"
                        ? colors.status.completed
                        : res.cutStatus === "PARTIAL"
                          ? colors.status.inProgress
                          : colors.status.stopped;

                    const statusLabel =
                      res.cutStatus === "CUT"
                        ? "تم القص بالكامل"
                        : res.cutStatus === "PARTIAL"
                          ? `مقصوص جزئياً (${res.cutPieces}/${res.orderedPieces})`
                          : "غير مقصوص";

                    return (
                      <Pressable
                        key={`${res.orderId}-${res.variantId ?? res.color}`}
                        style={styles.resCard}
                        onPress={() => {
                          onClose();
                          router.push(`/(app)/orders/${res.orderId}` as any);
                        }}
                      >
                        <View style={styles.resHead}>
                          <View style={styles.orderInfoWrap}>
                            <View style={styles.orderNumberRow}>
                              <Text style={styles.orderNumber}>
                                {res.orderNumber}
                              </Text>
                              <View style={styles.colorPill}>
                                <Text style={styles.colorPillText}>
                                  {res.color}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.orderSub} numberOfLines={1}>
                              {res.orderTitle
                                ? `${res.orderTitle} — ${res.customerName}`
                                : res.customerName}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.statusPill,
                              { backgroundColor: palette.bg },
                            ]}
                          >
                            <View
                              style={[
                                styles.statusDot,
                                { backgroundColor: palette.dot },
                              ]}
                            />
                            <Text
                              style={[
                                styles.statusText,
                                { color: palette.text },
                              ]}
                            >
                              {statusLabel}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.metricsRow}>
                          <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>المحجوز</Text>
                            <Text style={styles.metricValue}>
                              {res.reservedQty} {unit}
                            </Text>
                          </View>

                          <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>المقصوص</Text>
                            <Text
                              style={[
                                styles.metricValue,
                                { color: colors.ok },
                              ]}
                            >
                              {res.cutConsumedQty} {unit}
                            </Text>
                          </View>

                          <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>
                              القطع المقصوصة
                            </Text>
                            <Text style={styles.metricValue}>
                              {res.cutPieces} / {res.orderedPieces}
                            </Text>
                          </View>

                          <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>
                              المتبقي غير المقصوص
                            </Text>
                            <Text
                              style={[
                                styles.metricValue,
                                {
                                  color:
                                    res.reservedQty - res.cutConsumedQty > 0
                                      ? colors.status.inProgress.text
                                      : colors.ok,
                                },
                              ]}
                            >
                              {Math.max(
                                0,
                                Math.round(
                                  (res.reservedQty - res.cutConsumedQty) *
                                    1000,
                                ) / 1000,
                              )}{" "}
                              {unit}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.openOrderHint}>
                          <Text style={styles.openOrderText}>فتح الطلب</Text>
                          <Ionicons
                            name="chevron-back"
                            size={14}
                            color={colors.primary}
                          />
                        </View>
                      </Pressable>
                    );
                  })
                )
              ) : movements.length === 0 ? (
                <Text style={styles.emptyText}>لا توجد حركات مخزون بعد</Text>
              ) : (
                movements.map((m) => {
                  const isIn = m.quantity > 0;
                  const typeLabel =
                    m.type === "IN"
                      ? "إدخال"
                      : m.type === "OUT"
                        ? "إخراج"
                        : "تعديل";
                  const badgePalette =
                    m.type === "IN"
                      ? colors.status.completed
                      : m.type === "OUT"
                        ? {
                            bg: colors.dangerBg,
                            text: colors.dangerText,
                          }
                        : colors.status.inProgress;

                  return (
                    <View key={m.id} style={styles.moveCard}>
                      <View style={styles.moveTop}>
                        <View style={styles.moveLeft}>
                          <View
                            style={[
                              styles.moveTypePill,
                              { backgroundColor: badgePalette.bg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.moveTypeText,
                                { color: badgePalette.text },
                              ]}
                            >
                              {typeLabel}
                            </Text>
                          </View>

                          {m.variant ? (
                            <View style={styles.colorPill}>
                              <Text style={styles.colorPillText}>
                                {m.variant.color}
                              </Text>
                            </View>
                          ) : null}

                          {m.order ? (
                            <Pressable
                              onPress={() => {
                                onClose();
                                router.push(
                                  `/(app)/orders/${m.order!.id}` as any,
                                );
                              }}
                            >
                              <Text style={styles.orderNumber}>
                                #{m.order.orderNumber}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>

                        <Text
                          style={[
                            styles.moveQty,
                            { color: isIn ? colors.ok : colors.remove },
                          ]}
                        >
                          {isIn ? `+${m.quantity}` : m.quantity} {unit}
                        </Text>
                      </View>

                      {m.note ? (
                        <Text style={styles.moveNote}>{m.note}</Text>
                      ) : null}

                      <View style={styles.moveMetaRow}>
                        <Text style={styles.moveMetaText}>
                          {m.createdByName}
                        </Text>
                        <Text style={styles.moveMetaText}>
                          {formatDateTime(m.createdAt)}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
