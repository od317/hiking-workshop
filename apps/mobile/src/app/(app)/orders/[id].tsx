import {
  ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ScreenHeader } from "@/components/ScreenHeader";
import { StepPanel } from "@/components/step-panels/step-panel";
import { OrderDetail, OrderStep, OrderStepType } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  getOrderStatus,
  STATUS_META,
  STEP_STATUS_UI,
} from "@/lib/order-status";
import { STATUS_LABELS, STEP_LABELS } from "@/lib/step-labels";
import { ROW_HEIGHT, styles } from "@/styles/order-detail.styles";
import { colors } from "@/styles/theme";

const AUTO_SCROLL_EDGE = 130;
const AUTO_SCROLL_STEP = 10;

/**
 * Drag maths with variable row heights.
 *
 * A collapsed row is ROW_HEIGHT tall; the one expanded row (if any) is
 * taller. A dragged row is always collapsed (dragging the expanded row
 * closes it first), so when rows swap they always shift by ROW_HEIGHT.
 * Only deciding WHICH slot the dragged row is over, and how far it has to
 * travel to land in it, needs the real heights.
 */
function computeTargetIndex(heights: number[], from: number, y: number) {
  const tops: number[] = [];
  let acc = 0;
  for (const h of heights) {
    tops.push(acc);
    acc += h;
  }

  const center = tops[from] + ROW_HEIGHT / 2 + y;
  let target = from;

  if (y >= 0) {
    for (let j = from + 1; j < heights.length; j++) {
      if (center > tops[j] + heights[j] - ROW_HEIGHT) target = j;
      else break;
    }
  } else {
    for (let j = from - 1; j >= 0; j--) {
      if (center < tops[j] + ROW_HEIGHT) target = j;
      else break;
    }
  }
  return target;
}

/** Distance the dragged row must move to sit exactly in slot `to`. */
function getSlotOffset(heights: number[], from: number, to: number) {
  let offset = 0;
  if (to > from) {
    for (let k = from + 1; k <= to; k++) offset += heights[k];
  } else if (to < from) {
    for (let k = to; k < from; k++) offset -= heights[k];
  }
  return offset;
}

const pad = (n: number) => String(n).padStart(2, "0");

const MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

function parseDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function timeOf(d: Date) {
  const h = d.getHours();
  const period = h >= 12 ? "م" : "ص";
  const h12 = h % 12 || 12;
  return `${pad(h12)}:${pad(d.getMinutes())} ${period}`;
}

/** 12 مارس 2026 */
function formatOrderDate(iso?: string | null) {
  const d = parseDate(iso);
  if (!d) return "—";
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** اليوم، 02:30 م  /  أمس، 11:15 ص  /  12 مارس، 09:00 ص */
function formatLastUpdate(iso?: string | null) {
  const d = parseDate(iso);
  if (!d) return "—";

  const now = new Date();
  const startOf = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dayDiff = Math.round((startOf(now) - startOf(d)) / 86_400_000);

  if (dayDiff === 0) return `اليوم، ${timeOf(d)}`;
  if (dayDiff === 1) return `أمس، ${timeOf(d)}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}، ${timeOf(d)}`;
}

interface DraggableStepRowProps {
  step: OrderStep;
  index: number;
  activeIdx: SharedValue<number>;
  targetIdx: SharedValue<number>;
  dragY: SharedValue<number>;
  isBeingDragged: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  onBodyLayout: (height: number) => void;
  onDragStart: (index: number) => void;
  onDragMove: (index: number, translationY: number, absoluteY: number) => void;
  onDragEnd: () => void;
  children?: ReactNode;
}

function DraggableStepRow({
  step,
  index,
  activeIdx,
  targetIdx,
  dragY,
  isBeingDragged,
  isExpanded,
  onToggle,
  onBodyLayout,
  onDragStart,
  onDragMove,
  onDragEnd,
  children,
}: DraggableStepRowProps) {
  const ui = STEP_STATUS_UI[step.status];

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .onStart(() => {
          onDragStart(index);
        })
        .onUpdate((e) => {
          onDragMove(index, e.translationY, e.absoluteY);
        })
        .onFinalize(() => {
          onDragEnd();
        }),
    [index, onDragStart, onDragMove, onDragEnd],
  );

  const animatedStyle = useAnimatedStyle(() => {
    if (activeIdx.value === -1) {
      return {
        transform: [{ translateY: 0 }, { scale: 1 }],
        zIndex: 1,
        elevation: 0,
      };
    }

    if (activeIdx.value === index) {
      return {
        transform: [{ translateY: dragY.value }, { scale: 1.03 }],
        zIndex: 100,
        elevation: 8,
      };
    }

    let offset = 0;
    if (activeIdx.value < index && index <= targetIdx.value) {
      offset = -ROW_HEIGHT;
    } else if (targetIdx.value <= index && index < activeIdx.value) {
      offset = ROW_HEIGHT;
    }

    return {
      transform: [
        { translateY: withTiming(offset, { duration: 150 }) },
        { scale: 1 },
      ],
      zIndex: 1,
      elevation: 0,
    };
  });

  const label = STEP_LABELS[step.type];

  return (
    <Animated.View style={[styles.rowWrapper, animatedStyle]}>
      <View
        style={[
          styles.stepCard,
          isExpanded && styles.stepCardExpanded,
          isBeingDragged && styles.stepCardActive,
        ]}
      >
        <View style={styles.stepCardInner}>
          {/* Header: tap to expand / collapse, handle to drag */}
          <Pressable
            style={[
              styles.stepRow,
              isExpanded
                ? styles.stepRowExpanded
                : { backgroundColor: ui.rowBg },
            ]}
            onPress={onToggle}
            disabled={isBeingDragged}
          >
            <GestureDetector gesture={pan}>
              <View
                style={[
                  styles.dragHandle,
                  isBeingDragged && styles.dragHandleActive,
                ]}
              >
                <MaterialCommunityIcons
                  name="drag-vertical"
                  size={22}
                  color={colors.textMuted}
                />
              </View>
            </GestureDetector>

            {isExpanded ? (
              <View style={styles.stepNumberBadge}>
                <Text style={styles.stepNumberText}>{index + 1}</Text>
              </View>
            ) : (
              <View style={[styles.stepDot, { backgroundColor: ui.dot }]} />
            )}

            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.stepName,
                  step.status === "SKIPPED" && styles.stepNameSkipped,
                ]}
                numberOfLines={1}
              >
                {isExpanded ? label : `${index + 1}. ${label}`}
              </Text>
            </View>

            <View style={[styles.stepPill, { backgroundColor: ui.pillBg }]}>
              <Text style={[styles.stepPillText, { color: ui.pillText }]}>
                {STATUS_LABELS[step.status]}
              </Text>
            </View>

            <Ionicons
              name={isExpanded ? "chevron-up" : "chevron-back"}
              size={18}
              color={ui.chevron}
            />
          </Pressable>

          {/* Body: the step's content, only mounted while open */}
          {isExpanded ? (
            <Animated.View
              entering={FadeIn.duration(150)}
              style={styles.stepBody}
              onLayout={(e) => onBodyLayout(e.nativeEvent.layout.height)}
            >
              {children}
            </Animated.View>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const stepsListYRef = useRef(0);
  const [localSteps, setLocalSteps] = useState<OrderStep[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showPending, setShowPending] = useState(false);
  const activeIdx = useSharedValue(-1);
  const targetIdx = useSharedValue(-1);
  const dragY = useSharedValue(0);

  // Scroll & auto-scroll refs
  const scrollRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const lastTranslationYRef = useRef(0);
  const activeDragIndexRef = useRef(-1);
  const scrollDirRef = useRef<-1 | 0 | 1>(0);
  const autoScrollTimerRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );

  // Refs mirror state so the drag callbacks keep a stable identity
  // (a new identity mid-gesture would rebuild the pan gesture).
  const localStepsRef = useRef<OrderStep[]>([]);
  localStepsRef.current = localSteps;
  const expandedIdRef = useRef<string | null>(null);
  const bodyHeightRef = useRef(0);
  const [menuOpen, setMenuOpen] = useState(false);

  const deleteOrder = useMutation({
    mutationFn: () => apiFetch(`/orders/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      router.back();
    },
    onError: (err) => {
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حذف الطلب",
      );
    },
  });

  const confirmDeleteOrder = () => {
    setMenuOpen(false);
    Alert.alert(
      "حذف الطلب",
      `هل أنت متأكد من حذف الطلب ${order?.orderNumber ?? ""}؟`,
      [
        { text: "إلغاء", style: "cancel" },
        {
          text: "حذف",
          style: "destructive",
          onPress: () => deleteOrder.mutate(),
        },
      ],
    );
  };
  const setExpanded = useCallback((next: string | null) => {
    expandedIdRef.current = next;
    bodyHeightRef.current = 0; // re-measured by the body's onLayout
    setExpandedId(next);
  }, []);

  const getRowHeights = useCallback(
    () =>
      localStepsRef.current.map(
        (s) =>
          ROW_HEIGHT +
          (s.id === expandedIdRef.current ? bodyHeightRef.current : 0),
      ),
    [],
  );

  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["order", id],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${id}`),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (order?.steps && !isDirty) {
      setLocalSteps(order.steps);
    }
  }, [order?.steps, isDirty]);

  useLayoutEffect(() => {
    activeIdx.value = -1;
    targetIdx.value = -1;
    dragY.value = 0;
  }, [localSteps, activeIdx, targetIdx, dragY]);

  const stopAutoScroll = useCallback(() => {
    scrollDirRef.current = 0;
    if (autoScrollTimerRef.current) {
      clearInterval(autoScrollTimerRef.current);
      autoScrollTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopAutoScroll, [stopAutoScroll]);

  const updateDragPosition = useCallback(
    (index: number, translationY: number) => {
      const scrollDelta = scrollOffsetRef.current - dragStartScrollRef.current;
      const effectiveY = translationY + scrollDelta;
      dragY.value = effectiveY;
      targetIdx.value = computeTargetIndex(getRowHeights(), index, effectiveY);
    },
    [dragY, targetIdx, getRowHeights],
  );

  const startAutoScroll = useCallback(
    (dir: -1 | 1) => {
      if (scrollDirRef.current === dir && autoScrollTimerRef.current) return;
      stopAutoScroll();
      scrollDirRef.current = dir;

      autoScrollTimerRef.current = setInterval(() => {
        const maxScroll = Math.max(
          0,
          contentHeightRef.current - viewportHeightRef.current,
        );
        const nextOffset = Math.max(
          0,
          Math.min(maxScroll, scrollOffsetRef.current + dir * AUTO_SCROLL_STEP),
        );
        if (nextOffset === scrollOffsetRef.current) return;

        scrollOffsetRef.current = nextOffset;
        scrollRef.current?.scrollTo({ y: nextOffset, animated: false });
        if (activeDragIndexRef.current !== -1) {
          updateDragPosition(
            activeDragIndexRef.current,
            lastTranslationYRef.current,
          );
        }
      }, 16);
    },
    [stopAutoScroll, updateDragPosition],
  );

  const handleDragStart = useCallback(
    (index: number) => {
      // Dragging the open card closes it first. It shrinks below the
      // handle, so nothing moves under the finger.
      if (localStepsRef.current[index]?.id === expandedIdRef.current) {
        setExpanded(null);
      }

      activeDragIndexRef.current = index;
      dragStartScrollRef.current = scrollOffsetRef.current;
      lastTranslationYRef.current = 0;
      activeIdx.value = index;
      targetIdx.value = index;
      dragY.value = 0;
      setDraggingIndex(index);
    },
    [activeIdx, targetIdx, dragY, setExpanded],
  );

  const handleDragMove = useCallback(
    (index: number, translationY: number, absoluteY: number) => {
      lastTranslationYRef.current = translationY;
      updateDragPosition(index, translationY);

      const screenHeight = Dimensions.get("window").height;
      const topThreshold = insets.top + AUTO_SCROLL_EDGE;
      const bottomThreshold = screenHeight - insets.bottom - AUTO_SCROLL_EDGE;

      if (absoluteY < topThreshold) {
        startAutoScroll(-1);
      } else if (absoluteY > bottomThreshold) {
        startAutoScroll(1);
      } else {
        stopAutoScroll();
      }
    },
    [
      insets.top,
      insets.bottom,
      updateDragPosition,
      startAutoScroll,
      stopAutoScroll,
    ],
  );

  const handleDragEnd = useCallback(() => {
    stopAutoScroll();
    const from = activeIdx.value;
    const to = targetIdx.value;
    activeDragIndexRef.current = -1;
    setDraggingIndex(null);

    if (from < 0 || to < 0 || from === to) {
      activeIdx.value = -1;
      targetIdx.value = -1;
      dragY.value = 0;
      return;
    }

    // Hold card in target slot until React commits the new order
    dragY.value = getSlotOffset(getRowHeights(), from, to);

    setLocalSteps((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);

      if (order) {
        const originalOrder = order.steps.map((s) => s.type).join(",");
        const nextOrder = next.map((s) => s.type).join(",");
        setIsDirty(originalOrder !== nextOrder);
      }
      return next;
    });
  }, [stopAutoScroll, activeIdx, targetIdx, dragY, order, getRowHeights]);

  const reorderSteps = useMutation({
    mutationFn: (newOrder: OrderStepType[]) =>
      apiFetch(`/orders/${id}/steps/reorder`, {
        method: "PATCH",
        body: { order: newOrder },
      }),
    onSuccess: (_data, newOrder) => {
      qc.setQueryData<OrderDetail>(["order", id], (old) =>
        old
          ? {
              ...old,
              steps: newOrder
                .map((type) => old.steps.find((s) => s.type === type))
                .filter((s): s is OrderStep => Boolean(s)),
            }
          : old,
      );
      setIsDirty(false);
      qc.invalidateQueries({ queryKey: ["order", id] });
      Alert.alert("تم الحفظ", "تم تأكيد الترتيب الجديد للمراحل");
    },
    onError: (err) => {
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حفظ الترتيب",
      );
    },
  });

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="تفاصيل الطلب" />
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      </View>
    );
  }

  if (isError || !order) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="تفاصيل الطلب" />
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>
            {error instanceof ApiError ? error.message : "تعذر تحميل الطلب"}
          </Text>
          <Pressable
            style={[styles.confirmBtn, { flex: 0, paddingHorizontal: 24 }]}
            onPress={() => refetch()}
          >
            <Text style={styles.btnText}>إعادة المحاولة</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const status = STATUS_META[getOrderStatus(order.steps)];
  const doneCount = order.steps.filter((s) => s.status === "DONE").length;
  const tracking = order.tracking;
  // The API returns updatedAt with the order; fall back to createdAt
  const updatedAt =
    (order as OrderDetail & { updatedAt?: string | null }).updatedAt ??
    order.createdAt;
  const progressPercent =
    localSteps.length > 0
      ? Math.round((doneCount / localSteps.length) * 100)
      : 0;
  const openStepByType = (stepType: OrderStepType) => {
    const idx = localSteps.findIndex((s) => s.type === stepType);
    if (idx === -1) return;

    setExpanded(localSteps[idx].id);
    setTimeout(() => {
      const targetY = Math.max(
        0,
        stepsListYRef.current + idx * ROW_HEIGHT - 12,
      );
      scrollRef.current?.scrollTo({ y: targetY, animated: true });
    }, 60);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="تفاصيل الطلب" />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={draggingIndex === null}
        scrollEventThrottle={16}
        onScroll={(e) => {
          scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
        }}
        onLayout={(e) => {
          viewportHeightRef.current = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_w, h) => {
          contentHeightRef.current = h;
        }}
      >
        {/* 1. Summary Card */}
        <View style={styles.summaryCard}>
          {/* Top row: Order number + 3-dots menu button */}
          <View style={styles.summaryHeaderRow}>
            <View style={styles.orderNumberRow}>
              <Text style={styles.summaryLabel}>رقم الطلب</Text>
              <Text style={styles.orderNumber}>{order.orderNumber}</Text>
            </View>

            <Pressable style={styles.moreBtn} onPress={() => setMenuOpen(true)}>
              <Ionicons name="ellipsis-vertical" size={18} color="#6A625B" />
            </Pressable>
          </View>

          {/* Middle row: Title & Customer + Status pill */}
          <View style={styles.summaryMiddleRow}>
            <View style={styles.summaryTitleCol}>
              <Text style={styles.title} numberOfLines={1}>
                {order.title || "بدون عنوان"}
              </Text>
              <Text style={styles.meta}>الزبون : {order.customer.name}</Text>
            </View>

            <View
              style={[
                styles.badge,
                { backgroundColor: status.bg, borderColor: status.border },
              ]}
            >
              <View
                style={[styles.badgeDot, { backgroundColor: status.dot }]}
              />
              <Text style={[styles.badgeText, { color: status.text }]}>
                {status.label}
              </Text>
            </View>
          </View>

          {/* Bottom row: Created date + Last update */}
          <View style={styles.summaryDatesRow}>
            <View style={styles.dateMetaItem}>
              <Ionicons name="calendar-outline" size={14} color="#605850" />
              <Text style={styles.dateMetaText}>
                تاريخ الإنشاء: {formatOrderDate(order.createdAt)}
              </Text>
            </View>

            <View style={styles.dateMetaItem}>
              <Ionicons name="time-outline" size={14} color="#605850" />
              <Text style={styles.dateMetaText}>
                آخر تحديث: {formatLastUpdate(updatedAt)}
              </Text>
            </View>
          </View>
        </View>

        {/* 2. Current Stage & Pending Carry-over Card */}
        {tracking ? (
          <View style={styles.trackingCard}>
            <Pressable
              style={styles.trackingHeader}
              onPress={() => {
                if (tracking.currentStep) openStepByType(tracking.currentStep);
              }}
            >
              <View style={styles.trackingLeft}>
                <View
                  style={[
                    styles.trackingIconWrap,
                    tracking.currentStatus === "COMPLETED" && {
                      backgroundColor: colors.status.completed.bg,
                    },
                    tracking.currentStatus === "BLOCKED" && {
                      backgroundColor: colors.step.blocked.pillBg,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      tracking.currentStatus === "COMPLETED"
                        ? "checkmark-circle-outline"
                        : tracking.currentStatus === "BLOCKED"
                          ? "alert-circle-outline"
                          : "location-outline"
                    }
                    size={18}
                    color={
                      tracking.currentStatus === "COMPLETED"
                        ? colors.status.completed.dot
                        : tracking.currentStatus === "BLOCKED"
                          ? colors.step.blocked.dot
                          : colors.primary
                    }
                  />
                </View>

                <View style={styles.trackingTitleBlock}>
                  <Text style={styles.trackingLabel}>المرحلة الحالية</Text>
                  <Text style={styles.trackingStage}>
                    {tracking.currentStep
                      ? STEP_LABELS[tracking.currentStep]
                      : "مكتمل بالكامل"}
                  </Text>
                </View>
              </View>

              {tracking.currentStep ? (
                <View style={styles.trackingOpenPill}>
                  <Text style={styles.trackingOpenText}>فتح المرحلة</Text>
                  <Ionicons name="chevron-back" size={14} color="#C2652A" />
                </View>
              ) : null}
            </Pressable>

            {/* Continuous progress bar */}
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, { width: `${progressPercent}%` }]}
              />
            </View>

            {/* 2 KPI Stat Boxes */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiBoxTotal}>
                <Text style={styles.kpiLabelTotal}>إجمالي المراحل</Text>
                <Text style={styles.kpiValue}>{localSteps.length}</Text>
              </View>

              <View style={styles.kpiBoxDone}>
                <Text style={styles.kpiLabelDone}>المنجز</Text>
                <Text style={[styles.kpiValue, styles.kpiValueDone]}>
                  {doneCount}
                </Text>
              </View>
            </View>

            {/* Pending items from previous stages */}
            {tracking.hasPendingFromPrevious ? (
              <View style={styles.pendingBox}>
                <Pressable
                  style={styles.pendingToggle}
                  onPress={() => setShowPending((v) => !v)}
                >
                  <View style={styles.pendingToggleLeft}>
                    <Ionicons
                      name="warning-outline"
                      size={18}
                      color="#B45309"
                    />
                    <Text style={styles.pendingTitle}>
                      عناصر متبقية من مراحل سابقة ({tracking.pendingCount})
                    </Text>
                  </View>
                  <Ionicons
                    name={showPending ? "chevron-down" : "chevron-back"}
                    size={16}
                    color="#92400E"
                  />
                </Pressable>

                {showPending ? (
                  <View style={styles.pendingList}>
                    {tracking.pendingItems.map((item, idx) => (
                      <Pressable
                        key={`${item.step}-${item.type}-${idx}`}
                        style={styles.pendingItemCard}
                        onPress={() => openStepByType(item.step)}
                      >
                        <View style={styles.pendingItemRight}>
                          <View style={styles.pendingDot} />
                          <Text style={styles.pendingMsg} numberOfLines={2}>
                            {item.message}
                          </Text>
                        </View>
                        <Text style={styles.pendingActionText}>عرض</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Notes */}
        {order.note ? (
          <View style={styles.notesCard}>
            <View style={styles.notesHeader}>
              <Ionicons name="document-text" size={16} color={colors.primary} />
              <Text style={styles.notesTitle}>ملاحظات الطلب</Text>
            </View>
            <Text style={styles.notesText}>{order.note}</Text>
          </View>
        ) : null}

        {/* Steps */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleBlock}>
            <Text style={styles.sectionTitle}>مراحل الطلب</Text>
            <Text style={styles.sectionHint}>
              اضغط لفتح المرحلة أو اسحب لإعادة الترتيب
            </Text>
          </View>
          <View style={styles.counterPill}>
            <View style={styles.counterDot} />
            <Text style={styles.counterText}>
              {doneCount}/{order.steps.length} مكتملة
            </Text>
          </View>
        </View>

        <View
          style={styles.stepsList}
          onLayout={(e) => {
            stepsListYRef.current = e.nativeEvent.layout.y;
          }}
        >
          {localSteps.map((step, index) => {
            const isExpanded = expandedId === step.id;
            return (
              <DraggableStepRow
                key={step.id}
                step={step}
                index={index}
                activeIdx={activeIdx}
                targetIdx={targetIdx}
                dragY={dragY}
                isBeingDragged={draggingIndex === index}
                isExpanded={isExpanded}
                onToggle={() => setExpanded(isExpanded ? null : step.id)}
                onBodyLayout={(h) => {
                  bodyHeightRef.current = h;
                }}
                onDragStart={handleDragStart}
                onDragMove={handleDragMove}
                onDragEnd={handleDragEnd}
              >
                <StepPanel order={order} step={step} />
              </DraggableStepRow>
            );
          })}
        </View>
      </ScrollView>

      {isDirty ? (
        <View
          style={[
            styles.confirmBar,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <Pressable
            style={styles.cancelBtn}
            disabled={reorderSteps.isPending}
            onPress={() => {
              setLocalSteps(order.steps);
              setIsDirty(false);
            }}
          >
            <Text style={styles.cancelText}>إلغاء</Text>
          </Pressable>

          <Pressable
            style={[
              styles.confirmBtn,
              reorderSteps.isPending && { opacity: 0.6 },
            ]}
            disabled={reorderSteps.isPending}
            onPress={() => reorderSteps.mutate(localSteps.map((s) => s.type))}
          >
            <Text style={styles.btnText}>
              {reorderSteps.isPending
                ? "جاري الحفظ..."
                : "تأكيد الترتيب الجديد"}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {/* 3-Dots Action Menu */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuOpen(false)}
        >
          <View style={styles.menuSheet}>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuOpen(false);
                router.push(`/(app)/orders/${order.id}/finance`);
              }}
            >
              <Ionicons
                name="wallet-outline"
                size={20}
                color={colors.primary}
              />
              <Text style={styles.menuItemText}>المالية والأرباح</Text>
            </Pressable>

            <View style={styles.menuDivider} />

            <Pressable style={styles.menuItem} onPress={confirmDeleteOrder}>
              <Ionicons
                name="trash-outline"
                size={20}
                color={colors.step.blocked.pillText}
              />
              <Text
                style={[
                  styles.menuItemText,
                  { color: colors.step.blocked.pillText },
                ]}
              >
                حذف الطلب
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
