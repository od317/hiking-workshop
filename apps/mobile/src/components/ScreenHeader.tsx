import { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { styles } from "@/styles/screen-header.styles";
import { colors, spacing } from "@/styles/theme";

export function ScreenHeader({
  title,
  rightAction,
}: {
  title: string;
  rightAction?: ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + spacing.md,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing.sm,
          },
        ]}
      >
        <Pressable
          hitSlop={12}
          onPress={() => (router.canGoBack() ? router.back() : undefined)}
        >
          <Ionicons name="arrow-forward" size={20} color={colors.headerText} />
        </Pressable>

        <Text style={[styles.title, { flex: 1 }]} numberOfLines={1}>
          {title}
        </Text>

        {rightAction ? (
          <View>{rightAction}</View>
        ) : (
          <View style={{ width: 20 }} />
        )}
      </View>
    </>
  );
}
