import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { ScreenHeader } from "@/components/ScreenHeader";
import {
  ACCESSORIES,
  CELLS,
  COLORS,
  FABRICS,
  SIZES,
  UNITS,
} from "@/lib/scan/layout";
import type { ScanResult } from "@/lib/scan/readSheet";
import {
  setPendingModelScan,
  type ScanFormDraft,
  type ScanReviewSelections,
} from "@/lib/scan/scan-draft";
import { scanDebug } from "@/lib/scan/scan-debug";
import { colors, rtl } from "@/styles/theme";

type ReviewResult = Extract<ScanResult, { verdict: "ok" | "review" }>;

function isReviewResult(value: unknown): value is ReviewResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return (
    (result.verdict === "ok" || result.verdict === "review") &&
    Array.isArray(result.marked) &&
    result.marked.every((id) => typeof id === "string") &&
    Array.isArray(result.unsure) &&
    result.unsure.every((id) => typeof id === "string")
  );
}

function readResult(raw: string | string[] | undefined): ReviewResult | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isReviewResult(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readSelections(
  raw: string | string[] | undefined,
): ScanReviewSelections | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Record<string, unknown>;
    const cellById = new Map(CELLS.map((cell) => [cell.id, cell]));
    const isCellGroup = (id: unknown, group: string): id is string =>
      typeof id === "string" && cellById.get(id)?.group === group;
    const selectedFabricId = value.selectedFabricId;
    const selectedMatrixIds = value.selectedMatrixIds;
    const selectedAccessoryIds = value.selectedAccessoryIds;
    const selectedUnitId = value.selectedUnitId;
    const rawQuantities = value.quantities;
    if (
      !(selectedFabricId === null || isCellGroup(selectedFabricId, "fabric")) ||
      !Array.isArray(selectedMatrixIds) ||
      !selectedMatrixIds.every(
        (id): id is string => isCellGroup(id, "matrix"),
      ) ||
      !Array.isArray(selectedAccessoryIds) ||
      !selectedAccessoryIds.every(
        (id): id is string => isCellGroup(id, "acc"),
      ) ||
      !(selectedUnitId === null || isCellGroup(selectedUnitId, "unit")) ||
      !rawQuantities ||
      typeof rawQuantities !== "object" ||
      Array.isArray(rawQuantities)
    ) {
      return null;
    }
    const quantities: Record<string, string> = {};
    for (const [id, quantity] of Object.entries(rawQuantities)) {
      if (typeof quantity !== "string") return null;
      quantities[id] = quantity;
    }
    return {
      selectedFabricId,
      selectedMatrixIds,
      selectedAccessoryIds,
      selectedUnitId,
      quantities,
    };
  } catch {
    return null;
  }
}

function toggle(values: string[], id: string): string[] {
  return values.includes(id)
    ? values.filter((value) => value !== id)
    : [...values, id];
}

export default function ScanReviewScreen() {
  const {
    id: orderId,
    mode: rawMode,
    result: rawResult,
    draft: rawDraft,
  } = useLocalSearchParams<{
    id: string;
    mode?: string;
    result?: string;
    draft?: string;
  }>();
  const router = useRouter();
  const isNewModel = rawMode === "new-model";
  const result = useMemo(() => readResult(rawResult), [rawResult]);
  const initialSelections = useMemo(
    () => readSelections(rawDraft),
    [rawDraft],
  );
  useEffect(() => {
    if (!result) {
      scanDebug("review.invalid-result", {
        mode: isNewModel ? "new-model" : "order",
      });
      return;
    }
    scanDebug("review.opened", {
      mode: isNewModel ? "new-model" : "order",
      verdict: result.verdict,
      markedCount: result.marked.length,
      unsureCount: result.unsure.length,
      restoredDraft: Boolean(initialSelections),
    });
  }, [initialSelections, isNewModel, result]);
  const [selectedFabricId, setSelectedFabricId] = useState(
    () =>
      initialSelections
        ? initialSelections.selectedFabricId
        : (result?.marked.find((id) => id.startsWith("fabric:")) ?? null),
  );
  const [selectedMatrixIds, setSelectedMatrixIds] = useState(
    () =>
      initialSelections?.selectedMatrixIds ??
      result?.marked.filter((id) => id.startsWith("color:")) ??
      [],
  );
  const [selectedAccessoryIds, setSelectedAccessoryIds] = useState(
    () =>
      initialSelections?.selectedAccessoryIds ??
      result?.marked.filter((id) => id.startsWith("acc:")) ??
      [],
  );
  const [selectedUnitId, setSelectedUnitId] = useState(
    () =>
      initialSelections
        ? initialSelections.selectedUnitId
        : (result?.marked.find((id) => id.startsWith("unit:")) ?? null),
  );
  const [quantities, setQuantities] = useState<Record<string, string>>(
    () => initialSelections?.quantities ?? {},
  );

  if (!result) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="مراجعة مسح الورقة" />
        <Text style={styles.errorText}>نتيجة المسح غير صالحة. أعد المسح.</Text>
      </View>
    );
  }

  const marked = new Set(result.marked);
  const unsure = new Set(result.unsure);
  const matrixCells = CELLS.filter((cell) => cell.group === "matrix");
  const selectedBreakdowns = matrixCells
    .filter((cell) => selectedMatrixIds.includes(cell.id))
    .map((cell) => {
      const [colorPart, sizePart] = cell.id.split("|");
      const colorIndex = Number(colorPart.split(":")[1]);
      const sizeIndex = Number(sizePart.split(":")[1]);
      return {
        color: COLORS[colorIndex],
        size: SIZES[sizeIndex],
        quantity: Number(quantities[cell.id]),
      };
    });
  const hasCompleteQuantities =
    selectedBreakdowns.length > 0 &&
    selectedBreakdowns.every(
      (row) => Number.isInteger(row.quantity) && row.quantity > 0,
    );
  const hasValidSelectedQuantities = selectedBreakdowns.every(
    (row) => Number.isInteger(row.quantity) && row.quantity > 0,
  );
  const selectedFabricIndex = selectedFabricId
    ? Number(selectedFabricId.split(":")[1])
    : -1;
  const selectedUnitIndex = selectedUnitId
    ? Number(selectedUnitId.split(":")[1])
    : -1;
  const hasPrefillSelection =
    selectedAccessoryIds.length > 0 ||
    (selectedFabricIndex >= 0 && hasCompleteQuantities);

  const openFabricForm = () => {
    if (!hasCompleteQuantities) {
      scanDebug("prefill.fabric-blocked", { reason: "missing-quantities" });
      Alert.alert("الكميات مطلوبة", "أدخل كمية لكل لون ومقاس محدد.");
      return;
    }
    if (selectedFabricIndex < 0 || !FABRICS[selectedFabricIndex]) {
      scanDebug("prefill.fabric-blocked", { reason: "missing-fabric" });
      Alert.alert("نوع القماش مطلوب", "اختر نوع القماش أولاً.");
      return;
    }

    const draft: ScanFormDraft = {
      fabricName: FABRICS[selectedFabricIndex],
      breakdowns: selectedBreakdowns,
    };
    scanDebug("prefill.fabric-opened", {
      breakdownCount: selectedBreakdowns.length,
    });
    router.push(
      `/(app)/orders/${orderId}/fabric-form?scanDraft=${encodeURIComponent(
        JSON.stringify(draft),
      )}` as any,
    );
  };

  const openAccessoryForm = (index: number) => {
    const draft: ScanFormDraft = {
      accessoryName: ACCESSORIES[index],
      unit: selectedUnitIndex >= 0 ? UNITS[selectedUnitIndex] : undefined,
    };
    scanDebug("prefill.accessory-opened", {
      hasUnit: selectedUnitIndex >= 0,
    });
    router.push(
      `/(app)/orders/${orderId}/accessory-form?scanDraft=${encodeURIComponent(
        JSON.stringify(draft),
      )}` as any,
    );
  };

  const returnToModelForm = () => {
    if (!hasPrefillSelection || !hasValidSelectedQuantities) {
      Alert.alert(
        "راجع الاختيارات",
        "اختر مادة واحدة على الأقل وأدخل كمية لكل مقاس محدد.",
      );
      return;
    }
    setPendingModelScan({
      result,
      selections: {
        selectedFabricId,
        selectedMatrixIds,
        selectedAccessoryIds,
        selectedUnitId,
        quantities,
      },
    });
    scanDebug("review.returned-to-model", {
      selectedMatrixCount: selectedMatrixIds.length,
      selectedAccessoryCount: selectedAccessoryIds.length,
      hasFabric: selectedFabricIndex >= 0,
      hasUnit: selectedUnitIndex >= 0,
    });
    router.back();
  };

  const returnToOrder = () => {
    scanDebug("review.returned-to-order");
    router.replace(`/(app)/orders/${orderId}` as any);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader title="مراجعة مسح الورقة" />
      <Text style={styles.intro}>
        راجع العلامات، صحح أي اختيار، ثم أدخل الكميات.
        {isNewModel
          ? " ارجع بعدها لإكمال إنشاء الموديل."
          : " لن تُحفظ الخامات حتى تحفظ النماذج يدوياً."}
      </Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>نوع القماش</Text>
        <View style={styles.chipWrap}>
          {FABRICS.map((fabric, index) => {
            const cellId = `fabric:${index}`;
            const isSelected = selectedFabricId === cellId;
            const isUnsure = unsure.has(cellId);
            return (
              <Pressable
                key={cellId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                style={[
                  styles.chip,
                  isSelected && styles.chipSelected,
                  isUnsure && styles.chipUnsure,
                ]}
                onPress={() => setSelectedFabricId(isSelected ? null : cellId)}
              >
                <Text
                  style={[
                    styles.chipText,
                    isSelected && styles.chipTextSelected,
                  ]}
                >
                  {fabric}
                  {isUnsure ? " • غير مؤكدة" : ""}
                  {marked.has(cellId) && !isUnsure ? " • مقروءة" : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>الألوان والمقاسات</Text>
        <Text style={styles.hint}>
          العلامات غير المؤكدة تظهر بحد أصفر؛ راجعها قبل اختيارها.
        </Text>
        {COLORS.map((color, colorIndex) => (
          <View key={color} style={styles.colorRow}>
            <Text style={styles.colorName}>{color}</Text>
            <View style={styles.sizeGrid}>
              {SIZES.map((size, sizeIndex) => {
                const cellId = `color:${colorIndex}|size:${sizeIndex}`;
                const isSelected = selectedMatrixIds.includes(cellId);
                const isUnsure = unsure.has(cellId);
                return (
                  <View key={cellId} style={styles.sizeItem}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected }}
                      style={[
                        styles.sizeChip,
                        isSelected && styles.chipSelected,
                        isUnsure && styles.chipUnsure,
                      ]}
                      onPress={() => {
                        setSelectedMatrixIds((current) =>
                          toggle(current, cellId),
                        );
                        if (!isSelected) {
                          setQuantities((current) => ({
                            ...current,
                            [cellId]: current[cellId] ?? "",
                          }));
                        }
                      }}
                    >
                      <Text
                        style={[
                          styles.sizeText,
                          isSelected && styles.chipTextSelected,
                        ]}
                      >
                        {size}
                        {isUnsure ? " ?" : ""}
                      </Text>
                    </Pressable>
                    {isSelected ? (
                      <TextInput
                        accessibilityLabel={`كمية ${color} ${size}`}
                        style={styles.quantityInput}
                        placeholder="الكمية"
                        keyboardType="number-pad"
                        value={quantities[cellId] ?? ""}
                        onChangeText={(value) =>
                          setQuantities((current) => ({
                            ...current,
                            [cellId]: value.replace(/[^0-9]/g, ""),
                          }))
                        }
                        textAlign="center"
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ))}
        {!isNewModel ? (
          <Pressable
            style={[
              styles.primaryButton,
              (!hasCompleteQuantities || selectedFabricIndex < 0) &&
                styles.disabledButton,
            ]}
            disabled={!hasCompleteQuantities || selectedFabricIndex < 0}
            onPress={openFabricForm}
          >
            <Text style={styles.primaryButtonText}>فتح نموذج القماش</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>الإكسسوارات</Text>
        <View style={styles.chipWrap}>
          {ACCESSORIES.map((accessory, index) => {
            const cellId = `acc:${index}`;
            const isSelected = selectedAccessoryIds.includes(cellId);
            const isUnsure = unsure.has(cellId);
            return (
              <Pressable
                key={cellId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                style={[
                  styles.chip,
                  isSelected && styles.chipSelected,
                  isUnsure && styles.chipUnsure,
                ]}
                onPress={() =>
                  setSelectedAccessoryIds((current) => toggle(current, cellId))
                }
              >
                <Text
                  style={[
                    styles.chipText,
                    isSelected && styles.chipTextSelected,
                  ]}
                >
                  {accessory}
                  {isUnsure ? " • غير مؤكدة" : ""}
                  {marked.has(cellId) && !isUnsure ? " • مقروءة" : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {!isNewModel
          ? ACCESSORIES.map((accessory, index) => {
              const cellId = `acc:${index}`;
              if (!selectedAccessoryIds.includes(cellId)) return null;
              return (
                <Pressable
                  key={cellId}
                  style={styles.secondaryButton}
                  onPress={() => openAccessoryForm(index)}
                >
                  <Text style={styles.secondaryButtonText}>
                    فتح نموذج {accessory}
                  </Text>
                </Pressable>
              );
            })
          : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>الوحدة</Text>
        <View style={styles.chipWrap}>
          {UNITS.map((unit, index) => {
            const cellId = `unit:${index}`;
            const isSelected = selectedUnitId === cellId;
            const isUnsure = unsure.has(cellId);
            return (
              <Pressable
                key={cellId}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                style={[
                  styles.chip,
                  isSelected && styles.chipSelected,
                  isUnsure && styles.chipUnsure,
                ]}
                onPress={() => setSelectedUnitId(isSelected ? null : cellId)}
              >
                <Text
                  style={[
                    styles.chipText,
                    isSelected && styles.chipTextSelected,
                  ]}
                >
                  {unit}
                  {isUnsure ? " • غير مؤكدة" : ""}
                  {marked.has(cellId) && !isUnsure ? " • مقروءة" : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isNewModel ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>متابعة إنشاء الموديل</Text>
          <Text style={styles.hint}>
            ستعود إلى النموذج. بعد إنشاء الموديل ستظهر لك نماذج الخامات لتعبئتها
            بهذه الاختيارات.
          </Text>
          <Pressable
            style={[
              styles.primaryButton,
              (!hasPrefillSelection || !hasValidSelectedQuantities) &&
                styles.disabledButton,
            ]}
            disabled={!hasPrefillSelection || !hasValidSelectedQuantities}
            onPress={returnToModelForm}
          >
            <Text style={styles.primaryButtonText}>متابعة إضافة الموديل</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          style={styles.secondaryButton}
          onPress={returnToOrder}
        >
          <Text style={styles.secondaryButtonText}>العودة إلى الطلب</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f9fafb" },
  content: { padding: 14, gap: 12, paddingBottom: 36 },
  intro: {
    color: "#374151",
    fontSize: 18,
    lineHeight: 22,
    textAlign: "right",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    gap: 10,
  },
  sectionTitle: { fontSize: 20, fontWeight: "700", color: "#111827" },
  hint: { fontSize: 16, color: "#92400e", textAlign: "right" },
  chipWrap: { flexDirection: rtl.row, flexWrap: "wrap", gap: 7 },
  chip: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipUnsure: { borderColor: "#d97706", borderWidth: 2 },
  chipText: { fontSize: 17, color: "#111827" },
  chipTextSelected: { color: "#fff", fontWeight: "600" },
  colorRow: { borderTopWidth: 1, borderTopColor: "#f3f4f6", paddingTop: 8 },
  colorName: {
    color: "#111827",
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 6,
    textAlign: "right",
  },
  sizeGrid: { flexDirection: rtl.row, flexWrap: "wrap", gap: 6 },
  sizeItem: { alignItems: "center", gap: 4, minWidth: 48 },
  sizeChip: {
    minWidth: 46,
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    alignItems: "center",
  },
  sizeText: { fontSize: 16, color: "#111827" },
  quantityInput: {
    minWidth: 46,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 6,
    paddingHorizontal: 3,
    paddingVertical: 4,
    fontSize: 16,
    color: "#111827",
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  disabledButton: { opacity: 0.45 },
  primaryButtonText: { color: "#fff", fontWeight: "700" },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  secondaryButtonText: { color: colors.primary, fontWeight: "600" },
  errorText: {
    color: "#b91c1c",
    textAlign: "center",
    padding: 20,
  },
});
