import "../i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, I18nManager, View } from "react-native";
import { Slot, useRouter, useSegments } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import {
  Cairo_400Regular,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_800ExtraBold,
  Cairo_900Black,
} from "@expo-google-fonts/cairo";

import { useAuthStore } from "../store/auth.store";
import { ConfirmDialogProvider } from "@/components/confirm-modal";
import { AnimatedSplashScreen } from "@/components/AnimatedSplashScreen";

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient();

function AuthGate() {
  const { user, isHydrated, hydrate } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!isHydrated) return;
    const inAuthGroup = segments[0] === "(auth)";

    if (!user && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (user && inAuthGroup) {
      router.replace("/(app)");
    }
  }, [user, isHydrated, segments, router]);

  if (!isHydrated) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Cairo_400Regular,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Cairo_800ExtraBold,
    Cairo_900Black,
  });

  const isHydrated = useAuthStore((s) => s.isHydrated);
  const [splashDone, setSplashDone] = useState(false);
  const nativeSplashHiddenRef = useRef(false);

  const fontsReady = fontsLoaded || Boolean(fontError);

  const hideNativeSplash = useCallback(() => {
    if (nativeSplashHiddenRef.current) return;
    nativeSplashHiddenRef.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    const fallback = setTimeout(hideNativeSplash, 500);
    return () => clearTimeout(fallback);
  }, [hideNativeSplash]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {fontsReady ? (
          <SafeAreaView
            style={{ flex: 1, backgroundColor: "#fff" }}
            edges={["bottom"]}
          >
            <QueryClientProvider client={queryClient}>
              <ConfirmDialogProvider>
                <AuthGate />
              </ConfirmDialogProvider>
            </QueryClientProvider>
          </SafeAreaView>
        ) : null}
      </SafeAreaProvider>

      {!splashDone ? (
        <AnimatedSplashScreen
          appReady={fontsReady && isHydrated}
          onReady={hideNativeSplash}
          onFinish={() => setSplashDone(true)}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}
