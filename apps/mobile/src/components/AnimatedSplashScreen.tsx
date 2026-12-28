import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  LayoutChangeEvent,
  Modal,
  StyleSheet,
  View,
} from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Stop } from "react-native-svg";

export interface AnimatedSplashScreenProps {
  /** Set true once fonts / auth hydration are ready so the splash can fade out */
  appReady: boolean;
  /** Fires once the full-screen modal has laid out its first frame */
  onReady?: () => void;
  /** Called after the fade-out finishes so the parent can unmount this overlay */
  onFinish: () => void;
}

export function AnimatedSplashScreen({
  appReady,
  onReady,
  onFinish,
}: AnimatedSplashScreenProps) {
  const [layout, setLayout] = useState(() => {
    const s = Dimensions.get("screen");
    return { width: s.width, height: s.height };
  });

  const circleScale = useRef(new Animated.Value(0.001)).current;
  const decorOpacity = useRef(new Animated.Value(0)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.84)).current;
  const containerOpacity = useRef(new Animated.Value(1)).current;

  const readyFiredRef = useRef(false);
  const introDoneRef = useRef(false);
  const exitStartedRef = useRef(false);
  const appReadyRef = useRef(appReady);
  appReadyRef.current = appReady;

  const startExit = () => {
    if (exitStartedRef.current) return;
    exitStartedRef.current = true;

    Animated.timing(containerOpacity, {
      toValue: 0,
      duration: 340,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      onFinish();
    });
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setLayout({ width, height });
    }
    if (!readyFiredRef.current) {
      readyFiredRef.current = true;
      onReady?.();
    }
  };

  useEffect(() => {
    Animated.sequence([
      // Stage 1: Clean #F8FAFC frame
      Animated.delay(50),

      // Stage 2: #1D4ED8 circle floods screen + decorative shapes & zigzags appear
      Animated.parallel([
        Animated.timing(circleScale, {
          toValue: 1,
          duration: 540,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(240),
          Animated.timing(decorOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Stage 3: Metallic TAMAM | تمام logo enters smoothly
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 7,
          tension: 55,
          useNativeDriver: true,
        }),
      ]),

      // Hold briefly on final frame
      Animated.delay(650),
    ]).start(() => {
      introDoneRef.current = true;
      if (appReadyRef.current) {
        startExit();
      }
    });
  }, []);

  useEffect(() => {
    if (appReady && introDoneRef.current) {
      startExit();
    }
  }, [appReady]);

  const circleDiameter = Math.ceil(
    Math.hypot(layout.width, layout.height) * 1.2,
  );

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      animationType="none"
      onRequestClose={() => {}}
    >
      <Animated.View
        onLayout={handleLayout}
        style={[splashStyles.overlay, { opacity: containerOpacity }]}
        pointerEvents="auto"
      >
        {/* Expanding #1D4ED8 Circle (explicitly centered to full measured screen) */}
        <Animated.View
          style={[
            splashStyles.circle,
            {
              width: circleDiameter,
              height: circleDiameter,
              borderRadius: circleDiameter / 2,
              left: (layout.width - circleDiameter) / 2,
              top: (layout.height - circleDiameter) / 2,
              transform: [{ scale: circleScale }],
            },
          ]}
        />

        {/* Decorative Translucent Blobs & Zigzag Stitches */}
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: decorOpacity }]}
          pointerEvents="none"
        >
          <Svg
            width={layout.width}
            height={layout.height}
            viewBox="38 13 440 955"
            preserveAspectRatio="xMidYMid slice"
          >
            <Path
              d="M13 86.5C13 61.371 33.371 41 58.5 41H60.8049C111.723 41 153 82.2772 153 133.195V133.195C153 159.597 131.185 181 104.784 181V181C54.5256 181 13 140.258 13 90V86.5Z"
              fill="#FFFFFF"
              fillOpacity={0.09}
            />
            <Path
              d="M57 71L69 63L81 71L93 63L105 71"
              stroke="#FFFFFF"
              strokeOpacity={0.2}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d="M323 237C323 167.412 379.412 111 449 111H452.767C480.51 111 503 133.49 503 161.233V161.233C503 232.901 444.901 291 373.233 291H363.5C341.132 291 323 272.868 323 250.5V237Z"
              fill="#FFFFFF"
              fillOpacity={0.08}
            />
            <Path
              d="M401 133L411 126.333L421 133L431 126.333L441 133"
              stroke="#FFFFFF"
              strokeOpacity={0.25}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Animated.View>

        {/* Center Metallic TAMAM | تمام Vector Logo */}
        <Animated.View
          style={{
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
          }}
        >
          <View style={splashStyles.logoBox}>
            <Svg width={224} height={224} viewBox="153 378 224 224">
              <Defs>
                <LinearGradient
                  id="metallicText"
                  x1="200"
                  y1="548"
                  x2="335"
                  y2="575"
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop offset="0" stopColor="#FFFFFF" />
                  <Stop offset="0.13" stopColor="#F4F8FF" />
                  <Stop offset="0.32" stopColor="#DCEAFF" />
                  <Stop offset="0.51" stopColor="#A9CCFA" />
                  <Stop offset="0.7" stopColor="#EAF3FF" />
                  <Stop offset="1" stopColor="#8DB8F2" />
                </LinearGradient>
                <LinearGradient
                  id="metallicMark"
                  x1="255.375"
                  y1="445.812"
                  x2="270.25"
                  y2="542.063"
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop offset="0" stopColor="#FFFFFF" />
                  <Stop offset="0.13" stopColor="#F4F8FF" />
                  <Stop offset="0.32" stopColor="#DCEAFF" />
                  <Stop offset="0.51" stopColor="#A9CCFA" />
                  <Stop offset="0.7" stopColor="#EAF3FF" />
                  <Stop offset="1" stopColor="#8DB8F2" />
                </LinearGradient>
              </Defs>

              {/* Wordmark: TAMAM | تمام */}
              <G fill="url(#metallicText)">
                <Path d="M200.075 555.625V558.369H204.191V569.346H207.327V558.369H211.443V555.625H200.077H200.075Z" />
                <Path d="M219.632 555.625H216.384L210.561 569.345H213.977L215.097 566.489H221.033L222.097 569.345H225.457L219.634 555.625H219.632ZM215.992 563.771L218.092 558.674L220.136 563.771H215.992Z" />
                <Path d="M251.744 555.625H248.496L242.729 569.345H246.089L247.209 566.489H253.146L254.266 569.345H257.514L251.748 555.625H251.744ZM248.104 563.771L250.148 558.674L252.22 563.771H248.104Z" />
                <Path d="M238.706 555.625L234.2 563.771L229.497 555.625H226.473V569.345H229.581V561.339L233.501 567.919H235.069L238.625 561.225V569.345H241.537V555.625H238.709H238.706Z" />
                <Path d="M270.863 555.625L266.159 563.771L261.653 555.625H258.741V569.345H261.765V561.339L265.517 567.919H267.141L270.837 561.142V569.345H273.693V555.625H270.865H270.863Z" />
                <Path d="M283.725 554.269H282.073V572.495H283.725V554.269Z" />
                <Path d="M297.463 558.906C295.979 558.906 294.495 559.186 293.683 559.606C292.815 561.426 292.367 564.423 293.067 567.026C290.295 568.118 291.107 572.263 291.611 575.063H294.299C293.823 572.627 292.899 569.297 295.251 569.323H302.334V563.22C302.334 560.168 300.486 558.908 297.46 558.908L297.463 558.906ZM299.339 566.633H295.587C295.223 565.037 295.195 562.684 295.587 561.649C297.351 561.089 299.339 561.313 299.339 563.077V566.633Z" />
                <Path d="M325.856 559.169V566.755H323.14C321.712 566.755 320.928 566.279 320.928 565.299V563.059C320.928 560.147 319.108 558.887 316.142 558.887C314.602 558.887 313.062 559.251 312.334 559.727C311.438 561.603 311.074 564.461 311.746 566.701H307.099V555.107H304.439V569.304H321.043V568.576C321.463 569.08 322.387 569.304 323.339 569.304H328.435V559.167H325.859L325.856 559.169ZM318.099 566.703H314.375C313.871 565.079 313.871 562.559 314.319 561.636C316.195 561.048 318.099 561.356 318.099 563.148V566.704V566.703Z" />
                <Path d="M326.643 554.838H324.487V557.414H326.643V554.838Z" />
                <Path d="M329.794 554.838H327.554V557.414H329.794V554.838Z" />
              </G>

              {/* Scissors Emblem */}
              <G fill="url(#metallicMark)">
                <Path d="M255.244 446.906H197.188C197.355 447.578 197.607 448.25 197.887 448.894H256.337L255.245 446.906H255.244Z" />
                <Path d="M274.757 446.906L273.553 448.894H331.915C332.251 448.278 332.531 447.606 332.727 446.906H274.758H274.757Z" />
                <Path d="M272.219 451.15L266.339 460.753L272.805 470.999L276.641 462.346L316.038 459.126C322.452 458.65 328.052 455.29 330.655 451.006L272.205 451.146L272.219 451.15Z" />
                <Path d="M276.025 480.769L257.825 451.146L199.2 451.006C202.112 455.29 207.906 458.592 214.123 459.126L253.35 462.346L261.693 480.852C262.309 482.252 263.317 483.288 264.493 483.932C268.916 486.452 271.55 490.818 271.41 496.449L270.542 523.609C270.29 533.942 278.298 541.669 287.202 541.669C296.385 541.669 303.975 533.942 303.975 524.252C303.975 510.278 288.855 502.386 277.515 510.169L278.299 489.335C278.439 486.115 277.599 483.201 276.031 480.769H276.025ZM264.965 477.129C263.481 477.129 262.333 476.009 262.333 474.553C262.333 473.069 263.481 471.921 264.965 471.921C266.449 471.921 267.597 473.069 267.597 474.553C267.597 476.009 266.449 477.129 264.965 477.129ZM287.199 513.166C293.136 513.166 297.922 518.092 297.922 524.252C297.922 530.526 292.908 535.618 287.199 535.618C281.345 535.618 276.393 530.521 276.393 524.252C276.393 518.092 281.266 513.166 287.199 513.166Z" />
                <Path d="M262.944 486.194C261.628 485.494 260.62 484.346 260.06 482.974L256.812 475.86L253.872 480.314C252.248 482.834 251.464 485.774 251.576 489.107L252.528 510.221C240.851 502.267 226.011 510.669 226.011 524.278C226.011 534.244 233.877 541.695 242.671 541.695C251.491 541.695 259.694 534.249 259.554 523.469L258.854 496.392C258.742 491.912 260.478 488.438 262.942 486.198L262.944 486.194ZM242.67 535.675C236.847 535.675 232.087 530.469 232.087 524.309C232.087 518.122 236.904 513.166 242.67 513.166C248.493 513.166 253.45 518.092 253.45 524.309C253.45 530.495 248.41 535.675 242.67 535.675Z" />
              </G>
            </Svg>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const splashStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  circle: {
    position: "absolute",
    backgroundColor: "#1D4ED8",
  },
  logoBox: {
    width: 224,
    height: 224,
    alignItems: "center",
    justifyContent: "center",
  },
});
