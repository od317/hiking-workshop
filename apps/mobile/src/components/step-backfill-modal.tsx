import { useEffect, useMemo, useState } from "react";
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
import { colorDot } from "@/lib/color-dot";
import {
  StepBackfillPreviewResponse,
  StepBackfillRequest,
  commitStepBackfill,
  previewStepBackfill,
} from "@/lib/step-backfill";
import { STEP_LABELS } from "@/lib/step-labels";
import { modalPalette, styles as s } from "@/styles/step-backfill-modal.styles";
import { colors } from "@/styles/theme";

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

const norm = (v: string) => v.trim().toLowerCase();

export function StepBackfillModal({
  visible,
  orderId,
  targetStep,
  onClose,
}: StepBackfillModalProps) {
  const qc = useQueryClient();

  // Step 1: Color
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [isAddingColor, setIsAddingColor] = useState(false);
  const [newColor, setNewColor] = useState("");

  // Step 2: Size
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [isAddingSize, setIsAddingSize] = useState(false);
  const [newSize, setNewSize] = useState("");

  // Step 3: Quantity, workshop & details
  const [quantity, setQuantity] = useState("");
  const [ironingSubStage, setIroningSubStage] = useState<
    "IRONING" | "PACKAGING"
  >("IRONING");
  const [note, setNote] = useState("");
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [workshopRate, setWorkshopRate] = useState("0");
  const [isAddingWorkshop, setIsAddingWorkshop] = useState(false);
  const [newWorkshopName, setNewWorkshopName] = useState("");

  // Preview & multi-entry state
  const [previewData, setPreviewData] =
    useState<StepBackfillPreviewResponse | null>(null);
  const [lastSavedMsg, setLastSavedMsg] = useState<string | null>(null);
  const [commitMode, setCommitMode] = useState<"CLOSE" | "ANOTHER" | null>(
    null,
  );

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

  const existingColors = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const l of lines) {
      const clean = l.color.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    }
    return result;
  }, [lines]);

  const displayColors = useMemo(() => {
    if (
      selectedColor &&
      !existingColors.some((c) => norm(c) === norm(selectedColor))
    ) {
      return [...existingColors, selectedColor];
    }
    return existingColors;
  }, [existingColors, selectedColor]);

  const allOrderSizes = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const l of lines) {
      const clean = l.size.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    }
    return result;
  }, [lines]);

  useEffect(() => {
    if (!visible) return;
    setPreviewData(null);
    setLastSavedMsg(null);
    setCommitMode(null);
    setSelectedColor(null);
    setIsAddingColor(lines.length === 0);
    setNewColor("");
    setSelectedSize(null);
    setIsAddingSize(lines.length === 0);
    setNewSize("");
    setQuantity("");
    setNote("");
    setWorkshopId(null);
    setWorkshopRate("0");
    setIsAddingWorkshop(false);
    setNewWorkshopName("");
    setIroningSubStage("IRONING");
  }, [visible, targetStep]);

  useEffect(() => {
    if (!visible) return;
    if (
      lines.length > 0 &&
      isAddingColor &&
      !newColor.trim() &&
      !selectedColor
    ) {
      setIsAddingColor(false);
      setIsAddingSize(false);
    }
  }, [visible, lines.length]);

  const resolvedColor = isAddingColor
    ? newColor.trim()
    : (selectedColor ?? "").trim();

  const colorLines = useMemo(() => {
    if (!resolvedColor) return [];
    const target = norm(resolvedColor);
    return lines.filter((l) => norm(l.color) === target);
  }, [lines, resolvedColor]);

  const suggestedSizes = useMemo(() => {
    if (!resolvedColor) return [];
    const existingForColor = new Set(colorLines.map((l) => norm(l.size)));
    return allOrderSizes.filter((sz) => !existingForColor.has(norm(sz)));
  }, [resolvedColor, colorLines, allOrderSizes]);

  const resolvedSize = isAddingSize
    ? newSize.trim()
    : (selectedSize ?? "").trim();

  const matchedExistingLine = useMemo(() => {
    if (!resolvedColor || !resolvedSize) return null;
    const c = norm(resolvedColor);
    const sz = norm(resolvedSize);
    return (
      lines.find((l) => norm(l.color) === c && norm(l.size) === sz) ?? null
    );
  }, [lines, resolvedColor, resolvedSize]);

  const hasColor = resolvedColor.length > 0;
  const hasSize = hasColor && resolvedSize.length > 0;

  const handleSelectColor = (color: string) => {
    setLastSavedMsg(null);
    setSelectedColor(color);
    setIsAddingColor(false);
    setNewColor("");
    setSelectedSize(null);
    setIsAddingSize(false);
    setNewSize("");
  };

  const handleStartNewColor = () => {
    setLastSavedMsg(null);
    setSelectedColor(null);
    setIsAddingColor(true);
    setSelectedSize(null);
    setIsAddingSize(allOrderSizes.length === 0);
    setNewSize("");
  };

  const handleSelectSize = (size: string) => {
    setLastSavedMsg(null);
    setSelectedSize(size);
    setIsAddingSize(false);
    setNewSize("");
  };

  const handleStartNewSize = () => {
    setLastSavedMsg(null);
    setSelectedSize(null);
    setIsAddingSize(true);
  };

  const buildPayload = (): StepBackfillRequest | null => {
    if (!targetStep) return null;
    const qtyNum = Number(quantity) || 0;
    if (qtyNum < 1 || !resolvedColor || !resolvedSize) return null;

    if (matchedExistingLine) {
      return {
        targetStep,
        ironingSubStage: targetStep === "IRONING" ? ironingSubStage : undefined,
        orderLineId: matchedExistingLine.id,
        quantity: qtyNum,
        workshopId: workshopId ?? undefined,
        workshopRatePerPieceMinor: Number(workshopRate) || 0,
        note: note.trim() || undefined,
      };
    }

    return {
      targetStep,
      ironingSubStage: targetStep === "IRONING" ? ironingSubStage : undefined,
      color: resolvedColor,
      size: resolvedSize,
      quantity: qtyNum,
      workshopId: workshopId ?? undefined,
      workshopRatePerPieceMinor: Number(workshopRate) || 0,
      note: note.trim() || undefined,
    };
  };

  const createWorkshop = useMutation({
    mutationFn: (name: string) =>
      apiFetch<Workshop>("/workshops", {
        method: "POST",
        body: { name },
      }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["workshops"] });
      setWorkshopId(created.id);
      setNewWorkshopName("");
      setIsAddingWorkshop(false);
    },
    onError: (err) => {
      Alert.alert(
        "تعذر إضافة المشغل",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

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
    mutationFn: (vars: { keepOpen: boolean }) => {
      const payload = buildPayload();
      if (!payload) throw new Error("يرجى إكمال الحقول المطلوبة");
      setCommitMode(vars.keepOpen ? "ANOTHER" : "CLOSE");
      return commitStepBackfill(orderId, payload);
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["production", orderId] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", orderId] });
      qc.invalidateQueries({ queryKey: ["order-batches", orderId] });
      qc.invalidateQueries({ queryKey: ["fulfillment", orderId] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["reports"] });

      if (vars.keepOpen) {
        const savedColor = previewData?.line.color ?? resolvedColor;
        const savedSize = previewData?.line.size ?? resolvedSize;
        const savedQty = previewData?.quantity ?? (Number(quantity) || 0);

        setLastSavedMsg(
          `تم حفظ ${savedColor} — مقاس ${savedSize} (${savedQty} قطعة)`,
        );
        setPreviewData(null);
        setSelectedColor(savedColor);
        setIsAddingColor(false);
        setNewColor("");
        setSelectedSize(null);
        setIsAddingSize(false);
        setNewSize("");
        setQuantity("");
        setNote("");
      } else {
        onClose();
      }
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الحفظ",
        err instanceof ApiError ? err.message : "حدث خطأ أثناء الحفظ",
      );
    },
    onSettled: () => {
      setCommitMode(null);
    },
  });

  const canPreview = Boolean(buildPayload()) && !previewMutation.isPending;
  const busy =
    previewMutation.isPending ||
    commitMutation.isPending ||
    createWorkshop.isPending;

  const renderWorkshopPicker = (labelText: string, noneLabel: string) => (
    <View style={s.field}>
      <Text style={s.label}>{labelText}</Text>
      <View style={s.chipWrap}>
        <Pressable
          style={[
            s.chip,
            workshopId === null && !isAddingWorkshop && s.chipActive,
          ]}
          onPress={() => {
            setWorkshopId(null);
            setWorkshopRate("0");
            setIsAddingWorkshop(false);
          }}
        >
          {workshopId === null && !isAddingWorkshop ? (
            <Ionicons
              name="checkmark"
              size={14}
              color={modalPalette.activeText}
            />
          ) : null}
          <Text
            style={[
              s.chipText,
              workshopId === null && !isAddingWorkshop && s.chipTextActive,
            ]}
          >
            {noneLabel}
          </Text>
        </Pressable>

        {workshops.map((w) => {
          const active = workshopId === w.id && !isAddingWorkshop;
          return (
            <Pressable
              key={w.id}
              style={[s.chip, active && s.chipActive]}
              onPress={() => {
                setWorkshopId(w.id);
                setIsAddingWorkshop(false);
              }}
            >
              {active ? (
                <Ionicons
                  name="checkmark"
                  size={14}
                  color={modalPalette.activeText}
                />
              ) : null}
              <Text style={[s.chipText, active && s.chipTextActive]}>
                {w.name}
              </Text>
            </Pressable>
          );
        })}

        <Pressable
          style={[s.chip, s.addChip, isAddingWorkshop && s.addChipActive]}
          onPress={() => setIsAddingWorkshop((prev) => !prev)}
        >
          <Ionicons name="add" size={14} color={modalPalette.activeText} />
          <Text style={[s.chipText, s.addChipText]}>مشغل جديد</Text>
        </Pressable>
      </View>

      {isAddingWorkshop ? (
        <View style={s.inlineAddRow}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            placeholder="اسم المشغل الجديد..."
            placeholderTextColor={colors.textMuted}
            value={newWorkshopName}
            onChangeText={setNewWorkshopName}
          />
          <Pressable
            style={[
              s.inlineAddBtn,
              (!newWorkshopName.trim() || createWorkshop.isPending) && {
                opacity: 0.5,
              },
            ]}
            disabled={!newWorkshopName.trim() || createWorkshop.isPending}
            onPress={() => {
              const clean = newWorkshopName.trim();
              if (!clean) return;
              createWorkshop.mutate(clean);
            }}
          >
            <Text style={s.inlineAddBtnText}>
              {createWorkshop.isPending ? "..." : "إضافة"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {workshopId ? (
        <View style={s.field}>
          <Text style={s.label}>أجر القطعة (ل.س)</Text>
          <TextInput
            style={[s.input, s.inputCentered]}
            value={workshopRate}
            onChangeText={(v) => setWorkshopRate(digitsOnly(v))}
            keyboardType="number-pad"
            textAlign="center"
          />
        </View>
      ) : null}
    </View>
  );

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
          {/* Header */}
          <View style={s.header}>
            <View style={s.headerTitleWrap}>
              <Text style={s.title} numberOfLines={1}>
                إكمال تلقائي — {targetStep ? STEP_LABELS[targetStep] : ""}
              </Text>
              {previewData ? (
                <Text style={s.subtitle}>
                  راجع التعديلات التي ستُطبّق قبل التأكيد
                </Text>
              ) : null}
            </View>

            <Pressable style={s.closeBtn} disabled={busy} onPress={onClose}>
              <Ionicons name="close" size={18} color={modalPalette.ink} />
            </Pressable>
          </View>

          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!previewData ? (
              <>
                {lastSavedMsg ? (
                  <View style={s.savedBanner}>
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={colors.ok}
                    />
                    <Text style={s.savedBannerText}>{lastSavedMsg}</Text>
                  </View>
                ) : null}

                {/* STEP 1: COLOR */}
                <View style={s.field}>
                  <Text style={s.label}>اختر اللون</Text>

                  <View style={s.chipWrap}>
                    {displayColors.map((color) => {
                      const active = !isAddingColor && selectedColor === color;
                      return (
                        <Pressable
                          key={color}
                          style={[s.chip, active && s.chipActive]}
                          onPress={() => handleSelectColor(color)}
                        >
                          {active ? (
                            <Ionicons
                              name="checkmark"
                              size={14}
                              color={modalPalette.activeText}
                            />
                          ) : null}
                          <View
                            style={[
                              s.dot,
                              { backgroundColor: colorDot(color) },
                            ]}
                          />
                          <Text
                            style={[s.chipText, active && s.chipTextActive]}
                          >
                            {color}
                          </Text>
                        </Pressable>
                      );
                    })}

                    <Pressable
                      style={[
                        s.chip,
                        s.addChip,
                        isAddingColor && s.addChipActive,
                      ]}
                      onPress={handleStartNewColor}
                    >
                      <Ionicons
                        name="add"
                        size={14}
                        color={modalPalette.activeText}
                      />
                      <Text style={[s.chipText, s.addChipText]}>لون جديد</Text>
                    </Pressable>
                  </View>

                  {isAddingColor ? (
                    <TextInput
                      style={s.input}
                      placeholder="اكتب اسم اللون (مثال: كحلي)"
                      placeholderTextColor={colors.textMuted}
                      value={newColor}
                      onChangeText={(txt) => {
                        setNewColor(txt);
                        if (!txt.trim()) {
                          setSelectedSize(null);
                          setNewSize("");
                        }
                      }}
                    />
                  ) : null}
                </View>

                {/* STEP 2: SIZE */}
                {hasColor ? (
                  <View style={s.field}>
                    <Text style={s.label}>اختر المقاس ({resolvedColor})</Text>

                    <View style={s.chipWrap}>
                      {colorLines.map((l) => {
                        const active =
                          !isAddingSize &&
                          selectedSize !== null &&
                          norm(selectedSize) === norm(l.size);
                        const countHint =
                          targetStep === "CUTTING"
                            ? `${l.cutQty}/${l.orderedQty}`
                            : `${l.orderedQty}`;
                        return (
                          <Pressable
                            key={l.id}
                            style={[s.chip, active && s.chipActive]}
                            onPress={() => handleSelectSize(l.size)}
                          >
                            {active ? (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color={modalPalette.activeText}
                              />
                            ) : null}
                            <Text
                              style={[s.chipText, active && s.chipTextActive]}
                            >
                              {l.size} ({countHint})
                            </Text>
                          </Pressable>
                        );
                      })}

                      {colorLines.length === 0 &&
                        suggestedSizes.map((sz) => {
                          const active =
                            !isAddingSize &&
                            selectedSize !== null &&
                            norm(selectedSize) === norm(sz);
                          return (
                            <Pressable
                              key={`suggest-${sz}`}
                              style={[s.chip, active && s.chipActive]}
                              onPress={() => handleSelectSize(sz)}
                            >
                              {active ? (
                                <Ionicons
                                  name="checkmark"
                                  size={14}
                                  color={modalPalette.activeText}
                                />
                              ) : null}
                              <Text
                                style={[s.chipText, active && s.chipTextActive]}
                              >
                                {sz}
                              </Text>
                            </Pressable>
                          );
                        })}

                      <Pressable
                        style={[
                          s.chip,
                          s.addChip,
                          isAddingSize && s.addChipActive,
                        ]}
                        onPress={handleStartNewSize}
                      >
                        <Ionicons
                          name="add"
                          size={14}
                          color={modalPalette.activeText}
                        />
                        <Text style={[s.chipText, s.addChipText]}>
                          مقاس جديد
                        </Text>
                      </Pressable>
                    </View>

                    {isAddingSize ? (
                      <>
                        <TextInput
                          style={[s.input, s.inputCentered]}
                          placeholder="اكتب المقاس (مثال: L أو 42)"
                          placeholderTextColor={colors.textMuted}
                          value={newSize}
                          onChangeText={setNewSize}
                          textAlign="center"
                        />

                        {colorLines.length > 0 && suggestedSizes.length > 0 ? (
                          <View style={s.suggestWrap}>
                            <Text style={s.suggestLabel}>
                              مقاسات أخرى بالطلب:
                            </Text>
                            <View style={s.chipWrap}>
                              {suggestedSizes.map((sz) => (
                                <Pressable
                                  key={`extra-${sz}`}
                                  style={s.suggestChip}
                                  onPress={() => handleSelectSize(sz)}
                                >
                                  <Text style={s.suggestChipText}>{sz}</Text>
                                </Pressable>
                              ))}
                            </View>
                          </View>
                        ) : null}
                      </>
                    ) : null}
                  </View>
                ) : null}

                {/* STEP 3: QUANTITY, WORKSHOP & NOTE */}
                {hasSize ? (
                  <>
                    {targetStep === "IRONING" ? (
                      <View style={s.field}>
                        <Text style={s.label}>المرحلة الفرعية</Text>
                        <View style={s.modeRow}>
                          {(
                            [
                              { key: "IRONING", label: "الكوي" },
                              {
                                key: "PACKAGING",
                                label: "الامبلاج (يشمل الكوي)",
                              },
                            ] as const
                          ).map((opt) => {
                            const active = ironingSubStage === opt.key;
                            return (
                              <Pressable
                                key={opt.key}
                                style={[s.modeBtn, active && s.modeBtnActive]}
                                onPress={() => setIroningSubStage(opt.key)}
                              >
                                {active ? (
                                  <Ionicons
                                    name="checkmark"
                                    size={14}
                                    color={modalPalette.activeText}
                                  />
                                ) : null}
                                <Text
                                  style={[
                                    s.modeText,
                                    active && s.modeTextActive,
                                  ]}
                                >
                                  {opt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}

                    <View style={s.field}>
                      <Text style={s.label}>
                        العدد المطلوب ({resolvedColor} - {resolvedSize}
                        {!matchedExistingLine ? " · جديد" : ""})
                      </Text>
                      <TextInput
                        style={[s.input, s.inputCentered]}
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                        value={quantity}
                        onChangeText={(v) => setQuantity(digitsOnly(v))}
                        keyboardType="number-pad"
                        textAlign="center"
                      />
                    </View>

                    {targetStep === "WORKSHOP"
                      ? renderWorkshopPicker(
                          "اختر المشغل المسؤول (اختياري)",
                          "بدون مشغل (متوفر للإرسال)",
                        )
                      : null}

                    <View style={s.field}>
                      <Text style={s.label}>ملاحظة (اختياري)</Text>
                      <TextInput
                        style={s.input}
                        placeholder="سبب الإدخال المباشر..."
                        placeholderTextColor={colors.textMuted}
                        value={note}
                        onChangeText={setNote}
                      />
                    </View>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <View style={s.summaryBanner}>
                  <Text style={s.summaryBannerTitle}>
                    {previewData.line.color} — مقاس {previewData.line.size} (
                    {previewData.quantity} قطعة)
                  </Text>
                </View>

                <View style={s.field}>
                  <Text style={s.label}>العمليات التي ستُنفّذ تلقائياً</Text>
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

                {previewData.needsWorkshopSelection
                  ? renderWorkshopPicker(
                      previewData.targetStep === "WORKSHOP"
                        ? "اختر المشغل المسؤول"
                        : "المشغل لمرحلة الخياطة السابقة (اختياري)",
                      previewData.targetStep === "WORKSHOP"
                        ? "بدون مشغل (متوفر للإرسال)"
                        : "إدخال مباشر (أجر 0)",
                    )
                  : null}

                {previewData.warnings.length > 0 ? (
                  <View style={s.warnBox}>
                    {previewData.warnings.map((w, i) => (
                      <Text key={i} style={s.warnText}>
                        • {w}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={s.footerCol}>
            {!previewData ? (
              <View style={s.footerRow}>
                <Pressable
                  style={[s.primaryBtn, !canPreview && { opacity: 0.5 }]}
                  disabled={!canPreview}
                  onPress={() => previewMutation.mutate()}
                >
                  {previewMutation.isPending ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons
                        name="checkmark-done-outline"
                        size={17}
                        color="#FFFFFF"
                      />
                      <Text style={s.primaryBtnText}>
                        معاينة الإكمال التلقائي
                      </Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  style={s.secondaryBtn}
                  disabled={busy}
                  onPress={onClose}
                >
                  <Text style={s.secondaryBtnText}>إلغاء</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={s.footerRow}>
                  <Pressable
                    style={[
                      s.primaryBtn,
                      commitMutation.isPending && { opacity: 0.5 },
                    ]}
                    disabled={commitMutation.isPending}
                    onPress={() => commitMutation.mutate({ keepOpen: false })}
                  >
                    {commitMutation.isPending && commitMode === "CLOSE" ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark-outline"
                          size={18}
                          color="#FFFFFF"
                        />
                        <Text style={s.primaryBtnText}>تأكيد وحفظ الكل</Text>
                      </>
                    )}
                  </Pressable>

                  <Pressable
                    style={s.secondaryBtn}
                    disabled={commitMutation.isPending}
                    onPress={() => setPreviewData(null)}
                  >
                    <Text style={s.secondaryBtnText}>تعديل</Text>
                  </Pressable>
                </View>

                <Pressable
                  style={[
                    s.saveAnotherBtn,
                    commitMutation.isPending && { opacity: 0.5 },
                  ]}
                  disabled={commitMutation.isPending}
                  onPress={() => commitMutation.mutate({ keepOpen: true })}
                >
                  {commitMutation.isPending && commitMode === "ANOTHER" ? (
                    <ActivityIndicator
                      color={modalPalette.activeText}
                      size="small"
                    />
                  ) : (
                    <>
                      <Ionicons
                        name="add-circle-outline"
                        size={17}
                        color={modalPalette.activeText}
                      />
                      <Text style={s.saveAnotherBtnText}>
                        حفظ وإضافة مقاس آخر لنفس اللون
                      </Text>
                    </>
                  )}
                </Pressable>
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
