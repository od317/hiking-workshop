import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import DateTimePicker, {
  DateTimePickerAndroid,
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { File as FSFile } from "expo-file-system";

import { ScreenHeader } from "@/components/ScreenHeader";
import { confirmDialog } from "@/components/confirm-modal";
import { Attachment, OrderDetail, Pattern } from "@/lib/api";
import { API_URL, ApiError, apiFetch, apiUpload } from "@/lib/api-client";
import { styles } from "@/styles/pattern-form.styles";
import { colors, spacing } from "@/styles/theme";

const MAX_NOTE_LENGTH = 250;

const SUGGESTED_NOTES = [
  "مراجعة الياقة",
  "مطابق للجدول القياسي",
  "زيادة خياطة 1.5 سم",
];

type PickerTarget =
  | { field: "receivedAt"; mode: "date" | "time" }
  | { field: "stepDate"; mode: "date" }
  | { field: "spreadingDate"; mode: "date" };

interface PendingPatternFile {
  uri: string;
  name: string;
  mimeType: string;
  note: string;
}

type PatternAttachmentWithNote = Attachment & {
  note?: string | null;
  patternId?: string;
};

type PatternWithExtras = Pattern & {
  stepDate?: string | null;
  spreadingLocation?: string | null;
  spreadingDate?: string | null;
  attachments?: Array<{
    patternId: string;
    attachmentId: string;
    note?: string | null;
    attachment: Attachment;
  }>;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Normalizes Arabic-Indic digits and decimal commas, capped at 2 decimals. */
function normalizeDecimalInput(raw: string): string {
  const western = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٫,]/g, ".");
  let out = "";
  let hasDot = false;
  for (const ch of western) {
    if (ch >= "0" && ch <= "9") {
      out += ch;
    } else if (ch === "." && !hasDot) {
      out += ".";
      hasDot = true;
    }
  }
  const parts = out.split(".");
  return parts.length === 2 ? `${parts[0]}.${parts[1].slice(0, 2)}` : out;
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = normalizeDecimalInput(raw).trim();
  if (!cleaned || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function formatEditableNumber(v?: number | string | null): string {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : "";
}

function formatDate(d: Date) {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatTime(d: Date) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isAllowedPatternFile(name: string) {
  const lower = name.toLowerCase();
  return lower.endsWith(".plt") || lower.endsWith(".zip");
}

/**
 * Appends `fileName` BEFORE the file part so Multer can read it from `req.body`
 * in `fileFilter`. Used for photos, which upload correctly through the
 * `expo-file-system` File class.
 */
function appendUriToFormData(
  form: FormData,
  fieldName: string,
  uri: string,
  fileName: string,
) {
  const file = new FSFile(uri);
  if (!file.exists || file.size === 0) {
    throw new Error(`الملف فارغ أو غير قابل للقراءة: ${fileName}`);
  }
  form.append("fileName", fileName);
  form.append(fieldName, file as any);
}

/**
 * Appends a `.plt` / `.zip` file to FormData.
 *
 * The FSFile path fails for some binary archives (we saw 0-byte blobs from
 * DocumentPicker). Falling back to reading the URI through `fetch().blob()`
 * works reliably for document-picker results, and using the third argument
 * of `form.append` (the filename) preserves the `.plt` / `.zip` extension so
 * Multer/backend validation still accepts it.
 */
async function appendPatternFileToFormData(
  form: FormData,
  uri: string,
  fileName: string,
  mimeType: string,
) {
  const response = await fetch(uri);
  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error(`الملف فارغ أو غير قابل للقراءة: ${fileName}`);
  }
  const typed =
    blob.type && blob.type !== "application/octet-stream"
      ? blob
      : new Blob([blob], { type: mimeType });

  form.append("fileName", fileName);
  // Third argument preserves the .plt / .zip extension
  form.append("file", typed, fileName);
}

export default function PatternFormScreen() {
  const { id, patternId } = useLocalSearchParams<{
    id: string;
    patternId?: string;
  }>();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const editingId = patternId ?? null;

  const { data: order, isLoading } = useQuery({
    queryKey: ["order", id],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${id}`),
    enabled: Boolean(id),
  });

  const { data: existingPhotos = [] } = useQuery({
    queryKey: ["attachments", "PATTERN", editingId],
    queryFn: () =>
      apiFetch<Attachment[]>(
        `/attachments?entityType=PATTERN&entityId=${editingId}`,
      ),
    enabled: Boolean(editingId),
  });

  const editing = useMemo(
    () =>
      (order?.patterns.find((p) => p.id === editingId) as
        PatternWithExtras | undefined) ?? null,
    [order, editingId],
  );

  const [hydrated, setHydrated] = useState(false);
  const [designerName, setDesignerName] = useState("");
  const [note, setNote] = useState("");
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [size, setSize] = useState("");
  const [receivedAt, setReceivedAt] = useState<Date>(new Date());
  const [stepDate, setStepDate] = useState<Date>(new Date());
  const [spreadingLocation, setSpreadingLocation] = useState("");
  const [spreadingDate, setSpreadingDate] = useState<Date | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);

  const [pendingUris, setPendingUris] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<PendingPatternFile[]>([]);
  const [existingFileNotes, setExistingFileNotes] = useState<
    Record<string, string>
  >({});

  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () =>
      setKeyboardVisible(true),
    );
    const hideSub = Keyboard.addListener(hideEvent, () =>
      setKeyboardVisible(false),
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (editing && !hydrated) {
      setDesignerName(editing.designerName ?? "");
      setNote(editing.note ?? "");
      setReceivedAt(
        editing.receivedAt ? new Date(editing.receivedAt) : new Date(),
      );
      setStepDate(editing.stepDate ? new Date(editing.stepDate) : new Date());
      setSpreadingLocation(editing.spreadingLocation ?? "");
      setSpreadingDate(
        editing.spreadingDate ? new Date(editing.spreadingDate) : null,
      );
      setLength(formatEditableNumber(editing.length));
      setWidth(formatEditableNumber(editing.width));
      setSize(editing.size ?? "");

      const notesMap: Record<string, string> = {};
      for (const link of editing.attachments ?? []) {
        const key = link.attachment?.key?.toLowerCase() ?? "";
        if (key.endsWith(".plt") || key.endsWith(".zip")) {
          notesMap[link.attachmentId] = link.note ?? "";
        }
      }
      setExistingFileNotes(notesMap);
      setHydrated(true);
    }
  }, [editing, hydrated]);

  const existingPatternFiles = useMemo<PatternAttachmentWithNote[]>(() => {
    if (!editing?.attachments) return [];
    return editing.attachments
      .filter((link) => {
        const key = link.attachment?.key?.toLowerCase() ?? "";
        return key.endsWith(".plt") || key.endsWith(".zip");
      })
      .map((link) => ({
        ...link.attachment,
        patternId: link.patternId,
        note: existingFileNotes[link.attachmentId] ?? link.note ?? "",
      }));
  }, [editing, existingFileNotes]);

  const getFieldDate = (field: PickerTarget["field"]): Date => {
    if (field === "stepDate") return stepDate;
    if (field === "spreadingDate") return spreadingDate ?? new Date();
    return receivedAt;
  };

  const applyPickedValue = (target: PickerTarget, selected: Date) => {
    if (target.field === "stepDate") {
      const next = new Date(stepDate);
      next.setFullYear(
        selected.getFullYear(),
        selected.getMonth(),
        selected.getDate(),
      );
      setStepDate(next);
      return;
    }

    if (target.field === "spreadingDate") {
      const next = new Date(spreadingDate ?? new Date());
      next.setFullYear(
        selected.getFullYear(),
        selected.getMonth(),
        selected.getDate(),
      );
      setSpreadingDate(next);
      return;
    }

    const next = new Date(receivedAt);
    if (target.mode === "date") {
      next.setFullYear(
        selected.getFullYear(),
        selected.getMonth(),
        selected.getDate(),
      );
    } else {
      next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    setReceivedAt(next);
  };

  const openPicker = (target: PickerTarget) => {
    const currentVal = getFieldDate(target.field);
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: currentVal,
        mode: target.mode,
        is24Hour: true,
        onChange: (event, selected) => {
          if (event.type === "set" && selected) {
            applyPickedValue(target, selected);
          }
        },
      });
      return;
    }
    setPickerTarget(target);
  };

  const onIosPickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === "dismissed" || !selected || !pickerTarget) {
      setPickerTarget(null);
      return;
    }
    applyPickedValue(pickerTarget, selected);
    setPickerTarget(null);
  };

  const appendSuggestedNote = (suggestion: string) => {
    setNote((prev) => {
      const trimmed = prev.trim();
      const next = trimmed ? `${trimmed}، ${suggestion}` : suggestion;
      return next.slice(0, MAX_NOTE_LENGTH);
    });
  };

  const pickLocalImages = async (fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert("صلاحية مطلوبة", "يرجى السماح بالوصول للكاميرا أو المعرض");
      return;
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.7,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsMultipleSelection: true,
          quality: 0.7,
        });

    if (!result.canceled && result.assets.length > 0) {
      const uris = result.assets.map((a) => a.uri).filter(Boolean);
      setPendingUris((prev) => [...prev, ...uris]);
    }
  };

  const openPhotoSourceMenu = () => {
    Alert.alert("إضافة صور الباترون", "اختر المصدر", [
      { text: "اختيار من المعرض", onPress: () => pickLocalImages(false) },
      { text: "التقاط بالكاميرا", onPress: () => pickLocalImages(true) },
      { text: "إلغاء", style: "cancel" },
    ]);
  };

  const pickPatternFiles = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;

      const valid: PendingPatternFile[] = [];
      const rejected: string[] = [];

      for (const asset of res.assets) {
        const fileName = asset.name || asset.uri.split("/").pop() || "file";
        if (isAllowedPatternFile(fileName)) {
          valid.push({
            uri: asset.uri,
            name: fileName,
            mimeType:
              asset.mimeType ||
              (fileName.toLowerCase().endsWith(".zip")
                ? "application/zip"
                : "application/octet-stream"),
            note: "",
          });
        } else {
          rejected.push(fileName);
        }
      }

      if (rejected.length > 0) {
        Alert.alert(
          "صيغة غير مدعومة",
          `يُسمح فقط بملفات .plt و .zip. تم تجاهل: ${rejected.join("، ")}`,
        );
      }

      if (valid.length > 0) {
        setPendingFiles((prev) => [...prev, ...valid]);
      }
    } catch {
      Alert.alert("خطأ", "تعذر اختيار الملفات");
    }
  };

  const deleteExistingAttachment = useMutation({
    mutationFn: (attachmentId: string) =>
      apiFetch(`/attachments/${attachmentId}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["attachments", "PATTERN", editingId],
      });
      qc.invalidateQueries({ queryKey: ["order", id] });
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حذف الملف",
      ),
  });

  const confirmDeleteAttachment = (
    attachmentId: string,
    type: "file" | "image",
    name?: string,
  ) => {
    const label = type === "file" ? "الملف" : "الصورة";
    void confirmDialog({
      title: `حذف ${label}`,
      message:
        type === "file" && name
          ? `هل تريد حذف الملف "${name}"؟`
          : `هل تريد حذف ${label}؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await deleteExistingAttachment
          .mutateAsync(attachmentId)
          .catch(() => {});
      },
    });
  };

  const savePattern = useMutation({
    mutationFn: async () => {
      // ⚡ Guard: orderId must be a valid non-empty string
      if (typeof id !== "string" || !id.trim()) {
        throw new Error("معرف الطلب غير صالح");
      }

      const uploadedFileRecords: Array<{
        attachmentId: string;
        note: string | null;
      }> = [];

      if (pendingFiles.length > 0) {
        for (const f of pendingFiles) {
          // ⚡ Append text fields FIRST, then the file part
          const form = new FormData();
          form.append("entityType", "PATTERN");
          form.append("purpose", "pattern-file");
          // ⚡ Use the blob-based helper for .plt / .zip archives
          await appendPatternFileToFormData(form, f.uri, f.name, f.mimeType);

          const uploaded = await apiUpload<{ id?: unknown }>(
            "/attachments/upload",
            form,
          );
          if (typeof uploaded?.id === "string" && uploaded.id.trim()) {
            uploadedFileRecords.push({
              attachmentId: uploaded.id,
              note: f.note.trim() || null,
            });
          } else {
            throw new Error("تعذر الحصول على معرف الملف المرفوع");
          }
        }
      }

      const existingFileRecords = existingPatternFiles.map((file) => ({
        attachmentId: file.id,
        note: (existingFileNotes[file.id] ?? file.note ?? "").trim() || null,
      }));

      const mergedById = new Map<
        string,
        { attachmentId: string; note: string | null }
      >();
      for (const item of [...existingFileRecords, ...uploadedFileRecords]) {
        if (typeof item.attachmentId === "string" && item.attachmentId.trim()) {
          mergedById.set(item.attachmentId, {
            attachmentId: item.attachmentId,
            note: item.note,
          });
        }
      }

      const allFiles = [...mergedById.values()];

      if (length.trim() === "." || width.trim() === ".") {
        throw new Error("يرجى إدخال قيمة صحيحة للطول والعرض");
      }

      const body = {
        designerName: designerName.trim() || null,
        note: note.trim() || null,
        receivedAt: receivedAt.toISOString(),
        stepDate: stepDate.toISOString(),
        spreadingLocation: spreadingLocation.trim() || null,
        spreadingDate: spreadingDate ? spreadingDate.toISOString() : null,
        length: parseOptionalNumber(length),
        width: parseOptionalNumber(width),
        size: size.trim() || null,
        ...(editingId || allFiles.length > 0 ? { files: allFiles } : {}),
      };

      const saved = editingId
        ? await apiFetch<Pattern>(`/patterns/${editingId}`, {
            method: "PATCH",
            body,
          })
        : await apiFetch<Pattern>(`/orders/${id}/patterns`, {
            method: "POST",
            body,
          });

      if (pendingUris.length > 0) {
        await Promise.all(
          pendingUris.map(async (uri, idx) => {
            const name = uri.split("/").pop() || `photo-${idx + 1}.jpg`;
            // ⚡ Photos keep using the FSFile-based helper
            const form = new FormData();
            form.append("entityType", "PATTERN");
            form.append("entityId", saved.id);
            appendUriToFormData(form, "file", uri, name);

            return apiUpload("/attachments/upload", form);
          }),
        );
      }

      return saved;
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ["order", id] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      if (saved?.id) {
        qc.invalidateQueries({
          queryKey: ["attachments", "PATTERN", saved.id],
        });
      }
      router.back();
    },
    onError: (err) => {
      console.error("savePattern error:", err);
      Alert.alert(
        "خطأ",
        err instanceof Error && err.message ? err.message : "تعذر حفظ الباترون",
      );
    },
  });

  const title = editingId ? "تعديل الباترون" : "إضافة باترون جديد";

  if (isLoading || !order) {
    return (
      <View style={styles.container}>
        <ScreenHeader title={title} />
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      </View>
    );
  }

  if (editingId && !editing) {
    return (
      <View style={styles.container}>
        <ScreenHeader title={title} />
        <Text style={styles.notFound}>تعذر العثور على هذه النسخة</Text>
      </View>
    );
  }

  const latestVersion = Math.max(0, ...order.patterns.map((p) => p.versionNum));
  const versionLabel = editing ? editing.versionNum : latestVersion + 1;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScreenHeader title={title} />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Context banner */}
        <View style={styles.banner}>
          <Text style={styles.bannerOrder}>الطلب: {order.orderNumber}</Text>
          <View style={styles.bannerPill}>
            <Text style={styles.bannerPillText}>محاولة #{versionLabel}</Text>
          </View>
        </View>

        {/* Step Date */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <Ionicons
                name="calendar-outline"
                size={18}
                color={colors.primary}
              />
              <Text style={styles.cardTitle}>تاريخ المرحلة</Text>
            </View>
            <Pressable
              style={styles.nowBtn}
              onPress={() => setStepDate(new Date())}
            >
              <Ionicons name="refresh" size={14} color={colors.primary} />
              <Text style={styles.nowBtnText}>اليوم</Text>
            </Pressable>
          </View>

          <Pressable
            style={styles.pickerBtn}
            onPress={() => openPicker({ field: "stepDate", mode: "date" })}
          >
            <Ionicons
              name="calendar-outline"
              size={16}
              color={colors.primary}
            />
            <Text style={styles.pickerBtnText}>{formatDate(stepDate)}</Text>
          </Pressable>
        </View>

        {/* Spreading Location & Date (مكان مد الباترون + تاريخ مد الباترون) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>مكان مد الباترون وتاريخه</Text>

          <Text style={styles.subLabel}>مكان مد الباترون</Text>
          <View style={styles.softRow}>
            <Ionicons
              name="location-outline"
              size={18}
              color={colors.primary}
            />
            <TextInput
              style={styles.softInput}
              placeholder="مثال: طاولة المد رقم 1 / الصالة الرئيسية"
              placeholderTextColor={colors.textMuted}
              value={spreadingLocation}
              onChangeText={setSpreadingLocation}
              textAlign="right"
            />
          </View>

          <View style={styles.cardHeader}>
            <Text style={styles.subLabel}>تاريخ مد الباترون</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                style={styles.nowBtn}
                onPress={() => setSpreadingDate(new Date())}
              >
                <Ionicons name="refresh" size={14} color={colors.primary} />
                <Text style={styles.nowBtnText}>اليوم</Text>
              </Pressable>
              {spreadingDate ? (
                <Pressable
                  style={styles.nowBtn}
                  onPress={() => setSpreadingDate(null)}
                >
                  <Text style={[styles.nowBtnText, { color: colors.remove }]}>
                    مسح
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <Pressable
            style={styles.pickerBtn}
            onPress={() => openPicker({ field: "spreadingDate", mode: "date" })}
          >
            <Ionicons
              name="calendar-outline"
              size={16}
              color={colors.primary}
            />
            <Text style={styles.pickerBtnText}>
              {spreadingDate ? formatDate(spreadingDate) : "اختر تاريخ المد"}
            </Text>
          </Pressable>
        </View>

        {/* Pattern Dimensions (الطول / العرض / القياس) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>أبعاد الباترون والقياس</Text>

          <View style={styles.dateTimeGrid}>
            <View style={styles.dateTimeCol}>
              <Text style={styles.subLabel}>الطول</Text>
              <View style={styles.softRow}>
                <Ionicons
                  name="resize-outline"
                  size={16}
                  color={colors.primary}
                />
                <TextInput
                  style={styles.softInput}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  value={length}
                  onChangeText={(txt) => setLength(normalizeDecimalInput(txt))}
                  keyboardType="decimal-pad"
                  textAlign="right"
                />
              </View>
            </View>

            <View style={styles.dateTimeCol}>
              <Text style={styles.subLabel}>العرض</Text>
              <View style={styles.softRow}>
                <Ionicons
                  name="swap-horizontal-outline"
                  size={16}
                  color={colors.primary}
                />
                <TextInput
                  style={styles.softInput}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  value={width}
                  onChangeText={(txt) => setWidth(normalizeDecimalInput(txt))}
                  keyboardType="decimal-pad"
                  textAlign="right"
                />
              </View>
            </View>
          </View>

          <Text style={styles.subLabel}>القياس</Text>
          <View style={styles.softRow}>
            <Ionicons
              name="pricetag-outline"
              size={16}
              color={colors.primary}
            />
            <TextInput
              style={styles.softInput}
              placeholder="مثال: M أو S-XL أو 42"
              placeholderTextColor={colors.textMuted}
              value={size}
              onChangeText={setSize}
              textAlign="right"
            />
          </View>
        </View>

        {/* .plt & .zip Files + Per-File Note */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>ملفات الباترون (.plt / .zip)</Text>
            <Pressable style={styles.nowBtn} onPress={pickPatternFiles}>
              <Ionicons
                name="document-attach-outline"
                size={16}
                color={colors.primary}
              />
              <Text style={styles.nowBtnText}>إضافة ملف</Text>
            </Pressable>
          </View>

          {existingPatternFiles.map((file) => (
            <View key={file.id} style={styles.previewBox}>
              <View style={styles.cardHeader}>
                <Text style={styles.previewName} numberOfLines={1}>
                  {file.key.split("/").pop() || file.id}
                </Text>
                <Pressable
                  onPress={() =>
                    confirmDeleteAttachment(
                      file.id,
                      "file",
                      file.key.split("/").pop() || file.id,
                    )
                  }
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={colors.remove}
                  />
                </Pressable>
              </View>

              <TextInput
                style={styles.softInput}
                placeholder="ملاحظة خاصة بهذا الملف..."
                placeholderTextColor={colors.textMuted}
                value={existingFileNotes[file.id] ?? file.note ?? ""}
                onChangeText={(txt) =>
                  setExistingFileNotes((prev) => ({ ...prev, [file.id]: txt }))
                }
                textAlign="right"
              />
            </View>
          ))}

          {pendingFiles.map((file, idx) => (
            <View key={`${file.uri}-${idx}`} style={styles.previewBox}>
              <View style={styles.cardHeader}>
                <Text style={styles.previewName} numberOfLines={1}>
                  {file.name}
                </Text>
                <Pressable
                  onPress={() =>
                    setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Ionicons name="close" size={16} color={colors.remove} />
                </Pressable>
              </View>

              <TextInput
                style={styles.softInput}
                placeholder="ملاحظة خاصة بهذا الملف..."
                placeholderTextColor={colors.textMuted}
                value={file.note}
                onChangeText={(txt) =>
                  setPendingFiles((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, note: txt } : item,
                    ),
                  )
                }
                textAlign="right"
              />
            </View>
          ))}

          {existingPatternFiles.length === 0 && pendingFiles.length === 0 ? (
            <Text style={styles.subLabel}>
              لم يتم إرفاق ملفات .plt أو .zip بعد
            </Text>
          ) : null}
        </View>

        {/* 1. Photos grid */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            صور الباترون <Text style={styles.requiredStar}>*</Text>
          </Text>

          <View style={styles.photoGrid}>
            {existingPhotos.map((photo) => (
              <View key={photo.id} style={styles.photoTile}>
                <Image
                  source={{ uri: `${API_URL}${photo.url}` }}
                  style={styles.photoTileImg}
                />
                <Pressable
                  style={styles.photoRemoveBadge}
                  onPress={() =>
                    confirmDeleteAttachment(photo.id, "image")
                  }
                >
                  <Ionicons name="close" size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}

            {pendingUris.map((uri, idx) => (
              <View key={`${uri}-${idx}`} style={styles.photoTile}>
                <Image source={{ uri }} style={styles.photoTileImg} />
                <Pressable
                  style={styles.photoRemoveBadge}
                  onPress={() =>
                    setPendingUris((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Ionicons name="close" size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}

            <Pressable style={styles.addMoreTile} onPress={openPhotoSourceMenu}>
              <Ionicons
                name="add-circle-outline"
                size={24}
                color={colors.primary}
              />
              <Text style={styles.addMoreText}>إضافة المزيد</Text>
            </Pressable>
          </View>
        </View>

        {/* 2. Designer */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            اسم المصمم <Text style={styles.requiredStar}>*</Text>
          </Text>
          <View style={styles.softRow}>
            <Ionicons name="person-outline" size={18} color={colors.primary} />
            <TextInput
              style={styles.softInput}
              placeholder="م. يوسف الخالدي"
              placeholderTextColor={colors.textMuted}
              value={designerName}
              onChangeText={setDesignerName}
              textAlign="right"
            />
          </View>
        </View>

        {/* 3. Received date & time */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="time-outline" size={18} color={colors.primary} />
              <Text style={styles.cardTitle}>تاريخ ووقت استلام الباترون</Text>
            </View>
            <Pressable
              style={styles.nowBtn}
              onPress={() => setReceivedAt(new Date())}
            >
              <Ionicons name="refresh" size={14} color={colors.primary} />
              <Text style={styles.nowBtnText}>الآن</Text>
            </Pressable>
          </View>

          <View style={styles.dateTimeGrid}>
            <View style={styles.dateTimeCol}>
              <Text style={styles.subLabel} numberOfLines={1}>
                تاريخ الاستلام
              </Text>
              <Pressable
                style={styles.pickerBtn}
                onPress={() =>
                  openPicker({ field: "receivedAt", mode: "date" })
                }
              >
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={colors.primary}
                />
                <Text style={styles.pickerBtnText} numberOfLines={1}>
                  {formatDate(receivedAt)}
                </Text>
              </Pressable>
            </View>

            <View style={styles.dateTimeCol}>
              <Text style={styles.subLabel} numberOfLines={1}>
                وقت الاستلام (24 س)
              </Text>
              <Pressable
                style={styles.pickerBtn}
                onPress={() =>
                  openPicker({ field: "receivedAt", mode: "time" })
                }
              >
                <Ionicons
                  name="time-outline"
                  size={16}
                  color={colors.primary}
                />
                <Text style={styles.pickerBtnText} numberOfLines={1}>
                  {formatTime(receivedAt)}
                </Text>
              </Pressable>
            </View>
          </View>

          {Platform.OS === "ios" && pickerTarget ? (
            <DateTimePicker
              value={getFieldDate(pickerTarget.field)}
              mode={pickerTarget.mode}
              is24Hour
              display="spinner"
              onChange={onIosPickerChange}
            />
          ) : null}
        </View>

        {/* 4. Notes */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>ملاحظات (اختياري)</Text>
            <Text style={styles.charCounter}>
              {note.length} / {MAX_NOTE_LENGTH}
            </Text>
          </View>

          <TextInput
            style={styles.softTextarea}
            placeholder="أضف أي تفاصيل أو ملاحظات حول الباترون، تعديلات القياسات، أو تعليمات القص..."
            placeholderTextColor={colors.textMuted}
            value={note}
            onChangeText={(t) => setNote(t.slice(0, MAX_NOTE_LENGTH))}
            multiline
            maxLength={MAX_NOTE_LENGTH}
            textAlign="right"
          />

          <View style={styles.quickNotesWrap}>
            <Text style={styles.quickNotesLabel}>إضافة سريعة:</Text>
            {SUGGESTED_NOTES.map((item) => (
              <Pressable
                key={item}
                style={styles.quickNoteChip}
                onPress={() => appendSuggestedNote(item)}
              >
                <Text style={styles.quickNoteText}>+ {item}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Bottom action bar */}
      {!keyboardVisible ? (
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          <Pressable
            style={[
              styles.saveBtn,
              savePattern.isPending && styles.saveBtnDisabled,
            ]}
            disabled={savePattern.isPending}
            onPress={() => savePattern.mutate()}
          >
            <Text style={styles.saveBtnText}>
              {savePattern.isPending
                ? "جاري الحفظ..."
                : editingId
                  ? "حفظ التعديلات"
                  : "حفظ المحاولة"}
            </Text>
          </Pressable>

          <Pressable
            style={styles.closeBtn}
            disabled={savePattern.isPending}
            onPress={() => router.back()}
          >
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </Pressable>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
