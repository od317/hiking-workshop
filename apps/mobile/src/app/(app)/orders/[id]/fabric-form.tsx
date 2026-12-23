import { useEffect, useMemo, useRef, useState } from "react";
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
  OrderDetail,
  OrderMaterial,
  ProductionBoard,
} from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/fabric-form.styles";
import { colors, spacing } from "@/styles/theme";
import { readScanFormPrefill } from "@/lib/scan/scan-draft";
import { scanDebug, scanDebugError } from "@/lib/scan/scan-debug";
import {
  ColorLinkDropdown,
  ColorLinkGroup,
} from "@/components/color-link-dropdown";

const DEFAULT_SIZES = ["L", "M", "S", "XL", "XXL"];
const MAX_NOTE_LENGTH = 250;

const SUGGESTED_NOTES = [
  "مراجعة الياقة",
  "مطابق للجدول القياسي",
  "زيادة خياطة 1.5 سم",
];

const COMMON_COLORS = ["اسود", "بيج", "أبيض", "كحلي", "رمادي", "أحمر"];

const COLOR_SWATCHES: Record<string, string> = {
  اسود: "#1E293B",
  أسود: "#1E293B",
  الاسود: "#1E293B",
  الأسود: "#1E293B",
  بيج: "#D6C3A5",
  البيج: "#D6C3A5",
  ابيض: "#FFFFFF",
  أبيض: "#FFFFFF",
  الابيض: "#FFFFFF",
  الأبيض: "#FFFFFF",
  كحلي: "#1E3A8A",
  الكحلي: "#1E3A8A",
  رمادي: "#6B7280",
  الرمادي: "#6B7280",
  احمر: "#DC2626",
  أحمر: "#DC2626",
  الاحمر: "#DC2626",
  الأحمر: "#DC2626",
};

function getSwatchColor(name: string) {
  return COLOR_SWATCHES[name.trim()] ?? colors.primary;
}

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

function decimalOnly(v: string) {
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

function isMeterUnit(unit?: string | null) {
  const u = (unit ?? "متر").trim().toLowerCase();
  return u === "متر" || u === "meter" || u === "meters" || u === "m";
}

type ConsumptionUnit = "base" | "cm";

interface SizeEntry {
  size: string;
  quantity: string;
  perPiece: string;
}

interface ColorDraft {
  id: string;
  color: string;
  width: string;
  height: string;
  edgeSpace: string;
  pieceCount: string;
  materialVariantId: string | null;
  consumptionUnit: ConsumptionUnit;
  defaultPerPiece: string;
  sizes: SizeEntry[];
  existingAttachmentId: string | null;
  existingPhotoUrl: string | null;
  pendingUris: string[];
  linkedBreakdownIds: string[];
}

function createEmptyDraft(id: string): ColorDraft {
  return {
    id,
    color: "",
    width: "",
    height: "",
    edgeSpace: "",
    pieceCount: "",
    materialVariantId: null,
    consumptionUnit: "base",
    defaultPerPiece: "",
    sizes: DEFAULT_SIZES.map((s) => ({
      size: s,
      quantity: "",
      perPiece: "",
    })),
    existingAttachmentId: null,
    existingPhotoUrl: null,
    pendingUris: [],
    linkedBreakdownIds: [],
  };
}

function createPrefilledDrafts(
  breakdowns: { color: string; size: string; quantity: number }[] = [],
): ColorDraft[] {
  const byColor = new Map<string, SizeEntry[]>();
  for (const breakdown of breakdowns) {
    if (
      !breakdown.color.trim() ||
      !breakdown.size.trim() ||
      !Number.isFinite(breakdown.quantity) ||
      breakdown.quantity <= 0
    ) {
      continue;
    }
    const sizes = byColor.get(breakdown.color) ?? [];
    sizes.push({
      size: breakdown.size,
      quantity: String(breakdown.quantity),
      perPiece: "",
    });
    byColor.set(breakdown.color, sizes);
  }

  const drafts = [...byColor.entries()].map(([color, sizes], index) => ({
    ...createEmptyDraft(`scan-${index}`),
    color,
    sizes,
  }));
  return drafts.length ? drafts : [createEmptyDraft("draft-0")];
}
function draftIdentityKey(d: {
  color: string;
  width?: string | number | null;
  height?: string | number | null;
}) {
  const c = d.color.trim().toLowerCase();
  const w = d.width != null && String(d.width).trim() ? Number(d.width) : "";
  const h = d.height != null && String(d.height).trim() ? Number(d.height) : "";
  return `${c}|${w}|${h}`;
}

function toBaseUnit(raw: string, unitMode: ConsumptionUnit): number {
  const n = Number(raw);
  if (!n || n <= 0) return 0;
  return unitMode === "cm" ? round3(n / 100) : round3(n);
}

function computeDraftReservedBase(draft: ColorDraft): number {
  let sum = 0;
  for (const s of draft.sizes) {
    const pieces = Number(s.quantity) || 0;
    if (pieces <= 0) continue;
    const raw = s.perPiece.trim() || draft.defaultPerPiece.trim();
    const perPieceBase = toBaseUnit(raw, draft.consumptionUnit);
    if (perPieceBase > 0) {
      sum += pieces * perPieceBase;
    }
  }
  return round3(sum);
}

function getAttachmentUrl(att?: { id: string; url?: string } | null) {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  return `${API_URL}/attachments/${att.id}/file`;
}

export default function FabricFormScreen() {
  const {
    id: orderId,
    materialId,
    color: focusColorParam,
    scanDraft: rawScanDraft,
  } = useLocalSearchParams<{
    id: string;
    materialId?: string;
    color?: string;
    scanDraft?: string;
  }>();

  const isEdit = Boolean(materialId);
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const initialLinkedIdsRef = useRef<Set<string>>(new Set());
  const [scanPrefill] = useState(() =>
    readScanFormPrefill(
      typeof rawScanDraft === "string" ? rawScanDraft : undefined,
      isEdit,
    ),
  );
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [linksHydrated, setLinksHydrated] = useState(false);

  const { data: accessories = [], isFetched: accessoriesFetched } = useQuery({
    queryKey: ["order-materials", orderId, "ACCESSORY"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=ACCESSORY`),
    enabled: Boolean(orderId),
  });

  const [fabricName, setFabricName] = useState(
    scanPrefill.draft?.fabricName ?? "",
  );
  const [selectedCatalogId, setSelectedCatalogId] = useState<string | null>(
    null,
  );
  const [drafts, setDrafts] = useState<ColorDraft[]>(() =>
    createPrefilledDrafts(scanPrefill.draft?.breakdowns),
  );
  const [activeIdx, setActiveIdx] = useState(0);
  const [newSizeInput, setNewSizeInput] = useState("");
  const [note, setNote] = useState("");
  const [colorModalOpen, setColorModalOpen] = useState(false);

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

  const { data: fabrics = [], isLoading: fabricsLoading } = useQuery({
    queryKey: ["order-materials", orderId, "FABRIC"],
    queryFn: () =>
      apiFetch<OrderMaterial[]>(`/orders/${orderId}/materials?kind=FABRIC`),
    enabled: Boolean(orderId),
  });

  const { data: catalogFabrics = [] } = useQuery({
    queryKey: ["materials", "FABRIC"],
    queryFn: () => apiFetch<Material[]>(`/materials?kind=FABRIC`),
  });

  const { data: board } = useQuery({
    queryKey: ["production", orderId],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${orderId}/production`),
    enabled: Boolean(orderId),
  });

  const cutMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of board?.lines ?? []) {
      map.set(
        `${l.color.trim().toLowerCase()}|${l.size.trim().toLowerCase()}`,
        l.cutQty,
      );
    }
    return map;
  }, [board]);

  const targetMaterial = useMemo(
    () =>
      materialId ? (fabrics.find((f) => f.id === materialId) ?? null) : null,
    [fabrics, materialId],
  );

  const selectedWarehouseFabric = useMemo(
    () => catalogFabrics.find((m) => m.id === selectedCatalogId) ?? null,
    [catalogFabrics, selectedCatalogId],
  );

  useEffect(() => {
    if (!isEdit || !targetMaterial || hydrated) return;

    setFabricName(
      targetMaterial.material?.name ?? targetMaterial.customName ?? "",
    );
    setSelectedCatalogId(targetMaterial.materialId ?? null);
    setNote(targetMaterial.note ?? "");

    // Group breakdowns by (color, width, height) so multiple dimensions of the same color stay distinct
    const byEntry = new Map<string, ColorDraft>();
    for (const b of targetMaterial.breakdowns ?? []) {
      const clean = b.color.trim();
      const key = draftIdentityKey({
        color: clean,
        width: b.width,
        height: b.height,
      });

      const existing = byEntry.get(key) ?? {
        id: `edit-${byEntry.size}`,
        color: clean,
        width: b.width != null ? String(b.width) : "",
        height: b.height != null ? String(b.height) : "",
        edgeSpace: b.edgeSpace != null ? String(b.edgeSpace) : "",
        pieceCount: b.pieceCount != null ? String(b.pieceCount) : "",
        materialVariantId: null,
        consumptionUnit: "base" as ConsumptionUnit,
        defaultPerPiece: "",
        sizes: [],
        existingAttachmentId: null,
        existingPhotoUrl: null,
        pendingUris: [],
        linkedBreakdownIds: [],
      };

      const perPieceNum =
        b.qtyPerPiece != null && Number(b.qtyPerPiece) > 0
          ? Number(b.qtyPerPiece)
          : b.stockUsedQty != null && Number(b.quantity) > 0
            ? round3(Number(b.stockUsedQty) / Number(b.quantity))
            : null;

      existing.sizes.push({
        size: b.size ?? "",
        quantity: String(b.quantity),
        perPiece: perPieceNum != null ? String(perPieceNum) : "",
      });

      if (!existing.defaultPerPiece && perPieceNum != null) {
        existing.defaultPerPiece = String(perPieceNum);
      }
      if (!existing.edgeSpace && b.edgeSpace != null) {
        existing.edgeSpace = String(b.edgeSpace);
      }
      if (!existing.existingAttachmentId && b.attachmentId) {
        existing.existingAttachmentId = b.attachmentId;
        existing.existingPhotoUrl = getAttachmentUrl(b.attachment);
      }
      if (!existing.defaultPerPiece && perPieceNum != null) {
        existing.defaultPerPiece = String(perPieceNum);
      }
      if (!existing.edgeSpace && b.edgeSpace != null) {
        existing.edgeSpace = String(b.edgeSpace);
      }
      if (!existing.pieceCount && b.pieceCount != null) {
        existing.pieceCount = String(b.pieceCount);
      }
      if (!existing.existingAttachmentId && b.attachmentId) {
        existing.existingAttachmentId = b.attachmentId;
        existing.existingPhotoUrl = getAttachmentUrl(b.attachment);
      }
      const bAny = b as unknown as {
        materialVariantId?: string | null;
        materialVariant?: {
          attachment?: { id: string; url?: string } | null;
        } | null;
      };
      if (bAny.materialVariantId) {
        existing.materialVariantId = bAny.materialVariantId;
        if (!existing.existingPhotoUrl && bAny.materialVariant?.attachment) {
          existing.existingPhotoUrl = getAttachmentUrl(
            bAny.materialVariant.attachment,
          );
        }
      }
      byEntry.set(key, existing);
    }

    const loadedDrafts = [...byEntry.values()];
    if (loadedDrafts.length > 0) {
      setDrafts(loadedDrafts);
      if (focusColorParam) {
        const targetLower = decodeURIComponent(focusColorParam)
          .trim()
          .toLowerCase();
        const foundIdx = loadedDrafts.findIndex(
          (d) => d.color.toLowerCase() === targetLower,
        );
        if (foundIdx !== -1) setActiveIdx(foundIdx);
      }
    }

    setHydrated(true);
  }, [isEdit, targetMaterial, focusColorParam, hydrated]);

  useEffect(() => {
    if (scanPrefill.error) {
      Alert.alert("تعذر تعبئة النموذج", scanPrefill.error);
    }
  }, [scanPrefill.error]);

  const allAccessoryVariants = useMemo(() => {
    return accessories.flatMap((om) =>
      (om.breakdowns ?? []).map((b) => ({
        breakdown: b,
        materialName: om.material?.name ?? om.customName ?? "إكسسوار",
        unit: om.unit,
      })),
    );
  }, [accessories]);

  const activeDraft = drafts[activeIdx] ?? drafts[0];

  const accessoryGroups = useMemo<ColorLinkGroup[]>(() => {
    return accessories
      .filter((om) => (om.breakdowns ?? []).length > 0)
      .map((om) => ({
        id: om.id,
        title: om.material?.name ?? om.customName ?? "إكسسوار",
        options: (om.breakdowns ?? []).map((b) => {
          const bClothList = b.clothColors?.length
            ? b.clothColors
            : b.clothColor
              ? [b.clothColor]
              : [];

          const otherDraftMatch = drafts.find(
            (d, idx) =>
              idx !== activeIdx && d.linkedBreakdownIds.includes(b.id),
          );

          const draftColorLowers = new Set(
            drafts.map((d) => d.color.trim().toLowerCase()).filter(Boolean),
          );

          const externalCloth = bClothList.find(
            (cc) => !draftColorLowers.has(cc.trim().toLowerCase()),
          );

          const meta = otherDraftMatch
            ? `محدد لـ ${otherDraftMatch.color || "لون آخر"}`
            : externalCloth
              ? `مرتبط بـ ${externalCloth}`
              : null;

          return {
            id: b.id,
            label: b.color,
            meta,
          };
        }),
      }));
  }, [accessories, drafts, activeIdx]);

  useEffect(() => {
    if (!isEdit || !hydrated || !accessoriesFetched || linksHydrated) return;

    const initialSet = new Set<string>();
    setDrafts((prev) =>
      prev.map((d) => {
        const colorLower = d.color.trim().toLowerCase();
        const linked = allAccessoryVariants
          .filter((v) => {
            const list = v.breakdown.clothColors?.length
              ? v.breakdown.clothColors
              : v.breakdown.clothColor
                ? [v.breakdown.clothColor]
                : [];
            return list.some((c) => c.trim().toLowerCase() === colorLower);
          })
          .map((v) => v.breakdown.id);
        for (const id of linked) initialSet.add(id);
        return { ...d, linkedBreakdownIds: linked };
      }),
    );

    initialLinkedIdsRef.current = initialSet;
    setLinksHydrated(true);
  }, [
    isEdit,
    hydrated,
    accessoriesFetched,
    linksHydrated,
    allAccessoryVariants,
  ]);

  const updateActiveDraft = (updater: (prev: ColorDraft) => ColorDraft) => {
    setDrafts((prev) =>
      prev.map((d, idx) => (idx === activeIdx ? updater(d) : d)),
    );
  };

  const handleAddAnotherColor = () => {
    if (!activeDraft.color.trim()) {
      Alert.alert(
        "أدخل اللون",
        "يرجى إدخال اسم اللون الحالي قبل إضافة لون آخر",
      );
      return;
    }
    const nextId = `draft-${Date.now()}`;
    setDrafts((prev) => [...prev, createEmptyDraft(nextId)]);
    setActiveIdx(drafts.length);
  };

  const handleRemoveDraftColor = (idx: number) => {
    if (drafts.length <= 1) return;
    const target = drafts[idx];
    const hasCut = target.sizes.some(
      (s) =>
        (cutMap.get(
          `${target.color.trim().toLowerCase()}|${s.size.trim().toLowerCase()}`,
        ) ?? 0) > 0,
    );
    if (hasCut) {
      Alert.alert("لا يمكن الحذف", "تم قص قطع من هذا اللون");
      return;
    }
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
    setActiveIdx((curr) => (curr >= idx ? Math.max(0, curr - 1) : curr));
  };

  const pickImages = async (fromCamera: boolean) => {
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
      updateActiveDraft((d) => ({
        ...d,
        pendingUris: [...d.pendingUris, ...uris],
      }));
    }
  };

  const openPhotoSourceMenu = () => {
    Keyboard.dismiss();
    Alert.alert("صورة اللون", "اختر المصدر", [
      { text: "اختيار من المعرض", onPress: () => pickImages(false) },
      { text: "التقاط بالكاميرا", onPress: () => pickImages(true) },
      { text: "إلغاء", style: "cancel" },
    ]);
  };

  const handleAddSize = () => {
    const clean = newSizeInput.trim();
    if (!clean) return;
    if (
      activeDraft.sizes.some(
        (s) => s.size.toLowerCase() === clean.toLowerCase(),
      )
    ) {
      Alert.alert("المقاس موجود", "هذا المقاس مضاف مسبقاً");
      return;
    }
    updateActiveDraft((d) => ({
      ...d,
      sizes: [
        ...d.sizes,
        {
          size: clean,
          quantity: "",
          perPiece: d.defaultPerPiece.trim(),
        },
      ],
    }));
    setNewSizeInput("");
  };

  const handleRemoveSize = (sizeIdx: number) => {
    const target = activeDraft.sizes[sizeIdx];
    const cutQty =
      cutMap.get(
        `${activeDraft.color.trim().toLowerCase()}|${target.size.trim().toLowerCase()}`,
      ) ?? 0;
    if (cutQty > 0) {
      Alert.alert("لا يمكن الحذف", `تم قص ${cutQty} قطعة من هذا المقاس`);
      return;
    }
    updateActiveDraft((d) => ({
      ...d,
      sizes: d.sizes.filter((_, i) => i !== sizeIdx),
    }));
  };

  const toggleAccessoryLinkForActiveColor = (breakdownId: string) => {
    updateActiveDraft((d) => {
      const exists = d.linkedBreakdownIds.includes(breakdownId);
      return {
        ...d,
        linkedBreakdownIds: exists
          ? d.linkedBreakdownIds.filter((id) => id !== breakdownId)
          : [...d.linkedBreakdownIds, breakdownId],
      };
    });
  };

  const appendSuggestedNote = (suggestion: string) => {
    setNote((prev) => {
      const trimmed = prev.trim();
      const next = trimmed ? `${trimmed}، ${suggestion}` : suggestion;
      return next.slice(0, MAX_NOTE_LENGTH);
    });
  };

  const switchDraftUnit = (nextUnit: ConsumptionUnit) => {
    updateActiveDraft((d) => {
      if (d.consumptionUnit === nextUnit) return d;
      const factor = nextUnit === "cm" ? 100 : 0.01;
      const convert = (raw: string) => {
        const n = Number(raw);
        if (!raw.trim() || Number.isNaN(n) || n <= 0) return raw;
        return String(round3(n * factor));
      };
      return {
        ...d,
        consumptionUnit: nextUnit,
        defaultPerPiece: convert(d.defaultPerPiece),
        sizes: d.sizes.map((s) => ({
          ...s,
          perPiece: convert(s.perPiece),
        })),
      };
    });
  };

  const applyDefaultConsumptionToAllSizes = () => {
    const val = activeDraft.defaultPerPiece.trim();
    if (!val) return;
    updateActiveDraft((d) => ({
      ...d,
      sizes: d.sizes.map((s) => ({ ...s, perPiece: val })),
    }));
  };

  const saveFabric = useMutation({
    mutationFn: async () => {
      const cleanName = fabricName.trim();
      if (!cleanName) throw new Error("يرجى إدخال اسم القماش");

      const stockUnit =
        selectedWarehouseFabric?.unit ?? targetMaterial?.unit ?? "متر";
      const deductMetersFromStock = isMeterUnit(stockUnit);

      const seenEntries = new Set<string>();
      const allBreakdowns: Array<{
        color: string;
        size: string;
        width?: number | null;
        height?: number | null;
        edgeSpace?: number | null;
        pieceCount?: number | null;
        quantity: number;
        qtyPerPiece?: number | null;
        stockUsedQty?: number | null;
        attachmentId: string | null;
        materialVariantId?: string | null;
      }> = [];

      const usageByVariant = new Map<string, number>();

      for (const d of drafts) {
        const cleanColor = d.color.trim();
        if (!cleanColor) throw new Error("يرجى إدخال اسم لكل لون مضاف");

        const widthNum = d.width.trim() ? Number(d.width) : null;
        const heightNum = d.height.trim() ? Number(d.height) : null;
        const edgeSpaceNum = d.edgeSpace.trim() ? Number(d.edgeSpace) : null;
        const pieceCountNum = d.pieceCount.trim()
          ? Math.round(Number(d.pieceCount))
          : null;

        const entryKey = draftIdentityKey({
          color: cleanColor,
          width: widthNum,
          height: heightNum,
        });
        if (seenEntries.has(entryKey)) {
          const dimLabel =
            widthNum || heightNum
              ? ` (${heightNum ?? "-"} × ${widthNum ?? "-"})`
              : "";
          throw new Error(`اللون "${cleanColor}"${dimLabel} مكرر بنفس الأبعاد`);
        }
        seenEntries.add(entryKey);

        const validSizes = d.sizes.filter(
          (s) => s.size.trim() && Number(s.quantity) > 0,
        );
        if (validSizes.length === 0) {
          throw new Error(
            `يرجى إدخال كمية لمقاس واحد على الأقل للون ${cleanColor}`,
          );
        }

        for (const s of validSizes) {
          const pieceQty = Number(s.quantity);

          const rawPerPiece = s.perPiece.trim() || d.defaultPerPiece.trim();
          const perPieceBase = toBaseUnit(rawPerPiece, d.consumptionUnit);
          const rowStockUsed =
            perPieceBase > 0 ? round3(pieceQty * perPieceBase) : null;

          if (
            deductMetersFromStock &&
            d.materialVariantId &&
            rowStockUsed &&
            rowStockUsed > 0
          ) {
            usageByVariant.set(
              d.materialVariantId,
              round3(
                (usageByVariant.get(d.materialVariantId) ?? 0) + rowStockUsed,
              ),
            );
          }

          allBreakdowns.push({
            color: cleanColor,
            size: s.size.trim(),
            width: widthNum && widthNum > 0 ? widthNum : null,
            height: heightNum && heightNum > 0 ? heightNum : null,
            edgeSpace:
              edgeSpaceNum != null && edgeSpaceNum >= 0 ? edgeSpaceNum : null,
            pieceCount:
              pieceCountNum != null && pieceCountNum >= 0
                ? pieceCountNum
                : null,
            quantity: pieceQty,
            qtyPerPiece: perPieceBase > 0 ? perPieceBase : null,
            stockUsedQty: rowStockUsed,
            attachmentId: d.existingAttachmentId,
            materialVariantId: d.materialVariantId,
          });
        }
      }

      const variantUsages = [...usageByVariant.entries()].map(
        ([variantId, quantity]) => ({ variantId, quantity }),
      );

      let savedMaterial: OrderMaterial;

      if (isEdit && targetMaterial) {
        savedMaterial = await apiFetch<OrderMaterial>(
          `/orders/${orderId}/materials/${targetMaterial.id}`,
          {
            method: "PATCH",
            body: {
              ...(selectedCatalogId && !targetMaterial.materialId
                ? { materialId: selectedCatalogId }
                : {}),
              ...(!targetMaterial.materialId ? { customName: cleanName } : {}),
              note: note.trim() || null,
              breakdowns: allBreakdowns,
              variantUsages,
            },
          },
        );
      } else {
        const sameFabric = fabrics.find(
          (f) =>
            (f.material?.name ?? f.customName ?? "").trim().toLowerCase() ===
            cleanName.toLowerCase(),
        );

        if (sameFabric) {
          const preserved = (sameFabric.breakdowns ?? [])
            .filter(
              (b) =>
                !seenEntries.has(
                  draftIdentityKey({
                    color: b.color,
                    width: b.width,
                    height: b.height,
                  }),
                ),
            )
            .map((b) => ({
              color: b.color,
              size: b.size,
              width: b.width != null ? Number(b.width) : null,
              height: b.height != null ? Number(b.height) : null,
              edgeSpace: b.edgeSpace != null ? Number(b.edgeSpace) : null,
              pieceCount: b.pieceCount != null ? Number(b.pieceCount) : null,
              quantity: Number(b.quantity),
              qtyPerPiece: b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null,
              stockUsedQty:
                b.stockUsedQty != null ? Number(b.stockUsedQty) : null,
              attachmentId: b.attachmentId ?? null,
              materialVariantId: b.materialVariantId ?? null,
            }));

          const mergedBreakdowns = [...preserved, ...allBreakdowns];
          const mergedUsage = new Map<string, number>();
          if (deductMetersFromStock) {
            for (const b of mergedBreakdowns) {
              if (b.materialVariantId && b.stockUsedQty && b.stockUsedQty > 0) {
                mergedUsage.set(
                  b.materialVariantId,
                  round3(
                    (mergedUsage.get(b.materialVariantId) ?? 0) +
                      b.stockUsedQty,
                  ),
                );
              }
            }
          }

          savedMaterial = await apiFetch<OrderMaterial>(
            `/orders/${orderId}/materials/${sameFabric.id}`,
            {
              method: "PATCH",
              body: {
                ...(selectedCatalogId && !sameFabric.materialId
                  ? { materialId: selectedCatalogId }
                  : {}),
                note: note.trim() || sameFabric.note || null,
                breakdowns: mergedBreakdowns,
                variantUsages: [...mergedUsage.entries()].map(
                  ([variantId, quantity]) => ({ variantId, quantity }),
                ),
              },
            },
          );
        } else {
          savedMaterial = await apiFetch<OrderMaterial>(
            `/orders/${orderId}/materials`,
            {
              method: "POST",
              body: selectedCatalogId
                ? {
                    kind: "FABRIC",
                    materialId: selectedCatalogId,
                    deductFromStock: true,
                    note: note.trim() || undefined,
                    breakdowns: allBreakdowns,
                    variantUsages,
                  }
                : {
                    kind: "FABRIC",
                    customName: cleanName,
                    unit: "متر",
                    note: note.trim() || undefined,
                    breakdowns: allBreakdowns,
                    variantUsages,
                  },
            },
          );
        }
      }

      // Upload first new local image per color draft
      for (const d of drafts) {
        if (d.pendingUris.length > 0) {
          try {
            const uploaded = (await uploadAttachment(
              d.pendingUris[0],
              "ORDER_MATERIAL",
              savedMaterial.id,
            )) as Attachment;
            await apiFetch(
              `/orders/${orderId}/materials/${savedMaterial.id}/color-image`,
              {
                method: "PATCH",
                body: { color: d.color.trim(), attachmentId: uploaded.id },
              },
            );
          } catch {
            // Keep saved fabric even if photo upload fails
          }
        }
      }

      // Sync accessory links across all color drafts
      const desiredColorsByBreakdown = new Map<string, string[]>();
      for (const d of drafts) {
        const c = d.color.trim();
        if (!c) continue;
        for (const bId of d.linkedBreakdownIds) {
          const list = desiredColorsByBreakdown.get(bId) ?? [];
          if (!list.some((x) => x.toLowerCase() === c.toLowerCase())) {
            list.push(c);
          }
          desiredColorsByBreakdown.set(bId, list);
        }
      }

      for (const v of allAccessoryVariants) {
        const currentList: string[] = v.breakdown.clothColors?.length
          ? v.breakdown.clothColors
          : v.breakdown.clothColor
            ? [v.breakdown.clothColor]
            : [];

        const nextColors = desiredColorsByBreakdown.get(v.breakdown.id) ?? [];
        const currentKey = [...currentList]
          .map((s) => s.toLowerCase())
          .sort()
          .join("|");
        const nextKey = [...nextColors]
          .map((s) => s.toLowerCase())
          .sort()
          .join("|");

        if (currentKey !== nextKey) {
          await apiFetch(
            `/orders/${orderId}/materials/breakdowns/${v.breakdown.id}`,
            {
              method: "PATCH",
              body: {
                clothColors: nextColors,
                clothColor: nextColors[0] ?? null,
              },
            },
          );
        }
      }
    },
    onSuccess: () => {
      if (scanPrefill.draft) {
        scanDebug("prefill.fabric-saved", {
          breakdownCount: scanPrefill.draft.breakdowns?.length ?? 0,
        });
      }
      qc.invalidateQueries({ queryKey: ["order-materials", orderId] });
      qc.invalidateQueries({ queryKey: ["materials"] });
      qc.invalidateQueries({ queryKey: ["material-activity"] });
      qc.invalidateQueries({ queryKey: ["production", orderId] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", orderId] });
      qc.invalidateQueries({ queryKey: ["order-batches", orderId] });
      qc.invalidateQueries({ queryKey: ["workshops"] });
      qc.invalidateQueries({ queryKey: ["fulfillment", orderId] });
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["orders", "today"] });
      router.back();
    },
    onError: (err) => {
      if (scanPrefill.draft) {
        scanDebugError("prefill.fabric-save-failed", err);
      }
      Alert.alert(
        "خطأ",
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "تعذر حفظ القماش",
      );
    },
  });

  const fabricUnit =
    selectedWarehouseFabric?.unit ?? targetMaterial?.unit ?? "متر";
  const stockIsInMeters = isMeterUnit(fabricUnit);
  const activeUnitLabel = activeDraft.consumptionUnit === "cm" ? "سم" : "متر";

  const activeVariant =
    selectedWarehouseFabric?.variants?.find(
      (v) => v.id === activeDraft.materialVariantId,
    ) ?? null;

  const prevReservedForActiveVariant = useMemo(() => {
    if (!isEdit || !targetMaterial || !activeDraft.materialVariantId) return 0;
    return round3(
      (targetMaterial.breakdowns ?? [])
        .filter((b) => b.materialVariantId === activeDraft.materialVariantId)
        .reduce((sum, b) => sum + Number(b.stockUsedQty ?? 0), 0),
    );
  }, [isEdit, targetMaterial, activeDraft.materialVariantId]);

  const activeReservedBase = computeDraftReservedBase(activeDraft);
  const hasReducedCutSizes = useMemo(() => {
    const colorKey = activeDraft.color.trim().toLowerCase();
    return activeDraft.sizes.some((s) => {
      const qty = Number(s.quantity) || 0;
      const cutQty =
        cutMap.get(`${colorKey}|${s.size.trim().toLowerCase()}`) ?? 0;
      return cutQty > 0 && qty > 0 && qty < cutQty;
    });
  }, [activeDraft.color, activeDraft.sizes, cutMap]);
  const effectiveAvailable =
    activeVariant && stockIsInMeters
      ? round3(activeVariant.currentStock + prevReservedForActiveVariant)
      : null;
  const exceedsStock =
    effectiveAvailable !== null && activeReservedBase > effectiveAvailable;

  if (orderLoading || (isEdit && fabricsLoading)) {
    return (
      <View style={styles.container}>
        <ScreenHeader title={isEdit ? "تعديل قماش" : "إضافة قماش"} />
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      </View>
    );
  }

  const totalColorEntries = fabrics.reduce((acc, f) => {
    const distinct = new Set((f.breakdowns ?? []).map((b) => b.color));
    return acc + Math.max(1, distinct.size);
  }, 0);
  const attemptNumber = isEdit ? totalColorEntries : totalColorEntries + 1;

  const displayOrderNumber = (order?.orderNumber ?? "—").replace(
    /^ORD-/i,
    "O-",
  );

  const activeDimDisplay =
    activeDraft.height.trim() || activeDraft.width.trim()
      ? ` (${activeDraft.height.trim() || "—"} × ${activeDraft.width.trim() || "—"})`
      : "";
  const activeColorDisplay =
    (activeDraft.color.trim() || "المحدد") + activeDimDisplay;

  const colorOptions = Array.from(
    new Set([
      ...COMMON_COLORS,
      ...fabrics.flatMap((f) => (f.breakdowns ?? []).map((b) => b.color)),
    ]),
  );

  const shrinkW =
    selectedWarehouseFabric?.shrinkageWidthPct ??
    targetMaterial?.material?.shrinkageWidthPct;
  const shrinkL =
    selectedWarehouseFabric?.shrinkageLengthPct ??
    targetMaterial?.material?.shrinkageLengthPct;

  return (
    <View style={styles.container}>
      <ScreenHeader title={isEdit ? "تعديل قماش" : "إضافة قماش"} />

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
            <Text style={styles.bannerPillText}>محاولة #{attemptNumber}</Text>
          </View>
        </View>

        {/* Card 1: Fabric Name + Shrinkage + Color + Dimensions + Edge Space + Photos + Accessory Link */}
        <View style={styles.card}>
          {/* Fabric Name */}
          <View style={styles.fieldBlock}>
            <Text style={styles.cardTitle}>
              اسم القماش <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={styles.softInput}
              placeholder="كتان تركي"
              placeholderTextColor={colors.placeholder}
              value={fabricName}
              onChangeText={(t) => {
                setFabricName(t);
                if (selectedCatalogId) setSelectedCatalogId(null);
              }}
              textAlign="right"
            />
            {!isEdit && catalogFabrics.length > 0 ? (
              <View style={styles.chipWrap}>
                {catalogFabrics.map((m) => {
                  const active = selectedCatalogId === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setSelectedCatalogId(m.id);
                        setFabricName(m.name);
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

            {/* Fabric Type Shrinkage Info */}
            {shrinkW != null || shrinkL != null ? (
              <View style={styles.shrinkagePillRow}>
                <Ionicons
                  name="resize-outline"
                  size={14}
                  color={colors.primary}
                />
                <Text style={styles.shrinkagePillText}>
                  كشش بالعرض: {shrinkW ?? 0}% • كشش بالطول: {shrinkL ?? 0}%
                </Text>
              </View>
            ) : null}
          </View>

          {/* Color Input + "إضافة لون اخر" Button */}
          <View style={styles.fieldBlock}>
            <Text style={styles.cardTitle}>
              اللون <Text style={styles.requiredStar}>*</Text>
            </Text>

            <View style={styles.colorActionRow}>
              <View style={styles.colorSelectorRow}>
                <TextInput
                  style={styles.colorInputInner}
                  placeholder="اسود"
                  placeholderTextColor={colors.placeholder}
                  value={activeDraft.color}
                  onChangeText={(v) =>
                    updateActiveDraft((d) => ({ ...d, color: v }))
                  }
                  textAlign="right"
                />
                <Pressable
                  style={styles.colorChevronBtn}
                  onPress={() => {
                    Keyboard.dismiss();
                    setColorModalOpen(true);
                  }}
                >
                  <Ionicons
                    name="chevron-back"
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>

              <Pressable
                style={styles.addAnotherColorBtn}
                onPress={handleAddAnotherColor}
              >
                <Text style={styles.addAnotherColorText}>إضافة لون اخر</Text>
              </Pressable>
            </View>
          </View>

          {/* Warehouse cloth color + dimension cards */}
          {selectedWarehouseFabric?.variants?.length ? (
            <View style={styles.fieldBlock}>
              <Text style={styles.cardTitle}>
                ألوان وأبعاد القماش في المستودع (اختر)
              </Text>

              {Array.isArray(selectedWarehouseFabric.rolls) &&
              selectedWarehouseFabric.rolls.length > 0 ? (
                <View style={styles.shrinkagePillRow}>
                  <Ionicons
                    name="layers-outline"
                    size={14}
                    color={colors.primary}
                  />
                  <Text style={styles.shrinkagePillText}>
                    رولات القماش: {selectedWarehouseFabric.rolls.join(" + ")} ={" "}
                    {Math.round(
                      selectedWarehouseFabric.rolls.reduce(
                        (s, r) => s + (Number(r) || 0),
                        0,
                      ) * 1000,
                    ) / 1000}{" "}
                    {selectedWarehouseFabric.unit} (
                    {selectedWarehouseFabric.rolls.length} رول)
                  </Text>
                </View>
              ) : null}

              <View style={styles.variantGrid}>
                {selectedWarehouseFabric.variants.map((v) => {
                  const active = activeDraft.materialVariantId === v.id;
                  const thumb = getAttachmentUrl(v.attachment);
                  const dimText =
                    v.height != null || v.width != null
                      ? `${v.height ?? "—"} × ${v.width ?? "—"}`
                      : null;

                  const vHasRolls =
                    Array.isArray(v.rolls) && v.rolls.length > 0;
                  const vRollsSum = vHasRolls
                    ? Math.round(
                        v.rolls.reduce((s, r) => s + (Number(r) || 0), 0) *
                          1000,
                      ) / 1000
                    : 0;

                  return (
                    <Pressable
                      key={v.id}
                      style={[
                        styles.variantCard,
                        active && styles.variantCardActive,
                      ]}
                      onPress={() =>
                        updateActiveDraft((d) => ({
                          ...d,
                          color: v.color,
                          width: v.width != null ? String(v.width) : d.width,
                          height:
                            v.height != null ? String(v.height) : d.height,
                          edgeSpace:
                            v.edgeSpace != null
                              ? String(v.edgeSpace)
                              : d.edgeSpace,
                          pieceCount:
                            v.pieceCount != null
                              ? String(v.pieceCount)
                              : d.pieceCount,
                          materialVariantId: v.id,
                          existingAttachmentId:
                            v.attachmentId ?? d.existingAttachmentId,
                          existingPhotoUrl: thumb ?? d.existingPhotoUrl,
                        }))
                      }
                    >
                      <View style={styles.variantThumb}>
                        {thumb ? (
                          <Image
                            source={{ uri: thumb }}
                            style={styles.variantThumbImg}
                          />
                        ) : (
                          <Ionicons
                            name="color-palette-outline"
                            size={18}
                            color={colors.placeholder}
                          />
                        )}
                      </View>
                      <View style={styles.variantInfo}>
                        <Text style={styles.variantColorName} numberOfLines={1}>
                          {v.color}
                          {dimText ? ` (${dimText})` : ""}
                        </Text>
                        <Text style={styles.variantStockMeta} numberOfLines={1}>
                          متوفر: {v.currentStock} {selectedWarehouseFabric.unit}
                          {v.pieceCount != null ? ` • ${v.pieceCount} قطع` : ""}
                          {v.edgeSpace != null ? ` • طرف: ${v.edgeSpace}` : ""}
                        </Text>

                        {vHasRolls ? (
                          <Text
                            style={styles.variantStockMeta}
                            numberOfLines={2}
                          >
                            الرولات:{" "}
                            {v.rolls
                              .map(
                                (r) => `${r} ${selectedWarehouseFabric.unit}`,
                              )
                              .join("، ")}{" "}
                            • المجموع: {vRollsSum}{" "}
                            {selectedWarehouseFabric.unit}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Dimensions (طول و عرض), Piece Count (عدد القطع) & Edge Space (مساحة الطرف) for Active Color */}
          <View style={styles.fieldBlock}>
            <Text style={styles.cardTitle}>
              أبعاد وعدد قطع اللون {activeColorDisplay}
            </Text>

            <View style={styles.dimGrid}>
              <View style={styles.dimRow}>
                <View style={styles.dimCol}>
                  <Text style={styles.addedColorsLabel}>الطول (اختياري)</Text>
                  <TextInput
                    style={styles.dimInput}
                    placeholder="170"
                    placeholderTextColor={colors.placeholder}
                    value={activeDraft.height}
                    onChangeText={(v) =>
                      updateActiveDraft((d) => ({
                        ...d,
                        height: decimalOnly(v),
                      }))
                    }
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={styles.dimCol}>
                  <Text style={styles.addedColorsLabel}>العرض (اختياري)</Text>
                  <TextInput
                    style={styles.dimInput}
                    placeholder="50"
                    placeholderTextColor={colors.placeholder}
                    value={activeDraft.width}
                    onChangeText={(v) =>
                      updateActiveDraft((d) => ({
                        ...d,
                        width: decimalOnly(v),
                      }))
                    }
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <View style={styles.dimRow}>
                <View style={styles.dimCol}>
                  <Text style={styles.addedColorsLabel}>عدد القطع</Text>
                  <TextInput
                    style={styles.dimInput}
                    placeholder="3"
                    placeholderTextColor={colors.placeholder}
                    value={activeDraft.pieceCount}
                    onChangeText={(v) =>
                      updateActiveDraft((d) => ({
                        ...d,
                        pieceCount: digitsOnly(v),
                      }))
                    }
                    keyboardType="number-pad"
                  />
                </View>

                <View style={styles.dimCol}>
                  <Text style={styles.addedColorsLabel}>مساحة الطرف</Text>
                  <TextInput
                    style={styles.dimInput}
                    placeholder="0"
                    placeholderTextColor={colors.placeholder}
                    value={activeDraft.edgeSpace}
                    onChangeText={(v) =>
                      updateActiveDraft((d) => ({
                        ...d,
                        edgeSpace: decimalOnly(v),
                      }))
                    }
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
            </View>
          </View>

          {/* Added Colors Pills ("الالوان المضافة :") */}
          {drafts.some((d) => d.color.trim().length > 0) ||
          drafts.length > 1 ? (
            <View style={styles.addedColorsRow}>
              <Text style={styles.addedColorsLabel}>الالوان المضافة :</Text>
              {drafts.map((d, idx) => {
                const baseLabel = d.color.trim() || `لون ${idx + 1}`;
                const dimBadge =
                  d.height.trim() || d.width.trim()
                    ? ` ${d.height.trim() || "—"}×${d.width.trim() || "—"}`
                    : "";
                const label = `${baseLabel}${dimBadge}`;
                const isSelected = idx === activeIdx;
                return (
                  <Pressable
                    key={d.id}
                    style={[
                      styles.colorPill,
                      isSelected && styles.colorPillActive,
                    ]}
                    onPress={() => setActiveIdx(idx)}
                  >
                    <View
                      style={[
                        styles.colorSwatchDot,
                        { backgroundColor: getSwatchColor(baseLabel) },
                      ]}
                    />
                    <Text
                      style={[
                        styles.colorPillText,
                        isSelected && styles.colorPillTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                    {drafts.length > 1 ? (
                      <Pressable
                        onPress={() => handleRemoveDraftColor(idx)}
                        hitSlop={6}
                      >
                        <Ionicons
                          name="close-circle"
                          size={14}
                          color={
                            isSelected ? colors.onPrimary : colors.textMuted
                          }
                        />
                      </Pressable>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* Photos for the Active Color */}
          <View style={styles.fieldBlock}>
            <Text style={styles.cardTitle}>
              صور اللون {activeColorDisplay}{" "}
              <Text style={styles.requiredStar}>*</Text>
            </Text>

            <View style={styles.photoGrid}>
              {activeDraft.existingPhotoUrl ? (
                <View style={styles.photoTile}>
                  <Image
                    source={{ uri: activeDraft.existingPhotoUrl }}
                    style={styles.photoTileImg}
                  />
                  <Pressable
                    style={styles.photoRemoveBadge}
                    onPress={() =>
                      updateActiveDraft((d) => ({
                        ...d,
                        existingPhotoUrl: null,
                        existingAttachmentId: null,
                      }))
                    }
                  >
                    <Ionicons name="close" size={14} color={colors.onPrimary} />
                  </Pressable>
                </View>
              ) : null}

              {activeDraft.pendingUris.map((uri, idx) => (
                <View key={`${uri}-${idx}`} style={styles.photoTile}>
                  <Image source={{ uri }} style={styles.photoTileImg} />
                  <Pressable
                    style={styles.photoRemoveBadge}
                    onPress={() =>
                      updateActiveDraft((d) => ({
                        ...d,
                        pendingUris: d.pendingUris.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    <Ionicons name="close" size={14} color={colors.onPrimary} />
                  </Pressable>
                </View>
              ))}

              <Pressable
                style={styles.addMoreTile}
                onPress={openPhotoSourceMenu}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={24}
                  color={colors.primary}
                />
                <Text style={styles.addMoreText}>إضافة المزيد</Text>
              </Pressable>
            </View>
          </View>

          <ColorLinkDropdown
            groups={accessoryGroups}
            selectedIds={activeDraft.linkedBreakdownIds}
            onToggle={toggleAccessoryLinkForActiveColor}
            onRemove={(breakdownId) =>
              updateActiveDraft((d) => ({
                ...d,
                linkedBreakdownIds: d.linkedBreakdownIds.filter(
                  (id) => id !== breakdownId,
                ),
              }))
            }
          />
        </View>

        {/* Card 2: Consumption + Sizes & Quantities for Active Color */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            قياسات واستهلاك اللون {activeColorDisplay}
          </Text>

          <View style={styles.fieldBlock}>
            <Text style={styles.addedColorsLabel}>
              كمية القماش لكل قطعة واحدة (تُطبق على الكل أو عدّل كل مقاس أدناه)
            </Text>
            <View style={styles.consumptionRow}>
              <TextInput
                style={styles.consumptionInput}
                placeholder={
                  activeUnitLabel === "سم" ? "مثال: 250" : "مثال: 2.5"
                }
                placeholderTextColor={colors.placeholder}
                value={activeDraft.defaultPerPiece}
                onChangeText={(v) =>
                  updateActiveDraft((d) => ({
                    ...d,
                    defaultPerPiece: decimalOnly(v),
                  }))
                }
                keyboardType="decimal-pad"
              />

              <View style={styles.unitToggleWrap}>
                <Pressable
                  style={[
                    styles.unitToggleBtn,
                    activeDraft.consumptionUnit === "base" &&
                      styles.unitToggleBtnActive,
                  ]}
                  onPress={() => switchDraftUnit("base")}
                >
                  <Text
                    style={[
                      styles.unitToggleText,
                      activeDraft.consumptionUnit === "base" &&
                        styles.unitToggleTextActive,
                    ]}
                  >
                    متر
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.unitToggleBtn,
                    activeDraft.consumptionUnit === "cm" &&
                      styles.unitToggleBtnActive,
                  ]}
                  onPress={() => switchDraftUnit("cm")}
                >
                  <Text
                    style={[
                      styles.unitToggleText,
                      activeDraft.consumptionUnit === "cm" &&
                        styles.unitToggleTextActive,
                    ]}
                  >
                    سم
                  </Text>
                </Pressable>
              </View>

              <Pressable
                style={styles.applyAllBtn}
                onPress={applyDefaultConsumptionToAllSizes}
              >
                <Text style={styles.applyAllText}>تطبيق للكل</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.sizeHeaderRow}>
            <Text
              style={[styles.sizeHeaderCol, { width: 48, textAlign: "right" }]}
            >
              المقاس
            </Text>
            <Text style={[styles.sizeHeaderCol, { width: 82 }]}>العدد</Text>
            <Text style={[styles.sizeHeaderCol, { flex: 1 }]}>
              لكل قطعة ({activeUnitLabel})
            </Text>
            <View style={{ width: 42 }} />
          </View>

          {activeDraft.sizes.map((item, idx) => {
            const cutQty =
              cutMap.get(
                `${activeDraft.color.trim().toLowerCase()}|${item.size.trim().toLowerCase()}`,
              ) ?? 0;

            return (
              <View key={`${item.size}-${idx}`} style={styles.sizeRow}>
                <Text style={[styles.sizeLabel, { width: 48 }]}>
                  {item.size}
                </Text>

                <TextInput
                  style={styles.sizeQtyInputCompact}
                  placeholder="0"
                  placeholderTextColor={colors.placeholder}
                  value={item.quantity}
                  onChangeText={(v) =>
                    updateActiveDraft((d) => ({
                      ...d,
                      sizes: d.sizes.map((row, i) =>
                        i === idx ? { ...row, quantity: digitsOnly(v) } : row,
                      ),
                    }))
                  }
                  keyboardType="number-pad"
                  textAlign="center"
                />

                <TextInput
                  style={styles.sizePerPieceInput}
                  placeholder={activeDraft.defaultPerPiece || "0"}
                  placeholderTextColor={colors.placeholder}
                  value={item.perPiece}
                  onChangeText={(v) =>
                    updateActiveDraft((d) => ({
                      ...d,
                      sizes: d.sizes.map((row, i) =>
                        i === idx ? { ...row, perPiece: decimalOnly(v) } : row,
                      ),
                    }))
                  }
                  keyboardType="decimal-pad"
                  textAlign="center"
                />

                <View style={{ width: 42, alignItems: "center" }}>
                  {cutQty > 0 ? (
                    (() => {
                      const entered = Number(item.quantity) || 0;
                      const willReduce = entered > 0 && entered < cutQty;
                      return (
                        <Text
                          style={[
                            styles.cutText,
                            willReduce && { color: colors.warning.title },
                          ]}
                        >
                          {willReduce ? `${cutQty} ← ${entered}` : cutQty}
                        </Text>
                      );
                    })()
                  ) : (
                    <Pressable
                      style={styles.removeCircleBtn}
                      onPress={() => handleRemoveSize(idx)}
                      hitSlop={8}
                    >
                      <Ionicons name="close" size={14} color={colors.remove} />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}

          {activeReservedBase > 0 ? (
            <View
              style={[
                styles.reserveSummaryBox,
                exceedsStock && styles.reserveSummaryBoxWarn,
              ]}
            >
              <Text
                style={[
                  styles.reserveSummaryText,
                  exceedsStock && styles.reserveSummaryWarnText,
                ]}
              >
                إجمالي القماش المطلوب للون {activeColorDisplay}:{" "}
                {activeReservedBase} متر
              </Text>
              {effectiveAvailable !== null ? (
                <Text
                  style={[
                    styles.addedColorsLabel,
                    exceedsStock && styles.reserveSummaryWarnText,
                  ]}
                >
                  {exceedsStock
                    ? `يتجاوز الرصيد المتوفر في المستودع (${effectiveAvailable} متر)`
                    : `المتوفر في المستودع: ${effectiveAvailable} متر (المتبقي بعد الحجز: ${round3(effectiveAvailable - activeReservedBase)} متر)`}
                </Text>
              ) : activeVariant && !stockIsInMeters ? (
                <Text style={styles.addedColorsLabel}>
                  المخزون مسجّل بوحدة ({fabricUnit}) — يتم حفظ الاستهلاك بالمتر
                  دون خصم تلقائي من {fabricUnit}
                </Text>
              ) : null}
            </View>
          ) : null}
          {hasReducedCutSizes ? (
            <View style={styles.shrinkagePillRow}>
              <Ionicons
                name="information-circle-outline"
                size={15}
                color={colors.warning.title}
              />
              <Text
                style={[
                  styles.shrinkagePillText,
                  { color: colors.warning.title, flex: 1 },
                ]}
              >
                تقليل الكمية عن المقصوص سيعدّل الكمية المقصوصة تلقائياً لتطابق
                العدد الجديد.
              </Text>
            </View>
          ) : null}
        </View>

        {/* Add Custom Size Row */}
        <View style={styles.addSizeRow}>
          <TextInput
            style={styles.addSizeInput}
            placeholder="مقاس آخر (مثلاً 42)"
            placeholderTextColor={colors.placeholder}
            value={newSizeInput}
            onChangeText={setNewSizeInput}
            textAlign="right"
          />
          <Pressable style={styles.addSizeBtn} onPress={handleAddSize}>
            <Text style={styles.addSizeBtnText}>إضافة</Text>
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
            placeholder="أضف أي تفاصيل أو ملاحظات حول القماش، تعديلات القياسات، أو تعليمات القص..."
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

      {/* Sticky Bottom Action Bar */}
      {!keyboardOpen ? (
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          <Pressable
            style={[styles.saveBtn, saveFabric.isPending && { opacity: 0.6 }]}
            disabled={saveFabric.isPending}
            onPress={() => saveFabric.mutate()}
          >
            <Text style={styles.saveBtnText}>
              {saveFabric.isPending ? "جاري الحفظ..." : "حفظ"}
            </Text>
          </Pressable>

          <Pressable
            style={styles.closeBtn}
            disabled={saveFabric.isPending}
            onPress={() => router.back()}
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>
      ) : null}

      {/* Quick Color Picker Modal */}
      <Modal
        visible={colorModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setColorModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setColorModalOpen(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.cardTitle}>اختر لون القماش</Text>
            <View style={styles.chipWrap}>
              {colorOptions.map((c) => {
                const active =
                  activeDraft.color.trim().toLowerCase() === c.toLowerCase();
                return (
                  <Pressable
                    key={c}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      updateActiveDraft((d) => ({ ...d, color: c }));
                      setColorModalOpen(false);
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
