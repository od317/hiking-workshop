import { Pressable, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { styles } from "@/styles/screen-header.styles";
import { colors, spacing } from "@/styles/theme";

export function ScreenHeader({ title }: { title: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable
          hitSlop={12}
          onPress={() => (router.canGoBack() ? router.back() : undefined)}
        >
          <Ionicons name="arrow-forward" size={20} color={colors.headerText} />
        </Pressable>
        <Text style={styles.title}>{title}</Text>
      </View>
    </>
  );
}
