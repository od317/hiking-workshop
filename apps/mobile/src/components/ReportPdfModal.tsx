import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { File as FSFile, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import {
  FabricsReportResponse,
  OrderStepType,
  ReportsOverviewResponse,
  WorkshopsReportResponse,
} from "@/lib/api";
import { apiFetchBytes } from "@/lib/api-client";
import { PDF_MODAL_PALETTE, styles } from "@/styles/report-pdf-modal.styles";

type PdfWorkshopStage = "ALL" | "SEWING" | "BUTTONHOLES" | "ACCESSORIES";
type PdfOrientation = "portrait" | "landscape";
type PdfDensity = "normal" | "compact";

interface ReportPdfOptions {
  title: string;
  notes: string;
  includeFiltersSummary: boolean;
  includeKpis: boolean;

  includeSteps: boolean;
  includeStepModels: boolean;
  selectedStepKeys: OrderStepType[];

  includeFabrics: boolean;
  includeFabricColors: boolean;
  includeFabricModels: boolean;
  selectedFabricKeys: string[];

  includeWorkshops: boolean;
  includeWorkshopModels: boolean;
  includeWorkshopLines: boolean;
  workshopStage: PdfWorkshopStage;
  selectedWorkshopIds: string[];

  orientation: PdfOrientation;
  density: PdfDensity;
}

export interface ReportPdfModalProps {
  visible: boolean;
  onClose: () => void;
  activeTab: "STEPS" | "FABRICS" | "WORKSHOPS";
  fromYmd: string;
  toYmd: string;
  stepsParam: string;
  search: string;
  currentWsStage: PdfWorkshopStage;
  overviewData?: ReportsOverviewResponse;
  fabricsData?: FabricsReportResponse;
  workshopsData?: WorkshopsReportResponse;
  ensureData: (needs: { fabrics: boolean; workshops: boolean }) => Promise<{
    overview?: ReportsOverviewResponse;
    fabrics?: FabricsReportResponse;
    workshops?: WorkshopsReportResponse;
  }>;
}

const makeDefaults = (
  activeTab: "STEPS" | "FABRICS" | "WORKSHOPS",
  wsStage: PdfWorkshopStage,
): ReportPdfOptions => ({
  title: "تقرير الإنجاز",
  notes: "",
  includeFiltersSummary: true,
  includeKpis: true,
  includeSteps: true,
  includeStepModels: true,
  selectedStepKeys: [],
  includeFabrics: activeTab === "FABRICS",
  includeFabricColors: true,
  includeFabricModels: false,
  selectedFabricKeys: [],
  includeWorkshops: activeTab === "WORKSHOPS",
  includeWorkshopModels: true,
  includeWorkshopLines: false,
  workshopStage: wsStage,
  selectedWorkshopIds: [],
  orientation: "portrait",
  density: "normal",
});

function fmtYmd(ymd: string): string {
  const parts = ymd.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : ymd;
}

export function ReportPdfModal({
  visible,
  onClose,
  activeTab,
  fromYmd,
  toYmd,
  stepsParam,
  search,
  currentWsStage,
  overviewData,
  fabricsData,
  workshopsData,
  ensureData,
}: ReportPdfModalProps) {
  const [opts, setOpts] = useState<ReportPdfOptions>(() =>
    makeDefaults(activeTab, currentWsStage),
  );
  const [exporting, setExporting] = useState(false);
  const [focusedField, setFocusedField] = useState<"title" | "notes" | null>(
    null,
  );
  const [loadedFabrics, setLoadedFabrics] = useState(fabricsData);
  const [loadedWorkshops, setLoadedWorkshops] = useState(workshopsData);

  useEffect(() => {
    if (visible) {
      setOpts(makeDefaults(activeTab, currentWsStage));
      setLoadedFabrics(fabricsData);
      setLoadedWorkshops(workshopsData);
      setFocusedField(null);
    }
  }, [visible, activeTab, currentWsStage, fabricsData, workshopsData]);

  useEffect(() => {
    if (!visible) return;
    if (opts.includeFabrics && !loadedFabrics) {
      ensureData({ fabrics: true, workshops: false })
        .then((res) => {
          if (res.fabrics) setLoadedFabrics(res.fabrics);
        })
        .catch(() => {});
    }
  }, [visible, opts.includeFabrics, loadedFabrics, ensureData]);

  useEffect(() => {
    if (!visible) return;
    if (opts.includeWorkshops && !loadedWorkshops) {
      ensureData({ fabrics: false, workshops: true })
        .then((res) => {
          if (res.workshops) setLoadedWorkshops(res.workshops);
        })
        .catch(() => {});
    }
  }, [visible, opts.includeWorkshops, loadedWorkshops, ensureData]);

  const update = <K extends keyof ReportPdfOptions>(
    key: K,
    value: ReportPdfOptions[K],
  ) => {
    setOpts((prev) => ({ ...prev, [key]: value }));
  };

  const toggleItem = <T extends string>(list: T[], item: T): T[] =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  const activeStepsList = useMemo(
    () =>
      (overviewData?.steps ?? []).filter(
        (s) =>
          s.modelsCount > 0 ||
          s.primaryTotal > 0 ||
          s.secondaryTotal > 0 ||
          s.stepsCompletedCount > 0,
      ),
    [overviewData],
  );
  const fabricsList = loadedFabrics?.fabrics ?? [];
  const workshopsList = loadedWorkshops?.workshops ?? [];

  const isFullPreset =
    opts.includeKpis &&
    opts.includeSteps &&
    opts.includeStepModels &&
    opts.includeFabrics &&
    opts.includeFabricColors &&
    opts.includeFabricModels &&
    opts.includeWorkshops &&
    opts.includeWorkshopModels;

  const isSummaryPreset =
    opts.includeKpis &&
    opts.includeSteps &&
    !opts.includeStepModels &&
    opts.includeFabrics &&
    !opts.includeFabricColors &&
    !opts.includeFabricModels &&
    opts.includeWorkshops &&
    !opts.includeWorkshopModels &&
    !opts.includeWorkshopLines;

  const hasAnyContent =
    opts.includeKpis ||
    opts.includeSteps ||
    opts.includeFabrics ||
    opts.includeWorkshops;

  const handleClose = () => {
    if (!exporting) onClose();
  };

  const handleExport = async () => {
    if (!hasAnyContent) {
      Alert.alert("تنبيه", "اختر قسماً واحداً على الأقل لتضمينه في ملف PDF.");
      return;
    }

    setExporting(true);
    try {
      const bytes = await apiFetchBytes("/reports/pdf", {
        method: "POST",
        body: {
          from: fromYmd,
          to: toYmd,
          steps: stepsParam || undefined,
          search: search.trim() || undefined,
          ...opts,
        },
      });

      const fileName = `tamam-report-${fromYmd}_${toYmd}.pdf`;
      const dest = new FSFile(Paths.cache, fileName);
      if (dest.exists) dest.delete();
      dest.write(bytes);

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert("تم الحفظ", `تم حفظ التقرير في:\n${dest.uri}`);
        return;
      }

      await Sharing.shareAsync(dest.uri, {
        mimeType: "application/pdf",
        dialogTitle: opts.title.trim() || "تصدير التقرير PDF",
        UTI: "com.adobe.pdf",
      });
      onClose();
    } catch (err) {
      Alert.alert(
        "تعذر تصدير PDF",
        err instanceof Error && err.message
          ? err.message
          : "حدث خطأ أثناء إنشاء التقرير",
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.modalRoot}>
        {/* Backdrop sits behind the sheet so it never steals scroll touches */}
        <Pressable style={styles.backdrop} onPress={handleClose} />

        <KeyboardAvoidingView
          style={styles.keyboardWrap}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          pointerEvents="box-none"
        >
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  تخصيص وتصدير PDF
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {fmtYmd(fromYmd)} ← {fmtYmd(toYmd)}
                </Text>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.closeBtn,
                  pressed && styles.closeBtnPressed,
                ]}
                disabled={exporting}
                onPress={handleClose}
                hitSlop={8}
              >
                <Ionicons
                  name="close"
                  size={18}
                  color={PDF_MODAL_PALETTE.textPrimary}
                />
              </Pressable>
            </View>

            {/* Smooth Scroll Body */}
            <ScrollView
              style={styles.bodyScroll}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              nestedScrollEnabled
              overScrollMode="never"
              showsVerticalScrollIndicator={false}
            >
              {/* Quick Presets */}
              <View style={styles.presetsRow}>
                <Pressable
                  style={[
                    styles.presetBtn,
                    isFullPreset && styles.presetBtnActive,
                  ]}
                  onPress={() =>
                    setOpts((p) => ({
                      ...p,
                      includeKpis: true,
                      includeSteps: true,
                      includeStepModels: true,
                      includeFabrics: true,
                      includeFabricColors: true,
                      includeFabricModels: true,
                      includeWorkshops: true,
                      includeWorkshopModels: true,
                      includeWorkshopLines: false,
                    }))
                  }
                >
                  <Ionicons
                    name="layers-outline"
                    size={15}
                    color={
                      isFullPreset
                        ? PDF_MODAL_PALETTE.chipActiveText
                        : PDF_MODAL_PALETTE.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.presetBtnText,
                      isFullPreset && styles.presetBtnTextActive,
                    ]}
                  >
                    تقرير شامل
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.presetBtn,
                    isSummaryPreset && styles.presetBtnActive,
                  ]}
                  onPress={() =>
                    setOpts((p) => ({
                      ...p,
                      includeKpis: true,
                      includeSteps: true,
                      includeStepModels: false,
                      includeFabrics: true,
                      includeFabricColors: false,
                      includeFabricModels: false,
                      includeWorkshops: true,
                      includeWorkshopModels: false,
                      includeWorkshopLines: false,
                    }))
                  }
                >
                  <Ionicons
                    name="list-outline"
                    size={15}
                    color={
                      isSummaryPreset
                        ? PDF_MODAL_PALETTE.chipActiveText
                        : PDF_MODAL_PALETTE.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.presetBtnText,
                      isSummaryPreset && styles.presetBtnTextActive,
                    ]}
                  >
                    ملخص فقط
                  </Text>
                </Pressable>
              </View>

              {/* 1. Document Metadata */}
              <View style={styles.groupCard}>
                <View style={styles.groupHeaderRow}>
                  <Ionicons
                    name="information-circle-outline"
                    size={17}
                    color={PDF_MODAL_PALETTE.primary}
                  />
                  <Text style={styles.groupTitle}>معلومات الملف</Text>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>عنوان التقرير</Text>
                  <TextInput
                    style={[
                      styles.input,
                      focusedField === "title" && styles.inputFocused,
                    ]}
                    textAlign="right"
                    value={opts.title}
                    onChangeText={(v) => update("title", v)}
                    onFocus={() => setFocusedField("title")}
                    onBlur={() =>
                      setFocusedField((p) => (p === "title" ? null : p))
                    }
                    placeholder="تقرير الإنجاز"
                    placeholderTextColor={PDF_MODAL_PALETTE.placeholder}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>ملاحظة إضافية (اختياري)</Text>
                  <TextInput
                    style={[
                      styles.input,
                      styles.textarea,
                      focusedField === "notes" && styles.inputFocused,
                    ]}
                    textAlign="right"
                    value={opts.notes}
                    onChangeText={(v) => update("notes", v)}
                    onFocus={() => setFocusedField("notes")}
                    onBlur={() =>
                      setFocusedField((p) => (p === "notes" ? null : p))
                    }
                    placeholder="تظهر في أعلى الملف..."
                    placeholderTextColor={PDF_MODAL_PALETTE.placeholder}
                    multiline
                  />
                </View>

                <ToggleRow
                  label="إظهار ملخص الفلاتر"
                  value={opts.includeFiltersSummary}
                  onChange={(v) => update("includeFiltersSummary", v)}
                />
                <ToggleRow
                  label="إظهار الأرقام الرئيسية (KPIs)"
                  value={opts.includeKpis}
                  onChange={(v) => update("includeKpis", v)}
                />
              </View>

              {/* 2. Steps */}
              <View style={styles.groupCard}>
                <ToggleRow
                  label="قسم المراحل"
                  count={activeStepsList.length}
                  bold
                  value={opts.includeSteps}
                  onChange={(v) => update("includeSteps", v)}
                />

                {opts.includeSteps ? (
                  <View style={styles.subControls}>
                    <ToggleRow
                      label="تضمين الموديلات داخل كل مرحلة"
                      value={opts.includeStepModels}
                      onChange={(v) => update("includeStepModels", v)}
                    />

                    {activeStepsList.length > 0 ? (
                      <ItemSelector
                        label="المراحل"
                        selectedCount={opts.selectedStepKeys.length}
                        onSelectAll={() => update("selectedStepKeys", [])}
                        items={activeStepsList.map((s) => ({
                          key: s.step,
                          label: s.label,
                          active:
                            opts.selectedStepKeys.length === 0 ||
                            opts.selectedStepKeys.includes(s.step),
                        }))}
                        onToggle={(key) => {
                          if (opts.selectedStepKeys.length === 0) {
                            update(
                              "selectedStepKeys",
                              activeStepsList
                                .map((x) => x.step)
                                .filter((k) => k !== key),
                            );
                          } else {
                            const next = toggleItem(
                              opts.selectedStepKeys,
                              key as OrderStepType,
                            );
                            update(
                              "selectedStepKeys",
                              next.length === activeStepsList.length
                                ? []
                                : next,
                            );
                          }
                        }}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>

              {/* 3. Fabrics */}
              <View style={styles.groupCard}>
                <ToggleRow
                  label="قسم الأقمشة"
                  count={
                    fabricsList.length > 0 ? fabricsList.length : undefined
                  }
                  bold
                  value={opts.includeFabrics}
                  onChange={(v) => update("includeFabrics", v)}
                />

                {opts.includeFabrics ? (
                  <View style={styles.subControls}>
                    <ToggleRow
                      label="تضمين التفصيل حسب اللون"
                      value={opts.includeFabricColors}
                      onChange={(v) => update("includeFabricColors", v)}
                    />
                    <ToggleRow
                      label="تضمين الموديلات لكل قماش"
                      value={opts.includeFabricModels}
                      onChange={(v) => update("includeFabricModels", v)}
                    />

                    {fabricsList.length > 0 ? (
                      <ItemSelector
                        label="الأقمشة"
                        selectedCount={opts.selectedFabricKeys.length}
                        onSelectAll={() => update("selectedFabricKeys", [])}
                        items={fabricsList.map((f) => ({
                          key: f.fabricKey,
                          label: f.name,
                          active:
                            opts.selectedFabricKeys.length === 0 ||
                            opts.selectedFabricKeys.includes(f.fabricKey),
                        }))}
                        onToggle={(key) => {
                          if (opts.selectedFabricKeys.length === 0) {
                            update(
                              "selectedFabricKeys",
                              fabricsList
                                .map((x) => x.fabricKey)
                                .filter((k) => k !== key),
                            );
                          } else {
                            const next = toggleItem(
                              opts.selectedFabricKeys,
                              key,
                            );
                            update(
                              "selectedFabricKeys",
                              next.length === fabricsList.length ? [] : next,
                            );
                          }
                        }}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>

              {/* 4. Workshops */}
              <View style={styles.groupCard}>
                <ToggleRow
                  label="قسم المشاغل"
                  count={
                    workshopsList.length > 0 ? workshopsList.length : undefined
                  }
                  bold
                  value={opts.includeWorkshops}
                  onChange={(v) => update("includeWorkshops", v)}
                />

                {opts.includeWorkshops ? (
                  <View style={styles.subControls}>
                    <ToggleRow
                      label="تضمين أعمال كل مشغل حسب الموديل"
                      value={opts.includeWorkshopModels}
                      onChange={(v) => update("includeWorkshopModels", v)}
                    />

                    {opts.includeWorkshopModels ? (
                      <ToggleRow
                        label="تضمين بنود التفصيل الدقيقة لكل موديل"
                        value={opts.includeWorkshopLines}
                        onChange={(v) => update("includeWorkshopLines", v)}
                      />
                    ) : null}

                    <Text style={styles.subLabel}>الأقسام المشمولة</Text>
                    <View style={styles.chipsWrap}>
                      {(
                        [
                          { key: "ALL", label: "الكل" },
                          { key: "SEWING", label: "خياطة" },
                          { key: "BUTTONHOLES", label: "عراوي" },
                          { key: "ACCESSORIES", label: "إكسسوارات" },
                        ] as const
                      ).map((st) => {
                        const active = opts.workshopStage === st.key;
                        return (
                          <Pressable
                            key={st.key}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => update("workshopStage", st.key)}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                active && styles.chipTextActive,
                              ]}
                            >
                              {st.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {workshopsList.length > 0 ? (
                      <ItemSelector
                        label="المشاغل"
                        selectedCount={opts.selectedWorkshopIds.length}
                        onSelectAll={() => update("selectedWorkshopIds", [])}
                        items={workshopsList.map((w) => ({
                          key: w.workshopId,
                          label: w.name,
                          active:
                            opts.selectedWorkshopIds.length === 0 ||
                            opts.selectedWorkshopIds.includes(w.workshopId),
                        }))}
                        onToggle={(key) => {
                          if (opts.selectedWorkshopIds.length === 0) {
                            update(
                              "selectedWorkshopIds",
                              workshopsList
                                .map((x) => x.workshopId)
                                .filter((k) => k !== key),
                            );
                          } else {
                            const next = toggleItem(
                              opts.selectedWorkshopIds,
                              key,
                            );
                            update(
                              "selectedWorkshopIds",
                              next.length === workshopsList.length ? [] : next,
                            );
                          }
                        }}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>

              {/* 5. Page Layout */}
              <View style={styles.groupCard}>
                <View style={styles.groupHeaderRow}>
                  <Ionicons
                    name="options-outline"
                    size={17}
                    color={PDF_MODAL_PALETTE.primary}
                  />
                  <Text style={styles.groupTitle}>تنسيق الصفحة</Text>
                </View>

                <View style={styles.layoutRow}>
                  <View style={styles.layoutCol}>
                    <Text style={styles.subLabel}>الاتجاه</Text>
                    <View style={styles.segRow}>
                      {(
                        [
                          { key: "portrait", label: "عمودي" },
                          { key: "landscape", label: "أفقي" },
                        ] as const
                      ).map((o) => {
                        const active = opts.orientation === o.key;
                        return (
                          <Pressable
                            key={o.key}
                            style={[
                              styles.segBtn,
                              active && styles.segBtnActive,
                            ]}
                            onPress={() => update("orientation", o.key)}
                          >
                            <Text
                              style={[
                                styles.segText,
                                active && styles.segTextActive,
                              ]}
                            >
                              {o.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.layoutCol}>
                    <Text style={styles.subLabel}>الكثافة</Text>
                    <View style={styles.segRow}>
                      {(
                        [
                          { key: "normal", label: "مريح" },
                          { key: "compact", label: "مدمج" },
                        ] as const
                      ).map((d) => {
                        const active = opts.density === d.key;
                        return (
                          <Pressable
                            key={d.key}
                            style={[
                              styles.segBtn,
                              active && styles.segBtnActive,
                            ]}
                            onPress={() => update("density", d.key)}
                          >
                            <Text
                              style={[
                                styles.segText,
                                active && styles.segTextActive,
                              ]}
                            >
                              {d.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>
            </ScrollView>

            {/* Footer CTA */}
            <View style={styles.footer}>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (!hasAnyContent || exporting) && styles.btnDisabled,
                  pressed &&
                    hasAnyContent &&
                    !exporting &&
                    styles.primaryBtnPressed,
                ]}
                disabled={!hasAnyContent || exporting}
                onPress={handleExport}
              >
                {exporting ? (
                  <>
                    <ActivityIndicator
                      color={PDF_MODAL_PALETTE.white}
                      size="small"
                    />
                    <Text style={styles.primaryBtnText}>
                      جارٍ إنشاء الملف...
                    </Text>
                  </>
                ) : (
                  <>
                    <Ionicons
                      name="download-outline"
                      size={19}
                      color={PDF_MODAL_PALETTE.white}
                    />
                    <Text style={styles.primaryBtnText}>إنشاء وتصدير PDF</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.cancelBtn,
                  pressed && styles.cancelBtnPressed,
                  exporting && styles.btnDisabled,
                ]}
                disabled={exporting}
                onPress={handleClose}
              >
                <Text style={styles.cancelBtnText}>إلغاء</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function ToggleRow({
  label,
  count,
  value,
  onChange,
  bold = false,
}: {
  label: string;
  count?: number;
  value: boolean;
  onChange: (v: boolean) => void;
  bold?: boolean;
}) {
  return (
    <Pressable style={styles.toggleRow} onPress={() => onChange(!value)}>
      <View style={styles.toggleLabelWrap}>
        <Text style={[styles.toggleLabel, bold && styles.toggleLabelBold]}>
          {label}
        </Text>
        {count !== undefined ? (
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{count}</Text>
          </View>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{
          false: PDF_MODAL_PALETTE.switchOff,
          true: PDF_MODAL_PALETTE.primary,
        }}
        thumbColor={PDF_MODAL_PALETTE.white}
      />
    </Pressable>
  );
}

function ItemSelector({
  label,
  selectedCount,
  onSelectAll,
  items,
  onToggle,
}: {
  label: string;
  selectedCount: number;
  onSelectAll: () => void;
  items: Array<{ key: string; label: string; active: boolean }>;
  onToggle: (key: string) => void;
}) {
  return (
    <View style={styles.pickerBlock}>
      <View style={styles.pickerHead}>
        <Text style={styles.subLabel}>
          {label} ({selectedCount === 0 ? "الكل" : selectedCount})
        </Text>
        {selectedCount > 0 ? (
          <Pressable onPress={onSelectAll} hitSlop={6}>
            <Text style={styles.clearLink}>تحديد الكل</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.chipsWrap}>
        {items.map((it) => (
          <Pressable
            key={it.key}
            style={[styles.chip, it.active && styles.chipActive]}
            onPress={() => onToggle(it.key)}
          >
            {it.active ? (
              <Ionicons
                name="checkmark"
                size={14}
                color={PDF_MODAL_PALETTE.chipActiveText}
              />
            ) : null}
            <Text style={[styles.chipText, it.active && styles.chipTextActive]}>
              {it.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
