import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MaterialActivity } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/material-activity-modal.styles";
import { colors, spacing } from "@/styles/theme";

type ActivityTab = "reservations" | "movements" | "adjustments";

interface Props {
  visible: boolean;
  materialId: string | null;
  materialName: string;
  variantId?: string | null;
  variantColor?: string | null;
  initialTab?: ActivityTab;
  onClose: () => void;
}

const FRACTION_OPTIONS = [
  { label: "- 1/4 رول", delta: -0.25, tag: "-1/4" },
  { label: "- 1/3 رول", delta: -0.333, tag: "-1/3" },
  { label: "- 1/2 رول", delta: -0.5, tag: "-1/2" },
] as const;

const pad = (n: number) => String(n).padStart(2, "0");

function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sanitizeDecimal(v: string) {
  let out = "";
  let dot = false;
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if (ch === "." && !dot) {
      out += ch;
      dot = true;
    }
  }
  return out;
}

export function MaterialActivityModal({
  visible,
  materialId,
  materialName,
  variantId,
  variantColor,
  initialTab = "reservations",
  onClose,
}: Props) {
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<ActivityTab>(initialTab);

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [visible, initialTab]);

  const [selectedFraction, setSelectedFraction] = useState<string | null>(null);
  const [manualRolls, setManualRolls] = useState("");
  const [manualMeters, setManualMeters] = useState("");
  const [manualWeight, setManualWeight] = useState("");
  const [adjNote, setAdjNote] = useState("");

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

  const saveAdjustment = useMutation({
    mutationFn: () => {
      if (!materialId || !variantId) {
        throw new Error("اختر لوناً محدداً لإجراء التسوية");
      }
      const frac = FRACTION_OPTIONS.find((f) => f.tag === selectedFraction);
      const body: Record<string, unknown> = {
        note: adjNote.trim() || undefined,
      };
      if (frac) {
        body.rollsDelta = frac.delta;
        body.rollsDeltaLabel = frac.tag;
      } else if (manualRolls.trim() !== "") {
        body.rollsCountAfter = Number(manualRolls);
      }
      if (manualMeters.trim() !== "") {
        body.metersAfter = Number(manualMeters);
      }
      if (manualWeight.trim() !== "") {
        body.weightAfter = Number(manualWeight);
      }

      return apiFetch(
        `/materials/${materialId}/variants/${variantId}/adjustments`,
        {
          method: "POST",
          body,
        },
      );
    },
    onSuccess: () => {
      setSelectedFraction(null);
      setManualRolls("");
      setManualMeters("");
      setManualWeight("");
      setAdjNote("");
      qc.invalidateQueries({ queryKey: ["material-activity", materialId] });
      qc.invalidateQueries({ queryKey: ["materials"] });
    },
    onError: (err) => {
      Alert.alert(
        "خطأ في التسوية",
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "تعذر حفظ التسوية",
      );
    },
  });

  const unit = data?.material.unit ?? "متر";
  const reservations = data?.reservations ?? [];
  const movements = data?.movements ?? [];
  const adjustments = data?.adjustments ?? [];
  const reconciliation = data?.reconciliation ?? null;

  const canSubmitAdj =
    Boolean(variantId) &&
    (selectedFraction !== null ||
      manualRolls.trim() !== "" ||
      manualMeters.trim() !== "" ||
      manualWeight.trim() !== "") &&
    !saveAdjustment.isPending;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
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
                الحجوزات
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
                الحركات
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

            <Pressable
              style={[
                styles.tabBtn,
                tab === "adjustments" && styles.tabBtnActive,
              ]}
              onPress={() => setTab("adjustments")}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === "adjustments" && styles.tabTextActive,
                ]}
              >
                تسوية
              </Text>
              <View
                style={[
                  styles.tabBadge,
                  tab === "adjustments" && styles.tabBadgeActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabBadgeText,
                    tab === "adjustments" && styles.tabBadgeTextActive,
                  ]}
                >
                  {adjustments.length}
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
            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              showsVerticalScrollIndicator
            >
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
                              style={[styles.metricValue, { color: colors.ok }]}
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
                                  (res.reservedQty - res.cutConsumedQty) * 1000,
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
              ) : tab === "movements" ? (
                movements.length === 0 ? (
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
                          ? { bg: colors.dangerBg, text: colors.dangerText }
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
                )
              ) : (
                <View style={styles.adjSection}>
                  {reconciliation ? (
                    <View style={styles.resCard}>
                      <Text style={styles.orderNumber}>
                        القيم الأصلية مقابل الحالية
                      </Text>

                      <View style={styles.metricsRow}>
                        <View style={styles.metricBox}>
                          <Text style={styles.metricLabel}>الرولات (أصلي)</Text>
                          <Text style={styles.metricValue}>
                            {reconciliation.original.rollsCount}
                          </Text>
                        </View>
                        <View style={styles.metricBox}>
                          <Text style={styles.metricLabel}>الرولات (حالي)</Text>
                          <Text
                            style={[
                              styles.metricValue,
                              { color: colors.primary },
                            ]}
                          >
                            {reconciliation.current.rollsCount}
                          </Text>
                        </View>
                        <View style={styles.metricBox}>
                          <Text style={styles.metricLabel}>الأمتار</Text>
                          <Text style={styles.metricValue}>
                            {reconciliation.original.meters ?? "—"} ←{" "}
                            {reconciliation.current.meters ?? "—"}
                          </Text>
                        </View>
                        <View style={styles.metricBox}>
                          <Text style={styles.metricLabel}>الوزن</Text>
                          <Text style={styles.metricValue}>
                            {reconciliation.original.weight ?? "—"} ←{" "}
                            {reconciliation.current.weight ?? "—"}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ) : null}

                  {variantId ? (
                    <View style={styles.adjFormCard}>
                      <Text style={styles.orderNumber}>تسوية جديدة</Text>

                      <Text style={styles.metricLabel}>
                        إنقاص من الرولات (كسر رول):
                      </Text>
                      <View style={styles.fractionRow}>
                        {FRACTION_OPTIONS.map((opt) => {
                          const active = selectedFraction === opt.tag;
                          return (
                            <Pressable
                              key={opt.tag}
                              style={[
                                styles.fractionBtn,
                                active && styles.fractionBtnActive,
                              ]}
                              onPress={() => {
                                setSelectedFraction(active ? null : opt.tag);
                                if (!active) setManualRolls("");
                              }}
                            >
                              <Text
                                style={[
                                  styles.fractionBtnText,
                                  active && styles.fractionBtnTextActive,
                                ]}
                              >
                                {opt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <View style={styles.adjInputsRow}>
                        <View style={styles.adjInputCol}>
                          <Text style={styles.metricLabel}>
                             الرولات (يدوي)
                          </Text>
                          <TextInput
                            style={styles.adjInput}
                            placeholder={
                              reconciliation
                                ? String(reconciliation.current.rollsCount)
                                : "0"
                            }
                            placeholderTextColor={colors.placeholder}
                            value={manualRolls}
                            onChangeText={(t) => {
                              setManualRolls(sanitizeDecimal(t));
                              if (t.trim()) setSelectedFraction(null);
                            }}
                            keyboardType="decimal-pad"
                          />
                        </View>

                        <View style={styles.adjInputCol}>
                          <Text style={styles.metricLabel}>الأمتار (يدوي)</Text>
                          <TextInput
                            style={styles.adjInput}
                            placeholder={
                              reconciliation?.current.meters != null
                                ? String(reconciliation.current.meters)
                                : "0"
                            }
                            placeholderTextColor={colors.placeholder}
                            value={manualMeters}
                            onChangeText={(t) =>
                              setManualMeters(sanitizeDecimal(t))
                            }
                            keyboardType="decimal-pad"
                          />
                        </View>

                        <View style={styles.adjInputCol}>
                          <Text style={styles.metricLabel}>الوزن (يدوي)</Text>
                          <TextInput
                            style={styles.adjInput}
                            placeholder={
                              reconciliation?.current.weight != null
                                ? String(reconciliation.current.weight)
                                : "0"
                            }
                            placeholderTextColor={colors.placeholder}
                            value={manualWeight}
                            onChangeText={(t) =>
                              setManualWeight(sanitizeDecimal(t))
                            }
                            keyboardType="decimal-pad"
                          />
                        </View>
                      </View>

                      <TextInput
                        style={styles.adjNoteInput}
                        placeholder="ملاحظة التسوية (اختياري)..."
                        placeholderTextColor={colors.placeholder}
                        value={adjNote}
                        onChangeText={setAdjNote}
                      />

                      <Pressable
                        style={[
                          styles.adjSaveBtn,
                          !canSubmitAdj && { opacity: 0.5 },
                        ]}
                        disabled={!canSubmitAdj}
                        onPress={() => saveAdjustment.mutate()}
                      >
                        <Text style={styles.adjSaveBtnText}>
                          {saveAdjustment.isPending
                            ? "جاري الحفظ..."
                            : "حفظ التسوية"}
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={styles.emptyText}>
                      اضغط على لون محدد من قائمة المخزون لإجراء تسوية عليه
                    </Text>
                  )}

                  {adjustments.length === 0 ? (
                    <Text style={styles.emptyText}>
                      لا توجد تسويات مسجلة بعد
                    </Text>
                  ) : (
                    adjustments.map((a) => (
                      <View key={a.id} style={styles.moveCard}>
                        <View style={styles.moveTop}>
                          <View style={styles.moveLeft}>
                            <View style={styles.colorPill}>
                              <Text style={styles.colorPillText}>
                                {a.variant.color}
                              </Text>
                            </View>
                            {a.rollsDeltaLabel ? (
                              <View
                                style={[
                                  styles.moveTypePill,
                                  {
                                    backgroundColor:
                                      colors.status.inProgress.bg,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.moveTypeText,
                                    { color: colors.status.inProgress.text },
                                  ]}
                                >
                                  رول {a.rollsDeltaLabel}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          <Text style={styles.moveMetaText}>
                            {formatDateTime(a.createdAt)}
                          </Text>
                        </View>

                        <View style={styles.metricsRow}>
                          {a.rollsCountBefore != null ||
                          a.rollsCountAfter != null ? (
                            <View style={styles.metricBox}>
                              <Text style={styles.metricLabel}>الرولات</Text>
                              <Text style={styles.metricValue}>
                                {a.rollsCountBefore ?? "—"} ←{" "}
                                {a.rollsCountAfter ?? "—"}
                              </Text>
                            </View>
                          ) : null}

                          {a.metersBefore != null || a.metersAfter != null ? (
                            <View style={styles.metricBox}>
                              <Text style={styles.metricLabel}>الأمتار</Text>
                              <Text style={styles.metricValue}>
                                {a.metersBefore ?? "—"} ← {a.metersAfter ?? "—"}
                              </Text>
                            </View>
                          ) : null}

                          {a.weightBefore != null || a.weightAfter != null ? (
                            <View style={styles.metricBox}>
                              <Text style={styles.metricLabel}>الوزن</Text>
                              <Text style={styles.metricValue}>
                                {a.weightBefore ?? "—"} ← {a.weightAfter ?? "—"}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {a.note ? (
                          <Text style={styles.moveNote}>{a.note}</Text>
                        ) : null}

                        <View style={styles.moveMetaRow}>
                          <Text style={styles.moveMetaText}>
                            {a.createdByName}
                          </Text>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
