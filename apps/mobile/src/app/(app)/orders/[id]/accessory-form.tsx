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
import {
  Attachment,
  Material,
  MaterialVariant,
  OrderDetail,
  OrderMaterial,
} from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/accessory-form.styles";
import { colors, spacing } from "@/styles/theme";
import { readScanFormPrefill } from "@/lib/scan/scan-draft";
import { scanDebug, scanDebugError } from "@/lib/scan/scan-debug";
import {
  ColorLinkDropdown,
  ColorLinkGroup,
  ColorLinkOption,
} from "@/components/color-link-dropdown";

const MAX_NOTE_LENGTH = 250;
const QUICK_UNITS = ["حبة", "قطعة", "متر", "طقم", "علبة"];
const COMMON_ACCESSORY_COLORS = [
  "ذهبي",
  "فضي",
  "أسود",
  "أبيض",
  "برونزي",
  "مطابق للقماش",
];
const SUGGESTED_NOTES = [
  "نفس لون القماش",
  "جودة عالية ضد الصدأ",
  "تسليم قبل مرحلة الخياطة",
];

interface AccessoryColorEntry {
  color: string;
  materialVariantId: string | null;
  clothColors: string[];
  attachmentId: string | null;
  imageUri: string | null;
}

function sanitizeDecimal(v: string) {
  let out = "";
  let hasDot = false;
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if (ch === "." && !hasDot) {
      out += ch;
      hasDot = true;
    }
  }
  return out;
}

function getAttachmentUrl(att?: { id: string; url?: string } | null) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return `${API_URL}/attachments/${att.id}/file`;
}

function getVariantPhotoUrl(
  att?: { id?: string; url?: string; key?: string } | null,
) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  if (att.key) return `${API_URL}/uploads/${att.key}`;
  if (att.id) return `${API_URL}/attachments/${att.id}/file`;
  return null;
}

export default function AccessoryFormScreen() {
  const {
    id: orderId,
    materialId,
    scanDraft: rawScanDraft,
  } = useLocalSearchParams<{
    id: string;
    materialId?: string;
    scanDraft?: string;
  }>();

  const isEdit = Boolean(materialId);
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [scanPrefill] = useState(() =>
    readScanFormPrefill(
      typeof rawScanDraft === "string" ? rawScanDraft : undefined,
      isEdit,
    ),
  );

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [accessoryName, setAccessoryName] = useState(
    scanPrefill.draft?.accessoryName ?? "",
  );
  const [unit, setUnit] = useState(scanPrefill.draft?.unit ?? "حبة");
  const [qtyPerPiece, setQtyPerPiece] = useState("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<AccessoryColorEntry[]>([
    {
      color: "",
      materialVariantId: null,
      clothColors: [],
      attachmentId: null,
      imageUri: null,
    },
  ]);
  const [pickerRowIdx, setPickerRowIdx] = useState<number | null>(null);
  const [selectedCatalogId, setSelectedCatalogId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () =>
      setKeyboardOpen(true),
    );
    const hideSub = Keyboard.addListener(hideEvent, () =>
      setKeyboardOpen(false),
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const { data: order, isLoading: orderLoading } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
  });

  const { data: accessories = [], isLoading: accessoriesLoading } = useQuery({
    queryKey: ["order-materials", orderId, "ACCESSORY"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=ACCESSORY`),
    enabled: Boolean(orderId),
  });

  const { data: fabrics = [], isLoading: fabricsLoading } = useQuery({
    queryKey: ["order-materials", orderId, "FABRIC"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=FABRIC`),
    enabled: Boolean(orderId),
  });

  const { data: catalogAccessories = [] } = useQuery({
    queryKey: ["materials", "ACCESSORY"],
    queryFn: () => apiFetch<Material[]>(`/materials?kind=ACCESSORY`),
  });

  const selectedWarehouseAccessory = useMemo(
    () => catalogAccessories.find((m) => m.id === selectedCatalogId) ?? null,
    [catalogAccessories, selectedCatalogId],
  );

  // All distinct cloth colors already added across the order's fabrics
  const clothColorsMap = useMemo(() => {
    const map = new Map<string, { label: string; pieces: number }>();
    for (const f of fabrics) {
      const list = f.breakdowns ?? [];
      if (list.length > 0) {
        for (const b of list) {
          const clean = b.color.trim();
          if (!clean) continue;
          const key = clean.toLowerCase();
          const prev = map.get(key) ?? { label: clean, pieces: 0 };
          prev.pieces += Number(b.quantity) || 0;
          map.set(key, prev);
        }
      } else {
        const fallbackColor = (f.customColor ?? f.material?.color ?? "").trim();
        if (!fallbackColor) continue;
        const key = fallbackColor.toLowerCase();
        const prev = map.get(key) ?? { label: fallbackColor, pieces: 0 };
        prev.pieces += Number(f.quantity) || 0;
        map.set(key, prev);
      }
    }
    return map;
  }, [fabrics]);

  const fabricColorGroups = useMemo<ColorLinkGroup[]>(() => {
    return fabrics
      .map((f) => {
        const byColor = new Map<string, { label: string; pieces: number }>();
        const list = f.breakdowns ?? [];
        if (list.length > 0) {
          for (const b of list) {
            const clean = b.color.trim();
            if (!clean) continue;
            const key = clean.toLowerCase();
            const prev = byColor.get(key) ?? { label: clean, pieces: 0 };
            prev.pieces += Number(b.quantity) || 0;
            byColor.set(key, prev);
          }
        } else {
          const fallbackColor = (
            f.customColor ??
            f.material?.color ??
            ""
          ).trim();
          if (fallbackColor) {
            byColor.set(fallbackColor.toLowerCase(), {
              label: fallbackColor,
              pieces: Number(f.quantity) || 0,
            });
          }
        }

        return {
          id: f.id,
          title: f.material?.name ?? f.customName ?? "قماش",
          options: [...byColor.values()].map((cc) => ({
            id: cc.label,
            label: cc.label,
            meta: `${cc.pieces} قطعة`,
          })),
        };
      })
      .filter((g) => g.options.length > 0);
  }, [fabrics]);

  const availableClothColors = useMemo(
    () => [...clothColorsMap.values()],
    [clothColorsMap],
  );

  const targetMaterial = useMemo(
    () =>
      materialId
        ? (accessories.find((a) => a.id === materialId) ?? null)
        : null,
    [accessories, materialId],
  );

  // Hydrate form in edit mode
  useEffect(() => {
    if (!isEdit || !targetMaterial || hydrated) return;

    setAccessoryName(
      targetMaterial.material?.name ?? targetMaterial.customName ?? "",
    );
    setUnit(targetMaterial.unit || "حبة");
    setNote(targetMaterial.note ?? "");
    setSelectedCatalogId(targetMaterial.materialId ?? null);

    if (targetMaterial.breakdowns?.length) {
      const firstPerPiece = targetMaterial.breakdowns.find(
        (b) => b.qtyPerPiece != null,
      )?.qtyPerPiece;
      setQtyPerPiece(
        firstPerPiece != null
          ? String(firstPerPiece)
          : String(targetMaterial.breakdowns[0].quantity ?? ""),
      );

      setRows(
        targetMaterial.breakdowns.map((b) => {
          const bAny = b as unknown as {
            clothColors?: string[];
            clothColor?: string | null;
            materialVariantId?: string | null;
            materialVariant?: MaterialVariant | null;
          };
          const list =
            Array.isArray(bAny.clothColors) && bAny.clothColors.length > 0
              ? bAny.clothColors
              : bAny.clothColor
                ? [bAny.clothColor]
                : [];
          return {
            color: b.color,
            materialVariantId: bAny.materialVariantId ?? null,
            clothColors: list,
            attachmentId: b.attachmentId ?? null,
            imageUri:
              getAttachmentUrl(b.attachment) ??
              getVariantPhotoUrl(bAny.materialVariant?.attachment),
          };
        }),
      );
    } else {
      setRows([
        {
          color: targetMaterial.customColor ?? "",
          materialVariantId: null,
          clothColors: [],
          attachmentId: null,
          imageUri: null,
        },
      ]);
    }

    setHydrated(true);
  }, [isEdit, targetMaterial, hydrated]);

  useEffect(() => {
    if (scanPrefill.error) {
      Alert.alert("تعذر تعبئة النموذج", scanPrefill.error);
    }
  }, [scanPrefill.error]);

  const pickColorImage = async (rowIdx: number, fromCamera: boolean) => {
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
          quality: 0.7,
        });

    if (!result.canceled && result.assets[0]?.uri) {
      const uri = result.assets[0].uri;
      setRows((prev) =>
        prev.map((r, i) =>
          i === rowIdx ? { ...r, imageUri: uri, attachmentId: null } : r,
        ),
      );
    }
  };

  const openColorImageMenu = (rowIdx: number) => {
    Keyboard.dismiss();
    Alert.alert("صورة لون الإكسسوار", "اختر المصدر", [
      {
        text: "اختيار من المعرض",
        onPress: () => pickColorImage(rowIdx, false),
      },
      { text: "التقاط بالكاميرا", onPress: () => pickColorImage(rowIdx, true) },
      { text: "إلغاء", style: "cancel" },
    ]);
  };

  const appendSuggestedNote = (suggestion: string) => {
    setNote((prev) => {
      const trimmed = prev.trim();
      const next = trimmed ? `${trimmed}، ${suggestion}` : suggestion;
      return next.slice(0, MAX_NOTE_LENGTH);
    });
  };

  const saveAccessory = useMutation({
    mutationFn: async () => {
      const cleanName = accessoryName.trim();
      const cleanUnit = unit.trim();
      const perPieceNum = Number(qtyPerPiece);

      if (!cleanName) throw new Error("يرجى إدخال اسم الإكسسوار");
      if (!cleanUnit) throw new Error("يرجى إدخال الوحدة");
      if (!perPieceNum || perPieceNum <= 0) {
        throw new Error("يرجى إدخال الكمية لكل قطعة");
      }

      const validRows = rows.filter((r) => r.color.trim().length > 0);
      if (validRows.length === 0) {
        throw new Error("يرجى إدخال لون واحد على الأقل");
      }

      const seenColors = new Set<string>();
      for (const r of validRows) {
        const key = r.color.trim().toLowerCase();
        if (seenColors.has(key)) {
          throw new Error(`اللون "${r.color.trim()}" مكرر`);
        }
        seenColors.add(key);
      }

      const usageByVariant = new Map<string, number>();

      const breakdownsPayload = validRows.map((r) => {
        const matchedPieces = r.clothColors.reduce((sum, label) => {
          const key = label.trim().toLowerCase();
          return sum + (clothColorsMap.get(key)?.pieces ?? 0);
        }, 0);
        const needed =
          matchedPieces > 0
            ? Math.round(perPieceNum * matchedPieces * 1000) / 1000
            : null;

        if (r.materialVariantId && needed && needed > 0) {
          usageByVariant.set(
            r.materialVariantId,
            Math.round(
              ((usageByVariant.get(r.materialVariantId) ?? 0) + needed) * 1000,
            ) / 1000,
          );
        }

        return {
          color: r.color.trim(),
          clothColors: r.clothColors,
          clothColor: r.clothColors[0] ?? null,
          qtyPerPiece: perPieceNum,
          stockUsedQty: needed,
          materialVariantId: r.materialVariantId,
          attachmentId: r.attachmentId,
        };
      });

      const variantUsages = [...usageByVariant.entries()].map(
        ([variantId, quantity]) => ({ variantId, quantity }),
      );

      const saved =
        isEdit && materialId
          ? await apiFetch<OrderMaterial>(
              `/orders/${orderId}/materials/${materialId}`,
              {
                method: "PATCH",
                body: {
                  ...(selectedCatalogId && !targetMaterial?.materialId
                    ? { materialId: selectedCatalogId }
                    : {}),
                  ...(!targetMaterial?.materialId
                    ? { customName: cleanName }
                    : {}),
                  unit: cleanUnit,
                  note: note.trim() || null,
                  breakdowns: breakdownsPayload,
                  ...(variantUsages.length ? { variantUsages } : {}),
                },
              },
            )
          : await apiFetch<OrderMaterial>(`/orders/${orderId}/materials`, {
              method: "POST",
              body: selectedCatalogId
                ? {
                    kind: "ACCESSORY",
                    materialId: selectedCatalogId,
                    deductFromStock: true,
                    unit: cleanUnit,
                    note: note.trim() || undefined,
                    breakdowns: breakdownsPayload,
                    ...(variantUsages.length ? { variantUsages } : {}),
                  }
                : {
                    kind: "ACCESSORY",
                    customName: cleanName,
                    unit: cleanUnit,
                    note: note.trim() || undefined,
                    breakdowns: breakdownsPayload,
                  },
            });

      const localImages = validRows
        .filter((r) => r.imageUri && !r.imageUri.startsWith("http"))
        .map((r) => ({ color: r.color.trim(), uri: r.imageUri! }));

      for (const item of localImages) {
        try {
          const uploaded = (await uploadAttachment(
            item.uri,
            "ORDER_MATERIAL",
            saved.id,
          )) as Attachment;
          await apiFetch(
            `/orders/${orderId}/materials/${saved.id}/color-image`,
            {
              method: "PATCH",
              body: { color: item.color, attachmentId: uploaded.id },
            },
          );
        } catch {
          // Keep saved accessory even if a single photo upload fails
        }
      }
    },
    onSuccess: () => {
      if (scanPrefill.draft) {
        scanDebug("prefill.accessory-saved", {
          hasUnit: Boolean(scanPrefill.draft.unit),
        });
      }
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
      qc.invalidateQueries({ queryKey: ["materials"] });
      qc.invalidateQueries({ queryKey: ["material-activity"] });
      router.back();
    },
    onError: (err) => {
      if (scanPrefill.draft) {
        scanDebugError("prefill.accessory-save-failed", err);
      }
      Alert.alert(
        "خطأ",
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "تعذر حفظ الإكسسوار",
      );
    },
  });

  if (orderLoading || fabricsLoading || (isEdit && accessoriesLoading)) {
    return (
      <View style={styles.container}>
        <ScreenHeader title={isEdit ? "تعديل إكسسوار" : "إضافة إكسسوار"} />
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      </View>
    );
  }

  const displayOrderNumber = (order?.orderNumber ?? "—").replace(
    /^ORD-/i,
    "O-",
  );
  const itemNumber = isEdit ? accessories.length : accessories.length + 1;
  const perPieceNum = Number(qtyPerPiece) || 0;

  return (
    <View style={styles.container}>
      <ScreenHeader title={isEdit ? "تعديل إكسسوار" : "إضافة إكسسوار"} />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          keyboardOpen && { paddingBottom: spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {/* Top Banner */}
        <View style={styles.banner}>
          <Text style={styles.bannerOrder}>الطلب: {displayOrderNumber}</Text>
          <View style={styles.bannerPill}>
            <Text style={styles.bannerPillText}>إكسسوار #{itemNumber}</Text>
          </View>
        </View>

        {/* Card 1: Accessory Name, Unit & Global Qty Per Piece */}
        <View style={styles.card}>
          <View style={styles.fieldBlock}>
            <Text style={styles.cardTitle}>
              اسم الإكسسوار <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={styles.softInput}
              placeholder="مثال: أزرار معدنية، سحاب مخفي"
              placeholderTextColor={colors.placeholder}
              value={accessoryName}
              onChangeText={setAccessoryName}
              textAlign="right"
            />

            {!isEdit && catalogAccessories.length > 0 ? (
              <View style={styles.chipWrap}>
                {catalogAccessories.map((m) => {
                  const active = selectedCatalogId === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setSelectedCatalogId(m.id);
                        setAccessoryName(m.name);
                        if (m.unit) setUnit(m.unit);
                      }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {m.name} ({m.currentStock} {m.unit})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.cardTitle}>
              الوحدة <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={styles.softInput}
              placeholder="حبة"
              placeholderTextColor={colors.placeholder}
              value={unit}
              onChangeText={setUnit}
              textAlign="right"
            />
            <View style={styles.chipWrap}>
              {QUICK_UNITS.map((u) => {
                const active = unit.trim() === u;
                return (
                  <Pressable
                    key={u}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setUnit(u)}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {u}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.cardTitle}>
              الكمية لكل قطعة (تُطبق على جميع الألوان){" "}
              <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={styles.softInput}
              placeholder="مثال: 10"
              placeholderTextColor={colors.placeholder}
              value={qtyPerPiece}
              onChangeText={(v) => setQtyPerPiece(sanitizeDecimal(v))}
              keyboardType="decimal-pad"
              textAlign="right"
            />
          </View>
        </View>

        {/* Card 2: Accessory Colors + Per-Color Image + Multi Cloth Links */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            ألوان الإكسسوار <Text style={styles.requiredStar}>*</Text>
          </Text>

          {rows.map((row, idx) => {
            // ⚡ Sum pieces across every linked cloth color
            const matchedPieces = row.clothColors.reduce((sum, label) => {
              const key = label.trim().toLowerCase();
              return sum + (clothColorsMap.get(key)?.pieces ?? 0);
            }, 0);
            const totalNeeded = perPieceNum * matchedPieces;

            return (
              <View key={idx} style={styles.colorCard}>
                <View style={styles.colorCardTop}>
                  <Text style={styles.colorBadgeText}>لون #{idx + 1}</Text>
                  {rows.length > 1 ? (
                    <Pressable
                      style={styles.removeCircleBtn}
                      onPress={() =>
                        setRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      hitSlop={8}
                    >
                      <Ionicons name="close" size={14} color={colors.remove} />
                    </Pressable>
                  ) : null}
                </View>

                {/* Photo + Color Name */}
                <View style={styles.colorMainRow}>
                  <Pressable
                    style={styles.thumbBtn}
                    onPress={() => openColorImageMenu(idx)}
                  >
                    {row.imageUri ? (
                      <>
                        <Image
                          source={{ uri: row.imageUri }}
                          style={styles.thumbImg}
                        />
                        <Pressable
                          style={styles.thumbRemoveBadge}
                          onPress={() =>
                            setRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      imageUri: null,
                                      attachmentId: null,
                                    }
                                  : r,
                              ),
                            )
                          }
                          hitSlop={6}
                        >
                          <Ionicons
                            name="close"
                            size={12}
                            color={colors.onPrimary}
                          />
                        </Pressable>
                      </>
                    ) : (
                      <Ionicons
                        name="camera-outline"
                        size={20}
                        color={colors.primary}
                      />
                    )}
                  </Pressable>

                  <View style={styles.colorInputWrap}>
                    <TextInput
                      style={styles.colorInputInner}
                      placeholder="لون الإكسسوار (مثال: ذهبي)"
                      placeholderTextColor={colors.placeholder}
                      value={row.color}
                      onChangeText={(v) =>
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, color: v } : r,
                          ),
                        )
                      }
                      textAlign="right"
                    />
                    <Pressable
                      onPress={() => {
                        Keyboard.dismiss();
                        setPickerRowIdx(idx);
                      }}
                      hitSlop={6}
                    >
                      <Ionicons
                        name="chevron-back"
                        size={16}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                  </View>
                </View>

                {/* Warehouse color variants (when a catalog accessory is selected) */}
                {selectedWarehouseAccessory?.variants?.length ? (
                  <View style={styles.fieldBlock}>
                    <Text style={styles.linkLabel}>
                      ألوان الإكسسوار في المستودع
                    </Text>
                    <View style={styles.chipWrap}>
                      {selectedWarehouseAccessory.variants.map((v) => {
                        const active = row.materialVariantId === v.id;
                        const vThumb = getVariantPhotoUrl(v.attachment);
                        return (
                          <Pressable
                            key={v.id}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() =>
                              setRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        color: v.color,
                                        materialVariantId: v.id,
                                        imageUri: vThumb ?? r.imageUri,
                                        attachmentId: null,
                                      }
                                    : r,
                                ),
                              )
                            }
                          >
                            <Text
                              style={[
                                styles.chipText,
                                active && styles.chipTextActive,
                              ]}
                            >
                              {v.color} ({v.currentStock}{" "}
                              {selectedWarehouseAccessory.unit})
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                {/* Multi-select existing cloth colors via the yellow dropdown */}
                <View style={styles.linkSection}>
                  {fabricColorGroups.length > 0 ? (
                    <ColorLinkDropdown
                      title="اختر ألوان القماش المناسبة للون الاكسسوار"
                      groups={fabricColorGroups}
                      selectedIds={row.clothColors}
                      onToggle={(clothLabel) =>
                        setRows((prev) =>
                          prev.map((r, i) => {
                            if (i !== idx) return r;
                            const exists = r.clothColors.some(
                              (c) =>
                                c.trim().toLowerCase() ===
                                clothLabel.trim().toLowerCase(),
                            );
                            return {
                              ...r,
                              clothColors: exists
                                ? r.clothColors.filter(
                                    (c) =>
                                      c.trim().toLowerCase() !==
                                      clothLabel.trim().toLowerCase(),
                                  )
                                : [...r.clothColors, clothLabel],
                            };
                          }),
                        )
                      }
                      onRemove={(clothLabel) =>
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  clothColors: r.clothColors.filter(
                                    (c) =>
                                      c.trim().toLowerCase() !==
                                      clothLabel.trim().toLowerCase(),
                                  ),
                                }
                              : r,
                          ),
                        )
                      }
                    />
                  ) : (
                    <Text style={styles.fabricOptionMeta}>
                      لا توجد ألوان قماش مضافة للطلب بعد — أضف ألوان القماش أولاً
                      لتتمكن من ربطها
                    </Text>
                  )}

                  {perPieceNum > 0 && row.clothColors.length > 0 ? (
                    <View style={styles.calcBanner}>
                      <Ionicons
                        name="calculator-outline"
                        size={15}
                        color={colors.primary}
                      />
                      <Text style={styles.calcText}>
                        الإجمالي المحسوب: {perPieceNum} × {matchedPieces} قطعة ={" "}
                        {totalNeeded} {unit.trim() || "حبة"}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}

          <Pressable
            style={styles.addColorBtn}
            onPress={() =>
              setRows((prev) => [
                ...prev,
                {
                  color: "",
                  materialVariantId: null,
                  clothColors: [],
                  attachmentId: null,
                  imageUri: null,
                },
              ])
            }
          >
            <Ionicons
              name="add-circle-outline"
              size={18}
              color={colors.primary}
            />
            <Text style={styles.addColorBtnText}>إضافة لون آخر</Text>
          </Pressable>
        </View>

        {/* Card 3: Extra Notes */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>ملاحظات اضافية</Text>
            <Text style={styles.charCounter}>
              {note.length} / {MAX_NOTE_LENGTH}
            </Text>
          </View>

          <TextInput
            style={styles.softTextarea}
            placeholder="أضف أي تفاصيل أو مواصفات حول الإكسسوار..."
            placeholderTextColor={colors.placeholder}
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

      {/* Sticky Bottom Action Bar (hidden while keyboard is open) */}
      {!keyboardOpen ? (
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          <Pressable
            style={[
              styles.saveBtn,
              saveAccessory.isPending && { opacity: 0.6 },
            ]}
            disabled={saveAccessory.isPending}
            onPress={() => saveAccessory.mutate()}
          >
            <Text style={styles.saveBtnText}>
              {saveAccessory.isPending ? "جاري الحفظ..." : "حفظ"}
            </Text>
          </Pressable>

          <Pressable
            style={styles.closeBtn}
            disabled={saveAccessory.isPending}
            onPress={() => router.back()}
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>
      ) : null}

      {/* Quick Color Picker Modal */}
      <Modal
        visible={pickerRowIdx !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerRowIdx(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPickerRowIdx(null)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.cardTitle}>اختر لون الإكسسوار</Text>
            <View style={styles.chipWrap}>
              {COMMON_ACCESSORY_COLORS.map((c) => {
                const current =
                  pickerRowIdx !== null ? rows[pickerRowIdx]?.color : "";
                const active =
                  current?.trim().toLowerCase() === c.toLowerCase();
                return (
                  <Pressable
                    key={c}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      if (pickerRowIdx !== null) {
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === pickerRowIdx ? { ...r, color: c } : r,
                          ),
                        );
                      }
                      setPickerRowIdx(null);
                    }}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {c}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
