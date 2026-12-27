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
import {
  pdfModalPalette,
  styles as s,
} from "@/styles/step-pdf-export-modal.styles";
import { colors } from "@/styles/theme";

interface StepPdfExportModalProps {
  visible: boolean;
  orderId: string;
  stepType: OrderStepType | null;
  onClose: () => void;
}

interface ToggleItem {
  key: string;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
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
    setSectionsSel(opts.sections.map((sec) => sec.value));
    setBatchStatus("ALL");
    setFabricsSel(opts.fabrics.map((f) => f.value));
    setAccessoriesSel(opts.accessories.map((a) => a.value));
    setPatternsSel(opts.patterns.map((p) => p.value));
    setSamplesSel(opts.samples.map((sm) => sm.value));
    setSampleStatusesSel(opts.sampleStatuses.map((st) => st.value));
    setIroningStagesSel(opts.ironingStages.map((ir) => ir.value));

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
          opts.samples.map((sm) => sm.value),
        );
        payload.sampleStatuses = toOptionalFilter(
          sampleStatusesSel,
          opts.sampleStatuses.map((st) => st.value),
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
          opts.sections.map((sec) => sec.value),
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
          opts.ironingStages.map((ir) => ir.value),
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
                {active ? (
                  <Ionicons
                    name="checkmark"
                    size={14}
                    color={pdfModalPalette.activeText}
                  />
                ) : null}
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

  const buildVisibleToggles = (): ToggleItem[] => {
    if (!opts || !stepType) return [];
    const list: ToggleItem[] = [];

    if (opts.hasStepNote) {
      list.push({
        key: "stepNote",
        label: "إظهار ملاحظة المرحلة",
        value: includeStepNote,
        onChange: setIncludeStepNote,
      });
    }
    if (opts.openHoldsCount > 0) {
      list.push({
        key: "holds",
        label: `إظهار المعلقات المفتوحة (${opts.openHoldsCount})`,
        value: includeHolds,
        onChange: setIncludeHolds,
      });
    }

    if (stepType === "PATTERN") {
      list.push(
        {
          key: "dims",
          label: "الأبعاد (القياس، الطول، العرض، المد)",
          value: includeDimensions,
          onChange: setIncludeDimensions,
        },
        {
          key: "photos",
          label: "الصور المرفقة",
          value: includePhotos,
          onChange: setIncludePhotos,
        },
        {
          key: "files",
          label: "ملفات الباترون (.plt / .zip)",
          value: includeFiles,
          onChange: setIncludeFiles,
        },
        {
          key: "notes",
          label: "الملاحظات",
          value: includeNotes,
          onChange: setIncludeNotes,
        },
      );
    } else if (stepType === "SAMPLE") {
      list.push(
        {
          key: "photos",
          label: "الصور المرفقة",
          value: includePhotos,
          onChange: setIncludePhotos,
        },
        {
          key: "notes",
          label: "ملاحظات الفحص والزبون",
          value: includeNotes,
          onChange: setIncludeNotes,
        },
        {
          key: "dates",
          label: "تاريخ المحاولة",
          value: includeDates,
          onChange: setIncludeDates,
        },
      );
    } else if (stepType === "CLOTH") {
      list.push({
        key: "rolls",
        label: "أعمدة الرول والوزن والطول",
        value: includeRollColumns,
        onChange: setIncludeRollColumns,
      });
    } else if (stepType === "ACCESSORIES") {
      list.push({
        key: "completed",
        label: "إظهار البنود المكتملة",
        value: includeCompleted,
        onChange: setIncludeCompleted,
      });
      if (!includeCompleted) {
        list.push({
          key: "doneSummary",
          label: "إظهار سطر ملخص المكتمل",
          value: includeDoneSummary,
          onChange: setIncludeDoneSummary,
        });
      }
      list.push({
        key: "notes",
        label: "الملاحظات",
        value: includeNotes,
        onChange: setIncludeNotes,
      });
    } else if (stepType === "CUTTING") {
      list.push(
        {
          key: "dates",
          label: "عمود تاريخ آخر قص",
          value: includeDates,
          onChange: setIncludeDates,
        },
        {
          key: "incomplete",
          label: "إظهار غير المكتمل فقط",
          value: includeOnlyIncomplete,
          onChange: setIncludeOnlyIncomplete,
        },
      );
    } else if (stepType === "WORKSHOP") {
      list.push(
        {
          key: "workshopSummary",
          label: "جدول ملخص المشاغل",
          value: includeWorkshopSummary,
          onChange: setIncludeWorkshopSummary,
        },
        {
          key: "dates",
          label: "عمود تاريخ الاستلام",
          value: includeDates,
          onChange: setIncludeDates,
        },
        {
          key: "notes",
          label: "ملاحظات الدفعات",
          value: includeNotes,
          onChange: setIncludeNotes,
        },
      );
    } else if (stepType === "IRONING" || stepType === "ACCESSORY_FITTING") {
      list.push({
        key: "incomplete",
        label: "إظهار غير المكتمل فقط",
        value: includeOnlyIncomplete,
        onChange: setIncludeOnlyIncomplete,
      });
    } else if (stepType === "FINAL_CHECK") {
      list.push(
        {
          key: "rejected",
          label: "إظهار القطع المرفوضة",
          value: includeRejected,
          onChange: setIncludeRejected,
        },
        {
          key: "incomplete",
          label: "إظهار غير المكتمل فقط",
          value: includeOnlyIncomplete,
          onChange: setIncludeOnlyIncomplete,
        },
      );
    } else if (stepType === "DELIVERY") {
      list.push(
        {
          key: "deliverySummary",
          label: "جدول ملخص التسليم",
          value: includeDeliverySummary,
          onChange: setIncludeDeliverySummary,
        },
        {
          key: "deliveryLogs",
          label: "سجل التسليمات",
          value: includeDeliveryLogs,
          onChange: setIncludeDeliveryLogs,
        },
        {
          key: "returnLogs",
          label: "سجل المرتجعات",
          value: includeReturnLogs,
          onChange: setIncludeReturnLogs,
        },
        {
          key: "notes",
          label: "الملاحظات والأسباب",
          value: includeNotes,
          onChange: setIncludeNotes,
        },
      );
    }

    return list;
  };

  const visibleToggles = buildVisibleToggles();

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
            <View style={s.headerRight}>
              <View style={s.titleRow}>
                <View style={s.accentBar} />
                <Text style={s.title} numberOfLines={1}>
                  تصدير PDF — {stepType ? STEP_LABELS[stepType] : ""}
                </Text>
              </View>
              <Text style={s.subtitle}>
                اختر البيانات التي تريد تضمينها في الملف
              </Text>
            </View>

            <Pressable
              style={s.closeBtn}
              disabled={exportMutation.isPending}
              onPress={onClose}
            >
              <Ionicons name="close" size={18} color={pdfModalPalette.label} />
            </Pressable>
          </View>

          {isLoading ? (
            <ActivityIndicator
              style={s.loader}
              size="large"
              color={colors.primary}
            />
          ) : isError || !opts || !stepType ? (
            <View style={s.errorWrap}>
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
                            {active ? (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color={pdfModalPalette.activeText}
                              />
                            ) : null}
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
              {visibleToggles.length > 0 ? (
                <View style={s.section}>
                  <Text style={s.sectionTitle}>خيارات العرض</Text>
                  <View style={s.togglesCard}>
                    {visibleToggles.map((item, idx) => (
                      <View
                        key={item.key}
                        style={[
                          s.toggleRow,
                          idx < visibleToggles.length - 1 && s.toggleRowBorder,
                        ]}
                      >
                        <Text style={s.toggleLabel}>{item.label}</Text>
                        <Switch
                          value={item.value}
                          onValueChange={item.onChange}
                          trackColor={{
                            false: pdfModalPalette.switchTrackOff,
                            true: pdfModalPalette.switchTrackOn,
                          }}
                          thumbColor={
                            item.value
                              ? pdfModalPalette.switchThumbOn
                              : pdfModalPalette.switchThumbOff
                          }
                        />
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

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
