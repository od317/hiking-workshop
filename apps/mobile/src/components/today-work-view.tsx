import { useEffect, useMemo, useState } from "react";
import {
  LayoutAnimation,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  UIManager,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import {
  arCount,
  formatArabicToday,
  RowState,
  StationKey,
  stationMetaText,
  StationState,
  TodayRow,
  TodayStation,
} from "@/lib/today-board";
import { styles } from "@/styles/today-work.styles";
import { colors } from "@/styles/theme";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type FilterMode = "all" | "todo" | "done";

function ProgressRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const deg = (clamped / 100) * 360;
  const rightDeg = Math.min(deg, 180) - 180;
  const leftDeg = Math.max(0, deg - 180) - 180;

  return (
    <View style={styles.ringWrap}>
      <View style={styles.ringTrack} />

      {/* Right half (0% -> 50%) */}
      {clamped > 0 ? (
        <View style={styles.ringHalfRightMask}>
          <View
            style={[
              styles.ringRotatorRight,
              { transform: [{ rotate: `${rightDeg}deg` }] },
            ]}
          >
            <View style={styles.ringArcRightClip}>
              <View style={styles.ringArcCircleRight} />
            </View>
          </View>
        </View>
      ) : null}

      {/* Left half (50% -> 100%) */}
      {clamped > 50 ? (
        <View style={styles.ringHalfLeftMask}>
          <View
            style={[
              styles.ringRotatorLeft,
              { transform: [{ rotate: `${leftDeg}deg` }] },
            ]}
          >
            <View style={styles.ringArcLeftClip}>
              <View style={styles.ringArcCircleLeft} />
            </View>
          </View>
        </View>
      ) : null}

      {/* Rounded line caps */}
      {clamped > 0 && clamped < 100 ? (
        <>
          <View style={styles.ringCapLayer}>
            <View style={styles.ringCapDot} />
          </View>
          <View
            style={[
              styles.ringCapLayer,
              { transform: [{ rotate: `${deg}deg` }] },
            ]}
          >
            <View style={styles.ringCapDot} />
          </View>
        </>
      ) : null}

      <Text style={styles.ringPctText}>{clamped}%</Text>
    </View>
  );
}

function stationTheme(state: StationState) {
  switch (state) {
    case "warn":
      return {
        icon: "warning-outline" as const,
        iconBg: colors.step.inProgress.pillBg,
        iconColor: colors.step.inProgress.dot,
        barColor: colors.step.inProgress.dot,
      };
    case "ok":
      return {
        icon: "checkmark" as const,
        iconBg: colors.step.done.pillBg,
        iconColor: colors.step.done.dot,
        barColor: colors.step.done.dot,
      };
    case "empty":
      return {
        icon: "remove" as const,
        iconBg: colors.panel,
        iconColor: colors.textMuted,
        barColor: colors.panel,
      };
    default:
      return {
        icon: "time-outline" as const,
        iconBg: colors.primaryTint,
        iconColor: colors.primary,
        barColor: colors.primary,
      };
  }
}

function rowColors(state: RowState) {
  switch (state) {
    case "done":
      return {
        dot: colors.step.done.dot,
        bar: colors.step.done.dot,
      };
    case "hold":
    case "late":
      return {
        dot: colors.remove,
        bar: colors.remove,
      };
    case "doing":
      return {
        dot: colors.step.inProgress.dot,
        bar: colors.step.inProgress.dot,
      };
    default:
      return {
        dot: colors.step.notStarted.dot,
        bar: colors.primary,
      };
  }
}

function StationOrderRow({
  station,
  row,
  onOpen,
}: {
  station: TodayStation;
  row: TodayRow;
  onOpen: (orderId: string) => void;
}) {
  const isQty = station.kind === "qty";
  const palette = rowColors(row.state);
  const pct = row.total > 0 ? Math.min(100, (row.done / row.total) * 100) : 0;

  const hasTags =
    (!isQty && !row.isDone) ||
    Boolean(!row.isDone && (row.late || row.due || row.hold)) ||
    Boolean(row.who);

  return (
    <View style={[styles.rowCard, row.isDone && styles.rowCardDone]}>
      {/* Status dot / checkmark */}
      {row.isDone ? (
        <View style={styles.dotDone}>
          <Ionicons name="checkmark" size={11} color={colors.onPrimary} />
        </View>
      ) : (
        <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      )}

      {/* Main content */}
      <View style={styles.rowMain}>
        <View style={styles.rowTitleLine}>
          <Text style={[styles.rowOrderNum, row.isDone && styles.rowMutedText]}>
            {row.orderNumber}
          </Text>
          {row.title ? (
            <Text
              style={[styles.rowOrderTitle, row.isDone && styles.rowMutedText]}
              numberOfLines={1}
            >
              {row.title}
            </Text>
          ) : null}
        </View>

        {row.isDone ? (
          <Text style={styles.rowSubDone}>تم الانتهاء</Text>
        ) : isQty ? (
          <Text style={styles.rowSub}>
            باقي <Text style={styles.rowSubWarnNum}>{row.left}</Text> قطعة{" "}
            {station.verb ?? ""}
          </Text>
        ) : row.note ? (
          <Text style={styles.rowSub}>{row.note}</Text>
        ) : null}

        {isQty ? (
          <View style={styles.rowBarTrack}>
            <View
              style={[
                styles.rowBarFill,
                { width: `${pct}%`, backgroundColor: palette.bar },
              ]}
            />
          </View>
        ) : null}

        {hasTags ? (
          <View style={styles.tagsRow}>
            {!isQty && !row.isDone ? (
              <View
                style={[styles.tag, row.state === "doing" && styles.tagDoing]}
              >
                <Text
                  style={[
                    styles.tagText,
                    row.state === "doing" && styles.tagDoingText,
                  ]}
                >
                  {row.state === "doing" ? "قيد العمل" : "لم يبدأ"}
                </Text>
              </View>
            ) : null}

            {!row.isDone && row.late ? (
              <View style={[styles.tag, styles.tagBad]}>
                <Ionicons
                  name="warning-outline"
                  size={12}
                  color={colors.dangerText}
                />
                <Text style={[styles.tagText, styles.tagBadText]}>
                  متأخر{row.due ? ` · كان ${row.due}` : ""}
                </Text>
              </View>
            ) : !row.isDone && row.due ? (
              <View style={styles.tag}>
                <Ionicons
                  name="time-outline"
                  size={12}
                  color={colors.textSecondary}
                />
                <Text style={styles.tagText}>حتى {row.due}</Text>
              </View>
            ) : null}

            {!row.isDone && row.hold ? (
              <View style={[styles.tag, styles.tagBad]}>
                <Ionicons
                  name="warning-outline"
                  size={12}
                  color={colors.dangerText}
                />
                <Text style={[styles.tagText, styles.tagBadText]}>
                  معلق: {row.hold}
                </Text>
              </View>
            ) : null}

            {row.who ? (
              <View style={styles.tag}>
                <Text style={styles.tagText}>{row.who}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Side: fraction + عرض */}
      <View style={styles.rowSide}>
        {isQty ? (
          <View style={styles.ltrFractionRow}>
            <Text style={styles.rowFractionDone}>{row.done}</Text>
            <Text style={styles.rowFractionTotal}>/{row.total}</Text>
          </View>
        ) : null}

        <Pressable
          style={({ pressed }) => [
            styles.viewBtn,
            pressed && styles.viewBtnPressed,
          ]}
          onPress={() => onOpen(row.orderId)}
        >
          <Text style={styles.viewBtnText}>عرض</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function TodayWorkView({
  stations,
  refreshing,
  onRefresh,
}: {
  stations: TodayStation[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterMode>("all");
  const [openKeys, setOpenKeys] = useState<Set<StationKey>>(new Set());
  const [initialized, setInitialized] = useState(false);

  // Auto-open the first station with alerts (or first active station) on initial load
  useEffect(() => {
    if (initialized || stations.length === 0) return;
    const first =
      stations.find((s) => s.state === "warn") ??
      stations.find((s) => s.state === "idle");
    if (first) {
      setOpenKeys(new Set([first.key]));
    }
    setInitialized(true);
  }, [stations, initialized]);

  const toggleStation = (key: StationKey) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const summary = useMemo(() => {
    let totalQty = 0;
    let doneQty = 0;
    let alerts = 0;
    let activeStations = 0;
    let allRows = 0;
    let doneRows = 0;

    for (const s of stations) {
      if (s.kind === "qty") {
        totalQty += s.total;
        doneQty += s.done;
      }
      alerts += s.alertCount;
      if (s.state === "idle" || s.state === "warn") activeStations++;
      allRows += s.rows.length;
      doneRows += s.rows.filter((r) => r.isDone).length;
    }

    const pct = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : 0;

    return {
      totalQty,
      doneQty,
      leftQty: Math.max(0, totalQty - doneQty),
      pct,
      alerts,
      activeStations,
      counts: {
        all: allRows,
        todo: allRows - doneRows,
        done: doneRows,
      },
    };
  }, [stations]);

  const visibleStations = useMemo(() => {
    return stations
      .map((s) => {
        const pend = s.rows.filter((r) => !r.isDone);
        const done = s.rows.filter((r) => r.isDone);
        const showP = filter !== "done" ? pend : [];
        const showD = filter !== "todo" ? done : [];
        return { station: s, showP, showD };
      })
      .filter(({ station, showP, showD }) => {
        if (station.state === "empty") return filter === "all";
        return showP.length > 0 || showD.length > 0;
      });
  }, [stations, filter]);

  const todayLabel = useMemo(() => formatArabicToday(), []);

  const FILTER_TABS: { key: FilterMode; label: string }[] = [
    { key: "all", label: "الكل" },
    { key: "todo", label: "المتبقي" },
    { key: "done", label: "المنجز" },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={styles.dateText}>{todayLabel}</Text>

      {/* Summary Card */}
      <View style={styles.summaryCard}>
        <ProgressRing pct={summary.pct} />

        <View style={styles.summaryBody}>
          <Text style={styles.summaryTitle}>تقدم اليوم</Text>
          <Text style={styles.summarySubtitle}>
            أنجزت <Text style={styles.summaryNum}>{summary.doneQty}</Text> من{" "}
            <Text style={styles.summaryNum}>{summary.totalQty}</Text> قطعة
          </Text>

          <View style={styles.summaryChips}>
            <View style={styles.summaryChip}>
              <Text style={styles.summaryChipText}>
                باقي {summary.leftQty} قطعة
              </Text>
            </View>

            <View style={styles.summaryChip}>
              <Text style={styles.summaryChipText}>
                {summary.activeStations} مراحل مفتوحة
              </Text>
            </View>

            {summary.alerts > 0 ? (
              <View style={[styles.summaryChip, styles.summaryChipBad]}>
                <Text
                  style={[styles.summaryChipText, styles.summaryChipBadText]}
                >
                  {arCount(summary.alerts, "تنبيه واحد", "تنبيهان", "تنبيهات")}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* 3-Way Segmented Filter */}
      <View style={styles.segWrap}>
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.segBtn, active && styles.segBtnActive]}
              onPress={() => setFilter(tab.key)}
            >
              <Text style={[styles.segLabel, active && styles.segLabelActive]}>
                {tab.label}
              </Text>
              <Text style={[styles.segCount, active && styles.segCountActive]}>
                {summary.counts[tab.key]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Stations List */}
      {visibleStations.length === 0 ? (
        <Text style={styles.emptyState}>لا توجد عناصر في هذا العرض</Text>
      ) : (
        visibleStations.map(({ station, showP, showD }) => {
          const isEmpty = station.state === "empty";
          const isOpen = !isEmpty && openKeys.has(station.key);
          const theme = stationTheme(station.state);
          const barPct =
            station.total > 0
              ? Math.min(100, Math.round((station.done / station.total) * 100))
              : 0;

          return (
            <View key={station.key} style={styles.stationCard}>
              <Pressable
                style={styles.stationHead}
                disabled={isEmpty}
                onPress={() => toggleStation(station.key)}
              >
                <View
                  style={[
                    styles.stationIconBox,
                    { backgroundColor: theme.iconBg },
                  ]}
                >
                  <Ionicons
                    name={theme.icon}
                    size={18}
                    color={theme.iconColor}
                  />
                </View>

                <View style={styles.stationTitleCol}>
                  <Text
                    style={[
                      styles.stationTitle,
                      isEmpty && styles.stationTitleEmpty,
                    ]}
                    numberOfLines={1}
                  >
                    {station.name}
                  </Text>
                  <Text style={styles.stationMeta} numberOfLines={1}>
                    {stationMetaText(station)}
                  </Text>
                </View>

                {!isEmpty ? (
                  <>
                    <View style={styles.stationCountCol}>
                      <View style={styles.ltrFractionRow}>
                        <Text style={styles.stationCountDone}>
                          {station.done}
                        </Text>
                        <Text style={styles.stationCountTotal}>
                          /{station.total}
                        </Text>
                      </View>
                      <Text style={styles.stationCountUnit}>
                        {station.kind === "qty" ? "قطعة" : "مهام"}
                      </Text>
                    </View>

                    <Ionicons
                      name={isOpen ? "chevron-up" : "chevron-down"}
                      size={18}
                      color={colors.textMuted}
                    />
                  </>
                ) : null}
              </Pressable>

              {!isEmpty ? (
                <View style={styles.stationBarTrack}>
                  <View
                    style={[
                      styles.stationBarFill,
                      { width: `${barPct}%`, backgroundColor: theme.barColor },
                    ]}
                  />
                </View>
              ) : null}

              {isOpen ? (
                <View style={styles.stationBody}>
                  {showP.length > 0 ? (
                    <>
                      <View style={styles.groupLabelRow}>
                        <Text style={styles.groupLabelText}>المتبقي</Text>
                        <View style={styles.groupCountPill}>
                          <Text style={styles.groupCountText}>
                            {showP.length}
                          </Text>
                        </View>
                      </View>
                      {showP.map((row) => (
                        <StationOrderRow
                          key={`${station.key}-p-${row.orderId}`}
                          station={station}
                          row={row}
                          onOpen={(orderId) =>
                            router.push(`/(app)/orders/${orderId}`)
                          }
                        />
                      ))}
                    </>
                  ) : null}

                  {showD.length > 0 ? (
                    <>
                      <View style={styles.groupLabelRow}>
                        <Text style={styles.groupLabelText}>تم اليوم</Text>
                        <View style={styles.groupCountPill}>
                          <Text style={styles.groupCountText}>
                            {showD.length}
                          </Text>
                        </View>
                      </View>
                      {showD.map((row) => (
                        <StationOrderRow
                          key={`${station.key}-d-${row.orderId}`}
                          station={station}
                          row={row}
                          onOpen={(orderId) =>
                            router.push(`/(app)/orders/${orderId}`)
                          }
                        />
                      ))}
                    </>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
