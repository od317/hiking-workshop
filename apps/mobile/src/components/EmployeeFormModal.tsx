import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { ApiError } from "@/lib/api-client";
import {
  CreateEmployeePayload,
  EmployeeSummary,
  UpdateEmployeePayload,
  UserRole,
} from "@/lib/employees-api";
import { EMP_MODAL_PALETTE, styles } from "@/styles/employee-modal.styles";

export interface EmployeeFormModalProps {
  visible: boolean;
  onClose: () => void;
  editingUser: EmployeeSummary | null;
  isSelf?: boolean;
  onSubmit: (
    payload: CreateEmployeePayload | UpdateEmployeePayload,
  ) => Promise<void>;
}

export function EmployeeFormModal({
  visible,
  onClose,
  editingUser,
  isSelf = false,
  onSubmit,
}: EmployeeFormModalProps) {
  const isEdit = Boolean(editingUser);

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("employee");
  const [isActive, setIsActive] = useState(true);
  const [focused, setFocused] = useState<
    "fullName" | "username" | "password" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingUser) {
      setFullName(editingUser.fullName);
      setUsername(editingUser.username);
      setPassword("");
      setRole(editingUser.role === "admin" ? "admin" : "employee");
      setIsActive(editingUser.isActive);
    } else {
      setFullName("");
      setUsername("");
      setPassword("");
      setRole("employee");
      setIsActive(true);
    }
    setShowPassword(false);
    setFocused(null);
    setError(null);
  }, [visible, editingUser]);

  const handleClose = () => {
    if (!saving) onClose();
  };

  const handleSave = async () => {
    setError(null);
    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError("يرجى إدخال الاسم الكامل (حرفين على الأقل).");
      return;
    }
    if (cleanUsername.length < 2) {
      setError("يرجى إدخال اسم المستخدم (حرفين على الأقل).");
      return;
    }
    if (!isEdit && password.length < 6) {
      setError("كلمة المرور يجب أن تكون 6 أحرف على الأقل.");
      return;
    }
    if (isEdit && password.length > 0 && password.length < 6) {
      setError("كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.");
      return;
    }

    setSaving(true);
    try {
      if (isEdit) {
        const payload: UpdateEmployeePayload = {
          fullName: cleanName,
          username: cleanUsername,
          ...(isSelf ? {} : { role, isActive }),
          ...(password.length > 0 ? { password } : {}),
        };
        await onSubmit(payload);
      } else {
        const payload: CreateEmployeePayload = {
          fullName: cleanName,
          username: cleanUsername,
          password,
          role,
          isActive,
        };
        await onSubmit(payload);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || "تعذر حفظ بيانات الموظف.");
      } else {
        setError(
          err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء الحفظ.",
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={handleClose} />

        <KeyboardAvoidingView
          style={styles.keyboardWrap}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          pointerEvents="box-none"
        >
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {isEdit ? "تعديل بيانات الموظف" : "إضافة موظف جديد"}
              </Text>

              <Pressable
                style={({ pressed }) => [
                  styles.closeBtn,
                  pressed && styles.closeBtnPressed,
                ]}
                disabled={saving}
                onPress={handleClose}
                hitSlop={8}
              >
                <Ionicons
                  name="close"
                  size={18}
                  color={EMP_MODAL_PALETTE.textPrimary}
                />
              </Pressable>
            </View>

            <ScrollView
              style={styles.bodyScroll}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              nestedScrollEnabled
              overScrollMode="never"
              showsVerticalScrollIndicator={false}
            >
              {/* Full Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>الاسم الكامل</Text>
                <View
                  style={[
                    styles.inputBox,
                    focused === "fullName" && styles.inputBoxFocused,
                  ]}
                >
                  <Ionicons
                    name="person-outline"
                    size={18}
                    color={
                      focused === "fullName"
                        ? EMP_MODAL_PALETTE.primaryBorder
                        : EMP_MODAL_PALETTE.textSecondary
                    }
                  />
                  <TextInput
                    style={styles.input}
                    textAlign="right"
                    value={fullName}
                    onChangeText={setFullName}
                    onFocus={() => setFocused("fullName")}
                    onBlur={() =>
                      setFocused((p) => (p === "fullName" ? null : p))
                    }
                    placeholder="مثال: أحمد محمد"
                    placeholderTextColor={EMP_MODAL_PALETTE.placeholder}
                  />
                </View>
              </View>

              {/* Username */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>اسم المستخدم (لتسجيل الدخول)</Text>
                <View
                  style={[
                    styles.inputBox,
                    focused === "username" && styles.inputBoxFocused,
                  ]}
                >
                  <Ionicons
                    name="at-outline"
                    size={18}
                    color={
                      focused === "username"
                        ? EMP_MODAL_PALETTE.primaryBorder
                        : EMP_MODAL_PALETTE.textSecondary
                    }
                  />
                  <TextInput
                    style={styles.input}
                    textAlign="right"
                    value={username}
                    onChangeText={setUsername}
                    onFocus={() => setFocused("username")}
                    onBlur={() =>
                      setFocused((p) => (p === "username" ? null : p))
                    }
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="مثال: ahmad"
                    placeholderTextColor={EMP_MODAL_PALETTE.placeholder}
                  />
                </View>
              </View>

              {/* Password */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  {isEdit ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور"}
                </Text>
                <View
                  style={[
                    styles.inputBox,
                    focused === "password" && styles.inputBoxFocused,
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={
                      focused === "password"
                        ? EMP_MODAL_PALETTE.primaryBorder
                        : EMP_MODAL_PALETTE.textSecondary
                    }
                  />
                  <TextInput
                    style={styles.input}
                    textAlign="right"
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => setFocused("password")}
                    onBlur={() =>
                      setFocused((p) => (p === "password" ? null : p))
                    }
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder={isEdit ? "اتركه فارغاً بدون تغيير" : "••••••••"}
                    placeholderTextColor={EMP_MODAL_PALETTE.placeholder}
                  />
                  <Pressable
                    onPress={() => setShowPassword((p) => !p)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={19}
                      color={EMP_MODAL_PALETTE.textSecondary}
                    />
                  </Pressable>
                </View>
                {isEdit ? (
                  <Text style={styles.hint}>
                    تغيير كلمة المرور سيُسجّل خروج الموظف من أجهزته تلقائياً.
                  </Text>
                ) : null}
              </View>

              {/* Role */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>الصلاحية</Text>
                <View style={styles.segRow}>
                  {(
                    [
                      {
                        key: "employee",
                        label: "موظف",
                        icon: "person-outline",
                      },
                      {
                        key: "admin",
                        label: "مدير",
                        icon: "shield-checkmark-outline",
                      },
                    ] as const
                  ).map((opt) => {
                    const active = role === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        disabled={isSelf}
                        style={[
                          styles.segBtn,
                          active && styles.segBtnActive,
                          isSelf && styles.disabled,
                        ]}
                        onPress={() => setRole(opt.key)}
                      >
                        <Ionicons
                          name={active ? "checkmark" : opt.icon}
                          size={16}
                          color={
                            active
                              ? EMP_MODAL_PALETTE.chipActiveText
                              : EMP_MODAL_PALETTE.textSecondary
                          }
                        />
                        <Text
                          style={[
                            styles.segText,
                            active && styles.segTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Active Status */}
              <View style={[styles.toggleCard, isSelf && styles.disabled]}>
                <View style={styles.toggleTextCol}>
                  <Text style={styles.toggleTitle}>حالة الحساب</Text>
                  <Text style={styles.toggleSub}>
                    {isActive
                      ? "مفعّل — يمكنه تسجيل الدخول والعمل"
                      : "موقوف — لا يمكنه تسجيل الدخول"}
                  </Text>
                </View>
                <Switch
                  value={isActive}
                  disabled={isSelf}
                  onValueChange={setIsActive}
                  trackColor={{
                    false: EMP_MODAL_PALETTE.switchOff,
                    true: EMP_MODAL_PALETTE.primary,
                  }}
                  thumbColor={EMP_MODAL_PALETTE.white}
                />
              </View>

              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={18}
                    color={EMP_MODAL_PALETTE.danger}
                  />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
            </ScrollView>

            {/* Footer */}
            <View style={styles.footer}>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryBtn,
                  saving && styles.disabled,
                  pressed && !saving && styles.primaryBtnPressed,
                ]}
                disabled={saving}
                onPress={handleSave}
              >
                {saving ? (
                  <ActivityIndicator
                    color={EMP_MODAL_PALETTE.white}
                    size="small"
                  />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={19}
                      color={EMP_MODAL_PALETTE.white}
                    />
                    <Text style={styles.primaryBtnText}>
                      {isEdit ? "حفظ التعديلات" : "إنشاء حساب الموظف"}
                    </Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.cancelBtn,
                  pressed && styles.cancelBtnPressed,
                  saving && styles.disabled,
                ]}
                disabled={saving}
                onPress={handleClose}
              >
                <Text style={styles.cancelBtnText}>إلغاء</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
