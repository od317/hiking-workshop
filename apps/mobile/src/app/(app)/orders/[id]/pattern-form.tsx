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
import { File } from "expo-file-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ScreenHeader";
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

const pad = (n: number) => String(n).padStart(2, "0");

function formatDate(d: Date) {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatTime(d: Date) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
    () => order?.patterns.find((p) => p.id === editingId) ?? null,
    [order, editingId],
  );

  const [hydrated, setHydrated] = useState(false);
  const [designerName, setDesignerName] = useState("");
  const [note, setNote] = useState("");
  const [receivedAt, setReceivedAt] = useState<Date>(new Date());
  const [pickerMode, setPickerMode] = useState<"date" | "time" | null>(null);
  const [pendingUris, setPendingUris] = useState<string[]>([]);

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
      setHydrated(true);
    }
  }, [editing, hydrated]);

  const applyPickedValue = (mode: "date" | "time", selected: Date) => {
    const next = new Date(receivedAt);
    if (mode === "date") {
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

  const openPicker = (mode: "date" | "time") => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: receivedAt,
        mode,
        is24Hour: true,
        onChange: (event, selected) => {
          if (event.type === "set" && selected) {
            applyPickedValue(mode, selected);
          }
        },
      });
      return;
    }
    setPickerMode(mode);
  };

  const onIosPickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === "dismissed" || !selected || !pickerMode) {
      setPickerMode(null);
      return;
    }
    applyPickedValue(pickerMode, selected);
    setPickerMode(null);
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

  const deleteExistingPhoto = useMutation({
    mutationFn: (attachmentId: string) =>
      apiFetch(`/attachments/${attachmentId}`, { method: "DELETE" }),
    onSuccess: () =>
      qc.invalidateQueries({
        queryKey: ["attachments", "PATTERN", editingId],
      }),
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حذف الصورة",
      ),
  });

  const savePattern = useMutation({
    mutationFn: async () => {
      const body = {
        designerName: designerName.trim() || null,
        note: note.trim() || null,
        receivedAt: receivedAt.toISOString(),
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
          pendingUris.map((uri) => {
            const form = new FormData();
            form.append("file", new File(uri));
            form.append("entityType", "PATTERN");
            form.append("entityId", saved.id);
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
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حفظ الباترون",
      ),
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
                  onPress={() => deleteExistingPhoto.mutate(photo.id)}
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
                onPress={() => openPicker("date")}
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
                onPress={() => openPicker("time")}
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

          {Platform.OS === "ios" && pickerMode ? (
            <DateTimePicker
              value={receivedAt}
              mode={pickerMode}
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
