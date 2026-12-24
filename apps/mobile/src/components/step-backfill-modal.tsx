import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { OrderStepType, ProductionBoard, Workshop } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  StepBackfillPreviewResponse,
  StepBackfillRequest,
  commitStepBackfill,
  previewStepBackfill,
} from "@/lib/step-backfill";
import { STEP_LABELS } from "@/lib/step-labels";
import { colors, fonts, radius, rtl } from "@/styles/theme";

interface StepBackfillModalProps {
  visible: boolean;
  orderId: string;
  targetStep: OrderStepType | null;
  onClose: () => void;
}

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

export function StepBackfillModal({
  visible,
  orderId,
  targetStep,
  onClose,
}: StepBackfillModalProps) {
  const qc = useQueryClient();

  const [mode, setMode] = useState<"EXISTING" | "NEW">("EXISTING");
  const [selectedLineId, setSelectedLineId] = useState<string>("");
  const [newColor, setNewColor] = useState("");
  const [newSize, setNewSize] = useState("");
  const [quantity, setQuantity] = useState("");
  const [ironingSubStage, setIroningSubStage] = useState<
    "IRONING" | "PACKAGING"
  >("IRONING");
  const [note, setNote] = useState("");
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [workshopRate, setWorkshopRate] = useState("0");
  const [previewData, setPreviewData] =
    useState<StepBackfillPreviewResponse | null>(null);

  const { data: board } = useQuery({
    queryKey: ["production", orderId],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${orderId}/production`),
    enabled: visible && Boolean(orderId),
  });

  const { data: workshops = [] } = useQuery({
    queryKey: ["workshops"],
    queryFn: () => apiFetch<Workshop[]>("/workshops"),
    enabled: visible,
  });

  const lines = board?.lines ?? [];

  useEffect(() => {
    if (!visible) return;
    setPreviewData(null);
    setQuantity("");
    setNote("");
    setNewColor("");
    setNewSize("");
    setWorkshopId(null);
    setWorkshopRate("0");
    setIroningSubStage("IRONING");
    if (lines.length > 0) {
      setMode("EXISTING");
      setSelectedLineId(lines[0].id);
    } else {
      setMode("NEW");
      setSelectedLineId("");
    }
  }, [visible, targetStep, lines.length]);

  const buildPayload = (): StepBackfillRequest | null => {
    if (!targetStep) return null;
    const qtyNum = Number(quantity) || 0;
    if (qtyNum < 1) return null;

    if (mode === "EXISTING") {
      if (!selectedLineId) return null;
      return {
        targetStep,
        ironingSubStage: targetStep === "IRONING" ? ironingSubStage : undefined,
        orderLineId: selectedLineId,
        quantity: qtyNum,
        workshopId: workshopId ?? undefined,
        workshopRatePerPieceMinor: Number(workshopRate) || 0,
        note: note.trim() || undefined,
      };
    }

    if (!newColor.trim() || !newSize.trim()) return null;
    return {
      targetStep,
      ironingSubStage: targetStep === "IRONING" ? ironingSubStage : undefined,
      color: newColor.trim(),
      size: newSize.trim(),
      quantity: qtyNum,
      workshopId: workshopId ?? undefined,
      workshopRatePerPieceMinor: Number(workshopRate) || 0,
      note: note.trim() || undefined,
    };
  };

  const previewMutation = useMutation({
    mutationFn: () => {
      const payload = buildPayload();
      if (!payload) throw new Error("يرجى إكمال الحقول المطلوبة");
      return previewStepBackfill(orderId, payload);
    },
    onSuccess: (res) => {
      setPreviewData(res);
    },
    onError: (err) => {
      Alert.alert(
        "تعذر المعاينة",
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "حدث خطأ",
      );
    },
  });

  const commitMutation = useMutation({
    mutationFn: () => {
      const payload = buildPayload();
      if (!payload) throw new Error("يرجى إكمال الحقول المطلوبة");
      return commitStepBackfill(orderId, payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["production", orderId] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", orderId] });
      qc.invalidateQueries({ queryKey: ["order-batches", orderId] });
      qc.invalidateQueries({ queryKey: ["fulfillment", orderId] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["reports"] });
      onClose();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الحفظ",
        err instanceof ApiError ? err.message : "حدث خطأ أثناء الحفظ",
      );
    },
  });

  const canPreview = Boolean(buildPayload()) && !previewMutation.isPending;
  const busy = previewMutation.isPending || commitMutation.isPending;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => !busy && onClose()}
    >
      <View style={s.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => !busy && onClose()}
        />

        <View style={s.sheet}>
          <View style={s.header}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>
                إكمال تلقائي — {targetStep ? STEP_LABELS[targetStep] : ""}
              </Text>
              <Text style={s.subtitle}>
                {previewData
                  ? "راجع التعديلات التي ستُطبّق قبل التأكيد"
                  : "سجّل القطع هنا وسيُكمل النظام النقص في المراحل السابقة"}
              </Text>
            </View>
            <Pressable style={s.closeBtn} disabled={busy} onPress={onClose}>
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            style={{ maxHeight: 480 }}
            contentContainerStyle={s.body}
            keyboardShouldPersistTaps="handled"
          >
            {!previewData ? (
              <>
                {/* Existing vs New Color/Size */}
                <View style={s.modeRow}>
                  <Pressable
                    style={[s.modeBtn, mode === "EXISTING" && s.modeBtnActive]}
                    onPress={() => setMode("EXISTING")}
                    disabled={lines.length === 0}
                  >
                    <Text
                      style={[
                        s.modeText,
                        mode === "EXISTING" && s.modeTextActive,
                      ]}
                    >
                      لون ومقاس موجود
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[s.modeBtn, mode === "NEW" && s.modeBtnActive]}
                    onPress={() => setMode("NEW")}
                  >
                    <Text
                      style={[s.modeText, mode === "NEW" && s.modeTextActive]}
                    >
                      لون / مقاس جديد
                    </Text>
                  </Pressable>
                </View>

                {mode === "EXISTING" ? (
                  <View style={s.field}>
                    <Text style={s.label}>اختر اللون والمقاس:</Text>
                    <View style={s.chipWrap}>
                      {lines.map((l) => {
                        const active = selectedLineId === l.id;
                        return (
                          <Pressable
                            key={l.id}
                            style={[s.chip, active && s.chipActive]}
                            onPress={() => setSelectedLineId(l.id)}
                          >
                            <Text
                              style={[s.chipText, active && s.chipTextActive]}
                            >
                              {l.color} - {l.size}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : (
                  <View style={s.twoCol}>
                    <View style={[s.field, { flex: 1 }]}>
                      <Text style={s.label}>اللون</Text>
                      <TextInput
                        style={s.input}
                        placeholder="مثال: كحلي"
                        placeholderTextColor={colors.textMuted}
                        value={newColor}
                        onChangeText={setNewColor}
                        textAlign="right"
                      />
                    </View>
                    <View style={[s.field, { flex: 1 }]}>
                      <Text style={s.label}>المقاس</Text>
                      <TextInput
                        style={s.input}
                        placeholder="مثال: L"
                        placeholderTextColor={colors.textMuted}
                        value={newSize}
                        onChangeText={setNewSize}
                        textAlign="center"
                      />
                    </View>
                  </View>
                )}

                {/* Ironing sub-stage */}
                {targetStep === "IRONING" ? (
                  <View style={s.field}>
                    <Text style={s.label}>المرحلة الفرعية:</Text>
                    <View style={s.modeRow}>
                      {(
                        [
                          { key: "IRONING", label: "الكوي" },
                          { key: "PACKAGING", label: "الامبلاج (يشمل الكوي)" },
                        ] as const
                      ).map((opt) => (
                        <Pressable
                          key={opt.key}
                          style={[
                            s.modeBtn,
                            ironingSubStage === opt.key && s.modeBtnActive,
                          ]}
                          onPress={() => setIroningSubStage(opt.key)}
                        >
                          <Text
                            style={[
                              s.modeText,
                              ironingSubStage === opt.key && s.modeTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}

                {/* Quantity */}
                <View style={s.field}>
                  <Text style={s.label}>العدد المراد تسجيله</Text>
                  <TextInput
                    style={[s.input, { textAlign: "center" }]}
                    placeholder="مثال: 10"
                    placeholderTextColor={colors.textMuted}
                    value={quantity}
                    onChangeText={(v) => setQuantity(digitsOnly(v))}
                    keyboardType="number-pad"
                    textAlign="center"
                  />
                </View>

                {/* Note */}
                <View style={s.field}>
                  <Text style={s.label}>ملاحظة (اختياري)</Text>
                  <TextInput
                    style={s.input}
                    placeholder="سبب الإدخال المباشر..."
                    placeholderTextColor={colors.textMuted}
                    value={note}
                    onChangeText={setNote}
                    textAlign="right"
                  />
                </View>
              </>
            ) : (
              <>
                {/* Preview Summary */}
                <View style={s.summaryBanner}>
                  <Text style={s.summaryBannerTitle}>
                    {previewData.line.color} — مقاس {previewData.line.size} (
                    {previewData.quantity} قطعة)
                  </Text>
                </View>

                <View style={s.field}>
                  <Text style={s.label}>العمليات التي ستُنفّذ تلقائياً:</Text>
                  {previewData.stepsToUpdate.map((st, idx) => {
                    const isSendOnly = st.mode === "SEND_ONLY";
                    const isReadyOnly = st.mode === "READY_ONLY";

                    const roleTag = isSendOnly
                      ? workshopId
                        ? " (تسليم للمشغل — غير مستلم)"
                        : " (متوفر للإرسال — بدون مشغل)"
                      : isReadyOnly
                        ? " (جاهز للعمل — غير مكتمل بعد)"
                        : st.isTarget
                          ? " (المرحلة الحالية)"
                          : " (إكمال تلقائي)";

                    const rightText = isSendOnly
                      ? workshopId
                        ? `مرسل +${st.addedQty} (مستلم 0)`
                        : `متوفر +${st.addedQty}`
                      : isReadyOnly
                        ? `متاح +${st.addedQty}`
                        : `+${st.addedQty} (${st.currentQty} ← ${st.afterQty})`;

                    return (
                      <View
                        key={`${st.step}-${st.subStage ?? idx}`}
                        style={[
                          s.previewRow,
                          st.isTarget && s.previewRowTarget,
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={s.previewStepName}>
                            {st.label}
                            {roleTag}
                          </Text>
                          {st.workshopTransferOnlyQty ? (
                            <Text style={s.previewSub}>
                              نقل {st.workshopTransferOnlyQty} جاهزة + دفعة
                              تلقائية {st.workshopNewBatchQty ?? 0}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={s.previewDelta}>{rightText}</Text>
                      </View>
                    );
                  })}
                </View>

                {/* Optional Workshop selector when WORKSHOP backfill creates a new batch */}
                {previewData.needsWorkshopSelection ? (
                  <View style={s.field}>
                    <Text style={s.label}>
                      {previewData.targetStep === "WORKSHOP"
                        ? "اختر المشغل المسؤول (ستُسجَّل الدفعة كـ مرسل فقط بدون استلام):"
                        : "المشغل لمرحلة الخياطة السابقة (اختياري — الافتراضي: غير محدد بأجر 0):"}
                    </Text>
                    <View style={s.chipWrap}>
                      <Pressable
                        style={[s.chip, workshopId === null && s.chipActive]}
                        onPress={() => {
                          setWorkshopId(null);
                          setWorkshopRate("0");
                        }}
                      >
                        <Text
                          style={[
                            s.chipText,
                            workshopId === null && s.chipTextActive,
                          ]}
                        >
                          {previewData.targetStep === "WORKSHOP"
                            ? "بدون مشغل (متوفر للإرسال)"
                            : "إدخال مباشر (أجر 0)"}
                        </Text>
                      </Pressable>
                      {workshops.map((w) => {
                        const active = workshopId === w.id;
                        return (
                          <Pressable
                            key={w.id}
                            style={[s.chip, active && s.chipActive]}
                            onPress={() => setWorkshopId(w.id)}
                          >
                            <Text
                              style={[s.chipText, active && s.chipTextActive]}
                            >
                              {w.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {workshopId ? (
                      <View style={s.field}>
                        <Text style={s.label}>أجر القطعة (ل.س)</Text>
                        <TextInput
                          style={[s.input, { textAlign: "center" }]}
                          value={workshopRate}
                          onChangeText={(v) => setWorkshopRate(digitsOnly(v))}
                          keyboardType="number-pad"
                          textAlign="center"
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* Warnings */}
                <View style={s.warnBox}>
                  {previewData.warnings.map((w, i) => (
                    <Text key={i} style={s.warnText}>
                      • {w}
                    </Text>
                  ))}
                </View>
              </>
            )}
          </ScrollView>

          <View style={s.footer}>
            {!previewData ? (
              <Pressable
                style={[s.primaryBtn, !canPreview && { opacity: 0.5 }]}
                disabled={!canPreview}
                onPress={() => previewMutation.mutate()}
              >
                {previewMutation.isPending ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={s.primaryBtnText}>معاينة الإكمال التلقائي</Text>
                )}
              </Pressable>
            ) : (
              <>
                <Pressable
                  style={[
                    s.primaryBtn,
                    commitMutation.isPending && { opacity: 0.5 },
                  ]}
                  disabled={commitMutation.isPending}
                  onPress={() => commitMutation.mutate()}
                >
                  {commitMutation.isPending ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={s.primaryBtnText}>تأكيد وحفظ الكل</Text>
                  )}
                </Pressable>
                <Pressable
                  style={s.secondaryBtn}
                  disabled={commitMutation.isPending}
                  onPress={() => setPreviewData(null)}
                >
                  <Text style={s.secondaryBtnText}>تعديل</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: "hidden",
    boxShadow: "0px 20px 40px -12px rgba(0, 0, 0, 0.25)",
  },
  header: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#F7F9FC",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    writingDirection: "rtl",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.softSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    padding: 16,
    gap: 12,
  },
  modeRow: {
    flexDirection: rtl.row,
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: "#DBEAFE",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
  },
  modeBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  modeText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: "#334155",
  },
  modeTextActive: {
    color: "#FFFFFF",
  },
  field: {
    gap: 6,
  },
  twoCol: {
    flexDirection: rtl.row,
    gap: 8,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
  input: {
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
  },
  chipWrap: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: "#DBEAFE",
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: "#334155",
  },
  chipTextActive: {
    color: "#FFFFFF",
    fontFamily: fonts.bold,
  },
  summaryBanner: {
    backgroundColor: "#DBEAFE",
    borderRadius: radius.sm,
    padding: 10,
    alignItems: "center",
  },
  summaryBannerTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  previewRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    padding: 9,
    borderRadius: radius.sm,
    backgroundColor: "#F7F9FC",
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewRowTarget: {
    backgroundColor: "rgba(15, 157, 88, 0.08)",
    borderColor: "rgba(15, 157, 88, 0.30)",
  },
  previewStepName: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  previewSub: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
    writingDirection: "rtl",
  },
  previewDelta: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.primary,
  },
  warnBox: {
    backgroundColor: colors.warning.bg,
    borderWidth: 1,
    borderColor: colors.warning.border,
    borderRadius: radius.sm,
    padding: 10,
    gap: 4,
  },
  warnText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.warning.title,
    writingDirection: "rtl",
  },
  footer: {
    flexDirection: rtl.row,
    gap: 8,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  primaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: "#F5F6F6",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: "rgba(51, 51, 51, 0.72)",
  },
});
