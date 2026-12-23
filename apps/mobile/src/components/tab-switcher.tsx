import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";

import { colors, fonts, radius, rtl, spacing } from "@/styles/theme";

export interface TabOption<T extends string> {
  key: T;
  label: string;
}

interface TabSwitcherProps<T extends string> {
  tabs: readonly TabOption<T>[];
  value: T;
  onChange: (key: T) => void;
  /** Apply screen-level horizontal/vertical padding (matches home screen `outer`). */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function TabSwitcher<T extends string>({
  tabs,
  value,
  onChange,
  padded = false,
  style,
  textStyle,
}: TabSwitcherProps<T>) {
  return (
    <View style={[padded && switchStyles.outer, style]}>
      <View style={switchStyles.wrap}>
        {tabs.map((tab) => {
          const active = value === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[switchStyles.btn, active && switchStyles.btnActive]}
              onPress={() => onChange(tab.key)}
            >
              <Text
                style={[
                  switchStyles.text,
                  textStyle,
                  active && switchStyles.textActive,
                ]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export const switchStyles = StyleSheet.create({
  outer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  wrap: {
    flexDirection: rtl.row,
    alignItems: "center",
    backgroundColor: "#DCEBFE",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    padding: 5,
    gap: 6,
  },
  btn: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  btnActive: {
    backgroundColor: colors.primary,
  },
  text: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
  },
  textActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
});
