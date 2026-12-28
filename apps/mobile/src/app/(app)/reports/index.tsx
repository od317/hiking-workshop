import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { CollapsibleCard } from "@/components/collapsible-card";
import { DatePickerModal } from "@/components/DatePickerModal";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ReportPdfModal } from "@/components/ReportPdfModal";
import { useAuthStore } from "@/store/auth.store";
import {
  FabricsReportResponse,
  OrderStepType,
  ReportsOverviewResponse,
  WorkshopsReportResponse,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles } from "@/styles/reports.styles";
import { colors, rtl, spacing } from "@/styles/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ReportTab = "STEPS" | "FABRICS" | "WORKSHOPS";
type PresetKey =
  "TODAY" | "LAST_7" | "LAST_30" | "THIS_MONTH" | "LAST_MONTH" | "CUSTOM";
type WorkshopStageFilter = "ALL" | "SEWING" | "BUTTONHOLES" | "ACCESSORIES";

const STEP_OPTIONS: Array<{ type: OrderStepType; label: string }> = [
  { type: "PATTERN", label: "الباترون" },
  { type: "SAMPLE", label: "العينة" },
  { type: "ACCESSORIES", label: "الإكسسوارات" },
  { type: "CLOTH", label: "القماش" },
  { type: "CUTTING", label: "القص" },
  { type: "WORKSHOP", label: "المشاغل" },
  { type: "IRONING", label: "كوي وامبلاج" },
  { type: "ACCESSORY_FITTING", label: "تركيب إكسسوار" },
  { type: "FINAL_CHECK", label: "فحص نهائي" },
  { type: "DELIVERY", label: "التسليم" },
];

const pad = (n: number) => String(n).padStart(2, "0");

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fmtDisplayDate(d: Date): string {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function makePresetRange(preset: Exclude<PresetKey, "CUSTOM">): {
  from: Date;
  to: Date;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === "TODAY") {
    return { from: today, to: today };
  }
  if (preset === "LAST_7") {
    const from = new Date(today);
    from.setDate(from.getDate() - 6);
    return { from, to: today };
  }
  if (preset === "LAST_30") {
    const from = new Date(today);
    from.setDate(from.getDate() - 29);
    return { from, to: today };
  }
  if (preset === "THIS_MONTH") {
    return {
      from: new Date(now.getFullYear(), now.getMonth(), 1),
      to: today,
    };
  }
  // LAST_MONTH
  return {
    from: new Date(now.getFullYear(), now.getMonth() - 1, 1),
    to: new Date(now.getFullYear(), now.getMonth(), 0),
  };
}

export default function ReportsScreen() {
  const router = useRouter();
  const qc = useQueryClient();

  const initial = useMemo(() => makePresetRange("LAST_30"), []);
  const [preset, setPreset] = useState<PresetKey>("LAST_30");
  const [fromDate, setFromDate] = useState<Date>(initial.from);
  const [toDate, setToDate] = useState<Date>(initial.to);
  const [activePicker, setActivePicker] = useState<"from" | "to" | null>(null);
  const insets = useSafeAreaInsets();
  const isAdmin = useAuthStore((s) => s.user?.role === "admin");
  const [tab, setTab] = useState<ReportTab>("STEPS");
  const [selectedSteps, setSelectedSteps] = useState<OrderStepType[]>([]);
  const [search, setSearch] = useState("");
  const [wsStageFilter, setWsStageFilter] =
    useState<WorkshopStageFilter>("ALL");
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const fromYmd = toYmd(fromDate);
  const toYmdStr = toYmd(toDate);
  const stepsParam = selectedSteps.join(",");

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ from: fromYmd, to: toYmdStr });
    if (stepsParam) params.set("steps", stepsParam);
    if (search.trim()) params.set("search", search.trim());
    return params.toString();
  }, [fromYmd, toYmdStr, stepsParam, search]);

  const overviewQuery = useQuery({
    queryKey: ["reports", "overview", queryString],
    queryFn: () =>
      apiFetch<ReportsOverviewResponse>(`/reports/overview?${queryString}`),
  });

  const fabricsQuery = useQuery({
    queryKey: ["reports", "fabrics", queryString],
    queryFn: () =>
      apiFetch<FabricsReportResponse>(`/reports/fabrics?${queryString}`),
    enabled: tab === "FABRICS",
  });

  const workshopsQuery = useQuery({
    queryKey: ["reports", "workshops", queryString],
    queryFn: () =>
      apiFetch<WorkshopsReportResponse>(`/reports/workshops?${queryString}`),
    enabled: tab === "WORKSHOPS",
  });

  const applyPreset = (key: Exclude<PresetKey, "CUSTOM">) => {
    const range = makePresetRange(key);
    setPreset(key);
    setFromDate(range.from);
    setToDate(range.to);
  };

  const handlePickedDate = (target: "from" | "to", picked: Date) => {
    const clean = new Date(
      picked.getFullYear(),
      picked.getMonth(),
      picked.getDate(),
    );
    setPreset("CUSTOM");
    if (target === "from") {
      setFromDate(clean);
      if (clean > toDate) setToDate(clean);
    } else {
      setToDate(clean);
      if (clean < fromDate) setFromDate(clean);
    }
  };

  const openDatePicker = (target: "from" | "to") => {
    setActivePicker(target);
  };

  const toggleStep = (step: OrderStepType) => {
    setSelectedSteps((prev) =>
      prev.includes(step) ? prev.filter((s) => s !== step) : [...prev, step],
    );
  };

  const activeQuery =
    tab === "STEPS"
      ? overviewQuery
      : tab === "FABRICS"
        ? fabricsQuery
        : workshopsQuery;

  const filteredWorkshops = useMemo(() => {
    const list = workshopsQuery.data?.workshops ?? [];
    if (wsStageFilter === "ALL") return list;
    return list.filter((w) => {
      if (wsStageFilter === "SEWING") {
        return w.sewingSent > 0 || w.sewingReceived > 0;
      }
      if (wsStageFilter === "BUTTONHOLES") {
        return w.buttonholesSent > 0 || w.buttonholesReceived > 0;
      }
      return (
        w.accessorySent > 0 || w.accessoryReady > 0 || w.accessoryNeedsFix > 0
      );
    });
  }, [workshopsQuery.data, wsStageFilter]);

  const ensureReportDataForPdf = async (needs: {
    fabrics: boolean;
    workshops: boolean;
  }) => {
    const [overview, fabrics, workshops] = await Promise.all([
      overviewQuery.data
        ? Promise.resolve(overviewQuery.data)
        : qc.ensureQueryData({
            queryKey: ["reports", "overview", queryString],
            queryFn: () =>
              apiFetch<ReportsOverviewResponse>(
                `/reports/overview?${queryString}`,
              ),
          }),
      needs.fabrics
        ? qc.ensureQueryData({
            queryKey: ["reports", "fabrics", queryString],
            queryFn: () =>
              apiFetch<FabricsReportResponse>(
                `/reports/fabrics?${queryString}`,
              ),
          })
        : Promise.resolve(fabricsQuery.data),
      needs.workshops
        ? qc.ensureQueryData({
            queryKey: ["reports", "workshops", queryString],
            queryFn: () =>
              apiFetch<WorkshopsReportResponse>(
                `/reports/workshops?${queryString}`,
              ),
          })
        : Promise.resolve(workshopsQuery.data),
    ]);

    return { overview, fabrics, workshops };
  };

  const kpis = overviewQuery.data?.kpis;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="تقرير الإنجاز"
        rightAction={
          <Pressable
            style={({ pressed }) => [
              styles.headerPdfBtn,
              pressed && styles.headerPdfBtnPressed,
            ]}
            onPress={() => setPdfModalOpen(true)}
            hitSlop={6}
          >
            <Ionicons
              name="document-text-outline"
              size={16}
              color={colors.onPrimary}
            />
            <Text style={styles.headerPdfBtnText} numberOfLines={1}>
              PDF
            </Text>
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          isAdmin && styles.contentWithFab,
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={activeQuery.isRefetching}
            onRefresh={() => {
              overviewQuery.refetch();
              if (tab === "FABRICS") fabricsQuery.refetch();
              if (tab === "WORKSHOPS") workshopsQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {/* 1. Date Range Selector */}
        <View style={styles.filterCard}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetRow}
          >
            {(
              [
                { key: "LAST_30", label: "آخر 30 يوم" },
                { key: "THIS_MONTH", label: "هذا الشهر" },
                { key: "LAST_MONTH", label: "الشهر الماضي" },
                { key: "LAST_7", label: "آخر 7 أيام" },
                { key: "TODAY", label: "اليوم" },
              ] as const
            ).map((item) => {
              const active = preset === item.key;
              return (
                <Pressable
                  key={item.key}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  onPress={() => applyPreset(item.key)}
                >
                  <Text
                    style={[
                      styles.presetText,
                      active && styles.presetTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.dateRow}>
            <Pressable
              style={styles.dateBtn}
              onPress={() => openDatePicker("from")}
            >
              <View
                style={{
                  alignItems: I18nManager.isRTL ? "flex-start" : "flex-end",
                }}
              >
                <Text style={styles.dateLabel}>من تاريخ</Text>
                <Text style={styles.dateValue}>{fmtDisplayDate(fromDate)}</Text>
              </View>
              <Ionicons
                name="calendar-outline"
                size={18}
                color={colors.primary}
              />
            </Pressable>

            <Pressable
              style={styles.dateBtn}
              onPress={() => openDatePicker("to")}
            >
              <View
                style={{
                  alignItems: I18nManager.isRTL ? "flex-start" : "flex-end",
                }}
              >
                <Text style={styles.dateLabel}>إلى تاريخ</Text>
                <Text style={styles.dateValue}>{fmtDisplayDate(toDate)}</Text>
              </View>
              <Ionicons
                name="calendar-outline"
                size={18}
                color={colors.primary}
              />
            </Pressable>
          </View>
        </View>

        {/* 2. Top KPI Summary */}
        {kpis ? (
          <View style={styles.kpiGrid}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiValue}>{kpis.cutPieces}</Text>
              <Text style={styles.kpiLabel}>قطع مقصوصة</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiValue}>{kpis.workshopReceivedPieces}</Text>
              <Text style={styles.kpiLabel}>مستلم من المشاغل</Text>
            </View>
            <View style={[styles.kpiBox, styles.kpiBoxOk]}>
              <Text style={[styles.kpiValue, styles.kpiValueOk]}>
                {kpis.deliveredPieces}
              </Text>
              <Text style={styles.kpiLabel}>قطع مسلّمة</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiValue}>{kpis.activeModelsCount}</Text>
              <Text style={styles.kpiLabel}>موديلات اشتُغل عليها</Text>
            </View>
          </View>
        ) : null}

        {/* 3. Main 3 Tabs */}
        <View style={styles.tabBar}>
          {(
            [
              { key: "STEPS", label: "المراحل", icon: "layers-outline" },
              { key: "FABRICS", label: "الأقمشة", icon: "shirt-outline" },
              { key: "WORKSHOPS", label: "المشاغل", icon: "people-outline" },
            ] as const
          ).map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                onPress={() => setTab(t.key)}
              >
                <Ionicons
                  name={t.icon}
                  size={15}
                  color={active ? colors.onPrimary : colors.textSecondary}
                />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 4. Step Filters */}
        <View style={styles.stepFilterWrap}>
          <View style={styles.filterHeaderRow}>
            <Text style={styles.sectionLabel}>تصفية حسب المراحل</Text>
            {selectedSteps.length > 0 ? (
              <Pressable onPress={() => setSelectedSteps([])}>
                <Text style={styles.clearFilterText}>
                  عرض الكل ({selectedSteps.length})
                </Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetRow}
          >
            <Pressable
              style={[
                styles.presetChip,
                selectedSteps.length === 0 && styles.presetChipActive,
              ]}
              onPress={() => setSelectedSteps([])}
            >
              <Text
                style={[
                  styles.presetText,
                  selectedSteps.length === 0 && styles.presetTextActive,
                ]}
              >
                الكل
              </Text>
            </Pressable>
            {STEP_OPTIONS.map((opt) => {
              const active = selectedSteps.includes(opt.type);
              return (
                <Pressable
                  key={opt.type}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  onPress={() => toggleStep(opt.type)}
                >
                  <Text
                    style={[
                      styles.presetText,
                      active && styles.presetTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* 5. Search */}
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder={
              tab === "FABRICS"
                ? "بحث باسم القماش أو رقم الموديل..."
                : tab === "WORKSHOPS"
                  ? "بحث باسم المشغل أو رقم الموديل..."
                  : "بحث برقم الموديل أو اسم الزبون..."
            }
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch("")}>
              <Ionicons
                name="close-circle"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>

        {/* 6. Active Tab Body */}
        {activeQuery.isLoading ? (
          <ActivityIndicator
            style={{ marginVertical: 28 }}
            color={colors.primary}
            size="large"
          />
        ) : activeQuery.isError ? (
          <View style={styles.emptyCard}>
            <Text style={styles.errorText}>
              {activeQuery.error instanceof ApiError
                ? activeQuery.error.message
                : "تعذر تحميل التقرير"}
            </Text>
          </View>
        ) : tab === "STEPS" ? (
          <View style={{ gap: 10 }}>
            {(overviewQuery.data?.steps ?? []).filter(
              (s) =>
                s.modelsCount > 0 ||
                s.primaryTotal > 0 ||
                s.secondaryTotal > 0 ||
                s.stepsCompletedCount > 0,
            ).length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons
                  name="calendar-clear-outline"
                  size={28}
                  color={colors.textMuted}
                />
                <Text style={styles.emptyText}>
                  لا يوجد عمل مسجّل في هذه الفترة
                </Text>
              </View>
            ) : (
              (overviewQuery.data?.steps ?? [])
                .filter(
                  (s) =>
                    s.modelsCount > 0 ||
                    s.primaryTotal > 0 ||
                    s.secondaryTotal > 0 ||
                    s.stepsCompletedCount > 0,
                )
                .map((step) => {
                  const subParts = [
                    `${step.modelsCount} موديل`,
                    step.stepsCompletedCount > 0
                      ? `اكتمل ${step.stepsCompletedCount}`
                      : null,
                    step.secondaryLabel && step.secondaryTotal > 0
                      ? `${step.secondaryLabel}: ${step.secondaryTotal}`
                      : null,
                  ].filter(Boolean);

                  return (
                    <CollapsibleCard
                      key={step.step}
                      title={step.label}
                      subtitle={subParts.join(" · ")}
                      badge={
                        <View style={styles.badgePill}>
                          <Text style={styles.badgePillText}>
                            {step.primaryTotal} {step.unitLabel}
                          </Text>
                        </View>
                      }
                    >
                      <View style={styles.miniStatsRow}>
                        <View style={styles.miniStat}>
                          <Text
                            style={[styles.miniStatVal, styles.miniStatValOk]}
                          >
                            {step.primaryTotal}
                          </Text>
                          <Text style={styles.miniStatLabel}>
                            {step.unitLabel}
                          </Text>
                        </View>
                        {step.secondaryLabel ? (
                          <View style={styles.miniStat}>
                            <Text style={styles.miniStatVal}>
                              {step.secondaryTotal}
                            </Text>
                            <Text style={styles.miniStatLabel}>
                              {step.secondaryLabel}
                            </Text>
                          </View>
                        ) : null}
                        {step.tertiaryLabel && step.tertiaryTotal > 0 ? (
                          <View style={styles.miniStat}>
                            <Text style={styles.miniStatVal}>
                              {step.tertiaryTotal}
                            </Text>
                            <Text style={styles.miniStatLabel}>
                              {step.tertiaryLabel}
                            </Text>
                          </View>
                        ) : null}
                        <View style={styles.miniStat}>
                          <Text style={styles.miniStatVal}>
                            {step.stepsCompletedCount}
                          </Text>
                          <Text style={styles.miniStatLabel}>مراحل مكتملة</Text>
                        </View>
                      </View>

                      {step.models.map((m) => (
                        <Pressable
                          key={m.orderId}
                          style={styles.modelRow}
                          onPress={() =>
                            router.push(`/(app)/orders/${m.orderId}` as any)
                          }
                        >
                          <View style={styles.modelMain}>
                            <Text style={styles.modelTitle} numberOfLines={1}>
                              {m.orderNumber}
                              {m.title ? ` · ${m.title}` : ""}
                            </Text>
                            <Text style={styles.modelSub} numberOfLines={1}>
                              {m.customerName}
                              {m.summary ? ` · ${m.summary}` : ""}
                            </Text>
                          </View>
                          <View style={styles.modelMetrics}>
                            <Text style={styles.modelQty}>
                              {m.primaryQty} {step.unitLabel}
                            </Text>
                            {m.stepDoneInRange ? (
                              <View style={styles.doneTag}>
                                <Text style={styles.doneTagText}>
                                  اكتملت المرحلة
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </Pressable>
                      ))}
                    </CollapsibleCard>
                  );
                })
            )}
          </View>
        ) : tab === "FABRICS" ? (
          <View style={{ gap: 10 }}>
            {(fabricsQuery.data?.fabrics ?? []).length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons
                  name="shirt-outline"
                  size={28}
                  color={colors.textMuted}
                />
                <Text style={styles.emptyText}>
                  لا يوجد نشاط للأقمشة في هذه الفترة
                </Text>
              </View>
            ) : (
              (fabricsQuery.data?.fabrics ?? []).map((f) => {
                const sub = [
                  f.consumedQty > 0
                    ? `مستهلك ${f.consumedQty} ${f.unit}`
                    : null,
                  f.cutQty > 0 ? `مقصوص ${f.cutQty}` : null,
                  `${f.modelsCount} موديل`,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <CollapsibleCard
                    key={f.fabricKey}
                    title={f.name}
                    subtitle={sub || f.supplier || undefined}
                    badge={
                      <View style={styles.badgePill}>
                        <Text style={styles.badgePillText}>
                          {f.consumedQty > 0
                            ? `${f.consumedQty} ${f.unit}`
                            : `${f.cutQty} قطعة`}
                        </Text>
                      </View>
                    }
                  >
                    <View style={styles.miniStatsRow}>
                      <View style={styles.miniStat}>
                        <Text style={styles.miniStatVal}>
                          {f.consumedQty} {f.unit}
                        </Text>
                        <Text style={styles.miniStatLabel}>مادة مستهلكة</Text>
                      </View>
                      <View style={styles.miniStat}>
                        <Text style={styles.miniStatVal}>{f.cutQty}</Text>
                        <Text style={styles.miniStatLabel}>مقصوص</Text>
                      </View>
                      <View style={styles.miniStat}>
                        <Text style={styles.miniStatVal}>
                          {f.workshopReceivedQty}
                        </Text>
                        <Text style={styles.miniStatLabel}>مشغل</Text>
                      </View>
                      <View style={styles.miniStat}>
                        <Text
                          style={[styles.miniStatVal, styles.miniStatValOk]}
                        >
                          {f.deliveredQty}
                        </Text>
                        <Text style={styles.miniStatLabel}>مسلّم</Text>
                      </View>
                    </View>

                    {f.colors.slice(0, 4).map((c) => (
                      <View key={c.color} style={styles.colorRow}>
                        <View style={styles.colorNameRow}>
                          <View
                            style={[
                              styles.colorDot,
                              { backgroundColor: colorDot(c.color) },
                            ]}
                          />
                          <Text style={styles.colorName}>{c.color}</Text>
                        </View>
                        <Text style={styles.colorMeta}>
                          {c.consumedQty > 0
                            ? `${c.consumedQty} ${f.unit} · `
                            : ""}
                          قص {c.cutQty} · تسليم {c.deliveredQty}
                        </Text>
                      </View>
                    ))}

                    <Pressable
                      style={styles.detailBtn}
                      onPress={() =>
                        router.push(
                          `/(app)/reports/fabric?fabricKey=${encodeURIComponent(
                            f.fabricKey,
                          )}&from=${fromYmd}&to=${toYmdStr}${
                            stepsParam
                              ? `&steps=${encodeURIComponent(stepsParam)}`
                              : ""
                          }` as any,
                        )
                      }
                    >
                      <Text style={styles.detailBtnText}>
                        عرض تفاصيل القماش والموديلات ({f.modelsCount})
                      </Text>
                      <Ionicons
                        name="chevron-back"
                        size={16}
                        color={colors.primary}
                      />
                    </Pressable>
                  </CollapsibleCard>
                );
              })
            )}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {/* Workshop stage sub-filter */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetRow}
            >
              {(
                [
                  { key: "ALL", label: "كل الأقسام" },
                  { key: "SEWING", label: "خياطة وتجميع" },
                  { key: "BUTTONHOLES", label: "عراوي" },
                  { key: "ACCESSORIES", label: "تجهيز إكسسوارات" },
                ] as const
              ).map((item) => {
                const active = wsStageFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    style={[
                      styles.presetChip,
                      active && styles.presetChipActive,
                    ]}
                    onPress={() => setWsStageFilter(item.key)}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        active && styles.presetTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {filteredWorkshops.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons
                  name="people-outline"
                  size={28}
                  color={colors.textMuted}
                />
                <Text style={styles.emptyText}>
                  لا يوجد نشاط للمشاغل في هذه الفترة
                </Text>
              </View>
            ) : (
              filteredWorkshops.map((w) => {
                const sub = [
                  w.sewingReceived > 0 ? `خياطة ${w.sewingReceived}` : null,
                  w.buttonholesReceived > 0
                    ? `عراوي ${w.buttonholesReceived}`
                    : null,
                  w.accessoryReady > 0 ? `إكسسوار ${w.accessoryReady}` : null,
                  `${w.modelsCount} موديل`,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <CollapsibleCard
                    key={w.workshopId}
                    title={w.name}
                    subtitle={sub}
                    badge={
                      <View style={styles.badgePill}>
                        <Text style={styles.badgePillText}>
                          مستلم {w.totalGarmentReceived + w.accessoryReady}
                        </Text>
                      </View>
                    }
                  >
                    <View style={styles.miniStatsRow}>
                      <View style={styles.miniStat}>
                        <Text
                          style={[styles.miniStatVal, styles.miniStatValOk]}
                        >
                          {w.sewingReceived}
                        </Text>
                        <Text style={styles.miniStatLabel}>
                          خياطة (مرسل {w.sewingSent})
                        </Text>
                      </View>
                      <View style={styles.miniStat}>
                        <Text
                          style={[styles.miniStatVal, styles.miniStatValOk]}
                        >
                          {w.buttonholesReceived}
                        </Text>
                        <Text style={styles.miniStatLabel}>
                          عراوي (مرسل {w.buttonholesSent})
                        </Text>
                      </View>
                      {w.accessorySent > 0 ||
                      w.accessoryReady > 0 ||
                      w.accessoryNeedsFix > 0 ? (
                        <View style={styles.miniStat}>
                          <Text
                            style={[styles.miniStatVal, styles.miniStatValOk]}
                          >
                            {w.accessoryReady}
                          </Text>
                          <Text style={styles.miniStatLabel}>
                            إكسسوار (مرسل {w.accessorySent})
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {w.models.slice(0, 3).map((m) => (
                      <Pressable
                        key={m.orderId}
                        style={styles.modelRow}
                        onPress={() =>
                          router.push(`/(app)/orders/${m.orderId}` as any)
                        }
                      >
                        <View style={styles.modelMain}>
                          <Text style={styles.modelTitle} numberOfLines={1}>
                            {m.orderNumber}
                            {m.title ? ` · ${m.title}` : ""}
                          </Text>
                          <Text style={styles.modelSub} numberOfLines={1}>
                            {[
                              m.sewingReceived > 0 || m.sewingSent > 0
                                ? `خياطة ${m.sewingReceived}/${m.sewingSent}`
                                : null,
                              m.buttonholesReceived > 0 || m.buttonholesSent > 0
                                ? `عراوي ${m.buttonholesReceived}/${m.buttonholesSent}`
                                : null,
                              m.accessoryReady > 0 || m.accessorySent > 0
                                ? `إكسسوار ${m.accessoryReady}/${m.accessorySent}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                        </View>
                        <Ionicons
                          name="chevron-back"
                          size={16}
                          color={colors.textMuted}
                        />
                      </Pressable>
                    ))}

                    <Pressable
                      style={styles.detailBtn}
                      onPress={() =>
                        router.push(
                          `/(app)/reports/workshop?workshopId=${w.workshopId}&from=${fromYmd}&to=${toYmdStr}${
                            stepsParam
                              ? `&steps=${encodeURIComponent(stepsParam)}`
                              : ""
                          }` as any,
                        )
                      }
                    >
                      <Text style={styles.detailBtnText}>
                        عرض كل أعمال المشغل ({w.modelsCount} موديل)
                      </Text>
                      <Ionicons
                        name="chevron-back"
                        size={16}
                        color={colors.primary}
                      />
                    </Pressable>
                  </CollapsibleCard>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {isAdmin ? (
        <Pressable
          style={({ pressed }) => [
            styles.adminFab,
            { bottom: insets.bottom + spacing.xxl - 50 },
            rtl.leftEdge(spacing.xl),
            pressed && styles.adminFabPressed,
          ]}
          onPress={() => router.push("/(app)/employees")}
          accessibilityLabel="إدارة الموظفين والنشاطات"
        >
          <Ionicons name="people" size={26} color={colors.onPrimary} />
        </Pressable>
      ) : null}

      <DatePickerModal
        visible={activePicker !== null}
        title={
          activePicker === "from" ? "اختر تاريخ البداية" : "اختر تاريخ النهاية"
        }
        value={activePicker === "from" ? fromDate : toDate}
        rangeStart={fromDate}
        rangeEnd={toDate}
        onClose={() => setActivePicker(null)}
        onSelect={(picked) => {
          if (activePicker) handlePickedDate(activePicker, picked);
          setActivePicker(null);
        }}
      />

      <ReportPdfModal
        visible={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        activeTab={tab}
        fromYmd={fromYmd}
        toYmd={toYmdStr}
        stepsParam={stepsParam}
        search={search}
        currentWsStage={wsStageFilter}
        overviewData={overviewQuery.data}
        fabricsData={fabricsQuery.data}
        workshopsData={workshopsQuery.data}
        ensureData={ensureReportDataForPdf}
      />
    </View>
  );
}
