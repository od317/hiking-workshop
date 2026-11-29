import {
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
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ScreenHeader } from "@/components/ScreenHeader";
import { OrderDetail, OrderStep, OrderStepType } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  getOrderStatus,
  STATUS_META,
  STEP_STATUS_UI,
} from "@/lib/order-status";
import { getStepRoute, STATUS_LABELS, STEP_LABELS } from "@/lib/step-labels";
import { ROW_HEIGHT, styles } from "@/styles/order-detail.styles";
import { colors } from "@/styles/theme";

const AUTO_SCROLL_EDGE = 130;
const AUTO_SCROLL_STEP = 10;

interface DraggableStepRowProps {
  step: OrderStep;
  index: number;
  activeIdx: SharedValue<number>;
  targetIdx: SharedValue<number>;
  dragY: SharedValue<number>;
  isBeingDragged: boolean;
  onPress: () => void;
  onDragStart: (index: number) => void;
  onDragMove: (index: number, translationY: number, absoluteY: number) => void;
  onDragEnd: () => void;
}

function DraggableStepRow({
  step,
  index,
  activeIdx,
  targetIdx,
  dragY,
  isBeingDragged,
  onPress,
  onDragStart,
  onDragMove,
  onDragEnd,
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

  return (
    <Animated.View style={[styles.rowWrapper, animatedStyle]}>
      <Pressable
        style={[
          styles.stepRow,
          { backgroundColor: ui.rowBg },
          isBeingDragged && styles.stepRowActive,
        ]}
        onPress={onPress}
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

        <View style={[styles.stepDot, { backgroundColor: ui.dot }]} />

        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.stepName,
              step.status === "SKIPPED" && styles.stepNameSkipped,
            ]}
            numberOfLines={1}
          >
            {index + 1}. {STEP_LABELS[step.type]}
          </Text>
        </View>

        <View style={[styles.stepPill, { backgroundColor: ui.pillBg }]}>
          <Text style={[styles.stepPillText, { color: ui.pillText }]}>
            {STATUS_LABELS[step.status]}
          </Text>
        </View>

        <Ionicons name="chevron-back" size={18} color={ui.chevron} />
      </Pressable>
    </Animated.View>
  );
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();

  const [localSteps, setLocalSteps] = useState<OrderStep[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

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

      const maxIdx = Math.max(0, localSteps.length - 1);
      const next = Math.max(
        0,
        Math.min(maxIdx, Math.round(index + effectiveY / ROW_HEIGHT)),
      );
      targetIdx.value = next;
    },
    [localSteps.length, dragY, targetIdx],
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
      activeDragIndexRef.current = index;
      dragStartScrollRef.current = scrollOffsetRef.current;
      lastTranslationYRef.current = 0;
      activeIdx.value = index;
      targetIdx.value = index;
      dragY.value = 0;
      setDraggingIndex(index);
    },
    [activeIdx, targetIdx, dragY],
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
    dragY.value = (to - from) * ROW_HEIGHT;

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
  }, [stopAutoScroll, activeIdx, targetIdx, dragY, order]);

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

  return (
    <View style={styles.container}>
      <ScreenHeader title="تفاصيل الطلب" />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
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
        {/* Summary */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View style={styles.summaryInfo}>
              <Text style={styles.summaryLabel}>رقم الطلب</Text>
              <Text style={styles.orderNumber}>{order.orderNumber}</Text>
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

            <Pressable
              style={styles.actionBtn}
              onPress={() => router.push(`/(app)/orders/${order.id}/finance`)}
            >
              <Text style={styles.actionBtnText}>المالية والأرباح</Text>
            </Pressable>
          </View>

          <View style={styles.summaryDivider} />

          <View style={{ gap: 2 }}>
            <Text style={styles.title}>{order.title || "بدون عنوان"}</Text>
            <Text style={styles.meta}>الزبون: {order.customer.name}</Text>
          </View>
        </View>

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

        <View style={styles.stepsList}>
          {localSteps.map((step, index) => (
            <DraggableStepRow
              key={step.id}
              step={step}
              index={index}
              activeIdx={activeIdx}
              targetIdx={targetIdx}
              dragY={dragY}
              isBeingDragged={draggingIndex === index}
              onPress={() =>
                router.push(getStepRoute(order.id, step.type) as any)
              }
              onDragStart={handleDragStart}
              onDragMove={handleDragMove}
              onDragEnd={handleDragEnd}
            />
          ))}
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
    </View>
  );
}
