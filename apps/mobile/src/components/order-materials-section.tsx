import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Material, MaterialKind, OrderMaterial } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { PhotoGallery } from "@/components/photo-gallery";
import { pickPhoto } from "@/lib/pick-photo";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/order-materials.styles";
import { colors } from "@/styles/theme";

export function OrderMaterialsSection({
  orderId,
  kind,
}: {
  orderId: string;
  kind: MaterialKind;
}) {
  const qc = useQueryClient();
  const isFabric = kind === "FABRIC";
  const kindLabel = isFabric ? "قماش" : "إكسسوار";

  const [showForm, setShowForm] = useState(false);
  const [mode, setMode] = useState<"CATALOG" | "CUSTOM">("CATALOG");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deduct, setDeduct] = useState(true);
  const [customName, setCustomName] = useState("");
  const [customColor, setCustomColor] = useState("");
  const [customUnit, setCustomUnit] = useState(isFabric ? "متر" : "حبة");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const { data: items, isLoading } = useQuery({
    queryKey: ["order-materials", orderId, kind],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=${kind}`),
  });

  const { data: catalog } = useQuery({
    queryKey: ["materials", kind],
    queryFn: () => apiFetch<Material[]>(`/materials?kind=${kind}`),
  });

  const add = useMutation({
    mutationFn: async () => {
      const created = await apiFetch<OrderMaterial>(
        `/orders/${orderId}/materials`,
        {
          method: "POST",
          body:
            mode === "CATALOG"
              ? {
                  kind,
                  materialId: selectedId,
                  quantity: Number(quantity),
                  deductFromStock: deduct,
                  note: note.trim() || undefined,
                }
              : {
                  kind,
                  customName: customName.trim(),
                  customColor: customColor.trim() || undefined,
                  unit: customUnit.trim(),
                  quantity: Number(quantity),
                  note: note.trim() || undefined,
                },
        },
      );

      // The photo is optional. If it fails the item is still saved.
      let photoFailed = false;
      if (photoUri) {
        try {
          await uploadAttachment(photoUri, "ORDER_MATERIAL", created.id);
        } catch {
          photoFailed = true;
        }
      }
      return { photoFailed };
    },
    onSuccess: ({ photoFailed }) => {
      setQuantity("");
      setNote("");
      setCustomName("");
      setCustomColor("");
      setPhotoUri(null);
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
      qc.invalidateQueries({ queryKey: ["materials"] });
      if (photoFailed) {
        Alert.alert(
          "تمت الإضافة",
          "لكن تعذر رفع الصورة. يمكنك إضافتها من القائمة أدناه.",
        );
      }
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر الإضافة للطلب",
      ),
  });

  const canSubmit =
    Number(quantity) > 0 &&
    (mode === "CATALOG"
      ? Boolean(selectedId)
      : Boolean(customName.trim() && customUnit.trim()));

  // Open by default while the list is empty, otherwise behind the button
  const formVisible = showForm || (!isLoading && (items?.length ?? 0) === 0);

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>
          {isFabric ? "أنواع الأقمشة المعتمدة" : "إكسسوارات الطلب"} (
          {items?.length ?? 0})
        </Text>
        <Pressable style={styles.addBtn} onPress={() => setShowForm((v) => !v)}>
          <Ionicons
            name={showForm ? "close-circle-outline" : "add-circle-outline"}
            size={16}
            color={colors.primary}
          />
          <Text style={styles.addBtnText}>
            {isFabric ? "إضافة نوع قماش" : "إضافة إكسسوار"}
          </Text>
        </Pressable>
      </View>

      {formVisible ? (
        <View style={styles.formCard}>
          <View style={styles.segment}>
            {(["CATALOG", "CUSTOM"] as const).map((m) => (
              <Pressable
                key={m}
                style={[
                  styles.segmentItem,
                  mode === m && styles.segmentItemActive,
                ]}
                onPress={() => setMode(m)}
              >
                <Text
                  style={[
                    styles.segmentText,
                    mode === m && styles.segmentTextActive,
                  ]}
                >
                  {m === "CATALOG" ? "من المستودع" : "خاص بالطلب"}
                </Text>
              </Pressable>
            ))}
          </View>

          {mode === "CATALOG" ? (
            <>
              <View style={styles.chipWrap}>
                {(catalog ?? []).map((m) => {
                  const sel = m.id === selectedId;
                  return (
                    <Pressable
                      key={m.id}
                      style={[styles.chip, sel && styles.chipSel]}
                      onPress={() => setSelectedId(m.id)}
                    >
                      <Text
                        style={[styles.chipText, sel && styles.chipTextSel]}
                      >
                        {m.name} ({m.currentStock} {m.unit})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.switchLabel}>خصم الكمية من المستودع</Text>
                <Switch value={deduct} onValueChange={setDeduct} />
              </View>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder={`اسم ال${kindLabel}`}
                placeholderTextColor={colors.textMuted}
                value={customName}
                onChangeText={setCustomName}
                textAlign="right"
              />
              <View style={styles.row}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="اللون"
                  placeholderTextColor={colors.textMuted}
                  value={customColor}
                  onChangeText={setCustomColor}
                  textAlign="right"
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="الوحدة"
                  placeholderTextColor={colors.textMuted}
                  value={customUnit}
                  onChangeText={setCustomUnit}
                  textAlign="right"
                />
              </View>
            </>
          )}

          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="الكمية"
              placeholderTextColor={colors.textMuted}
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="numeric"
              textAlign="right"
            />
            <TextInput
              style={[styles.input, { flex: 2 }]}
              placeholder="ملاحظة (اختياري)"
              placeholderTextColor={colors.textMuted}
              value={note}
              onChangeText={setNote}
              textAlign="right"
            />
          </View>

          <View style={styles.photoRow}>
            {photoUri ? (
              <View>
                <Image source={{ uri: photoUri }} style={styles.preview} />
                <Pressable
                  style={styles.previewRemove}
                  onPress={() => setPhotoUri(null)}
                  hitSlop={8}
                >
                  <Ionicons name="close" size={12} color="#fff" />
                </Pressable>
              </View>
            ) : null}
            <Pressable
              style={styles.photoBtn}
              onPress={async () => {
                const uri = await pickPhoto();
                if (uri) setPhotoUri(uri);
              }}
            >
              <Ionicons
                name="camera-outline"
                size={18}
                color={colors.textMuted}
              />
              <Text style={styles.photoBtnText}>
                {photoUri ? "تغيير الصورة" : `صورة ال${kindLabel} (اختياري)`}
              </Text>
            </Pressable>
          </View>

          <Pressable
            style={[
              styles.submit,
              (!canSubmit || add.isPending) && { opacity: 0.5 },
            ]}
            disabled={!canSubmit || add.isPending}
            onPress={() => add.mutate()}
          >
            <Text style={styles.submitText}>
              {add.isPending ? "جاري الإضافة..." : "إضافة للطلب"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        (items ?? []).map((om) => (
          <View key={om.id} style={styles.itemCard}>
            <View style={styles.itemTop}>
              <Text style={styles.itemTitle}>
                {om.material?.name ?? om.customName}
                {om.material?.color || om.customColor
                  ? ` (${om.material?.color ?? om.customColor})`
                  : ""}
              </Text>
              <View style={styles.qtyPill}>
                <Text style={styles.qtyPillText}>
                  {om.quantity} {om.unit}
                </Text>
              </View>
            </View>

            {om.note ? (
              <View style={styles.specBox}>
                <Text style={styles.specLabel}>المواصفات والملاحظات</Text>
                <Text style={styles.specText}>{om.note}</Text>
              </View>
            ) : null}

            <PhotoGallery
              entityType="ORDER_MATERIAL"
              entityId={om.id}
              label="صورة"
            />
          </View>
        ))
      )}
    </View>
  );
}
