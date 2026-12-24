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
  TextInput,
  View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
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
import { exportOrderToPdf } from "@/lib/export-order-pdf";
import { confirmDialog } from "@/components/confirm-modal";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StepPanel } from "@/components/step-panels/step-panel";
import { EditDeleteActions } from "@/components/edit-delete-actions";
import { StepPdfExportModal } from "@/components/step-pdf-export-modal";
import { StepBackfillModal } from "@/components/step-backfill-modal";
import {
  OrderDetail,
  OrderStep,
  OrderStepType,
  ProductionBoard,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  formatOrderNumber,
  getOrderStatus,
  STATUS_META,
  STEP_STATUS_UI,
} from "@/lib/order-status";
import { STATUS_LABELS, STEP_LABELS } from "@/lib/step-labels";
import { ROW_HEIGHT, styles } from "@/styles/order-detail.styles";
import { colors } from "@/styles/theme";

const AUTO_SCROLL_EDGE = 130;
const AUTO_SCROLL_STEP = 10;
const SEASON_PRESETS = [
  "شتوي 1",
  "شتوي 2",
  "صيفي 1",
  "صيفي 2",
  "ربيعي",
  "خريفي",
];

const BACKFILL_STEPS = new Set<OrderStepType>([
  "WORKSHOP",
  "IRONING",
  "ACCESSORY_FITTING",
  "FINAL_CHECK",
  "DELIVERY",
]);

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

function formatOrderDate(iso?: string | null) {
  const d = parseDate(iso);
  if (!d) return "—";
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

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
  isReordering: boolean;
  reworkCount?: number;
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
  isReordering,
  reworkCount,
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
        .enabled(isReordering)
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
    [index, isReordering, onDragStart, onDragMove, onDragEnd],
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
          <Pressable
            style={[
              styles.stepRow,
              isExpanded
                ? styles.stepRowExpanded
                : { backgroundColor: ui.rowBg },
            ]}
            onPress={onToggle}
            disabled={isBeingDragged || isReordering}
          >
            {isReordering ? (
              <GestureDetector gesture={pan}>
                <View
                  style={[
                    styles.dragHandle,
                    isBeingDragged && styles.dragHandleActive,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="drag-vertical"
                    size={20}
                    color={colors.primary}
                  />
                </View>
              </GestureDetector>
            ) : null}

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

            {reworkCount ? (
              <View
                style={[styles.stepPill, { backgroundColor: colors.dangerBg }]}
              >
                <Text
                  style={[styles.stepPillText, { color: colors.dangerText }]}
                >
                  تعديل ({reworkCount})
                </Text>
              </View>
            ) : null}

            <View style={[styles.stepPill, { backgroundColor: ui.pillBg }]}>
              <Text style={[styles.stepPillText, { color: ui.pillText }]}>
                {STATUS_LABELS[step.status]}
              </Text>
            </View>

            <Ionicons
              name={isExpanded ? "chevron-up" : "chevron-back"}
              size={16}
              color={isExpanded ? colors.primary : ui.chevron}
            />
          </Pressable>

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
  const [isReordering, setIsReordering] = useState(false);
  const [pdfStepType, setPdfStepType] = useState<OrderStepType | null>(null);
  const [backfillStepType, setBackfillStepType] =
    useState<OrderStepType | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showPending, setShowPending] = useState(false);
  const activeIdx = useSharedValue(-1);
  const targetIdx = useSharedValue(-1);
  const dragY = useSharedValue(0);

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

  const localStepsRef = useRef<OrderStep[]>([]);
  localStepsRef.current = localSteps;
  const expandedIdRef = useRef<string | null>(null);
  const bodyHeightRef = useRef(0);

  const moreBtnRef = useRef<View>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTop, setMenuTop] = useState(120);

  const openMoreMenu = () => {
    if (moreBtnRef.current?.measureInWindow) {
      moreBtnRef.current.measureInWindow((_x, y, _width, height) => {
        setMenuTop(y + height + 6);
        setMenuOpen(true);
      });
    } else {
      setMenuTop(insets.top + 116);
      setMenuOpen(true);
    }
  };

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

  const { data: board } = useQuery({
    queryKey: ["production", id],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${id}/production`),
    enabled: Boolean(id),
  });

  const reworkCountByStage = useMemo(() => {
    const map = new Map<OrderStepType, number>();
    for (const h of board?.openHolds ?? []) {
      map.set(h.stage, (map.get(h.stage) ?? 0) + 1);
    }
    return map;
  }, [board?.openHolds]);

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

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSeason, setEditSeason] = useState("");
  const [editNote, setEditNote] = useState("");

  const openEditModal = (fromMenu = false) => {
    setEditTitle(order?.title ?? "");
    setEditSeason(order?.season ?? "");
    setEditNote(order?.note ?? "");

    if (fromMenu) {
      setMenuOpen(false);
      setTimeout(() => setEditModalOpen(true), 180);
    } else {
      setEditModalOpen(true);
    }
  };

  const updateOrder = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${id}`, {
        method: "PATCH",
        body: {
          title: editTitle.trim() || null,
          season: editSeason.trim() || null,
          note: editNote.trim() || null,
        },
      }),
    onSuccess: () => {
      setEditModalOpen(false);
      qc.invalidateQueries({ queryKey: ["order", id] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (err) => {
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر تعديل الطلب",
      );
    },
  });

  const exportPdf = useMutation({
    mutationFn: () => exportOrderToPdf(id),
    onError: (err) => {
      Alert.alert(
        "تعذر التصدير",
        err instanceof ApiError ? err.message : "حدث خطأ أثناء إنشاء ملف PDF",
      );
    },
  });

  const confirmDeleteOrder = () => {
    setMenuOpen(false);
    void confirmDialog({
      title: "حذف الطلب",
      message: `هل أنت متأكد من حذف الطلب ${formatOrderNumber(order?.orderNumber)}؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await deleteOrder.mutateAsync().catch(() => {});
      },
    });
  };

  const setExpanded = useCallback((next: string | null) => {
    expandedIdRef.current = next;
    bodyHeightRef.current = 0;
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
      setIsReordering(false);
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

  const startReordering = () => {
    setExpanded(null);
    setIsReordering(true);
  };

  const cancelReordering = () => {
    if (order) setLocalSteps(order.steps);
    setIsDirty(false);
    setIsReordering(false);
  };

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
      <Stack.Screen options={{ headerShown: false }} />

      {/* Top Header Bar: Back + Title on Right, Solid PDF Button on Left */}
      <View style={[styles.topHeader, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerRightGroup}>
          <Pressable
            style={styles.headerBackBtn}
            hitSlop={8}
            onPress={() => router.back()}
          >
            <Ionicons
              name="arrow-forward"
              size={20}
              color={colors.textPrimary}
            />
          </Pressable>
          <Text style={styles.headerTitle}>تفاصيل الطلب</Text>
        </View>

        <Pressable
          style={[
            styles.exportPdfBtn,
            exportPdf.isPending && { opacity: 0.65 },
          ]}
          disabled={exportPdf.isPending}
          onPress={() => exportPdf.mutate()}
        >
          {exportPdf.isPending ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Text style={styles.exportPdfBtnText}>تصدير PDF</Text>
          )}
        </Pressable>
      </View>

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
          <View style={styles.summaryHeaderRow}>
            <View style={styles.orderNumberRow}>
              <Text style={styles.summaryLabel}>رقم الطلب</Text>
              <Text style={styles.orderNumber}>
                {formatOrderNumber(order.orderNumber)}
              </Text>
            </View>

            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <View ref={moreBtnRef} collapsable={false}>
                <Pressable style={styles.moreBtn} onPress={openMoreMenu}>
                  <Ionicons
                    name="ellipsis-vertical"
                    size={16}
                    color={colors.textPrimary}
                  />
                </Pressable>
              </View>
            </View>
          </View>

          <View style={styles.summaryMiddleRow}>
            <View style={styles.summaryTitleCol}>
              <Text style={styles.title} numberOfLines={2}>
                {order.title || "بدون عنوان"}
              </Text>
              <Text style={styles.meta}>الزبون : {order.customer.name}</Text>
              {order.season ? (
                <Text style={styles.meta}>الموسم : {order.season}</Text>
              ) : null}
            </View>

            <View
              style={[
                styles.badge,
                {
                  backgroundColor: status.bg,
                  borderColor: status.dot,
                },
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

          <View style={styles.summaryDatesRow}>
            <View style={styles.dateMetaItem}>
              <Ionicons
                name="calendar-outline"
                size={12}
                color={colors.textMuted}
              />
              <Text style={styles.dateMetaText}>
                تاريخ الإنشاء: {formatOrderDate(order.createdAt)}
              </Text>
            </View>

            <View style={styles.dateMetaItem}>
              <Ionicons
                name="time-outline"
                size={12}
                color={colors.textMuted}
              />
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
                  <Ionicons
                    name="chevron-back"
                    size={12}
                    color={colors.warmPillText}
                  />
                </View>
              ) : null}
            </Pressable>

            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, { width: `${progressPercent}%` }]}
              />
            </View>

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

            {tracking.hasPendingFromPrevious ? (
              <View style={styles.pendingBox}>
                <Pressable
                  style={styles.pendingToggle}
                  onPress={() => setShowPending((v) => !v)}
                >
                  <View style={styles.pendingToggleLeft}>
                    <Ionicons
                      name="warning-outline"
                      size={16}
                      color={colors.warning.icon}
                    />
                    <Text style={styles.pendingTitle}>متبقي</Text>
                  </View>
                  <Ionicons
                    name={showPending ? "chevron-down" : "chevron-back"}
                    size={16}
                    color={colors.warning.title}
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
          </View>

          {isReordering ? (
            <View style={{ width: 170 }}>
              <EditDeleteActions
                showDivider={false}
                editLabel={reorderSteps.isPending ? "جاري الحفظ..." : "تأكيد"}
                deleteLabel="إلغاء"
                disabled={reorderSteps.isPending}
                onEdit={
                  isDirty
                    ? () => reorderSteps.mutate(localSteps.map((s) => s.type))
                    : undefined
                }
                onDelete={cancelReordering}
              />
            </View>
          ) : (
            <Pressable style={styles.reorderBtn} onPress={startReordering}>
              <MaterialCommunityIcons
                name="swap-vertical"
                size={15}
                color={colors.primary}
              />
              <Text style={styles.reorderBtnText}>تعديل الترتيب</Text>
            </Pressable>
          )}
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
                isReordering={isReordering}
                reworkCount={reworkCountByStage.get(step.type) ?? 0}
                onToggle={() => setExpanded(isExpanded ? null : step.id)}
                onBodyLayout={(h) => {
                  bodyHeightRef.current = h;
                }}
                onDragStart={handleDragStart}
                onDragMove={handleDragMove}
                onDragEnd={handleDragEnd}
              >
                <View
                  style={{
                    flexDirection: "row-reverse",
                    flexWrap: "wrap",
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <Pressable
                    style={{
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 8,
                      backgroundColor: "#DBEAFE",
                      borderWidth: 1,
                      borderColor: "rgba(52, 125, 181, 0.22)",
                    }}
                    onPress={() => setPdfStepType(step.type)}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={14}
                      color={colors.primary}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: colors.primary,
                      }}
                    >
                      تصدير PDF
                    </Text>
                  </Pressable>

                  {BACKFILL_STEPS.has(step.type) &&
                  step.status !== "SKIPPED" ? (
                    <Pressable
                      style={{
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                        backgroundColor: "rgba(15, 157, 88, 0.12)",
                        borderWidth: 1,
                        borderColor: "rgba(15, 157, 88, 0.28)",
                      }}
                      onPress={() => setBackfillStepType(step.type)}
                    >
                      <Ionicons
                        name="flash-outline"
                        size={14}
                        color={colors.ok}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: colors.ok,
                        }}
                      >
                        إدخال مع إكمال السابق
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <StepPanel
                  order={order}
                  step={step}
                  onOpenStep={openStepByType}
                />
              </DraggableStepRow>
            );
          })}
        </View>
      </ScrollView>

      {/* Anchored 3-Dots Dropdown Popover (Right Side) */}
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
          <View style={[styles.menuPopover, { top: menuTop, right: 16 }]}>
            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && styles.menuItemPressed,
              ]}
              onPress={() => openEditModal(true)}
            >
              <Text style={styles.menuItemText}>تعديل تفاصيل الطلب</Text>
            </Pressable>

            <View style={styles.menuDivider} />

            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && styles.menuItemPressed,
              ]}
              onPress={() => {
                setMenuOpen(false);
                router.push(`/(app)/orders/${order.id}/finance`);
              }}
            >
              <Text style={styles.menuItemText}>الأرباح والمالية</Text>
            </Pressable>

            <View style={styles.menuDivider} />

            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && styles.menuItemPressed,
              ]}
              onPress={confirmDeleteOrder}
            >
              <Text style={styles.menuItemDangerText}>حذف الطلب</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Edit Order Details Modal */}
      <Modal
        visible={editModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <Pressable
          style={[
            styles.menuBackdrop,
            { justifyContent: "center", padding: 20 },
          ]}
          onPress={() => setEditModalOpen(false)}
        >
          <Pressable
            style={{
              backgroundColor: colors.surface,
              borderRadius: 14,
              padding: 16,
              gap: 12,
              borderWidth: 1,
              borderColor: colors.rowStroke,
            }}
            onPress={() => {}}
          >
            <Text style={styles.sectionTitle}>تعديل تفاصيل الطلب</Text>

            <View style={{ gap: 6 }}>
              <Text style={styles.meta}>عنوان الموديل</Text>
              <TextInput
                style={{
                  backgroundColor: colors.rowFill,
                  borderWidth: 1,
                  borderColor: colors.rowStroke,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: colors.textPrimary,
                }}
                placeholder="عنوان الموديل"
                placeholderTextColor={colors.textMuted}
                value={editTitle}
                onChangeText={setEditTitle}
                textAlign="right"
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.meta}>الموسم</Text>
              <TextInput
                style={{
                  backgroundColor: colors.rowFill,
                  borderWidth: 1,
                  borderColor: colors.rowStroke,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: colors.textPrimary,
                }}
                placeholder="مثال: شتوي 1"
                placeholderTextColor={colors.textMuted}
                value={editSeason}
                onChangeText={setEditSeason}
                textAlign="right"
              />
              <View
                style={{
                  flexDirection: "row-reverse",
                  flexWrap: "wrap",
                  gap: 6,
                }}
              >
                {SEASON_PRESETS.map((preset) => {
                  const active = editSeason.trim() === preset;
                  return (
                    <Pressable
                      key={preset}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        borderWidth: 1,
                        backgroundColor: active
                          ? colors.primary
                          : colors.rowFill,
                        borderColor: active ? colors.primary : colors.rowStroke,
                      }}
                      onPress={() => setEditSeason(active ? "" : preset)}
                    >
                      <Text
                        style={{
                          fontSize: 16,
                          color: active ? colors.onPrimary : colors.textPrimary,
                        }}
                      >
                        {preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.meta}>ملاحظات الطلب</Text>
              <TextInput
                style={{
                  backgroundColor: colors.rowFill,
                  borderWidth: 1,
                  borderColor: colors.rowStroke,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  minHeight: 72,
                  color: colors.textPrimary,
                  textAlignVertical: "top",
                }}
                placeholder="ملاحظات..."
                placeholderTextColor={colors.textMuted}
                value={editNote}
                onChangeText={setEditNote}
                multiline
                textAlign="right"
              />
            </View>

            <View
              style={{ flexDirection: "row-reverse", gap: 8, marginTop: 4 }}
            >
              <Pressable
                style={[
                  styles.confirmBtn,
                  { flex: 1 },
                  updateOrder.isPending && { opacity: 0.6 },
                ]}
                disabled={updateOrder.isPending}
                onPress={() => updateOrder.mutate()}
              >
                <Text style={styles.btnText}>
                  {updateOrder.isPending ? "جاري الحفظ..." : "حفظ"}
                </Text>
              </Pressable>

              <Pressable
                style={{
                  flex: 1,
                  minHeight: 42,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: colors.rowStroke,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                disabled={updateOrder.isPending}
                onPress={() => setEditModalOpen(false)}
              >
                <Text style={{ color: colors.textPrimary }}>إلغاء</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <StepPdfExportModal
        visible={pdfStepType !== null}
        orderId={order.id}
        stepType={pdfStepType}
        onClose={() => setPdfStepType(null)}
      />

      <StepBackfillModal
        visible={backfillStepType !== null}
        orderId={order.id}
        targetStep={backfillStepType}
        onClose={() => setBackfillStepType(null)}
      />
    </View>
  );
}
