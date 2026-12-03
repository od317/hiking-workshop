import { useEffect, useRef, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Platform,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface KeyboardBottomBarProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  minBottomPadding?: number;
  slideDistance?: number;
}

/**
 * Smoothly hides the bottom action bar under the keyboard without unmounting
 * or causing layout jumps on open/close.
 */
export function KeyboardBottomBar({
  children,
  style,
  minBottomPadding = 12,
  slideDistance = 120,
}: KeyboardBottomBarProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const animateTo = (hidden: boolean) => {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: hidden ? slideDistance : 0,
          duration: hidden ? 180 : 220,
          easing: hidden ? Easing.in(Easing.quad) : Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: hidden ? 0 : 1,
          duration: hidden ? 140 : 200,
          useNativeDriver: true,
        }),
      ]).start();
    };

    const showSub = Keyboard.addListener(showEvent, () => animateTo(true));
    const hideSub = Keyboard.addListener(hideEvent, () => animateTo(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [opacity, slideDistance, translateY]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.base,
        style,
        {
          paddingBottom: Math.max(insets.bottom, minBottomPadding),
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexGrow: 0,
    flexShrink: 0,
  },
});
