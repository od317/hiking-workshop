import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ScreenHeader";
import { Customer, OrderDetail, OrderSummary } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { pickPhoto } from "@/lib/pick-photo";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/new-order.styles";
import { colors } from "@/styles/theme";
import { KeyboardBottomBar } from "@/components/keyboard-bottom-bar";
import { OrderSheetScanButton } from "@/components/order-sheet-scan-button";
import { scanDebug, scanDebugError } from "@/lib/scan/scan-debug";
import {
  takePendingModelScan,
  type PendingModelScan,
  type ReviewableScanResult,
} from "@/lib/scan/scan-draft";

const MAX_PHOTOS = 10;
const SCREEN_PADDING = 16;
const GRID_GAP = 10;

const SEASON_PRESETS = [
  "شتوي 1",
  "شتوي 2",
  "صيفي 1",
  "صيفي 2",
  "ربيعي",
  "خريفي",
];

export default function NewOrderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    sourceOrderId?: string;
    sourceOrderNumber?: string;
    title?: string;
    season?: string;
    customerId?: string;
  }>();
  const prefilledRef = useRef(false);
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - SCREEN_PADDING * 2 - GRID_GAP * 2 - 30) / 3);

  const [customerId, setCustomerId] = useState<string | null>(null);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [title, setTitle] = useState("");
  const [season, setSeason] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [scanDraft, setScanDraft] = useState<PendingModelScan | null>(null);

  useFocusEffect(
    useCallback(() => {
      const pendingScan = takePendingModelScan();
      if (pendingScan) {
        scanDebug("model.scan-draft-restored", {
          markedCount: pendingScan.result.marked.length,
          selectedMatrixCount: pendingScan.selections.selectedMatrixIds.length,
          selectedAccessoryCount:
            pendingScan.selections.selectedAccessoryIds.length,
        });
        setScanDraft(pendingScan);
      }
    }, []),
  );

  // Repeated model state
  const [isRepeatedModel, setIsRepeatedModel] = useState(false);
  const [sourceOrderId, setSourceOrderId] = useState<string | null>(null);
  const [repeatNote, setRepeatNote] = useState("");
  useEffect(() => {
    if (prefilledRef.current || !params.sourceOrderId) return;
    prefilledRef.current = true;
    setIsRepeatedModel(true);
    setSourceOrderId(params.sourceOrderId);
    if (params.customerId) setCustomerId(params.customerId);
    if (params.title) setTitle(params.title);
    if (params.season) setSeason(params.season);
  }, [params.sourceOrderId, params.customerId, params.title, params.season]);
  const { data: customers } = useQuery({
    queryKey: ["customers"],
    queryFn: () => apiFetch<Customer[]>("/customers"),
  });

  const { data: existingOrders = [] } = useQuery({
    queryKey: ["orders", "repeat-options"],
    queryFn: () => apiFetch<OrderSummary[]>("/orders"),
  });

  const createCustomer = useMutation({
    mutationFn: () =>
      apiFetch<Customer>("/customers", {
        method: "POST",
        body: {
          name: newCustomerName.trim(),
          phone: newCustomerPhone.trim() || undefined,
        },
      }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["customers"] });
      setCustomerId(created.id);
      setNewCustomerName("");
      setNewCustomerPhone("");
    },
    onError: (err) => {
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر إضافة الزبون",
      );
    },
  });

  const createOrder = useMutation({
    mutationFn: async () => {
      if (scanDraft) {
        scanDebug("model.create-started", {
          selectedMatrixCount: scanDraft.selections.selectedMatrixIds.length,
          selectedAccessoryCount:
            scanDraft.selections.selectedAccessoryIds.length,
        });
      }
      const order = await apiFetch<OrderDetail>("/orders", {
        method: "POST",
        body: {
          customerId,
          sourceOrderId: isRepeatedModel ? sourceOrderId : null,
          repeatNote: isRepeatedModel ? repeatNote.trim() || null : null,
          title: title.trim() || undefined,
          season: season.trim() || undefined,
          note: note.trim() || undefined,
        },
      });

      // Photos are optional and need an existing order to attach to.
      // If some fail, the order is still created.
      let failed = 0;
      for (const uri of photos) {
        try {
          await uploadAttachment(uri, "ORDER", order.id);
        } catch {
          failed += 1;
        }
      }
      return { order, failed };
    },
    onSuccess: ({ order, failed }) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["models"] });
      qc.invalidateQueries({ queryKey: ["model-detail"] });
      if (failed > 0) {
        Alert.alert("تم إنشاء الطلب", `لكن تعذر رفع ${failed} من الصور.`);
      }
      if (scanDraft) {
        scanDebug("model.create-succeeded", {
          failedPhotoUploads: failed,
        });
      }
      if (scanDraft) {
        router.replace(
          `/(app)/orders/${order.id}/scan-review?mode=order&result=${encodeURIComponent(
            JSON.stringify(scanDraft.result),
          )}&draft=${encodeURIComponent(
            JSON.stringify(scanDraft.selections),
          )}` as any,
        );
      } else {
        router.replace(`/(app)/orders/${order.id}`);
      }
    },
    onError: (err) => {
      if (scanDraft) scanDebugError("model.create-failed", err);
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر إنشاء الطلب",
      );
    },
  });

  const addPhoto = async () => {
    const uri = await pickPhoto();
    if (uri) setPhotos((p) => [...p, uri]);
  };

  const openScanReview = (result: ReviewableScanResult) => {
    scanDebug("review.navigation-requested", {
      verdict: result.verdict,
      markedCount: result.marked.length,
      unsureCount: result.unsure.length,
    });
    router.push(
      `/(app)/orders/scan-model/scan-review?mode=new-model&result=${encodeURIComponent(
        JSON.stringify(result),
      )}` as any,
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={
          params.sourceOrderNumber
            ? `طلب من موديل #${params.sourceOrderNumber}`
            : "طلب جديد"
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* CUSTOMER */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>الزبون</Text>
          <View style={styles.chipWrap}>
            {(customers ?? []).map((c) => {
              const selected = c.id === customerId;
              return (
                <Pressable
                  key={c.id}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => setCustomerId(c.id)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextSelected,
                    ]}
                  >
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.subLabel}>أو أضف زبون جديد سريعاً:</Text>
          <View style={styles.inlineRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="اسم الزبون"
              placeholderTextColor={colors.textMuted}
              value={newCustomerName}
              onChangeText={setNewCustomerName}
              textAlign="right"
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="الهاتف (اختياري)"
              placeholderTextColor={colors.textMuted}
              value={newCustomerPhone}
              onChangeText={setNewCustomerPhone}
              keyboardType="phone-pad"
              textAlign="right"
            />
            <Pressable
              style={[
                styles.smallBtn,
                (!newCustomerName.trim() || createCustomer.isPending) && {
                  opacity: 0.5,
                },
              ]}
              disabled={!newCustomerName.trim() || createCustomer.isPending}
              onPress={() => createCustomer.mutate()}
            >
              <Text style={styles.smallBtnText}>إضافة</Text>
            </Pressable>
          </View>
        </View>

        {/* REPEATED MODEL */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>موديل مكرر</Text>
            <Pressable
              style={[styles.chip, isRepeatedModel && styles.chipSelected]}
              onPress={() => {
                setIsRepeatedModel((prev) => {
                  const next = !prev;
                  if (!next) {
                    setSourceOrderId(null);
                    setRepeatNote("");
                  }
                  return next;
                });
              }}
            >
              <Text
                style={[
                  styles.chipText,
                  isRepeatedModel && styles.chipTextSelected,
                ]}
              >
                {isRepeatedModel ? "مفعّل" : "إضافة كموديل مكرر"}
              </Text>
            </Pressable>
          </View>

          {isRepeatedModel ? (
            <>
              <Text style={styles.subLabel}>اختر الموديل الأصلي:</Text>
              <View style={styles.chipWrap}>
                {existingOrders.map((o) => {
                  const selected = o.id === sourceOrderId;
                  return (
                    <Pressable
                      key={o.id}
                      style={[styles.chip, selected && styles.chipSelected]}
                      onPress={() => setSourceOrderId(o.id)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {o.orderNumber}
                        {o.title ? ` - ${o.title}` : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {sourceOrderId ? (
                <Text style={styles.subLabel}>
                  موديل مكرر للمرة{" "}
                  {existingOrders.filter(
                    (o) => o.sourceOrder?.id === sourceOrderId,
                  ).length + 1}{" "}
                  عن الموديل رقم{" "}
                  {existingOrders.find((o) => o.id === sourceOrderId)
                    ?.orderNumber ?? ""}
                </Text>
              ) : null}

              <TextInput
                style={styles.input}
                placeholder="ملاحظة التكرار (اختياري)..."
                placeholderTextColor={colors.textMuted}
                value={repeatNote}
                onChangeText={setRepeatNote}
                textAlign="right"
              />
            </>
          ) : null}
        </View>

        {/* TITLE & SEASON */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>تفاصيل الطلب</Text>
          <TextInput
            style={styles.input}
            placeholder="عنوان الموديل (مثال: قميص أبيض صيفي)"
            placeholderTextColor={colors.textMuted}
            value={title}
            onChangeText={setTitle}
            textAlign="right"
          />

          <Text style={styles.subLabel}>الموسم (اختياري):</Text>
          <TextInput
            style={styles.input}
            placeholder="مثال: شتوي 1"
            placeholderTextColor={colors.textMuted}
            value={season}
            onChangeText={setSeason}
            textAlign="right"
          />
          <View style={styles.chipWrap}>
            {SEASON_PRESETS.map((preset) => {
              const selected = season.trim() === preset;
              return (
                <Pressable
                  key={preset}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => setSeason(selected ? "" : preset)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextSelected,
                    ]}
                  >
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* MATERIALS SHEET */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>خامات الموديل</Text>
          <Text style={styles.desc}>
            امسح ورقة المواد وراجع الاختيارات الآن. بعد إنشاء الموديل ستتمكن من
            فتح نماذج الخامات معبأة بهذه البيانات.
          </Text>
          <OrderSheetScanButton onScanResult={openScanReview} />
          {scanDraft ? (
            <View style={styles.sectionHeader}>
              <Text style={styles.desc}>
                تمت مراجعة الورقة وستُستخدم بعد إنشاء الموديل.
              </Text>
              <Pressable
                onPress={() => {
                  scanDebug("model.scan-draft-cleared");
                  setScanDraft(null);
                }}
              >
                <Text style={[styles.desc, { color: colors.primary }]}>
                  إلغاء المسح
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* PHOTOS */}
        <View style={{ gap: 10 }}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>صور الموديل</Text>
            <Text style={styles.countText}>{photos.length} مرفقات</Text>
          </View>
          <Text style={styles.desc}>
            أضف صوراً توضيحية للقماش والموديل المطلوب تصنيعه
          </Text>

          <View style={styles.photoGrid}>
            {photos.map((uri, i) => (
              <View
                key={`${uri}-${i}`}
                style={[styles.photoWrap, { width: tile, height: tile }]}
              >
                <Image
                  source={{ uri }}
                  style={styles.photoImg}
                  resizeMode="cover"
                />
                <Pressable
                  style={styles.removeBtn}
                  hitSlop={8}
                  onPress={() =>
                    setPhotos((p) => p.filter((_, idx) => idx !== i))
                  }
                >
                  <Ionicons name="close" size={16} color="#1f2937" />
                </Pressable>
              </View>
            ))}

            {photos.length < MAX_PHOTOS ? (
              <Pressable
                style={[styles.addTile, { width: tile, height: tile }]}
                onPress={addPhoto}
              >
                <View style={styles.addIconCircle}>
                  <Ionicons
                    name="camera-outline"
                    size={22}
                    color={colors.primary}
                  />
                </View>
                <Text style={styles.addText}>إضافة صورة</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* NOTES */}
        <View style={{ gap: 10 }}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>ملاحظات أولية</Text>
            <View style={styles.optionalPill}>
              <Text style={styles.optionalText}>اختياري</Text>
            </View>
          </View>
          <View style={styles.notesCard}>
            <TextInput
              style={styles.notesInput}
              placeholder="أضف أي تفاصيل أو ملاحظات عن الموديل وخاماته..."
              placeholderTextColor={colors.textMuted}
              multiline
              value={note}
              onChangeText={setNote}
              textAlign="right"
            />
            <View style={styles.notesFooter}>
              <Ionicons
                name="document-text-outline"
                size={18}
                color={colors.textMuted}
              />
              <Text style={styles.charCount}>{note.length} حرف</Text>
            </View>
          </View>
        </View>

        {/* INFO */}
        <View style={styles.infoCard}>
          <Ionicons name="hammer-outline" size={20} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.infoTitle}>جاهزية البدء بالورشة</Text>
            <Text style={styles.infoText}>
              ينشئ هذا الإجراء بطاقة تسجيل رسمية داخل خط الإنتاج، لتتمكن لاحقاً
              من تعيين الفني ومتابعة المراحل التنفيذية خطوة بخطوة.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* BOTTOM BAR */}
      <KeyboardBottomBar style={styles.bottomBar}>
        <Pressable
          style={[
            styles.createBtn,
            (!customerId || createOrder.isPending) && { opacity: 0.5 },
          ]}
          disabled={!customerId || createOrder.isPending}
          onPress={() => createOrder.mutate()}
        >
          {createOrder.isPending ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.createText}>إنشاء الطلب</Text>
          )}
        </Pressable>
        <Pressable
          style={styles.cancelBtn}
          disabled={createOrder.isPending}
          onPress={() => router.back()}
        >
          <Ionicons name="close" size={22} color={colors.textPrimary} />
        </Pressable>
      </KeyboardBottomBar>
    </View>
  );
}
