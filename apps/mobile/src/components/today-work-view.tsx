import { useEffect, useMemo, useState } from "react";
import {
  Image,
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
import Svg, { Circle } from "react-native-svg";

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
import { API_URL } from "@/lib/api-client";
import { formatOrderNumber, getOrderThumb } from "@/lib/order-status";
import { styles } from "@/styles/today-work.styles";
import { colors } from "@/styles/theme";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const RING_SIZE = 66;
const RING_STROKE = 6;
const RING_HALF = RING_SIZE / 2;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function ProgressRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);

  return (
    <View style={styles.ringWrap}>
      <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
        <Circle
          cx={RING_HALF}
          cy={RING_HALF}
          r={RING_RADIUS}
          stroke={colors.panel}
          strokeWidth={RING_STROKE}
          fill="none"
        />
        {clamped > 0 ? (
          <Circle
            cx={RING_HALF}
            cy={RING_HALF}
            r={RING_RADIUS}
            stroke={colors.primary}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
            strokeDashoffset={offset}
            rotation={-90}
            originX={RING_HALF}
            originY={RING_HALF}
            fill="none"
          />
        ) : null}
      </Svg>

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

function statusBadgeColors(state: RowState) {
  switch (state) {
    case "done":
      return {
        bg: colors.step.done.pillBg,
        text: colors.step.done.pillText,
        label: "تم الانتهاء",
      };
    case "hold":
    case "late":
      return {
        bg: colors.dangerBg,
        text: colors.dangerText,
        label: state === "hold" ? "معلق" : "متأخر",
      };
    case "doing":
      return {
        bg: colors.step.inProgress.pillBg,
        text: colors.step.inProgress.pillText,
        label: "قيد العمل",
      };
    default:
      return {
        bg: colors.surface,
        text: colors.textSecondary,
        label: "لم يبدأ",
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
  const badge = statusBadgeColors(row.state);
  const thumb = getOrderThumb(row.orderNumber);
  const pct = row.total > 0 ? Math.min(100, (row.done / row.total) * 100) : 0;

  const hasExtraTags =
    Boolean(row.late || row.due || row.hold) || Boolean(row.who);

  const resolvedUri = row.imageUrl
    ? row.imageUrl.startsWith("http")
      ? row.imageUrl
      : `${API_URL}${row.imageUrl}`
    : null;

  return (
    <View style={styles.rowCard}>
      {/* Right side in RTL: order photo or fallback emoji */}
      <View style={styles.rowThumb}>
        {resolvedUri ? (
          <Image
            source={{ uri: resolvedUri }}
            style={styles.rowThumbImg}
            resizeMode="cover"
          />
        ) : (
          <Text style={styles.rowThumbEmoji}>{thumb.emoji}</Text>
        )}
      </View>

      {/* Center: order number + status pill, title/note, optional progress/tags */}
      <View style={styles.rowMain}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowOrderNum}>
            {formatOrderNumber(row.orderNumber)}
          </Text>

          <View style={[styles.rowStatusPill, { backgroundColor: badge.bg }]}>
            <Text style={[styles.rowStatusPillText, { color: badge.text }]}>
              {badge.label}
            </Text>
          </View>
        </View>

        {row.title ? (
          <Text style={styles.rowOrderTitle}>{row.title}</Text>
        ) : null}

        {!isQty && row.note ? (
          <Text style={styles.rowSub}>{row.note}</Text>
        ) : null}

        {isQty ? (
          <>
            <Text style={styles.rowSub}>
              باقي <Text style={styles.rowSubWarnNum}>{row.left}</Text> قطعة{" "}
              {station.verb ?? ""}
            </Text>
            <View style={styles.rowBarTrack}>
              <View
                style={[
                  styles.rowBarFill,
                  { width: `${pct}%`, backgroundColor: palette.bar },
                ]}
              />
            </View>
          </>
        ) : null}

        {hasExtraTags ? (
          <View style={styles.tagsRow}>
            {row.late ? (
              <View style={[styles.tag, styles.tagBad]}>
                <Ionicons
                  name="warning-outline"
                  size={11}
                  color={colors.dangerText}
                />
                <Text style={[styles.tagText, styles.tagBadText]}>
                  متأخر{row.due ? ` · كان ${row.due}` : ""}
                </Text>
              </View>
            ) : row.due ? (
              <View style={styles.tag}>
                <Ionicons
                  name="time-outline"
                  size={11}
                  color={colors.textSecondary}
                />
                <Text style={styles.tagText}>حتى {row.due}</Text>
              </View>
            ) : null}

            {row.hold ? (
              <View style={[styles.tag, styles.tagBad]}>
                <Ionicons
                  name="warning-outline"
                  size={11}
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

      {/* Left side in RTL: optional qty fraction + عرض */}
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

    for (const s of stations) {
      if (s.kind === "qty") {
        totalQty += s.total;
        doneQty += s.done;
      }
      alerts += s.alertCount;
      if (s.state === "idle" || s.state === "warn") activeStations++;
    }

    const pct = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : 0;

    return {
      totalQty,
      doneQty,
      leftQty: Math.max(0, totalQty - doneQty),
      pct,
      alerts,
      activeStations,
    };
  }, [stations]);

  const pendingStations = useMemo(() => {
    return stations
      .map((s) => ({
        station: s,
        todoRows: s.rows.filter((r) => !r.isDone),
      }))
      .filter(({ todoRows }) => todoRows.length > 0);
  }, [stations]);

  const todayLabel = useMemo(() => formatArabicToday(), []);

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
        <View style={styles.summaryTopRow}>
          <View style={styles.summaryBody}>
            <Text style={styles.summaryTitle}>تقدم اليوم</Text>
            <Text style={styles.summarySubtitle}>
              أنجزت <Text style={styles.summaryNum}>{summary.doneQty}</Text> من{" "}
              <Text style={styles.summaryNum}>{summary.totalQty}</Text> قطعة
            </Text>
          </View>

          <ProgressRing pct={summary.pct} />
        </View>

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
              <Text style={[styles.summaryChipText, styles.summaryChipBadText]}>
                {arCount(summary.alerts, "تنبيه واحد", "تنبيهان", "تنبيهات")}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Stations List (Pending items only) */}
      {pendingStations.length === 0 ? (
        <Text style={styles.emptyState}>لا توجد مهام متبقية اليوم</Text>
      ) : (
        pendingStations.map(({ station, todoRows }) => {
          const isOpen = openKeys.has(station.key);
          const theme = stationTheme(station.state);
          const barPct =
            station.total > 0
              ? Math.min(100, Math.round((station.done / station.total) * 100))
              : 0;

          return (
            <View key={station.key} style={styles.stationCard}>
              <Pressable
                style={styles.stationHead}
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
                  <Text style={styles.stationTitle} numberOfLines={1}>
                    {station.name}
                  </Text>
                  <Text style={styles.stationMeta} numberOfLines={1}>
                    {stationMetaText(station)}
                  </Text>
                </View>

                <View style={styles.stationCountCol}>
                  <View style={styles.ltrFractionRow}>
                    <Text style={styles.stationCountDone}>{station.done}</Text>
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
              </Pressable>

              <View style={styles.stationBarTrack}>
                <View
                  style={[
                    styles.stationBarFill,
                    { width: `${barPct}%`, backgroundColor: theme.barColor },
                  ]}
                />
              </View>

              {isOpen ? (
                <View style={styles.stationBody}>
                  <View style={styles.groupLabelRow}>
                    <Text style={styles.groupLabelText}>المتبقي</Text>
                    <View style={styles.groupCountPill}>
                      <Text style={styles.groupCountText}>
                        {todoRows.length}
                      </Text>
                    </View>
                  </View>
                  {todoRows.map((row) => (
                    <StationOrderRow
                      key={`${station.key}-p-${row.orderId}`}
                      station={station}
                      row={row}
                      onOpen={(orderId) =>
                        router.push(`/(app)/orders/${orderId}`)
                      }
                    />
                  ))}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
