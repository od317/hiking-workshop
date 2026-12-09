import { useEffect, useMemo, useState } from "react";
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
  FABRIC: ["كغ", "متر", "رول", "لفة"],
  ACCESSORY: ["حبة", "قطعة", "متر", "طقم", "علبة"],
};

interface VariantDraft {
  key: string;
  id?: string;
  color: string;
  width: string;
  height: string;
  edgeSpace: string;
  pieceCount: string;
  rolls: string[];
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

const round3 = (n: number) => Math.round(n * 1000) / 1000;

function sumRollStrings(rolls: string[]): number {
  return round3(rolls.reduce((acc, r) => acc + (Number(r.trim()) || 0), 0));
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

function createEmptyVariant(
  key: string,
  prefill?: Partial<VariantDraft>,
): VariantDraft {
  return {
    key,
    color: prefill?.color ?? "",
    width: prefill?.width ?? "",
    height: prefill?.height ?? "",
    edgeSpace: prefill?.edgeSpace ?? "",
    pieceCount: prefill?.pieceCount ?? "",
    rolls: prefill?.rolls ?? [""],
    quantity: prefill?.quantity ?? "",
    unitCost: prefill?.unitCost ?? "",
    attachmentId: prefill?.attachmentId ?? null,
    imageUri: prefill?.imageUri ?? null,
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
  const [unit, setUnit] = useState(initialKind === "ACCESSORY" ? "حبة" : "كغ");
  const [shrinkageWidthPct, setShrinkageWidthPct] = useState("0");
  const [shrinkageLengthPct, setShrinkageLengthPct] = useState("0");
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
    setShrinkageWidthPct(
      existing.shrinkageWidthPct != null
        ? String(existing.shrinkageWidthPct)
        : "0",
    );
    setShrinkageLengthPct(
      existing.shrinkageLengthPct != null
        ? String(existing.shrinkageLengthPct)
        : "0",
    );
    setSupplier(existing.supplier ?? "");
    setNote(existing.note ?? "");

    if (existing.variants?.length) {
      setVariants(
        existing.variants.map((v, idx) => {
          const vRolls =
            Array.isArray(v.rolls) && v.rolls.length > 0
              ? v.rolls.map((r) => String(r))
              : v.currentStock > 0
                ? [String(v.currentStock)]
                : [""];
          return {
            key: v.id || `v-${idx}`,
            id: v.id,
            color: v.color,
            width: v.width != null ? String(v.width) : "",
            height: v.height != null ? String(v.height) : "",
            edgeSpace: v.edgeSpace != null ? String(v.edgeSpace) : "",
            pieceCount: v.pieceCount != null ? String(v.pieceCount) : "",
            rolls: vRolls,
            quantity: String(v.currentStock ?? 0),
            unitCost: v.unitCostMinor != null ? String(v.unitCostMinor) : "",
            attachmentId: v.attachmentId ?? null,
            imageUri: resolveAttachmentUrl(v.attachment),
          };
        }),
      );
    } else {
      const legacyRolls =
        Array.isArray(existing.rolls) && existing.rolls.length > 0
          ? existing.rolls.map((r) => String(r))
          : existing.currentStock > 0
            ? [String(existing.currentStock)]
            : [""];
      setVariants([
        {
          key: "v-legacy",
          color: existing.color ?? "",
          width: "",
          height: "",
          edgeSpace: "",
          pieceCount: "",
          rolls: legacyRolls,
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

  // Total fabric weight & rolls calculated automatically from all color rolls
  const fabricRollSummary = useMemo(() => {
    const allRolls: number[] = [];
    for (const v of variants) {
      for (const r of v.rolls) {
        const val = Number(r.trim());
        if (!Number.isNaN(val) && val > 0) {
          allRolls.push(round3(val));
        }
      }
    }
    const totalWeight = round3(allRolls.reduce((sum, r) => sum + r, 0));
    return {
      rolls: allRolls,
      rollCount: allRolls.length,
      totalWeight,
    };
  }, [variants]);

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

  const handleAddDimensionForSameColor = (idx: number) => {
    const source = variants[idx];
    if (!source) return;
    if (!source.color.trim()) {
      Alert.alert("أدخل اللون", "يرجى إدخال اسم اللون أولاً");
      return;
    }
    const next = createEmptyVariant(`v-${Date.now()}`, {
      color: source.color,
      edgeSpace: source.edgeSpace,
      unitCost: source.unitCost,
      attachmentId: source.attachmentId,
      imageUri: source.imageUri,
      rolls: [""],
    });
    setVariants((prev) => [
      ...prev.slice(0, idx + 1),
      next,
      ...prev.slice(idx + 1),
    ]);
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
        width?: number | null;
        height?: number | null;
        edgeSpace?: number | null;
        pieceCount?: number | null;
        rolls?: number[] | null;
        initialQty: number;
        unitCostMinor?: number;
        attachmentId: string | null;
      }> = [];

      for (const v of variants) {
        const cleanColor = v.color.trim();
        if (!cleanColor) throw new Error("يرجى إدخال اسم لكل لون مضاف");

        const widthNum = v.width.trim() ? Number(v.width) : null;
        const heightNum = v.height.trim() ? Number(v.height) : null;
        const edgeSpaceNum = v.edgeSpace.trim() ? Number(v.edgeSpace) : null;
        const pieceCountNum = v.pieceCount.trim()
          ? Math.round(Number(v.pieceCount))
          : null;

        const cleanedRolls = v.rolls
          .map((r) => Math.round((Number(r.trim()) || 0) * 1000) / 1000)
          .filter((r) => r > 0);
        const colorTotalFromRolls = sumRollStrings(v.rolls);

        const key = `${cleanColor.toLowerCase()}|${widthNum ?? ""}|${heightNum ?? ""}`;
        if (seen.has(key)) {
          const dimLabel =
            widthNum || heightNum
              ? ` (${heightNum ?? "-"} × ${widthNum ?? "-"})`
              : "";
          throw new Error(`اللون "${cleanColor}"${dimLabel} مكرر بنفس الأبعاد`);
        }
        seen.add(key);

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
          width: widthNum && widthNum > 0 ? widthNum : null,
          height: heightNum && heightNum > 0 ? heightNum : null,
          edgeSpace:
            edgeSpaceNum != null && edgeSpaceNum >= 0 ? edgeSpaceNum : null,
          pieceCount:
            pieceCountNum != null && pieceCountNum >= 0 ? pieceCountNum : null,
          ...(kind === "FABRIC"
            ? { rolls: cleanedRolls.length > 0 ? cleanedRolls : [] }
            : {}),
          initialQty:
            kind === "FABRIC" ? colorTotalFromRolls : Number(v.quantity) || 0,
          ...(v.unitCost.trim()
            ? { unitCostMinor: Math.round(Number(v.unitCost)) }
            : {}),
          attachmentId: finalAttachmentId,
        });
      }

      const shrinkW =
        kind === "FABRIC"
          ? shrinkageWidthPct.trim()
            ? Number(shrinkageWidthPct)
            : 0
          : null;
      const shrinkL =
        kind === "FABRIC"
          ? shrinkageLengthPct.trim()
            ? Number(shrinkageLengthPct)
            : 0
          : null;

      if (isEdit && materialId) {
        return apiFetch<Material>(`/materials/${materialId}`, {
          method: "PATCH",
          body: {
            kind,
            name: cleanName,
            unit: cleanUnit,
            shrinkageWidthPct: shrinkW,
            shrinkageLengthPct: shrinkL,
            ...(kind === "FABRIC" ? { rolls: fabricRollSummary.rolls } : {}),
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
          ...(kind === "FABRIC"
            ? {
                shrinkageWidthPct: shrinkW,
                shrinkageLengthPct: shrinkL,
                ...(fabricRollSummary.rolls.length > 0
                  ? { rolls: fabricRollSummary.rolls }
                  : {}),
              }
            : {}),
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
        {/* Card 1: Basic Information + Fabric Shrinkage + Calculated Fabric Total */}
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

          {/* Fabric Shrinkage Percentages (كشش بالعرض & كشش بالطول) */}
          {kind === "FABRIC" ? (
            <View style={styles.fieldBlock}>
              <Text style={styles.subSectionLabel}>
                نسبة الكشش لنوع القماش (%)
              </Text>
              <View style={styles.twoColRow}>
                <View style={styles.col}>
                  <Text style={styles.fieldLabel}>كشش بالعرض (%)</Text>
                  <TextInput
                    style={styles.compactInput}
                    placeholder="0"
                    placeholderTextColor={colors.placeholder}
                    value={shrinkageWidthPct}
                    onChangeText={(txt) =>
                      setShrinkageWidthPct(sanitizeDecimal(txt))
                    }
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={styles.col}>
                  <Text style={styles.fieldLabel}>كشش بالطول (%)</Text>
                  <TextInput
                    style={styles.compactInput}
                    placeholder="0"
                    placeholderTextColor={colors.placeholder}
                    value={shrinkageLengthPct}
                    onChangeText={(txt) =>
                      setShrinkageLengthPct(sanitizeDecimal(txt))
                    }
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              {/* Calculated total across all color rolls */}
              <Text style={styles.helperHint}>
                إجمالي القماش المحسوب من الأثواب:{" "}
                {fabricRollSummary.totalWeight} {unit} (
                {fabricRollSummary.rollCount} رول)
              </Text>
            </View>
          ) : null}
        </View>

        {/* Section 2 Header: Colors, Dimensions & Rolls/Quantities */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionAccentBar} />
            <Text style={styles.sectionTitle}>
              {kind === "FABRIC"
                ? "الألوان والأبعاد والأثواب"
                : "الألوان والكميات"}
            </Text>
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

        {/* Color Variant Cards */}
        {variants.map((v, idx) => {
          const dimTag =
            v.height.trim() || v.width.trim()
              ? ` (${v.height.trim() || "—"} × ${v.width.trim() || "—"})`
              : "";
          const colorRollsTotal = sumRollStrings(v.rolls);
          const activeRollsCount = v.rolls.filter(
            (r) => Number(r.trim()) > 0,
          ).length;

          return (
            <View key={v.key} style={styles.card}>
              <View style={styles.colorCardHeader}>
                <Text style={styles.colorCardTitle}>
                  اللون {idx + 1}
                  {v.color.trim() ? `: ${v.color.trim()}${dimTag}` : ""}
                </Text>

                <View style={styles.headerActionsRow}>
                  {kind === "FABRIC" ? (
                    <Pressable
                      style={styles.duplicateDimBtn}
                      onPress={() => handleAddDimensionForSameColor(idx)}
                    >
                      <Ionicons
                        name="copy-outline"
                        size={13}
                        color={colors.primary}
                      />
                      <Text style={styles.duplicateDimBtnText}>
                        + قياس لنفس اللون
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    style={styles.trashBtn}
                    onPress={() => handleRemoveVariant(idx)}
                  >
                    <Ionicons name="trash-outline" size={16} color="#A90A0A" />
                  </Pressable>
                </View>
              </View>

              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>اسم اللون</Text>
                <TextInput
                  style={styles.compactInput}
                  placeholder="مثال: أسود"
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

              {/* Dimensions, Piece Count & Edge Space for Fabric */}
              {kind === "FABRIC" ? (
                <>
                  <View style={styles.twoColRow}>
                    <View style={styles.col}>
                      <Text style={styles.fieldLabel}>الطول (اختياري)</Text>
                      <TextInput
                        style={styles.compactInput}
                        placeholder="مثال: 170"
                        placeholderTextColor={colors.placeholder}
                        value={v.height}
                        onChangeText={(txt) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, height: sanitizeDecimal(txt) }
                                : item,
                            ),
                          )
                        }
                        keyboardType="decimal-pad"
                      />
                    </View>

                    <View style={styles.col}>
                      <Text style={styles.fieldLabel}>العرض (اختياري)</Text>
                      <TextInput
                        style={styles.compactInput}
                        placeholder="مثال: 50"
                        placeholderTextColor={colors.placeholder}
                        value={v.width}
                        onChangeText={(txt) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, width: sanitizeDecimal(txt) }
                                : item,
                            ),
                          )
                        }
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>

                  <View style={styles.twoColRow}>
                    <View style={styles.col}>
                      <Text style={styles.fieldLabel}>عدد القطع</Text>
                      <TextInput
                        style={styles.compactInput}
                        placeholder="مثال: 3"
                        placeholderTextColor={colors.placeholder}
                        value={v.pieceCount}
                        onChangeText={(txt) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    pieceCount: txt.replace(/[^0-9]/g, ""),
                                  }
                                : item,
                            ),
                          )
                        }
                        keyboardType="number-pad"
                      />
                    </View>

                    <View style={styles.col}>
                      <Text style={styles.fieldLabel}>مساحة الطرف</Text>
                      <TextInput
                        style={styles.compactInput}
                        placeholder="مثال: 2"
                        placeholderTextColor={colors.placeholder}
                        value={v.edgeSpace}
                        onChangeText={(txt) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    edgeSpace: sanitizeDecimal(txt),
                                  }
                                : item,
                            ),
                          )
                        }
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>

                  {/* Rolls for this color: user enters weight per roll, total is calculated */}
                  <View style={styles.fieldBlock}>
                    <View style={styles.colorCardHeader}>
                      <Text style={styles.fieldLabel}>
                        أثواب اللون (وزن كل رول بـ {unit})
                      </Text>
                      <Pressable
                        style={styles.duplicateDimBtn}
                        onPress={() =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, rolls: [...item.rolls, ""] }
                                : item,
                            ),
                          )
                        }
                      >
                        <Ionicons name="add" size={13} color={colors.primary} />
                        <Text style={styles.duplicateDimBtnText}>
                          إضافة رول
                        </Text>
                      </Pressable>
                    </View>

                    {v.rolls.map((rollVal, rIdx) => (
                      <View
                        key={`${v.key}-roll-${rIdx}`}
                        style={styles.twoColRow}
                      >
                        <View style={styles.col}>
                          <TextInput
                            style={styles.compactInput}
                            placeholder={`رول #${rIdx + 1} (${unit}) — مثال: 21`}
                            placeholderTextColor={colors.placeholder}
                            value={rollVal}
                            onChangeText={(txt) => {
                              const cleanRoll = sanitizeDecimal(txt);
                              setVariants((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        rolls: item.rolls.map((rv, ri) =>
                                          ri === rIdx ? cleanRoll : rv,
                                        ),
                                      }
                                    : item,
                                ),
                              );
                            }}
                            keyboardType="decimal-pad"
                          />
                        </View>

                        {v.rolls.length > 1 ? (
                          <Pressable
                            style={styles.trashBtn}
                            onPress={() =>
                              setVariants((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        rolls: item.rolls.filter(
                                          (_, ri) => ri !== rIdx,
                                        ),
                                      }
                                    : item,
                                ),
                              )
                            }
                          >
                            <Ionicons
                              name="trash-outline"
                              size={16}
                              color="#A90A0A"
                            />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}

                    <Text style={styles.helperHint}>
                      الإجمالي المحسوب للون: {colorRollsTotal} {unit} (
                      {activeRollsCount} رول)
                    </Text>
                  </View>
                </>
              ) : null}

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

              {kind === "FABRIC" ? (
                <View style={styles.fieldBlock}>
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
              ) : (
                <View style={styles.twoColRow}>
                  <View style={styles.col}>
                    <Text style={styles.fieldLabel}>الكمية ({unit})</Text>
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
              )}
            </View>
          );
        })}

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
