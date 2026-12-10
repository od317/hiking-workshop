import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ScreenHeader";
import { Attachment, Material } from "@/lib/api";
import { ApiError, apiFetch, apiUpload } from "@/lib/api-client";
import { styles } from "@/styles/material-form.styles";
import { colors, spacing } from "@/styles/theme";

type PrepStatus = "NOT_SENT" | "SENT" | "COMPLETED";

const PREP_STATUSES: Array<{
  value: PrepStatus;
  label: string;
  hint?: string;
}> = [
  { value: "NOT_SENT", label: "لم يُرسل" },
  { value: "SENT", label: "مُرسل للتجهيز" },
  { value: "COMPLETED", label: "مكتمل (للمستودع)" },
];

const QUICK_UNITS = ["حبة", "قطعة", "متر", "طقم", "علبة"];

interface PrepVariantRow {
  key: string;
  color: string;
  quantity: string;
  unitCost: string;
  status: PrepStatus;
  attachmentId: string | null;
  imageUri: string | null;
}

function sanitizeDecimal(v: string) {
  let out = "";
  let dot = false;
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if (ch === "." && !dot) {
      out += ch;
      dot = true;
    }
  }
  return out;
}

async function uploadPrepPhoto(uri: string): Promise<string> {
  const rawName = uri.split("/").pop() || `prep-${Date.now()}.jpg`;
  const hasExt = /\.[a-zA-Z0-9]+$/.test(rawName);
  const fileName = hasExt ? rawName : `${rawName}.jpg`;
  const ext = fileName.split(".").pop()?.toLowerCase();
  const mimeType =
    ext === "png"
      ? "image/png"
      : ext === "webp"
        ? "image/webp"
        : ext === "heic"
          ? "image/heic"
          : "image/jpeg";

  const form = new FormData();
  form.append("entityType", "MATERIAL");
  form.append("fileName", fileName);
  form.append("file", {
    uri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);

  const uploaded = await apiUpload<Attachment>("/attachments/upload", form);
  return uploaded.id;
}

function createEmptyRow(key: string): PrepVariantRow {
  return {
    key,
    color: "",
    quantity: "",
    unitCost: "",
    status: "NOT_SENT",
    attachmentId: null,
    imageUri: null,
  };
}

export default function AccessoryPrepFormScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [name, setName] = useState("");
  const [processName, setProcessName] = useState("");
  const [unit, setUnit] = useState("حبة");
  const [supplier, setSupplier] = useState("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<PrepVariantRow[]>([createEmptyRow("p-0")]);

  useEffect(() => {
    const show = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hide = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(show, () => setKeyboardOpen(true));
    const s2 = Keyboard.addListener(hide, () => setKeyboardOpen(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  const pickImage = async (idx: number, fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert("صلاحية مطلوبة", "يرجى السماح بالوصول للكاميرا أو المعرض");
      return;
    }

    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.7,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.7,
        });

    if (!res.canceled && res.assets[0]?.uri) {
      const uri = res.assets[0].uri;
      setRows((prev) =>
        prev.map((r, i) =>
          i === idx ? { ...r, imageUri: uri, attachmentId: null } : r,
        ),
      );
    }
  };

  const openPhotoMenu = (idx: number) => {
    Keyboard.dismiss();
    Alert.alert("صورة اللون", "اختر المصدر", [
      { text: "اختيار من المعرض", onPress: () => pickImage(idx, false) },
      { text: "التقاط بالكاميرا", onPress: () => pickImage(idx, true) },
      { text: "إلغاء", style: "cancel" },
    ]);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleanName = name.trim();
      const cleanUnit = unit.trim();
      if (!cleanName) throw new Error("يرجى إدخال اسم الإكسسوار");
      if (!cleanUnit) throw new Error("يرجى إدخال الوحدة");

      const preparedVariants: Array<{
        color: string;
        quantity: number;
        unitCostMinor?: number | null;
        attachmentId?: string | null;
        status: PrepStatus;
      }> = [];

      for (const r of rows) {
        const cleanColor = r.color.trim();
        const qty = Number(r.quantity);
        if (!cleanColor) throw new Error("يرجى إدخال اسم لكل لون");
        if (!qty || qty <= 0) {
          throw new Error(`يرجى إدخال كمية صحيحة للون "${cleanColor}"`);
        }

        let attachmentId = r.attachmentId;
        if (r.imageUri && !r.imageUri.startsWith("http") && !attachmentId) {
          attachmentId = await uploadPrepPhoto(r.imageUri);
        }

        preparedVariants.push({
          color: cleanColor,
          quantity: qty,
          unitCostMinor: r.unitCost.trim()
            ? Math.round(Number(r.unitCost))
            : null,
          attachmentId,
          status: r.status,
        });
      }

      return apiFetch<{ material: Material; movedToWarehouseCount: number }>(
        "/materials/accessory-prep",
        {
          method: "POST",
          body: {
            name: cleanName,
            unit: cleanUnit,
            processName: processName.trim() || null,
            supplier: supplier.trim() || null,
            note: note.trim() || null,
            variants: preparedVariants,
          },
        },
      );
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["materials"] });
      qc.invalidateQueries({ queryKey: ["material-activity"] });
      if (res.movedToWarehouseCount > 0) {
        Alert.alert(
          "تم التجهيز والنقل للمستودع",
          `تم نقل ${res.movedToWarehouseCount} من الألوان المكتملة إلى المستودع تلقائياً`,
          [{ text: "حسناً", onPress: () => router.back() }],
        );
      } else {
        router.back();
      }
    },
    onError: (err) => {
      Alert.alert(
        "خطأ",
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "تعذر حفظ تجهيز الإكسسوار",
      );
    },
  });

  return (
    <View style={styles.container}>
      <ScreenHeader title="تجهيز الاكسسوار" />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          keyboardOpen && { paddingBottom: spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <View style={styles.sectionAccentBar} />
              <Text style={styles.sectionTitle}>بيانات الإكسسوار والعملية</Text>
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>اسم الإكسسوار</Text>
            <TextInput
              style={styles.input}
              placeholder="مثال: أزرار معدنية، سحاب"
              placeholderTextColor={colors.placeholder}
              value={name}
              onChangeText={setName}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>اسم عملية التجهيز</Text>
            <TextInput
              style={styles.input}
              placeholder="مثال: طلاء، تجميع، تغليف..."
              placeholderTextColor={colors.placeholder}
              value={processName}
              onChangeText={setProcessName}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>الوحدة</Text>
            <TextInput
              style={styles.compactInput}
              placeholder="حبة"
              placeholderTextColor={colors.placeholder}
              value={unit}
              onChangeText={setUnit}
            />
            <View style={styles.twoColRow}>
              {QUICK_UNITS.map((u) => {
                const active = unit.trim() === u;
                return (
                  <Pressable
                    key={u}
                    style={[
                      styles.cancelBtn,
                      {
                        minWidth: 0,
                        flex: 1,
                        paddingHorizontal: 6,
                        backgroundColor: active
                          ? colors.primary
                          : colors.surface,
                      },
                    ]}
                    onPress={() => setUnit(u)}
                  >
                    <Text
                      style={[
                        styles.cancelBtnText,
                        active && { color: colors.onPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {u}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionAccentBar} />
            <Text style={styles.sectionTitle}>
              ألوان الإكسسوار وحالة التجهيز
            </Text>
          </View>
        </View>

        {rows.map((r, idx) => (
          <View key={r.key} style={styles.card}>
            <View style={styles.colorCardHeader}>
              <Text style={styles.colorCardTitle}>لون #{idx + 1}</Text>
              {rows.length > 1 ? (
                <Pressable
                  style={styles.trashBtn}
                  onPress={() =>
                    setRows((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Ionicons name="trash-outline" size={16} color="#A90A0A" />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>اللون</Text>
              <TextInput
                style={styles.compactInput}
                placeholder="مثال: ذهبي، فضي، أسود"
                placeholderTextColor={colors.placeholder}
                value={r.color}
                onChangeText={(txt) =>
                  setRows((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, color: txt } : item,
                    ),
                  )
                }
              />
            </View>

            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>صورة اللون (اختياري)</Text>
              <View style={styles.photoBox}>
                <View style={styles.photoThumb}>
                  {r.imageUri ? (
                    <Image
                      source={{ uri: r.imageUri }}
                      style={styles.photoThumbImg}
                    />
                  ) : (
                    <Ionicons
                      name="image-outline"
                      size={22}
                      color={colors.placeholder}
                    />
                  )}
                </View>

                <View style={styles.photoMetaCol}>
                  <Text style={styles.photoTitle} numberOfLines={1}>
                    {r.imageUri ? "تم اختيار صورة اللون" : "أضف صورة للون"}
                  </Text>
                </View>

                <Pressable
                  style={styles.photoActionBtn}
                  onPress={() => openPhotoMenu(idx)}
                >
                  <Ionicons
                    name="camera-outline"
                    size={16}
                    color={colors.textPrimary}
                  />
                  <Text style={styles.photoActionText}>
                    {r.imageUri ? "تغيير" : "اختيار"}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.twoColRow}>
              <View style={styles.col}>
                <Text style={styles.fieldLabel}>الكمية ({unit})</Text>
                <TextInput
                  style={styles.compactInput}
                  placeholder="0"
                  placeholderTextColor={colors.placeholder}
                  value={r.quantity}
                  onChangeText={(txt) =>
                    setRows((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, quantity: sanitizeDecimal(txt) }
                          : item,
                      ),
                    )
                  }
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.col}>
                <Text style={styles.fieldLabel}>السعر (لكل {unit})</Text>
                <TextInput
                  style={styles.compactInput}
                  placeholder="0"
                  placeholderTextColor={colors.placeholder}
                  value={r.unitCost}
                  onChangeText={(txt) =>
                    setRows((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, unitCost: sanitizeDecimal(txt) }
                          : item,
                      ),
                    )
                  }
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>حالة التجهيز</Text>
              <View style={styles.twoColRow}>
                {PREP_STATUSES.map((st) => {
                  const active = r.status === st.value;
                  return (
                    <Pressable
                      key={st.value}
                      style={[
                        styles.cancelBtn,
                        {
                          minWidth: 0,
                          flex: 1,
                          paddingHorizontal: 6,
                          backgroundColor: active
                            ? colors.primary
                            : colors.surface,
                        },
                      ]}
                      onPress={() =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, status: st.value } : item,
                          ),
                        )
                      }
                    >
                      <Text
                        style={[
                          styles.cancelBtnText,
                          active && { color: colors.onPrimary },
                        ]}
                        numberOfLines={1}
                      >
                        {st.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        ))}

        <Pressable
          style={styles.addColorBtn}
          onPress={() =>
            setRows((prev) => [...prev, createEmptyRow(`p-${Date.now()}`)])
          }
        >
          <Ionicons name="add" size={20} color={colors.primary} />
          <Text style={styles.addColorBtnText}>إضافة لون آخر</Text>
        </Pressable>

        <View style={styles.card}>
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>المورد / المصنع (اختياري)</Text>
            <TextInput
              style={styles.input}
              placeholder="مثال: ورشة التجهيز"
              placeholderTextColor={colors.placeholder}
              value={supplier}
              onChangeText={setSupplier}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>ملاحظات</Text>
            <TextInput
              style={styles.textarea}
              placeholder="أضف أي ملاحظات حول التجهيز..."
              placeholderTextColor={colors.placeholder}
              value={note}
              onChangeText={setNote}
              multiline
            />
          </View>
        </View>
      </ScrollView>

      {!keyboardOpen ? (
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          <Pressable
            style={[styles.saveBtn, saveMutation.isPending && { opacity: 0.6 }]}
            disabled={saveMutation.isPending}
            onPress={() => saveMutation.mutate()}
          >
            <Text style={styles.saveBtnText}>
              {saveMutation.isPending ? "جاري الحفظ..." : "حفظ"}
            </Text>
          </Pressable>

          <Pressable
            style={styles.cancelBtn}
            disabled={saveMutation.isPending}
            onPress={() => router.back()}
          >
            <Text style={styles.cancelBtnText}>إلغاء</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
