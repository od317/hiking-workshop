import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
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
import { colors, fonts, radius, spacing } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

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
  const [loadedFabrics, setLoadedFabrics] = useState(fabricsData);
  const [loadedWorkshops, setLoadedWorkshops] = useState(workshopsData);

  useEffect(() => {
    if (visible) {
      setOpts(makeDefaults(activeTab, currentWsStage));
      setLoadedFabrics(fabricsData);
      setLoadedWorkshops(workshopsData);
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

  const activeStepsList = (overviewData?.steps ?? []).filter(
    (s) =>
      s.modelsCount > 0 ||
      s.primaryTotal > 0 ||
      s.secondaryTotal > 0 ||
      s.stepsCompletedCount > 0,
  );
  const fabricsList = loadedFabrics?.fabrics ?? [];
  const workshopsList = loadedWorkshops?.workshops ?? [];

  const hasAnyContent =
    opts.includeKpis ||
    opts.includeSteps ||
    opts.includeFabrics ||
    opts.includeWorkshops;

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
      animationType="fade"
      onRequestClose={() => {
        if (!exporting) onClose();
      }}
    >
      <Pressable
        style={mStyles.backdrop}
        onPress={() => {
          if (!exporting) onClose();
        }}
      >
        <Pressable style={mStyles.sheet} onPress={(e) => e.stopPropagation()}>
          {/* Header */}
          <View style={mStyles.header}>
            <View style={mStyles.headerTitleRow}>
              <Ionicons
                name="document-text-outline"
                size={20}
                color={colors.primary}
              />
              <Text style={mStyles.headerTitle}>تخصيص وتصدير PDF</Text>
            </View>
            <Pressable
              style={mStyles.closeBtn}
              disabled={exporting}
              onPress={onClose}
              hitSlop={8}
            >
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={mStyles.bodyScroll}
            contentContainerStyle={mStyles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Quick Presets */}
            <View style={mStyles.chipsRow}>
              <Pressable
                style={mStyles.quickBtn}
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
                <Text style={mStyles.quickBtnText}>تقرير شامل</Text>
              </Pressable>

              <Pressable
                style={mStyles.quickBtn}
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
                <Text style={mStyles.quickBtnText}>ملخص فقط</Text>
              </Pressable>
            </View>

            {/* 1. Document Metadata */}
            <View style={mStyles.groupCard}>
              <Text style={mStyles.groupTitle}>معلومات الملف</Text>

              <Text style={mStyles.fieldLabel}>عنوان التقرير</Text>
              <TextInput
                style={mStyles.input}
                value={opts.title}
                onChangeText={(v) => update("title", v)}
                placeholder="تقرير الإنجاز"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={mStyles.fieldLabel}>ملاحظة إضافية (اختياري)</Text>
              <TextInput
                style={[mStyles.input, mStyles.textarea]}
                value={opts.notes}
                onChangeText={(v) => update("notes", v)}
                placeholder="تظهر في أعلى الملف..."
                placeholderTextColor={colors.textMuted}
                multiline
              />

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
            <View style={mStyles.groupCard}>
              <ToggleRow
                label={`قسم المراحل (${activeStepsList.length})`}
                bold
                value={opts.includeSteps}
                onChange={(v) => update("includeSteps", v)}
              />

              {opts.includeSteps ? (
                <View style={mStyles.subControls}>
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
                            next.length === activeStepsList.length ? [] : next,
                          );
                        }
                      }}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>

            {/* 3. Fabrics */}
            <View style={mStyles.groupCard}>
              <ToggleRow
                label={`قسم الأقمشة${fabricsList.length > 0 ? ` (${fabricsList.length})` : ""}`}
                bold
                value={opts.includeFabrics}
                onChange={(v) => update("includeFabrics", v)}
              />

              {opts.includeFabrics ? (
                <View style={mStyles.subControls}>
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
                          const next = toggleItem(opts.selectedFabricKeys, key);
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
            <View style={mStyles.groupCard}>
              <ToggleRow
                label={`قسم المشاغل${workshopsList.length > 0 ? ` (${workshopsList.length})` : ""}`}
                bold
                value={opts.includeWorkshops}
                onChange={(v) => update("includeWorkshops", v)}
              />

              {opts.includeWorkshops ? (
                <View style={mStyles.subControls}>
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

                  <Text style={mStyles.subLabel}>الأقسام المشمولة</Text>
                  <View style={mStyles.chipsWrap}>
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
                          style={[mStyles.chip, active && mStyles.chipActive]}
                          onPress={() => update("workshopStage", st.key)}
                        >
                          <Text
                            style={[
                              mStyles.chipText,
                              active && mStyles.chipTextActive,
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
            <View style={mStyles.groupCard}>
              <Text style={mStyles.groupTitle}>تنسيق الصفحة</Text>
              <View style={mStyles.layoutRow}>
                <View style={mStyles.layoutCol}>
                  <Text style={mStyles.subLabel}>الاتجاه</Text>
                  <View style={mStyles.segRow}>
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
                            mStyles.segBtn,
                            active && mStyles.segBtnActive,
                          ]}
                          onPress={() => update("orientation", o.key)}
                        >
                          <Text
                            style={[
                              mStyles.segText,
                              active && mStyles.segTextActive,
                            ]}
                          >
                            {o.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={mStyles.layoutCol}>
                  <Text style={mStyles.subLabel}>الكثافة</Text>
                  <View style={mStyles.segRow}>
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
                            mStyles.segBtn,
                            active && mStyles.segBtnActive,
                          ]}
                          onPress={() => update("density", d.key)}
                        >
                          <Text
                            style={[
                              mStyles.segText,
                              active && mStyles.segTextActive,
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
          <View style={mStyles.footer}>
            <Pressable
              style={[
                mStyles.primaryBtn,
                (!hasAnyContent || exporting) && mStyles.btnDisabled,
              ]}
              disabled={!hasAnyContent || exporting}
              onPress={handleExport}
            >
              {exporting ? (
                <ActivityIndicator color={colors.onPrimary} size="small" />
              ) : (
                <>
                  <Ionicons
                    name="download-outline"
                    size={18}
                    color={colors.onPrimary}
                  />
                  <Text style={mStyles.primaryBtnText}>إنشاء وتصدير PDF</Text>
                </>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
  bold = false,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  bold?: boolean;
}) {
  return (
    <Pressable style={mStyles.toggleRow} onPress={() => onChange(!value)}>
      <Text style={[mStyles.toggleLabel, bold && mStyles.toggleLabelBold]}>
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.borderStrong, true: colors.primary }}
        thumbColor="#FFFFFF"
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
    <View style={mStyles.pickerBlock}>
      <View style={mStyles.pickerHead}>
        <Text style={mStyles.subLabel}>
          {label} ({selectedCount === 0 ? "الكل" : selectedCount})
        </Text>
        {selectedCount > 0 ? (
          <Pressable onPress={onSelectAll}>
            <Text style={mStyles.clearLink}>تحديد الكل</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={mStyles.chipsWrap}>
        {items.map((it) => (
          <Pressable
            key={it.key}
            style={[mStyles.chip, it.active && mStyles.chipActive]}
            onPress={() => onToggle(it.key)}
          >
            <Text
              style={[mStyles.chipText, it.active && mStyles.chipTextActive]}
            >
              {it.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const mStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: spacing.md,
  },
  sheet: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "90%",
    alignSelf: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: "hidden",
  },
  header: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitleRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: colors.textPrimary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.softSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  bodyScroll: { flexGrow: 0 },
  bodyContent: { padding: spacing.md, gap: 12 },
  chipsRow: { flexDirection: ROW, gap: 8 },
  quickBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
  },
  quickBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  groupCard: {
    backgroundColor: colors.softSurface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
  },
  groupTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
    alignSelf: ALIGN_START,
  },
  fieldLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
    alignSelf: ALIGN_START,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  textarea: { minHeight: 56, textAlignVertical: "top" },
  toggleRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 2,
  },
  toggleLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
  },
  toggleLabelBold: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  subControls: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    gap: 8,
  },
  pickerBlock: { gap: 6 },
  pickerHead: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
  },
  subLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textMuted,
    alignSelf: ALIGN_START,
  },
  clearLink: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  chipsWrap: { flexDirection: ROW, flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
  },
  chipTextActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
  layoutRow: { flexDirection: ROW, gap: 10 },
  layoutCol: { flex: 1, gap: 6 },
  segRow: {
    flexDirection: ROW,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: 3,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: radius.sm - 2,
    alignItems: "center",
  },
  segBtnActive: { backgroundColor: colors.primary },
  segText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
  },
  segTextActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
  footer: {
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  primaryBtn: {
    height: 46,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.onPrimary,
  },
  btnDisabled: { opacity: 0.5 },
});
