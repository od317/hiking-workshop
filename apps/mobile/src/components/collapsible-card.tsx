import { ReactNode, useEffect, useRef, useState } from "react";
import {
  I18nManager,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { colors, fonts, radius, shadows } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

export interface CollapsibleCardProps {
  title: string;
  subtitle?: ReactNode;
  dotColor?: string;
  badge?: ReactNode;
  completed?: boolean;
  completedLabel?: string;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: (nextExpanded: boolean) => void;
  collapseOnComplete?: boolean;
  showDivider?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export function CollapsibleCard({
  title,
  subtitle,
  dotColor,
  badge,
  completed = false,
  completedLabel = "مكتمل",
  defaultExpanded = false,
  expanded,
  onToggle,
  collapseOnComplete = true,
  showDivider = true,
  style,
  children,
}: CollapsibleCardProps) {
  const isControlled = expanded !== undefined;
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = isControlled ? expanded : internalExpanded;

  const prevCompletedRef = useRef(completed);
  useEffect(() => {
    if (
      !isControlled &&
      collapseOnComplete &&
      !prevCompletedRef.current &&
      completed
    ) {
      setInternalExpanded(false);
    }
    prevCompletedRef.current = completed;
  }, [completed, collapseOnComplete, isControlled]);

  const handleToggle = () => {
    const next = !isExpanded;
    if (!isControlled) {
      setInternalExpanded(next);
    }
    onToggle?.(next);
  };

  const isCompactCompleted = completed && !isExpanded;
  const subtitleIsString = typeof subtitle === "string";

  return (
    <View
      style={[cardStyles.card, completed && cardStyles.cardCompleted, style]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        onPress={handleToggle}
        style={({ pressed }) => [
          cardStyles.header,
          isCompactCompleted && cardStyles.headerCompactCompleted,
          completed && isExpanded && cardStyles.headerCompletedExpanded,
          isExpanded && showDivider && cardStyles.headerDivider,
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={cardStyles.headerMain}>
          {completed ? (
            <View style={cardStyles.completedTextRow}>
              <Ionicons
                name="checkmark-circle"
                size={18}
                color={colors.status.completed.text}
              />
              <Text
                style={[
                  cardStyles.title,
                  cardStyles.titleCompleted,
                  { flexShrink: 1 },
                ]}
                numberOfLines={isCompactCompleted ? 1 : undefined}
              >
                {title}
                {isCompactCompleted && subtitleIsString && subtitle
                  ? ` · ${subtitle}`
                  : ""}
              </Text>
            </View>
          ) : (
            <View style={cardStyles.titleRow}>
              {dotColor && !subtitle ? (
                <View style={[cardStyles.dot, { backgroundColor: dotColor }]} />
              ) : null}
              <Text
                style={[cardStyles.title, { flexShrink: 1 }]}
                numberOfLines={isExpanded ? undefined : 1}
              >
                {title}
              </Text>
            </View>
          )}

          {subtitle && !(isCompactCompleted && subtitleIsString) ? (
            subtitleIsString ? (
              <View style={cardStyles.subRow}>
                {dotColor ? (
                  <View
                    style={[cardStyles.dot, { backgroundColor: dotColor }]}
                  />
                ) : null}
                <Text
                  style={[cardStyles.sub, completed && cardStyles.subCompleted]}
                  numberOfLines={isExpanded ? undefined : 1}
                >
                  {subtitle}
                </Text>
              </View>
            ) : (
              subtitle
            )
          ) : null}
        </View>

        <View style={cardStyles.trailing}>
          {badge ??
            (completed ? (
              <View style={cardStyles.completedPill}>
                <Text style={cardStyles.completedPillText}>
                  {completedLabel}
                </Text>
              </View>
            ) : null)}

          <Ionicons
            name={isExpanded ? "chevron-up" : "chevron-down"}
            size={18}
            color={completed ? colors.status.completed.text : colors.textMuted}
          />
        </View>
      </Pressable>

      {isExpanded ? <View style={cardStyles.body}>{children}</View> : null}
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadows.card,
  },
  cardCompleted: {
    backgroundColor: colors.status.completed.bg,
    borderColor: colors.status.completed.border,
  },
  header: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  headerCompactCompleted: {
    paddingVertical: 9,
    backgroundColor: colors.status.completed.bg,
  },
  headerCompletedExpanded: {
    backgroundColor: colors.status.completed.bg,
  },
  headerDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerMain: {
    flex: 1,
    minWidth: 0,
    gap: 3,
    alignItems: ALIGN_START,
  },
  completedTextRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  titleRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  titleCompleted: {
    color: colors.status.completed.text,
  },
  subRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    flexShrink: 1,
  },
  subCompleted: {
    color: colors.status.completed.text,
    opacity: 0.85,
  },
  trailing: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  completedPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: colors.surface,
    borderColor: colors.status.completed.border,
  },
  completedPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.status.completed.text,
  },
  body: {
    backgroundColor: colors.surface,
    padding: 12,
    gap: 10,
  },
});
