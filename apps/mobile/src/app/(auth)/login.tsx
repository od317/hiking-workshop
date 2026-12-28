import { useRef, useState } from "react";
import {
  ActivityIndicator,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuthStore } from "../../store/auth.store";
import { ApiError } from "../../lib/api-client";
import { fonts } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

const PALETTE = {
  bg: "#F7F9FC",
  surface: "#FFFFFF",
  primary: "#1D4ED8",
  textDark: "#26332F",
  textSecondary: "#434655",
  placeholder: "#747686",
  border: "#C4C5D7",
  danger: "#DC2626",
  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA",
  white: "#FFFFFF",
};

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(6),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const login = useAuthStore((s) => s.login);

  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<
    "username" | "password" | null
  >(null);

  const passwordRef = useRef<TextInput>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const onSubmit = async (data: LoginForm) => {
    setServerError(null);
    try {
      await login(data.username, data.password);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setServerError(t("auth.invalidCredentials"));
      } else {
        setServerError(t("common.errorGeneric"));
      }
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top + 56, 84),
            paddingBottom: Math.max(insets.bottom + 24, 36),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>{t("auth.title")}</Text>
          <Text style={styles.subtitle}>
            {t("auth.subtitle", {
              defaultValue: "سجّل دخولك للوصول إلى حسابك.",
            })}
          </Text>
        </View>

        {/* Form Fields */}
        <View style={styles.form}>
          {/* Username */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t("auth.username")}</Text>
            <Controller
              control={control}
              name="username"
              render={({ field: { onChange, onBlur, value } }) => (
                <View
                  style={[
                    styles.inputBox,
                    focusedField === "username" && styles.inputBoxFocused,
                    Boolean(errors.username) && styles.inputBoxError,
                  ]}
                >
                  <Ionicons
                    name="person-outline"
                    size={19}
                    color={
                      focusedField === "username"
                        ? PALETTE.primary
                        : PALETTE.textSecondary
                    }
                  />
                  <TextInput
                    style={styles.input}
                    textAlign="right"
                    placeholder={t("auth.usernamePlaceholder", {
                      defaultValue: "أدخل اسم المستخدم",
                    })}
                    placeholderTextColor={PALETTE.placeholder}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    value={value}
                    onChangeText={onChange}
                    onFocus={() => setFocusedField("username")}
                    onBlur={() => {
                      setFocusedField((prev) =>
                        prev === "username" ? null : prev,
                      );
                      onBlur();
                    }}
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                </View>
              )}
            />
            {errors.username ? (
              <Text style={styles.fieldError}>
                {t("auth.usernameRequired")}
              </Text>
            ) : null}
          </View>

          {/* Password */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t("auth.password")}</Text>
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <View
                  style={[
                    styles.inputBox,
                    focusedField === "password" && styles.inputBoxFocused,
                    Boolean(errors.password) && styles.inputBoxError,
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={19}
                    color={
                      focusedField === "password"
                        ? PALETTE.primary
                        : PALETTE.textSecondary
                    }
                  />
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    textAlign="right"
                    placeholder="••••••••"
                    placeholderTextColor={PALETTE.placeholder}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    value={value}
                    onChangeText={onChange}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() => {
                      setFocusedField((prev) =>
                        prev === "password" ? null : prev,
                      );
                      onBlur();
                    }}
                    onSubmitEditing={handleSubmit(onSubmit)}
                  />
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={20}
                      color={PALETTE.textSecondary}
                    />
                  </Pressable>
                </View>
              )}
            />
            {errors.password ? (
              <Text style={styles.fieldError}>{t("auth.passwordMin")}</Text>
            ) : null}
          </View>

          {/* Server Error Banner */}
          {serverError ? (
            <View style={styles.errorBanner}>
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={PALETTE.danger}
              />
              <Text style={styles.errorBannerText}>{serverError}</Text>
            </View>
          ) : null}

          {/* Primary Submit Button */}
          <Pressable
            style={({ pressed }) => [
              styles.button,
              isSubmitting && styles.buttonDisabled,
              pressed && !isSubmitting && styles.buttonPressed,
            ]}
            onPress={handleSubmit(onSubmit)}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color={PALETTE.white} />
            ) : (
              <>
                <Text style={styles.buttonText}>{t("auth.submit")}</Text>
                <Ionicons name="arrow-back" size={19} color={PALETTE.white} />
              </>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    gap: 32,
  },
  header: {
    alignItems: ALIGN_START,
    gap: 6,
  },
  title: {
    fontFamily: fonts.extraBold,
    fontSize: 26,
    color: PALETTE.textDark,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: PALETTE.textSecondary,
    lineHeight: 22,
  },
  form: {
    gap: 20,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: PALETTE.textDark,
    alignSelf: ALIGN_START,
  },
  inputBox: {
    height: 52,
    flexDirection: ROW,
    alignItems: "center",
    gap: 10,
    backgroundColor: PALETTE.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingHorizontal: 14,
    shadowColor: "#26332F",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  inputBoxFocused: {
    borderColor: PALETTE.primary,
    borderWidth: 1.5,
  },
  inputBoxError: {
    borderColor: PALETTE.danger,
  },
  input: {
    flex: 1,
    height: "100%",
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: PALETTE.textDark,
    textAlign: "right",
    writingDirection: "rtl",
    paddingVertical: 0,
  },
  fieldError: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: PALETTE.danger,
    alignSelf: ALIGN_START,
  },
  errorBanner: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
    backgroundColor: PALETTE.dangerBg,
    borderWidth: 1,
    borderColor: PALETTE.dangerBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: PALETTE.danger,
  },
  button: {
    height: 52,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: PALETTE.primary,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 7,
    elevation: 4,
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: PALETTE.white,
  },
});
