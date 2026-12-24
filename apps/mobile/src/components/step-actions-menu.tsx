import { createContext, ReactNode, useContext, useRef, useState } from "react";
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { OrderStep, OrderStepType } from "@/lib/api";
import { colors, fonts, radius, rtl } from "@/styles/theme";

const MENU_WIDTH = 132;

const MENU_COLORS = {
  cardFill: "#EAF2F9",
  cardStroke: "rgba(52, 125, 181, 0.22)",
  border: "#E2E8EE",
  triggerBg: "#EAF2F9",
  triggerIcon: "#334155",
  pdf: "#1D4ED8",
  skip: "#6E7174",
  sendBack: "#D80C0C",
  addNew: "#019939",
};

const BACKFILL_SUPPORTED_STEPS = new Set<OrderStepType>([
  "CUTTING",
  "WORKSHOP",
  "IRONING",
  "ACCESSORY_FITTING",
  "FINAL_CHECK",
  "DELIVERY",
]);

const SEND_BACK_SUPPORTED_STEPS = new Set<OrderStepType>([
  "CUTTING",
  "WORKSHOP",
  "IRONING",
  "ACCESSORY_FITTING",
  "FINAL_CHECK",
  "DELIVERY",
]);

export interface StepMenuItem {
  key: string;
  label: string;
  color: string;
  onPress: () => void;
  disabled?: boolean;
}

export interface StepPrimaryAction {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
}

interface StepActionsContextValue {
  onExportPdf: (stepType: OrderStepType) => void;
  onToggleSkip?: (step: OrderStep) => void;
  onSendBack?: (stepType: OrderStepType) => void;
  canSendBack?: (stepType: OrderStepType) => boolean;
  onAddNew?: (stepType: OrderStepType) => void;
}

const StepActionsContext = createContext<StepActionsContextValue | null>(null);

export function StepActionsProvider({
  value,
  children,
}: {
  value: StepActionsContextValue;
  children: ReactNode;
}) {
  return (
    <StepActionsContext.Provider value={value}>
      {children}
    </StepActionsContext.Provider>
  );
}

interface StepActionsBarProps {
  step: OrderStep;
  primaryAction?: StepPrimaryAction;
  extraMenuItems?: StepMenuItem[];
  showPdf?: boolean;
  showSkip?: boolean;
  showSendBack?: boolean;
  showAddNew?: boolean;
  addNewLabel?: string;
  onSendBackPress?: () => void;
  onAddNewPress?: () => void;
}

export function StepActionsBar({
  step,
  primaryAction,
  extraMenuItems = [],
  showPdf = true,
  showSkip = true,
  showSendBack,
  showAddNew,
  addNewLabel = "إدخال جديد",
  onSendBackPress,
  onAddNewPress,
}: StepActionsBarProps) {
  const ctx = useContext(StepActionsContext);
  const triggerRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 120, right: 16 });

  const runAfterClose = (fn: () => void) => {
    setOpen(false);
    setTimeout(fn, 120);
  };

  const items: StepMenuItem[] = [];

  if (showPdf && ctx?.onExportPdf) {
    items.push({
      key: "pdf",
      label: "تصدير PDF",
      color: MENU_COLORS.pdf,
      onPress: () => runAfterClose(() => ctx.onExportPdf(step.type)),
    });
  }

  if (showSkip && ctx?.onToggleSkip) {
    items.push({
      key: "skip",
      label: step.status === "SKIPPED" ? "إلغاء التخطي" : "تخطي المرحلة",
      color: MENU_COLORS.skip,
      onPress: () => runAfterClose(() => ctx.onToggleSkip?.(step)),
    });
  }

  const canSendBack =
    showSendBack ??
    (step.status !== "SKIPPED" &&
      Boolean(onSendBackPress || ctx?.onSendBack) &&
      (ctx?.canSendBack
        ? ctx.canSendBack(step.type)
        : SEND_BACK_SUPPORTED_STEPS.has(step.type)));

  if (canSendBack) {
    items.push({
      key: "send-back",
      label: "إرجاع قطعة",
      color: MENU_COLORS.sendBack,
      onPress: () =>
        runAfterClose(() => {
          if (onSendBackPress) onSendBackPress();
          else ctx?.onSendBack?.(step.type);
        }),
    });
  }

  const canAddNew =
    showAddNew ??
    (BACKFILL_SUPPORTED_STEPS.has(step.type) &&
      step.status !== "SKIPPED" &&
      Boolean(onAddNewPress || ctx?.onAddNew));

  if (canAddNew) {
    items.push({
      key: "add-new",
      label: addNewLabel,
      color: MENU_COLORS.addNew,
      onPress: () =>
        runAfterClose(() => {
          if (onAddNewPress) onAddNewPress();
          else ctx?.onAddNew?.(step.type);
        }),
    });
  }

  for (const extra of extraMenuItems) {
    items.push({
      ...extra,
      onPress: () => runAfterClose(extra.onPress),
    });
  }

  const openMenu = () => {
    const { width: screenWidth, height: screenHeight } =
      Dimensions.get("window");
    const estimatedHeight = items.length * 37 + 8;

    if (triggerRef.current?.measureInWindow) {
      triggerRef.current.measureInWindow((x, y, width, height) => {
        const rightFromEdge = -1 * (screenWidth - (x + width));
        const clampedRight = Math.min(
          Math.max(12, rightFromEdge),
          screenWidth - MENU_WIDTH - 12,
        );
        const spaceBelow = screenHeight - (y + height + 6) - 16;
        const top =
          spaceBelow >= estimatedHeight
            ? y + height + 6
            : Math.max(16, y - estimatedHeight - 6);
        setPos({ top, right: clampedRight });
        setOpen(true);
      });
    } else {
      setPos({ top: 120, right: 16 });
      setOpen(true);
    }
  };

  if (items.length === 0 && !primaryAction) return null;

  return (
    <View style={s.bar}>
      <View style={s.primaryWrap}>
        {primaryAction ? (
          <Pressable
            style={({ pressed }) => [
              s.primaryBtn,
              primaryAction.disabled && { opacity: 0.5 },
              pressed && { opacity: 0.85 },
            ]}
            disabled={primaryAction.disabled}
            onPress={primaryAction.onPress}
          >
            <Ionicons
              name={primaryAction.icon ?? "add-circle-outline"}
              size={15}
              color={colors.primary}
            />
            <Text style={s.primaryBtnText}>{primaryAction.label}</Text>
          </Pressable>
        ) : null}
      </View>

      {items.length > 0 ? (
        <View ref={triggerRef} collapsable={false}>
          <Pressable
            style={({ pressed }) => [
              s.triggerBtn,
              open && s.triggerBtnOpen,
              pressed && { opacity: 0.75 },
            ]}
            hitSlop={6}
            onPress={openMenu}
          >
            <Ionicons
              name="ellipsis-vertical"
              size={16}
              color={MENU_COLORS.triggerIcon}
            />
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={open}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
          <View style={[s.popover, { top: pos.top, right: pos.right }]}>
            {items.map((item, idx) => (
              <View key={item.key}>
                {idx > 0 ? <View style={s.divider} /> : null}
                <Pressable
                  style={({ pressed }) => [
                    s.menuRow,
                    pressed && s.menuRowPressed,
                    item.disabled && { opacity: 0.45 },
                  ]}
                  disabled={item.disabled}
                  onPress={item.onPress}
                >
                  <Text style={[s.menuText, { color: item.color }]}>
                    {item.label}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 8,
    marginBottom: 4,
  },
  primaryWrap: {
    flexDirection: rtl.row,
    alignItems: "center",
    flexShrink: 1,
  },
  primaryBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    height: 34,
    borderRadius: 10,
    backgroundColor: MENU_COLORS.cardFill,
    borderWidth: 1,
    borderColor: MENU_COLORS.cardStroke,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },

  triggerBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: MENU_COLORS.triggerBg,
    borderWidth: 1,
    borderColor: MENU_COLORS.cardStroke,
    alignItems: "center",
    justifyContent: "center",
  },
  triggerBtnOpen: {
    backgroundColor: "#DCE8F4",
  },

  backdrop: {
    flex: 1,
    backgroundColor: "transparent",
  },
  popover: {
    position: "absolute",
    width: MENU_WIDTH,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: MENU_COLORS.border,
    paddingHorizontal: 7,
    boxShadow: "0px 4px 12px 0px rgba(15, 23, 42, 0.08)",
    elevation: 6,
  },
  divider: {
    height: 1,
    backgroundColor: MENU_COLORS.border,
  },
  menuRow: {
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  menuRowPressed: {
    backgroundColor: "#F8FAFC",
  },
  menuText: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    writingDirection: "rtl",
  },
});
