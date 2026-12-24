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
  border: "#E2E8EE",
  triggerBg: "#F8FAFC",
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
  /** Optional step-specific button (e.g. "إضافة قماش", "إضافة إكسسوار") shown beside the 3-dots trigger */
  primaryAction?: StepPrimaryAction;
  /** Optional extra items appended inside the 3-dots dropdown */
  extraMenuItems?: StepMenuItem[];
  /** Override visibility or handler of built-in menu actions */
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
      {/* Right side in RTL: Step-specific button (e.g. إضافة قماش) */}
      <View style={s.primaryWrap}>
        {primaryAction ? (
          <Pressable
            style={({ pressed }) => [
              s.primaryBtn,
              primaryAction.disabled && { opacity: 0.5 },
              pressed && { opacity: 0.8 },
            ]}
            disabled={primaryAction.disabled}
            onPress={primaryAction.onPress}
          >
            <Ionicons
              name={primaryAction.icon ?? "add"}
              size={16}
              color={colors.onPrimary}
            />
            <Text style={s.primaryBtnText}>{primaryAction.label}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Left side in RTL: 3-dots kebab button */}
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

      {/* Anchored Dropdown Popover */}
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
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  primaryWrap: {
    flex: 1,
    flexDirection: rtl.row,
    alignItems: "center",
  },
  primaryBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 9,
    backgroundColor: colors.primary,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.onPrimary,
  },

  triggerBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: MENU_COLORS.triggerBg,
    borderWidth: 1,
    borderColor: MENU_COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  triggerBtnOpen: {
    backgroundColor: "#EEF2F6",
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
