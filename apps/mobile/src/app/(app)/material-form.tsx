import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ScreenHeader";
import { Attachment, Material, MaterialKind } from "@/lib/api";
import { API_URL, ApiError, apiFetch, apiUpload } from "@/lib/api-client";
import { styles } from "@/styles/material-form.styles";
import { colors, spacing } from "@/styles/theme";

const KIND_OPTIONS: Array<{ value: MaterialKind; label: string }> = [
  { value: "FABRIC", label: "قماش" },
  { value: "ACCESSORY", label: "إكسسوار" },
];

const UNIT_OPTIONS: Record<MaterialKind, string[]> = {
  FABRIC: ["متر", "كغ", "ثوب", "لفة"],
  ACCESSORY: ["حبة", "قطعة", "متر", "طقم", "علبة"],
};

interface VariantDraft {
  key: string;
  id?: string;
  color: string;
  quantity: string;
  unitCost: string;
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

function resolveAttachmentUrl(
  att?: { id: string; url?: string; key?: string } | null,
) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  if (att.key) {
    return `${API_URL}/uploads/${att.key}`;
  }
  return `${API_URL}/attachments/${att.id}/file`;
}

async function uploadMaterialPhoto(uri: string): Promise<string> {
  const name = uri.split("/").pop() || `material-${Date.now()}.jpg`;
  const response = await fetch(uri);
  const blob = await response.blob();
  const typedBlob =
    blob.type && blob.type !== "application/octet-stream"
      ? blob
      : new Blob([blob], { type: "image/jpeg" });

  const form = new FormData();
  form.append("entityType", "MATERIAL");
  form.append("fileName", name);
  form.append("file", typedBlob, name);

  const uploaded = await apiUpload<Attachment>("/attachments/upload", form);
  return uploaded.id;
}

function createEmptyVariant(key: string): VariantDraft {
  return {
    key,
    color: "",
    quantity: "",
    unitCost: "",
    attachmentId: null,
    imageUri: null,
  };
}

export default function MaterialFormScreen() {
  const { materialId, initialKind } = useLocalSearchParams<{
    materialId?: string;
    initialKind?: MaterialKind;
  }>();

  const isEdit = Boolean(materialId);
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [name, setName] = useState("");
  const [kind, setKind] = useState<MaterialKind>(initialKind || "FABRIC");
  const [unit, setUnit] = useState(initialKind === "ACCESSORY" ? "حبة" : "متر");
  const [supplier, setSupplier] = useState("");
  const [note, setNote] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([
    createEmptyVariant("v-0"),
  ]);

  const [pickerModal, setPickerModal] = useState<"kind" | "unit" | null>(null);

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

  const { data: existing, isLoading } = useQuery({
    queryKey: ["material", materialId],
    queryFn: () => apiFetch<Material>(`/materials/${materialId}`),
    enabled: isEdit,
  });

  useEffect(() => {
    if (!isEdit || !existing || hydrated) return;
    setName(existing.name);
    setKind(existing.kind);
    setUnit(existing.unit);
    setSupplier(existing.supplier ?? "");
    setNote(existing.note ?? "");

    if (existing.variants?.length) {
      setVariants(
        existing.variants.map((v, idx) => ({
          key: v.id || `v-${idx}`,
          id: v.id,
          color: v.color,
          quantity: String(v.currentStock ?? 0),
          unitCost: v.unitCostMinor != null ? String(v.unitCostMinor) : "",
          attachmentId: v.attachmentId ?? null,
          imageUri: resolveAttachmentUrl(v.attachment),
        })),
      );
    } else {
      setVariants([
        {
          key: "v-legacy",
          color: existing.color ?? "",
          quantity: String(existing.currentStock ?? 0),
          unitCost:
            existing.unitCostMinor != null
              ? String(existing.unitCostMinor)
              : "",
          attachmentId: existing.attachmentId ?? null,
          imageUri: resolveAttachmentUrl(existing.attachment),
        },
      ]);
    }
    setHydrated(true);
  }, [isEdit, existing, hydrated]);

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
      setVariants((prev) =>
        prev.map((v, i) =>
          i === idx ? { ...v, imageUri: uri, attachmentId: null } : v,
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

  const handleAddVariant = () => {
    setVariants((prev) => [...prev, createEmptyVariant(`v-${Date.now()}`)]);
  };

  const handleRemoveVariant = (idx: number) => {
    if (variants.length <= 1) {
      Alert.alert("تنبيه", "يجب وجود لون واحد على الأقل");
      return;
    }
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleanName = name.trim();
      const cleanUnit = unit.trim();
      if (!cleanName) throw new Error("يرجى إدخال اسم المادة");
      if (!cleanUnit) throw new Error("يرجى اختيار وحدة القياس");

      const seen = new Set<string>();
      const preparedVariants: Array<{
        id?: string;
        color: string;
        initialQty: number;
        unitCostMinor?: number;
        attachmentId: string | null;
      }> = [];

      for (const v of variants) {
        const cleanColor = v.color.trim();
        if (!cleanColor) throw new Error("يرجى إدخال اسم لكل لون مضاف");
        const lower = cleanColor.toLowerCase();
        if (seen.has(lower)) {
          throw new Error(`اللون "${cleanColor}" مكرر`);
        }
        seen.add(lower);

        let finalAttachmentId = v.attachmentId;
        if (
          v.imageUri &&
          !v.imageUri.startsWith("http") &&
          !finalAttachmentId
        ) {
          finalAttachmentId = await uploadMaterialPhoto(v.imageUri);
        }

        preparedVariants.push({
          ...(v.id ? { id: v.id } : {}),
          color: cleanColor,
          initialQty: Number(v.quantity) || 0,
          ...(v.unitCost.trim()
            ? { unitCostMinor: Math.round(Number(v.unitCost)) }
            : {}),
          attachmentId: finalAttachmentId,
        });
      }

      if (isEdit && materialId) {
        return apiFetch<Material>(`/materials/${materialId}`, {
          method: "PATCH",
          body: {
            kind,
            name: cleanName,
            unit: cleanUnit,
            supplier: supplier.trim() || null,
            note: note.trim() || null,
            variants: preparedVariants,
          },
        });
      }

      return apiFetch<Material>("/materials", {
        method: "POST",
        body: {
          kind,
          name: cleanName,
          unit: cleanUnit,
          supplier: supplier.trim() || undefined,
          note: note.trim() || undefined,
          variants: preparedVariants,
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["materials"] });
      if (materialId) {
        qc.invalidateQueries({ queryKey: ["material", materialId] });
      }
      router.back();
    },
    onError: (err) => {
      Alert.alert(
        "خطأ",
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "تعذر حفظ المادة",
      );
    },
  });

  const screenTitle = isEdit
    ? kind === "FABRIC"
      ? "تعديل قماش"
      : "تعديل مادة"
    : kind === "FABRIC"
      ? "إضافة قماش جديد"
      : "إضافة مادة جديدة";

  if (isEdit && isLoading) {
    return (
      <View style={styles.container}>
        <ScreenHeader title={screenTitle} />
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title={screenTitle} />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          keyboardOpen && { paddingBottom: spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {/* Card 1: Basic Information */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <View style={styles.sectionAccentBar} />
              <Text style={styles.sectionTitle}>المعلومات الأساسية</Text>
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>
              {kind === "FABRIC" ? "اسم القماش" : "اسم المادة"}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="مثال: كتان صيفي تركي"
              placeholderTextColor={colors.placeholder}
              value={name}
              onChangeText={setName}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>النوع</Text>
            <Pressable
              style={styles.selectBtn}
              onPress={() => {
                Keyboard.dismiss();
                setPickerModal("kind");
              }}
            >
              <Text style={styles.selectText}>
                {KIND_OPTIONS.find((k) => k.value === kind)?.label ?? "قماش"}
              </Text>
              <Ionicons
                name="chevron-down"
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>وحدة القياس</Text>
            <Pressable
              style={styles.selectBtn}
              onPress={() => {
                Keyboard.dismiss();
                setPickerModal("unit");
              }}
            >
              <Text style={styles.selectText}>{unit}</Text>
              <Ionicons
                name="chevron-down"
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>
        </View>

        {/* Section 2 Header: Colors & Quantities */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionAccentBar} />
            <Text style={styles.sectionTitle}>الألوان والكميات</Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>
              {variants.length === 1
                ? "لون واحد"
                : variants.length === 2
                  ? "لونين"
                  : `${variants.length} ألوان`}
            </Text>
          </View>
        </View>

        {/* Color Cards */}
        {variants.map((v, idx) => (
          <View key={v.key} style={styles.card}>
            <View style={styles.colorCardHeader}>
              <Text style={styles.colorCardTitle}>اللون {idx + 1}</Text>
              <Pressable
                style={styles.trashBtn}
                onPress={() => handleRemoveVariant(idx)}
              >
                <Ionicons name="trash-outline" size={16} color="#A90A0A" />
              </Pressable>
            </View>

            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>اسم اللون</Text>
              <TextInput
                style={styles.compactInput}
                placeholder="مثال: أزرق سماوي"
                placeholderTextColor={colors.placeholder}
                value={v.color}
                onChangeText={(txt) =>
                  setVariants((prev) =>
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
                  {v.imageUri ? (
                    <Image
                      source={{ uri: v.imageUri }}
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
                    {v.imageUri ? "تم اختيار صورة اللون" : "أضف صورة للون"}
                  </Text>
                  <Text style={styles.photoSub} numberOfLines={1}>
                    تظهر عند اختيار القماش في الطلب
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
                    {v.imageUri ? "تغيير" : "اختيار"}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.twoColRow}>
              <View style={styles.col}>
                <Text style={styles.fieldLabel}>الكمية المتوفرة ({unit})</Text>
                <TextInput
                  style={styles.compactInput}
                  placeholder="40"
                  placeholderTextColor={colors.placeholder}
                  value={v.quantity}
                  onChangeText={(txt) =>
                    setVariants((prev) =>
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
                  value={v.unitCost}
                  onChangeText={(txt) =>
                    setVariants((prev) =>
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
          </View>
        ))}

        {/* Add Another Color Button */}
        <Pressable style={styles.addColorBtn} onPress={handleAddVariant}>
          <Ionicons name="add" size={20} color={colors.primary} />
          <Text style={styles.addColorBtnText}>إضافة لون آخر</Text>
        </Pressable>

        {/* Card 3: Additional Information */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <View style={styles.sectionAccentBar} />
              <Text style={styles.sectionTitle}>بيانات إضافية</Text>
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>المورد / المصنع</Text>
            <TextInput
              style={styles.input}
              placeholder="مثال: شركة النسيج الحديثة"
              placeholderTextColor={colors.placeholder}
              value={supplier}
              onChangeText={setSupplier}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>ملاحظات</Text>
            <TextInput
              style={styles.textarea}
              placeholder="أضف أي ملاحظات إضافية عن القماش أو جودة الخامة (اختياري)"
              placeholderTextColor={colors.placeholder}
              value={note}
              onChangeText={setNote}
              multiline
            />
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Bar */}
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

      {/* Kind / Unit Selector Modal */}
      <Modal
        visible={pickerModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerModal(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPickerModal(null)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {pickerModal === "kind" ? "اختر نوع المادة" : "اختر وحدة القياس"}
            </Text>

            {pickerModal === "kind"
              ? KIND_OPTIONS.map((opt) => {
                  const active = kind === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      style={[
                        styles.modalOption,
                        active && styles.modalOptionActive,
                      ]}
                      onPress={() => {
                        setKind(opt.value);
                        setUnit(UNIT_OPTIONS[opt.value][0]);
                        setPickerModal(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalOptionText,
                          active && styles.modalOptionTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {active ? (
                        <Ionicons
                          name="checkmark"
                          size={18}
                          color={colors.primary}
                        />
                      ) : null}
                    </Pressable>
                  );
                })
              : UNIT_OPTIONS[kind].map((u) => {
                  const active = unit === u;
                  return (
                    <Pressable
                      key={u}
                      style={[
                        styles.modalOption,
                        active && styles.modalOptionActive,
                      ]}
                      onPress={() => {
                        setUnit(u);
                        setPickerModal(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalOptionText,
                          active && styles.modalOptionTextActive,
                        ]}
                      >
                        {u}
                      </Text>
                      {active ? (
                        <Ionicons
                          name="checkmark"
                          size={18}
                          color={colors.primary}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
