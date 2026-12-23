import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery } from "@tanstack/react-query";

import { OrderStepType } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import {
  ExportStepPdfPayload,
  StepPdfOptionItem,
  exportStepToPdf,
  fetchStepPdfOptions,
} from "@/lib/export-step-pdf";
import { STEP_LABELS } from "@/lib/step-labels";
import { colors, fonts, radius, rtl, spacing } from "@/styles/theme";

interface StepPdfExportModalProps {
  visible: boolean;
  orderId: string;
  stepType: OrderStepType | null;
  onClose: () => void;
}

function toggleInList(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value];
}

/** Sends `undefined` when all available options are selected so the PDF stays clean. */
function toOptionalFilter(selected: string[], allValues: string[]) {
  if (allValues.length === 0 || selected.length === allValues.length) {
    return undefined;
  }
  return selected;
}

export function StepPdfExportModal({
  visible,
  orderId,
  stepType,
  onClose,
}: StepPdfExportModalProps) {
  const {
    data: opts,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["step-pdf-options", orderId, stepType],
    queryFn: () => fetchStepPdfOptions(orderId, stepType!),
    enabled: visible && Boolean(orderId) && Boolean(stepType),
    retry: false,
  });

  // Multi-select filter states
  const [colorsSel, setColorsSel] = useState<string[]>([]);
  const [sizesSel, setSizesSel] = useState<string[]>([]);
  const [workshopsSel, setWorkshopsSel] = useState<string[]>([]);
  const [sectionsSel, setSectionsSel] = useState<string[]>([]);
  const [batchStatus, setBatchStatus] = useState<"ALL" | "OPEN" | "COMPLETED">(
    "ALL",
  );
  const [fabricsSel, setFabricsSel] = useState<string[]>([]);
  const [accessoriesSel, setAccessoriesSel] = useState<string[]>([]);
  const [patternsSel, setPatternsSel] = useState<string[]>([]);
  const [samplesSel, setSamplesSel] = useState<string[]>([]);
  const [sampleStatusesSel, setSampleStatusesSel] = useState<string[]>([]);
  const [ironingStagesSel, setIroningStagesSel] = useState<string[]>([]);

  // Display toggles
  const [includeStepNote, setIncludeStepNote] = useState(true);
  const [includeHolds, setIncludeHolds] = useState(true);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [includeFiles, setIncludeFiles] = useState(true);
  const [includeDimensions, setIncludeDimensions] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [includeRollColumns, setIncludeRollColumns] = useState(true);
  const [includeCompleted, setIncludeCompleted] = useState(true);
  const [includeDoneSummary, setIncludeDoneSummary] = useState(true);
  const [includeDates, setIncludeDates] = useState(true);
  const [includeWorkshopSummary, setIncludeWorkshopSummary] = useState(true);
  const [includeRejected, setIncludeRejected] = useState(true);
  const [includeDeliverySummary, setIncludeDeliverySummary] = useState(true);
  const [includeDeliveryLogs, setIncludeDeliveryLogs] = useState(true);
  const [includeReturnLogs, setIncludeReturnLogs] = useState(true);
  const [includeOnlyIncomplete, setIncludeOnlyIncomplete] = useState(false);

  // Hydrate defaults whenever options load for a newly opened step
  useEffect(() => {
    if (!opts) return;
    setColorsSel(opts.colors);
    setSizesSel(opts.sizes);
    setWorkshopsSel(opts.workshops.map((w) => w.value));
    setSectionsSel(opts.sections.map((s) => s.value));
    setBatchStatus("ALL");
    setFabricsSel(opts.fabrics.map((f) => f.value));
    setAccessoriesSel(opts.accessories.map((a) => a.value));
    setPatternsSel(opts.patterns.map((p) => p.value));
    setSamplesSel(opts.samples.map((s) => s.value));
    setSampleStatusesSel(opts.sampleStatuses.map((s) => s.value));
    setIroningStagesSel(opts.ironingStages.map((s) => s.value));

    setIncludeStepNote(true);
    setIncludeHolds(true);
    setIncludePhotos(true);
    setIncludeFiles(true);
    setIncludeDimensions(true);
    setIncludeNotes(true);
    setIncludeRollColumns(true);
    setIncludeCompleted(true);
    setIncludeDoneSummary(true);
    setIncludeDates(true);
    setIncludeWorkshopSummary(true);
    setIncludeRejected(true);
    setIncludeDeliverySummary(true);
    setIncludeDeliveryLogs(true);
    setIncludeReturnLogs(true);
    setIncludeOnlyIncomplete(false);
  }, [opts]);

  const exportMutation = useMutation({
    mutationFn: () => {
      if (!stepType || !opts) {
        throw new Error("بيانات المرحلة غير متوفرة");
      }

      const payload: ExportStepPdfPayload = {
        includeStepNote,
        includeHolds,
        includeNotes,
      };

      if (stepType === "PATTERN") {
        payload.patternIds = toOptionalFilter(
          patternsSel,
          opts.patterns.map((p) => p.value),
        );
        payload.includePhotos = includePhotos;
        payload.includeFiles = includeFiles;
        payload.includeDimensions = includeDimensions;
      } else if (stepType === "SAMPLE") {
        payload.sampleIds = toOptionalFilter(
          samplesSel,
          opts.samples.map((s) => s.value),
        );
        payload.sampleStatuses = toOptionalFilter(
          sampleStatusesSel,
          opts.sampleStatuses.map((s) => s.value),
        ) as ExportStepPdfPayload["sampleStatuses"];
        payload.includePhotos = includePhotos;
        payload.includeDates = includeDates;
      } else if (stepType === "CLOTH") {
        payload.fabricIds = toOptionalFilter(
          fabricsSel,
          opts.fabrics.map((f) => f.value),
        );
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.sizes = toOptionalFilter(sizesSel, opts.sizes);
        payload.includeRollColumns = includeRollColumns;
      } else if (stepType === "ACCESSORIES") {
        payload.accessoryIds = toOptionalFilter(
          accessoriesSel,
          opts.accessories.map((a) => a.value),
        );
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.includeCompleted = includeCompleted;
        payload.includeDoneSummary = includeDoneSummary;
      } else if (stepType === "CUTTING") {
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.sizes = toOptionalFilter(sizesSel, opts.sizes);
        payload.includeDates = includeDates;
        payload.includeOnlyIncomplete = includeOnlyIncomplete;
      } else if (stepType === "WORKSHOP") {
        payload.sections = toOptionalFilter(
          sectionsSel,
          opts.sections.map((s) => s.value),
        ) as ExportStepPdfPayload["sections"];
        payload.workshopIds = toOptionalFilter(
          workshopsSel,
          opts.workshops.map((w) => w.value),
        );
        payload.batchStatus = batchStatus;
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.sizes = toOptionalFilter(sizesSel, opts.sizes);
        payload.includeDates = includeDates;
        payload.includeWorkshopSummary = includeWorkshopSummary;
      } else if (stepType === "IRONING") {
        payload.ironingStages = toOptionalFilter(
          ironingStagesSel,
          opts.ironingStages.map((s) => s.value),
        ) as ExportStepPdfPayload["ironingStages"];
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.sizes = toOptionalFilter(sizesSel, opts.sizes);
        payload.includeOnlyIncomplete = includeOnlyIncomplete;
      } else if (stepType === "ACCESSORY_FITTING") {
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.sizes = toOptionalFilter(sizesSel, opts.sizes);
        payload.includeOnlyIncomplete = includeOnlyIncomplete;
      } else if (stepType === "FINAL_CHECK") {
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.sizes = toOptionalFilter(sizesSel, opts.sizes);
        payload.includeRejected = includeRejected;
        payload.includeOnlyIncomplete = includeOnlyIncomplete;
      } else if (stepType === "DELIVERY") {
        payload.colors = toOptionalFilter(colorsSel, opts.colors);
        payload.sizes = toOptionalFilter(sizesSel, opts.sizes);
        payload.includeDeliverySummary = includeDeliverySummary;
        payload.includeDeliveryLogs = includeDeliveryLogs;
        payload.includeReturnLogs = includeReturnLogs;
        payload.includeOnlyIncomplete = includeOnlyIncomplete;
      }

      return exportStepToPdf(orderId, stepType, payload);
    },
    onSuccess: () => {
      onClose();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر التصدير",
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "حدث خطأ أثناء إنشاء ملف PDF",
      );
    },
  });

  const hasEmptyRequiredGroup = Boolean(
    opts &&
    stepType &&
    ((stepType === "PATTERN" &&
      opts.patterns.length > 0 &&
      patternsSel.length === 0) ||
      (stepType === "SAMPLE" &&
        ((opts.samples.length > 0 && samplesSel.length === 0) ||
          sampleStatusesSel.length === 0)) ||
      (stepType === "CLOTH" &&
        opts.fabrics.length > 0 &&
        fabricsSel.length === 0) ||
      (stepType === "ACCESSORIES" &&
        opts.accessories.length > 0 &&
        accessoriesSel.length === 0) ||
      (stepType === "WORKSHOP" &&
        ((opts.workshops.length > 0 && workshopsSel.length === 0) ||
          (opts.sections.length > 0 && sectionsSel.length === 0))) ||
      (stepType === "IRONING" && ironingStagesSel.length === 0) ||
      ([
        "CLOTH",
        "CUTTING",
        "WORKSHOP",
        "IRONING",
        "ACCESSORY_FITTING",
        "FINAL_CHECK",
        "DELIVERY",
      ].includes(stepType) &&
        ((opts.colors.length > 0 && colorsSel.length === 0) ||
          (opts.sizes.length > 0 && sizesSel.length === 0)))),
  );

  const renderChipGroup = (
    title: string,
    items: StepPdfOptionItem[],
    selected: string[],
    setSelected: (next: string[]) => void,
  ) => {
    if (items.length === 0) return null;
    const allSelected = selected.length === items.length;
    return (
      <View style={s.section}>
        <View style={s.sectionHead}>
          <Text style={s.sectionTitle}>
            {title} ({selected.length}/{items.length})
          </Text>
          <Pressable
            onPress={() =>
              setSelected(allSelected ? [] : items.map((i) => i.value))
            }
          >
            <Text style={s.toggleAllText}>
              {allSelected ? "إلغاء الكل" : "تحديد الكل"}
            </Text>
          </Pressable>
        </View>
        <View style={s.chipWrap}>
          {items.map((it) => {
            const active = selected.includes(it.value);
            return (
              <Pressable
                key={it.value}
                style={[s.chip, active && s.chipActive]}
                onPress={() => setSelected(toggleInList(selected, it.value))}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>
                  {it.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };

  const renderToggle = (
    label: string,
    value: boolean,
    onChange: (v: boolean) => void,
  ) => (
    <View style={s.toggleRow}>
      <Text style={s.toggleLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: "#CBD5E1", true: "#93C5FD" }}
        thumbColor={value ? colors.primary : "#F8FAFC"}
      />
    </View>
  );

  const showColors =
    stepType !== null &&
    stepType !== "PATTERN" &&
    stepType !== "SAMPLE" &&
    (opts?.colors.length ?? 0) > 0;
  const showSizes =
    stepType !== null &&
    stepType !== "PATTERN" &&
    stepType !== "SAMPLE" &&
    stepType !== "ACCESSORIES" &&
    (opts?.sizes.length ?? 0) > 0;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => !exportMutation.isPending && onClose()}
    >
      <View style={s.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => !exportMutation.isPending && onClose()}
        />

        <View style={s.sheet}>
          {/* Header */}
          <View style={s.header}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>
                تصدير PDF — {stepType ? STEP_LABELS[stepType] : ""}
              </Text>
              <Text style={s.subtitle}>
                اختر البيانات التي تريد تضمينها في الملف
              </Text>
            </View>
            <Pressable
              style={s.closeBtn}
              disabled={exportMutation.isPending}
              onPress={onClose}
            >
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          {isLoading ? (
            <ActivityIndicator
              style={{ marginVertical: 40 }}
              size="large"
              color={colors.primary}
            />
          ) : isError || !opts || !stepType ? (
            <View style={{ padding: 24, alignItems: "center", gap: 12 }}>
              <Text style={s.warnText}>
                {error instanceof ApiError
                  ? `خطأ ${error.status}: ${error.message}`
                  : error instanceof Error
                    ? error.message
                    : "تعذر تحميل خيارات التصدير"}
              </Text>
              <Pressable
                style={[s.exportBtn, { flex: 0, paddingHorizontal: 20 }]}
                onPress={() => refetch()}
              >
                <Text style={s.exportBtnText}>إعادة المحاولة</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              style={s.scroll}
              contentContainerStyle={s.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Step-specific entity filters */}
              {stepType === "PATTERN"
                ? renderChipGroup(
                    "نسخ الباترون",
                    opts.patterns,
                    patternsSel,
                    setPatternsSel,
                  )
                : null}

              {stepType === "SAMPLE" ? (
                <>
                  {renderChipGroup(
                    "المحاولات",
                    opts.samples,
                    samplesSel,
                    setSamplesSel,
                  )}
                  {renderChipGroup(
                    "الحالة",
                    opts.sampleStatuses,
                    sampleStatusesSel,
                    setSampleStatusesSel,
                  )}
                </>
              ) : null}

              {stepType === "CLOTH"
                ? renderChipGroup(
                    "الأقمشة",
                    opts.fabrics,
                    fabricsSel,
                    setFabricsSel,
                  )
                : null}

              {stepType === "ACCESSORIES"
                ? renderChipGroup(
                    "الإكسسوارات",
                    opts.accessories,
                    accessoriesSel,
                    setAccessoriesSel,
                  )
                : null}

              {stepType === "WORKSHOP" ? (
                <>
                  {renderChipGroup(
                    "القسم",
                    opts.sections,
                    sectionsSel,
                    setSectionsSel,
                  )}
                  {renderChipGroup(
                    "المشاغل",
                    opts.workshops,
                    workshopsSel,
                    setWorkshopsSel,
                  )}
                  <View style={s.section}>
                    <Text style={s.sectionTitle}>حالة الدفعات</Text>
                    <View style={s.chipWrap}>
                      {(
                        [
                          { value: "ALL", label: "الكل" },
                          { value: "OPEN", label: "قيد العمل فقط" },
                          { value: "COMPLETED", label: "المكتملة فقط" },
                        ] as const
                      ).map((opt) => {
                        const active = batchStatus === opt.value;
                        return (
                          <Pressable
                            key={opt.value}
                            style={[s.chip, active && s.chipActive]}
                            onPress={() => setBatchStatus(opt.value)}
                          >
                            <Text
                              style={[s.chipText, active && s.chipTextActive]}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </>
              ) : null}

              {stepType === "IRONING"
                ? renderChipGroup(
                    "الأقسام الفرعية",
                    opts.ironingStages,
                    ironingStagesSel,
                    setIroningStagesSel,
                  )
                : null}

              {/* Shared Color & Size Filters */}
              {showColors
                ? renderChipGroup(
                    "الألوان",
                    opts.colors.map((c) => ({ value: c, label: c })),
                    colorsSel,
                    setColorsSel,
                  )
                : null}

              {showSizes
                ? renderChipGroup(
                    "المقاسات",
                    opts.sizes.map((sz) => ({ value: sz, label: sz })),
                    sizesSel,
                    setSizesSel,
                  )
                : null}

              {/* Display Toggles */}
              <View style={s.section}>
                <Text style={s.sectionTitle}>خيارات العرض</Text>
                <View style={s.togglesCard}>
                  {opts.hasStepNote
                    ? renderToggle(
                        "إظهار ملاحظة المرحلة",
                        includeStepNote,
                        setIncludeStepNote,
                      )
                    : null}

                  {opts.openHoldsCount > 0
                    ? renderToggle(
                        `إظهار المعلقات المفتوحة (${opts.openHoldsCount})`,
                        includeHolds,
                        setIncludeHolds,
                      )
                    : null}

                  {stepType === "PATTERN" ? (
                    <>
                      {renderToggle(
                        "الأبعاد (القياس، الطول، العرض، المد)",
                        includeDimensions,
                        setIncludeDimensions,
                      )}
                      {renderToggle(
                        "الصور المرفقة",
                        includePhotos,
                        setIncludePhotos,
                      )}
                      {renderToggle(
                        "ملفات الباترون (.plt / .zip)",
                        includeFiles,
                        setIncludeFiles,
                      )}
                      {renderToggle("الملاحظات", includeNotes, setIncludeNotes)}
                    </>
                  ) : null}

                  {stepType === "SAMPLE" ? (
                    <>
                      {renderToggle(
                        "الصور المرفقة",
                        includePhotos,
                        setIncludePhotos,
                      )}
                      {renderToggle(
                        "ملاحظات الفحص والزبون",
                        includeNotes,
                        setIncludeNotes,
                      )}
                      {renderToggle(
                        "تاريخ المحاولة",
                        includeDates,
                        setIncludeDates,
                      )}
                    </>
                  ) : null}

                  {stepType === "CLOTH"
                    ? renderToggle(
                        "أعمدة الرول والوزن والطول",
                        includeRollColumns,
                        setIncludeRollColumns,
                      )
                    : null}

                  {stepType === "ACCESSORIES" ? (
                    <>
                      {renderToggle(
                        "إظهار البنود المكتملة",
                        includeCompleted,
                        setIncludeCompleted,
                      )}
                      {!includeCompleted
                        ? renderToggle(
                            "إظهار سطر ملخص المكتمل",
                            includeDoneSummary,
                            setIncludeDoneSummary,
                          )
                        : null}
                      {renderToggle("الملاحظات", includeNotes, setIncludeNotes)}
                    </>
                  ) : null}

                  {stepType === "CUTTING" ? (
                    <>
                      {renderToggle(
                        "عمود تاريخ آخر قص",
                        includeDates,
                        setIncludeDates,
                      )}
                      {renderToggle(
                        "إظهار غير المكتمل فقط",
                        includeOnlyIncomplete,
                        setIncludeOnlyIncomplete,
                      )}
                    </>
                  ) : null}

                  {stepType === "WORKSHOP" ? (
                    <>
                      {renderToggle(
                        "جدول ملخص المشاغل",
                        includeWorkshopSummary,
                        setIncludeWorkshopSummary,
                      )}
                      {renderToggle(
                        "عمود تاريخ الاستلام",
                        includeDates,
                        setIncludeDates,
                      )}
                      {renderToggle(
                        "ملاحظات الدفعات",
                        includeNotes,
                        setIncludeNotes,
                      )}
                    </>
                  ) : null}

                  {stepType === "IRONING" || stepType === "ACCESSORY_FITTING"
                    ? renderToggle(
                        "إظهار غير المكتمل فقط",
                        includeOnlyIncomplete,
                        setIncludeOnlyIncomplete,
                      )
                    : null}

                  {stepType === "FINAL_CHECK" ? (
                    <>
                      {renderToggle(
                        "إظهار القطع المرفوضة",
                        includeRejected,
                        setIncludeRejected,
                      )}
                      {renderToggle(
                        "إظهار غير المكتمل فقط",
                        includeOnlyIncomplete,
                        setIncludeOnlyIncomplete,
                      )}
                    </>
                  ) : null}

                  {stepType === "DELIVERY" ? (
                    <>
                      {renderToggle(
                        "جدول ملخص التسليم",
                        includeDeliverySummary,
                        setIncludeDeliverySummary,
                      )}
                      {renderToggle(
                        "سجل التسليمات",
                        includeDeliveryLogs,
                        setIncludeDeliveryLogs,
                      )}
                      {renderToggle(
                        "سجل المرتجعات",
                        includeReturnLogs,
                        setIncludeReturnLogs,
                      )}
                      {renderToggle(
                        "الملاحظات والأسباب",
                        includeNotes,
                        setIncludeNotes,
                      )}
                    </>
                  ) : null}
                </View>
              </View>

              {hasEmptyRequiredGroup ? (
                <Text style={s.warnText}>
                  يرجى تحديد عنصر واحد على الأقل من كل مجموعة مفلترة
                </Text>
              ) : null}
            </ScrollView>
          )}

          {/* Footer Actions */}
          <View style={s.footer}>
            <Pressable
              style={[
                s.exportBtn,
                (exportMutation.isPending ||
                  isLoading ||
                  hasEmptyRequiredGroup) && { opacity: 0.5 },
              ]}
              disabled={
                exportMutation.isPending || isLoading || hasEmptyRequiredGroup
              }
              onPress={() => exportMutation.mutate()}
            >
              {exportMutation.isPending ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons
                    name="document-text-outline"
                    size={17}
                    color="#FFFFFF"
                  />
                  <Text style={s.exportBtnText}>تصدير PDF</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={s.cancelBtn}
              disabled={exportMutation.isPending}
              onPress={onClose}
            >
              <Text style={s.cancelBtnText}>إلغاء</Text>
            </Pressable>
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
    paddingVertical: 28,
  },
  sheet: {
    maxHeight: "88%",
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
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: "#F7F9FC",
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 16,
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
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  section: {
    gap: 8,
  },
  sectionHead: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  toggleAllText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  chipWrap: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: "#DBEAFE",
    borderWidth: 1,
    borderColor: "rgba(52, 125, 181, 0.22)",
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
  togglesCard: {
    backgroundColor: "#F7F9FC",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  toggleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#E8EFF6",
  },
  toggleLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textBody,
    writingDirection: "rtl",
  },
  warnText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.dangerText,
    textAlign: "center",
  },
  footer: {
    flexDirection: rtl.row,
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: "#FFFFFF",
  },
  exportBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    backgroundColor: colors.primary,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  exportBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  cancelBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: "#F5F6F6",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: "rgba(51, 51, 51, 0.72)",
  },
});
