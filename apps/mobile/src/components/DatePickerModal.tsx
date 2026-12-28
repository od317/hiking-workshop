import { useEffect, useMemo, useState } from "react";
import {
  I18nManager,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { fonts } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

const PALETTE = {
  backdrop: "rgba(15, 23, 42, 0.45)",
  primary: "#1D4ED8",
  deepBlue: "#0037B0",
  selectedBg: "#DCE1FF",
  selectedBorder: "#B7C4FF",
  rangeBg: "rgba(220, 225, 255, 0.38)",
  surface: "#FFFFFF",
  border: "rgba(196, 197, 215, 0.6)",
  borderSoft: "rgba(196, 197, 215, 0.4)",
  divider: "rgba(196, 197, 215, 0.5)",
  gridDivider: "rgba(196, 197, 215, 0.55)",
  summaryDivider: "rgba(196, 197, 215, 0.7)",
  closeBg: "#F1F5F9",
  closeIcon: "#475569",
  mintTrack: "#E2F1EB",
  mintCard: "#E8F7F1",
  summaryBg: "rgba(213, 228, 248, 0.45)",
  textDark: "#111E1A",
  textSecondary: "#434655",
  textMutedDay: "rgba(67, 70, 85, 0.35)",
  white: "#FFFFFF",
};

const MONTHS_AR = [
  "كانون الثاني",
  "شباط",
  "آذار",
  "نيسان",
  "أيار",
  "حزيران",
  "تموز",
  "آب",
  "أيلول",
  "تشرين الأول",
  "تشرين الثاني",
  "كانون الأول",
];

// Saturday -> Friday (matches SVG right-to-left order: س ح ن ث ر خ ج)
const WEEKDAYS_AR = ["س", "ح", "ن", "ث", "ر", "خ", "ج"];

const FULL_WEEKDAYS_AR = [
  "الأحد",
  "الإثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

const pad = (n: number) => String(n).padStart(2, "0");

function stripTime(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function to12Hour(hours24: number): { hour12: number; period: "AM" | "PM" } {
  const period: "AM" | "PM" = hours24 >= 12 ? "PM" : "AM";
  const hour12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return { hour12, period };
}

function to24Hour(hour12: number, period: "AM" | "PM"): number {
  if (period === "AM") return hour12 === 12 ? 0 : hour12;
  return hour12 === 12 ? 12 : hour12 + 12;
}

interface CalendarCell {
  date: Date;
  inCurrentMonth: boolean;
}

export interface DatePickerModalProps {
  visible: boolean;
  mode?: "date" | "time";
  title?: string;
  value: Date;
  /** When mode="date", optionally show the current time alongside the date in the summary box */
  showTimeSummary?: boolean;
  rangeStart?: Date;
  rangeEnd?: Date;
  confirmLabel?: string;
  onSelect: (date: Date) => void;
  onClose: () => void;
}

export function DatePickerModal({
  visible,
  mode = "date",
  title,
  value,
  showTimeSummary = false,
  rangeStart,
  rangeEnd,
  confirmLabel = "تأكيد الاختيار",
  onSelect,
  onClose,
}: DatePickerModalProps) {
  const [draftDate, setDraftDate] = useState<Date>(() => stripTime(value));
  const [viewYear, setViewYear] = useState(value.getFullYear());
  const [viewMonth, setViewMonth] = useState(value.getMonth());
  const [pickingMonth, setPickingMonth] = useState(false);

  const initialTime = to12Hour(value.getHours());
  const [hour12, setHour12] = useState(initialTime.hour12);
  const [minute, setMinute] = useState(value.getMinutes());
  const [period, setPeriod] = useState<"AM" | "PM">(initialTime.period);

  useEffect(() => {
    if (visible) {
      setDraftDate(stripTime(value));
      setViewYear(value.getFullYear());
      setViewMonth(value.getMonth());
      setPickingMonth(false);
      const t = to12Hour(value.getHours());
      setHour12(t.hour12);
      setMinute(value.getMinutes());
      setPeriod(t.period);
    }
  }, [visible, value, mode]);

  const today = useMemo(() => stripTime(new Date()), []);
  const startMs = rangeStart ? stripTime(rangeStart).getTime() : null;
  const endMs = rangeEnd ? stripTime(rangeEnd).getTime() : null;

  const weeks = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 1) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();

    const cells: CalendarCell[] = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({
        date: new Date(viewYear, viewMonth - 1, prevMonthLastDay - i),
        inCurrentMonth: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        date: new Date(viewYear, viewMonth, day),
        inCurrentMonth: true,
      });
    }

    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      cells.push({
        date: new Date(viewYear, viewMonth + 1, nextDay++),
        inCurrentMonth: false,
      });
    }

    const rows: CalendarCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [viewYear, viewMonth]);

  const goPrev = () => {
    if (pickingMonth) {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (pickingMonth) {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayPress = (cell: CalendarCell) => {
    const picked = stripTime(cell.date);
    setDraftDate(picked);
    if (!cell.inCurrentMonth) {
      setViewYear(picked.getFullYear());
      setViewMonth(picked.getMonth());
    }
  };

  const stepHour = (delta: number) => {
    setHour12((prev) => ((prev - 1 + delta + 12) % 12) + 1);
  };

  const stepMinute = (delta: number) => {
    setMinute((prev) => (prev + delta + 60) % 60);
  };

  const handleConfirm = () => {
    if (mode === "time") {
      // Preserve existing date, update only hours & minutes
      const result = new Date(
        value.getFullYear(),
        value.getMonth(),
        value.getDate(),
        to24Hour(hour12, period),
        minute,
        0,
        0,
      );
      onSelect(result);
      return;
    }

    // Preserve existing time, update only year, month & day
    const result = new Date(
      draftDate.getFullYear(),
      draftDate.getMonth(),
      draftDate.getDate(),
      value.getHours(),
      value.getMinutes(),
      0,
      0,
    );
    onSelect(result);
  };

  const resolvedTitle =
    title ?? (mode === "time" ? "اختر الوقت" : "اختر التاريخ");

  const summaryDateText = `${FULL_WEEKDAYS_AR[draftDate.getDay()]}، ${draftDate.getDate()} ${MONTHS_AR[draftDate.getMonth()]} ${draftDate.getFullYear()}`;
  const valueTime = to12Hour(value.getHours());
  const summaryTimeText = `${pad(valueTime.hour12)}:${pad(value.getMinutes())} ${valueTime.period === "AM" ? "صباحاً" : "مساءً"}`;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={calStyles.backdrop} onPress={onClose}>
        {mode === "time" ? (
          /* ── Standalone Time Modal (SVG 2) ───────────────── */
          <Pressable
            style={calStyles.timeCard}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Header: Title + AM/PM Toggle */}
            <View style={calStyles.cardTopRow}>
              <View style={calStyles.titleGroup}>
                <Ionicons
                  name="time-outline"
                  size={19}
                  color={PALETTE.deepBlue}
                />
                <Text style={calStyles.cardTitle}>{resolvedTitle}</Text>
              </View>

              <View style={calStyles.ampmTrack}>
                <Pressable
                  style={[
                    calStyles.ampmBtn,
                    period === "AM" && calStyles.ampmBtnActive,
                  ]}
                  onPress={() => setPeriod("AM")}
                >
                  <Text
                    style={[
                      calStyles.ampmText,
                      period === "AM" && calStyles.ampmTextActive,
                    ]}
                  >
                    صباحاً
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    calStyles.ampmBtn,
                    period === "PM" && calStyles.ampmBtnActive,
                  ]}
                  onPress={() => setPeriod("PM")}
                >
                  <Text
                    style={[
                      calStyles.ampmText,
                      period === "PM" && calStyles.ampmTextActive,
                    ]}
                  >
                    مساءً
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Steppers: Minutes (right) + Hours (left) */}
            <View style={calStyles.steppersRow}>
              <View style={calStyles.stepperCard}>
                <Pressable
                  style={calStyles.stepperBtn}
                  onPress={() => stepMinute(1)}
                >
                  <Ionicons name="add" size={20} color={PALETTE.deepBlue} />
                </Pressable>

                <View style={calStyles.stepperCenter}>
                  <Text style={calStyles.stepperVal}>{pad(minute)}</Text>
                  <Text style={calStyles.stepperLabel}>دقيقة</Text>
                </View>

                <Pressable
                  style={calStyles.stepperBtn}
                  onPress={() => stepMinute(-1)}
                >
                  <Ionicons name="remove" size={20} color={PALETTE.deepBlue} />
                </Pressable>
              </View>

              <View style={calStyles.stepperCard}>
                <Pressable
                  style={calStyles.stepperBtn}
                  onPress={() => stepHour(1)}
                >
                  <Ionicons name="add" size={20} color={PALETTE.deepBlue} />
                </Pressable>

                <View style={calStyles.stepperCenter}>
                  <Text style={calStyles.stepperVal}>{pad(hour12)}</Text>
                  <Text style={calStyles.stepperLabel}>ساعة</Text>
                </View>

                <Pressable
                  style={calStyles.stepperBtn}
                  onPress={() => stepHour(-1)}
                >
                  <Ionicons name="remove" size={20} color={PALETTE.deepBlue} />
                </Pressable>
              </View>
            </View>

            {/* Confirm CTA */}
            <Pressable style={calStyles.confirmBtn} onPress={handleConfirm}>
              <Ionicons
                name="checkmark-circle-outline"
                size={20}
                color={PALETTE.white}
              />
              <Text style={calStyles.confirmBtnText}>{confirmLabel}</Text>
            </Pressable>
          </Pressable>
        ) : (
          /* ── Unified Date Modal (SVG 1) ──────────────────── */
          <ScrollView
            style={calStyles.scroll}
            contentContainerStyle={calStyles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Pressable
              style={calStyles.dateCard}
              onPress={(e) => e.stopPropagation()}
            >
              {/* Header: Calendar Title (right) + Close Button (left) */}
              <View style={calStyles.cardTopRow}>
                <View style={calStyles.titleGroup}>
                  <Ionicons
                    name="calendar-outline"
                    size={19}
                    color={PALETTE.deepBlue}
                  />
                  <Text style={calStyles.cardTitle}>{resolvedTitle}</Text>
                </View>

                <Pressable
                  style={calStyles.closeBtn}
                  onPress={onClose}
                  hitSlop={6}
                >
                  <Ionicons name="close" size={18} color={PALETTE.closeIcon} />
                </Pressable>
              </View>

              {/* Month / Year Nav Bar */}
              <View style={calStyles.navRow}>
                <Pressable
                  style={calStyles.squareBtn}
                  onPress={goPrev}
                  hitSlop={6}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={PALETTE.textDark}
                  />
                </Pressable>

                <Pressable
                  style={calStyles.navCenter}
                  onPress={() => setPickingMonth((prev) => !prev)}
                >
                  <Text style={calStyles.navTitle}>
                    {pickingMonth
                      ? String(viewYear)
                      : `${MONTHS_AR[viewMonth]} ${viewYear}`}
                  </Text>
                </Pressable>

                <Pressable
                  style={calStyles.squareBtn}
                  onPress={goNext}
                  hitSlop={6}
                >
                  <Ionicons
                    name="chevron-back"
                    size={18}
                    color={PALETTE.textDark}
                  />
                </Pressable>
              </View>

              {pickingMonth ? (
                <View style={calStyles.monthsGrid}>
                  {MONTHS_AR.map((label, idx) => {
                    const active = idx === viewMonth;
                    return (
                      <Pressable
                        key={label}
                        style={[
                          calStyles.monthCell,
                          active && calStyles.monthCellActive,
                        ]}
                        onPress={() => {
                          setViewMonth(idx);
                          setPickingMonth(false);
                        }}
                      >
                        <Text
                          style={[
                            calStyles.monthCellText,
                            active && calStyles.monthCellTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={calStyles.gridSection}>
                  {/* Weekday Headers */}
                  <View style={calStyles.weekHeaderRow}>
                    {WEEKDAYS_AR.map((d) => (
                      <View key={d} style={calStyles.daySlot}>
                        <Text style={calStyles.weekdayText}>{d}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Days Grid */}
                  <View style={calStyles.daysWrap}>
                    {weeks.map((week, wIdx) => (
                      <View key={wIdx} style={calStyles.weekRow}>
                        {week.map((cell) => {
                          const dayMs = cell.date.getTime();
                          const isSelected = isSameDay(cell.date, draftDate);
                          const isToday = isSameDay(cell.date, today);
                          const isInRange =
                            cell.inCurrentMonth &&
                            startMs !== null &&
                            endMs !== null &&
                            dayMs >= startMs &&
                            dayMs <= endMs;

                          return (
                            <View key={dayMs} style={calStyles.daySlot}>
                              <Pressable
                                style={[
                                  calStyles.dayBtn,
                                  isInRange &&
                                    !isSelected &&
                                    calStyles.dayBtnInRange,
                                  isSelected && calStyles.dayBtnSelected,
                                ]}
                                onPress={() => handleDayPress(cell)}
                              >
                                <Text
                                  style={[
                                    calStyles.dayText,
                                    !cell.inCurrentMonth &&
                                      calStyles.dayTextMuted,
                                    isInRange &&
                                      !isSelected &&
                                      calStyles.dayTextInRange,
                                    isSelected && calStyles.dayTextSelected,
                                  ]}
                                >
                                  {cell.date.getDate()}
                                </Text>
                                {isToday ? (
                                  <View style={calStyles.todayDot} />
                                ) : null}
                              </Pressable>
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Selection Summary Box */}
              <View style={calStyles.summaryCard}>
                <View style={calStyles.summaryColPrimary}>
                  <Text style={calStyles.summaryLabel}>التاريخ المحدد</Text>
                  <Text style={calStyles.summaryValue} numberOfLines={1}>
                    {summaryDateText}
                  </Text>
                </View>

                {showTimeSummary ? (
                  <>
                    <View style={calStyles.summaryDivider} />
                    <View style={calStyles.summaryColSecondary}>
                      <Text style={calStyles.summaryLabel}>الوقت المحدد</Text>
                      <Text style={calStyles.summaryValue} numberOfLines={1}>
                        {summaryTimeText}
                      </Text>
                    </View>
                  </>
                ) : null}
              </View>

              {/* Confirm CTA */}
              <Pressable style={calStyles.confirmBtn} onPress={handleConfirm}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={20}
                  color={PALETTE.white}
                />
                <Text style={calStyles.confirmBtnText}>{confirmLabel}</Text>
              </Pressable>
            </Pressable>
          </ScrollView>
        )}
      </Pressable>
    </Modal>
  );
}

const calStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: PALETTE.backdrop,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: 20,
  },

  // ── Unified Date Card (SVG 1) ─────────────────────────────
  dateCard: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    backgroundColor: PALETTE.surface,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 17,
    gap: 14,
  },

  // ── Standalone Time Card (SVG 2) ──────────────────────────
  timeCard: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    backgroundColor: PALETTE.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 17,
    gap: 18,
  },

  // ── Header ────────────────────────────────────────────────
  cardTopRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  titleGroup: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: PALETTE.textDark,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: PALETTE.closeBg,
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Month Navigator ───────────────────────────────────────
  navRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.divider,
  },
  squareBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  navCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
  },
  navTitle: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: PALETTE.textSecondary,
  },

  // ── Calendar Grid ─────────────────────────────────────────
  gridSection: {
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.gridDivider,
  },
  weekHeaderRow: {
    flexDirection: ROW,
    paddingBottom: 2,
  },
  weekRow: {
    flexDirection: ROW,
  },
  daySlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 2,
  },
  weekdayText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: PALETTE.textSecondary,
  },
  daysWrap: {
    gap: 4,
  },
  dayBtn: {
    width: "92%",
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  dayBtnInRange: {
    backgroundColor: PALETTE.rangeBg,
  },
  dayBtnSelected: {
    backgroundColor: PALETTE.selectedBg,
    borderWidth: 1,
    borderColor: PALETTE.selectedBorder,
  },
  dayText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: PALETTE.textDark,
  },
  dayTextMuted: {
    color: PALETTE.textMutedDay,
  },
  dayTextInRange: {
    fontFamily: fonts.bold,
    color: PALETTE.deepBlue,
  },
  dayTextSelected: {
    fontFamily: fonts.bold,
    color: PALETTE.deepBlue,
  },
  todayDot: {
    position: "absolute",
    bottom: 4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PALETTE.primary,
  },

  // ── Month Quick Grid ──────────────────────────────────────
  monthsGrid: {
    flexDirection: ROW,
    flexWrap: "wrap",
    gap: 8,
    paddingVertical: 4,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.gridDivider,
  },
  monthCell: {
    width: "30%",
    flexGrow: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.borderSoft,
    backgroundColor: PALETTE.surface,
    alignItems: "center",
  },
  monthCellActive: {
    backgroundColor: PALETTE.selectedBg,
    borderColor: PALETTE.selectedBorder,
  },
  monthCellText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: PALETTE.textDark,
  },
  monthCellTextActive: {
    fontFamily: fonts.bold,
    color: PALETTE.deepBlue,
  },

  // ── Time Card Controls ────────────────────────────────────
  ampmTrack: {
    flexDirection: ROW,
    backgroundColor: PALETTE.mintTrack,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.borderSoft,
    padding: 4,
    gap: 4,
  },
  ampmBtn: {
    paddingHorizontal: 12,
    height: 28,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  ampmBtnActive: {
    backgroundColor: PALETTE.primary,
  },
  ampmText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: PALETTE.textSecondary,
  },
  ampmTextActive: {
    fontFamily: fonts.bold,
    color: PALETTE.white,
  },
  steppersRow: {
    flexDirection: ROW,
    gap: 12,
  },
  stepperCard: {
    flex: 1,
    height: 66,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: PALETTE.mintCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.divider,
    paddingHorizontal: 8,
  },
  stepperBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperCenter: {
    alignItems: "center",
    justifyContent: "center",
  },
  stepperVal: {
    fontFamily: fonts.extraBold,
    fontSize: 19,
    color: PALETTE.textDark,
    lineHeight: 24,
  },
  stepperLabel: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: PALETTE.textSecondary,
  },

  // ── Summary Box ───────────────────────────────────────────
  summaryCard: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: PALETTE.summaryBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  summaryColPrimary: {
    flex: 1.4,
    alignItems: ALIGN_START,
    gap: 2,
  },
  summaryColSecondary: {
    flex: 1,
    alignItems: ALIGN_START,
    gap: 2,
  },
  summaryDivider: {
    width: 1,
    height: 32,
    backgroundColor: PALETTE.summaryDivider,
  },
  summaryLabel: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: PALETTE.textSecondary,
  },
  summaryValue: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: PALETTE.deepBlue,
  },

  // ── Confirm CTA ───────────────────────────────────────────
  confirmBtn: {
    height: 48,
    borderRadius: 6,
    backgroundColor: PALETTE.primary,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  confirmBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: PALETTE.white,
  },
});
