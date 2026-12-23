import { ReactNode, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { fonts } from "@/styles/theme";

export type ConfirmModalTone = "danger" | "warning" | "primary";

export interface ConfirmModalProps {
  visible: boolean;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: ConfirmModalTone;
  iconName?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  dismissible?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const TONE_TOKENS: Record<
  ConfirmModalTone,
  {
    circleBg: string;
    accent: string;
    defaultIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  danger: {
    circleBg: "#FFDAD6",
    accent: "#BA1A1A",
    defaultIcon: "warning",
  },
  warning: {
    circleBg: "#FEF3C7",
    accent: "#B45309",
    defaultIcon: "alert-circle",
  },
  primary: {
    circleBg: "#DBEAFE",
    accent: "#1D4ED8",
    defaultIcon: "help-circle",
  },
};

export function ConfirmModal({
  visible,
  title = "تأكيد الحذف",
  message,
  confirmText = "حذف",
  cancelText = "تراجع",
  tone = "danger",
  iconName,
  loading = false,
  dismissible = true,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const palette = TONE_TOKENS[tone];

  const handleDismiss = () => {
    if (!dismissible || loading) return;
    onCancel();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleDismiss}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleDismiss} />

        <View style={styles.card}>
          {/* 64x64 Icon Circle */}
          <View
            style={[styles.iconCircle, { backgroundColor: palette.circleBg }]}
          >
            <View style={styles.iconCircleTint} />
            <Ionicons
              name={iconName ?? palette.defaultIcon}
              size={28}
              color={palette.accent}
            />
          </View>

          {/* Title & Body */}
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          {/* Stacked Action Buttons */}
          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.confirmBtn,
                { backgroundColor: palette.accent },
                (pressed || loading) && styles.btnPressed,
              ]}
              disabled={loading}
              onPress={onConfirm}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.confirmBtnText}>{confirmText}</Text>
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && styles.btnPressed,
                loading && styles.btnDisabled,
              ]}
              disabled={loading}
              onPress={onCancel}
            >
              <Text style={styles.cancelBtnText}>{cancelText}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Global Imperative Controller (confirmDialog) ─────────────────────────
export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: ConfirmModalTone;
  iconName?: keyof typeof Ionicons.glyphMap;
  dismissible?: boolean;
  /** Optional async callback: keeps the modal open with a spinner until finished. */
  onConfirm?: () => void | Promise<void>;
}

type ActiveRequest = {
  options: ConfirmDialogOptions;
  resolve: (confirmed: boolean) => void;
};

let presenter: ((req: ActiveRequest) => void) | null = null;

/**
 * Opens the global ConfirmModal from anywhere in the app and resolves to
 * `true` if confirmed or `false` if canceled.
 */
export function confirmDialog(options: ConfirmDialogOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!presenter) {
      console.warn("ConfirmDialogProvider is not mounted in _layout.tsx");
      resolve(false);
      return;
    }
    presenter({ options, resolve });
  });
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ActiveRequest | null>(null);
  const [loading, setLoading] = useState(false);
  const activeRef = useRef<ActiveRequest | null>(null);

  useEffect(() => {
    presenter = (nextReq) => {
      if (activeRef.current) {
        activeRef.current.resolve(false);
      }
      activeRef.current = nextReq;
      setLoading(false);
      setRequest(nextReq);
    };
    return () => {
      presenter = null;
    };
  }, []);

  const handleCancel = () => {
    const current = activeRef.current;
    activeRef.current = null;
    setLoading(false);
    setRequest(null);
    current?.resolve(false);
  };

  const handleConfirm = async () => {
    const current = activeRef.current;
    if (!current) return;

    if (!current.options.onConfirm) {
      activeRef.current = null;
      setRequest(null);
      current.resolve(true);
      return;
    }

    try {
      setLoading(true);
      await current.options.onConfirm();
      activeRef.current = null;
      setLoading(false);
      setRequest(null);
      current.resolve(true);
    } catch {
      // Keep the modal closed after caller's onError handles alerts/toasts
      activeRef.current = null;
      setLoading(false);
      setRequest(null);
      current.resolve(false);
    }
  };

  return (
    <>
      {children}
      <ConfirmModal
        visible={request !== null}
        title={request?.options.title}
        message={request?.options.message ?? ""}
        confirmText={request?.options.confirmText}
        cancelText={request?.options.cancelText}
        tone={request?.options.tone ?? "danger"}
        iconName={request?.options.iconName}
        dismissible={request?.options.dismissible ?? true}
        loading={loading}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 14 },
  },
  default: { elevation: 12 },
});

const primaryBtnShadow = Platform.select({
  ios: {
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  default: { elevation: 3 },
});

const cancelBtnShadow = {
  boxShadow: "0px 2px 4px 0px rgba(0, 0, 0, 0.1)",
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 30,
    paddingVertical: 33,
    alignItems: "center",
    ...cardShadow,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  iconCircleTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 205, 205, 0.05)",
  },
  title: {
    marginTop: 20,
    fontFamily: fonts.bold,
    fontSize: 19,
    lineHeight: 26,
    color: "#191C1D",
    textAlign: "center",
    writingDirection: "rtl",
  },
  message: {
    marginTop: 12,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 24,
    color: "#424656",
    textAlign: "center",
    writingDirection: "rtl",
  },
  actions: {
    width: "100%",
    marginTop: 28,
    gap: 12,
  },
  confirmBtn: {
    width: "100%",
    height: 48,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    ...primaryBtnShadow,
  },
  confirmBtnText: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 22,
    color: "#FFFFFF",
  },
  cancelBtn: {
    width: "100%",
    height: 48,
    borderRadius: 8,
    backgroundColor: "#F5F6F6",
    alignItems: "center",
    justifyContent: "center",
    ...cancelBtnShadow,
  },
  cancelBtnText: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 22,
    color: "rgba(51, 51, 51, 0.66)",
  },
  btnPressed: {
    opacity: 0.82,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
