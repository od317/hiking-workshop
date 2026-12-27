import { useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker, {
  DateTimePickerAndroid,
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { confirmDialog } from "@/components/confirm-modal";
import { PhotoGallery } from "@/components/photo-gallery";
import { StepActionsBar } from "@/components/step-actions-menu";
import { Attachment, OrderDetail, OrderStep } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { pickPhoto } from "@/lib/pick-photo";
import { uploadAttachment } from "@/lib/upload-attachment";
import { samplePalette, styles } from "@/styles/sample-step-panel.styles";
import { colors } from "@/styles/theme";

type SampleStatus = "PENDING" | "APPROVED" | "REJECTED";
type SampleItem = OrderDetail["samples"][number];

type MetaEntry = {
  key: string;
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const SAMPLE_STATUS_UI: Record<
  SampleStatus,
  {
    pillLabel: string;
    titleSuffix: string;
    pillStyle: "approved" | "rejected" | "pending";
  }
> = {
  PENDING: {
    pillLabel: "قرار الزبون: قيد الانتظار",
    titleSuffix: "مسطرة قيد المراجعة",
    pillStyle: "pending",
  },
  APPROVED: {
    pillLabel: "قرار الزبون: مقبولة",
    titleSuffix: "مسطرة نهائية معتمدة",
    pillStyle: "approved",
  },
  REJECTED: {
    pillLabel: "قرار الزبون: مرفوض",
    titleSuffix: "مسطرة المقاس والقص",
    pillStyle: "rejected",
  },
};

const pad = (n: number) => String(n).padStart(2, "0");

function formatDate(d: Date) {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatIsoDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return formatDate(d);
}

function resolveUrl(url: string) {
  return url.startsWith("http") ? url : `${API_URL}${url}`;
}

function buildMetaEntries(s: SampleItem): MetaEntry[] {
  const entries: MetaEntry[] = [];
  const displayDate = formatIsoDate(s.sampleDate ?? s.createdAt);

  if (s.performedBy?.trim()) {
    entries.push({
      key: "performedBy",
      label: "المنفذ",
      value: s.performedBy.trim(),
      icon: "person-outline",
    });
  }
  if (displayDate) {
    entries.push({
      key: "sampleDate",
      label: "التاريخ",
      value: displayDate,
      icon: "calendar-outline",
    });
  }

  return entries;
}

function SamplePhotosStrip({
  sampleId,
  onPressPhoto,
  onPressAdd,
}: {
  sampleId: string;
  onPressPhoto: (url: string) => void;
  onPressAdd: () => void;
}) {
  const { data: photos = [] } = useQuery({
    queryKey: ["attachments", "SAMPLE", sampleId],
    queryFn: () =>
      apiFetch<Attachment[]>(
        `/attachments?entityType=SAMPLE&entityId=${sampleId}`,
      ),
  });

  if (photos.length === 0) {
    return (
      <Pressable style={styles.emptyPhotoTile} onPress={onPressAdd}>
        <Ionicons
          name="camera-outline"
          size={20}
          color={samplePalette.primaryBlue}
        />
        <Text style={styles.emptyPhotoText}>إضافة صور</Text>
      </Pressable>
    );
  }

  const visible = photos.slice(0, 2);
  const extraCount = photos.length - visible.length;

  return (
    <View style={styles.photosRow}>
      {visible.map((att, idx) => {
        const uri = resolveUrl(att.url);
        const showExtra = idx === visible.length - 1 && extraCount > 0;
        return (
          <Pressable
            key={att.id}
            style={styles.thumbWrap}
            onPress={() => onPressPhoto(uri)}
          >
            <Image source={{ uri }} style={styles.thumbImg} />
            {showExtra ? (
              <View style={styles.thumbMoreOverlay}>
                <Text style={styles.thumbMoreText}>+{extraCount}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function SampleAttemptCard({
  sample,
  defaultExpanded,
  isEditing,
  editPerformedBy,
  editSampleDate,
  editNote,
  editDecisionNote,
  decisionNote,
  updatePending,
  decidePending,
  deletePending,
  onChangeEditPerformedBy,
  onOpenEditDatePicker,
  onChangeEditNote,
  onChangeEditDecisionNote,
  onSaveEdit,
  onCancelEdit,
  onChangeDecisionNote,
  onDecide,
  onStartEdit,
  onDelete,
  onPressPhoto,
}: {
  sample: SampleItem;
  defaultExpanded: boolean;
  isEditing: boolean;
  editPerformedBy: string;
  editSampleDate: Date;
  editNote: string;
  editDecisionNote: string;
  decisionNote: string;
  updatePending: boolean;
  decidePending: boolean;
  deletePending: boolean;
  onChangeEditPerformedBy: (v: string) => void;
  onOpenEditDatePicker: () => void;
  onChangeEditNote: (v: string) => void;
  onChangeEditDecisionNote: (v: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onChangeDecisionNote: (v: string) => void;
  onDecide: (decision: "APPROVED" | "REJECTED") => void;
  onStartEdit: () => void;
  onDelete: () => void;
  onPressPhoto: (url: string) => void;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const ui = SAMPLE_STATUS_UI[sample.status];
  const isApproved = sample.status === "APPROVED";
  const metaEntries = buildMetaEntries(sample);
  const metaRows: MetaEntry[][] = [];
  for (let idx = 0; idx < metaEntries.length; idx += 2) {
    metaRows.push(metaEntries.slice(idx, idx + 2));
  }

  return (
    <View style={styles.attemptCard}>
      {/* Collapsible Header */}
      <Pressable
        style={styles.attemptHeader}
        onPress={() => setExpanded((prev) => !prev)}
      >
        <View
          style={[
            styles.attemptBadge,
            isApproved && styles.attemptBadgeApproved,
          ]}
        >
          <Text
            style={[
              styles.attemptBadgeText,
              isApproved && styles.attemptBadgeTextApproved,
            ]}
          >
            {sample.attemptNum}
          </Text>
        </View>

        <Text style={styles.attemptTitle} numberOfLines={1}>
          محاولة {sample.attemptNum}: {ui.titleSuffix}
        </Text>

        <Ionicons
          style={styles.attemptChevron}
          name={expanded ? "chevron-down" : "chevron-back"}
          size={16}
          color={samplePalette.chevron}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.attemptBody}>
          {isEditing ? (
            <View style={styles.formBox}>
              <PhotoGallery
                entityType="SAMPLE"
                entityId={sample.id}
                label="صور المسطرة"
              />

              <Text style={styles.fieldLabel}>من قام بعمل المسطرة</Text>
              <TextInput
                style={styles.input}
                placeholder="من قام بعمل المسطرة..."
                placeholderTextColor={colors.textMuted}
                value={editPerformedBy}
                onChangeText={onChangeEditPerformedBy}
              />

              <Text style={styles.fieldLabel}>تاريخ المسطرة</Text>
              <Pressable
                style={styles.datePickerBtn}
                onPress={onOpenEditDatePicker}
              >
                <Text style={styles.datePickerText}>
                  {formatDate(editSampleDate)}
                </Text>
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={samplePalette.primaryBlue}
                />
              </Pressable>

              <Text style={styles.fieldLabel}>ملاحظة المسطرة</Text>
              <TextInput
                style={styles.input}
                placeholder="ملاحظة المسطرة..."
                placeholderTextColor={colors.textMuted}
                value={editNote}
                onChangeText={onChangeEditNote}
                multiline
              />

              <Text style={styles.fieldLabel}>ملاحظات الزبون</Text>
              <TextInput
                style={styles.input}
                placeholder="ملاحظات الزبون..."
                placeholderTextColor={colors.textMuted}
                value={editDecisionNote}
                onChangeText={onChangeEditDecisionNote}
                multiline
              />

              <View style={styles.formFooterRow}>
                <Pressable
                  style={[
                    styles.editBtn,
                    styles.editBtnFlex,
                    updatePending && { opacity: 0.5 },
                  ]}
                  disabled={updatePending}
                  onPress={onSaveEdit}
                >
                  <Text style={styles.editBtnText}>
                    {updatePending ? "جاري الحفظ..." : "حفظ"}
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.deleteBtn,
                    styles.deleteBtnFlex,
                    updatePending && { opacity: 0.5 },
                  ]}
                  disabled={updatePending}
                  onPress={onCancelEdit}
                >
                  <Text style={styles.deleteBtnText}>إلغاء</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              {/* Body Row: Photos + Status Pill & Note */}
              <View style={styles.bodyRow}>
                <SamplePhotosStrip
                  sampleId={sample.id}
                  onPressPhoto={onPressPhoto}
                  onPressAdd={onStartEdit}
                />

                <View style={styles.bodyTextCol}>
                  <View style={styles.pillStartRow}>
                    <View
                      style={[
                        styles.decisionPill,
                        ui.pillStyle === "approved" &&
                          styles.decisionPillApproved,
                        ui.pillStyle === "rejected" &&
                          styles.decisionPillRejected,
                        ui.pillStyle === "pending" &&
                          styles.decisionPillPending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.decisionPillText,
                          ui.pillStyle === "approved" &&
                            styles.decisionPillTextApproved,
                          ui.pillStyle === "rejected" &&
                            styles.decisionPillTextRejected,
                          ui.pillStyle === "pending" &&
                            styles.decisionPillTextPending,
                        ]}
                      >
                        {ui.pillLabel}
                      </Text>
                    </View>
                  </View>

                  {sample.note?.trim() ? (
                    <Text style={styles.itemNote}>{sample.note.trim()}</Text>
                  ) : (
                    <Text style={styles.itemNoteEmpty}>
                      لا توجد ملاحظات مسجلة
                    </Text>
                  )}
                </View>
              </View>

              {/* White 2-Column Metadata Card */}
              {metaRows.length > 0 ? (
                <View style={styles.metaCard}>
                  {metaRows.map((row, rowIdx) => (
                    <View
                      key={row.map((r) => r.key).join("-")}
                      style={[
                        styles.metaGridRow,
                        rowIdx > 0 && styles.metaGridRowDivided,
                      ]}
                    >
                      {row.map((item) => (
                        <View
                          key={item.key}
                          style={[
                            styles.metaCell,
                            item.key === "sampleDate" && styles.metaCellWide,
                          ]}
                        >
                          <View style={styles.metaIconTile}>
                            <Ionicons
                              name={item.icon}
                              size={12}
                              color={samplePalette.primaryBlue}
                            />
                          </View>
                          <View style={styles.metaTextCol}>
                            <Text
                              style={styles.metaCellLabel}
                              numberOfLines={1}
                            >
                              {item.label}
                            </Text>
                            <Text
                              style={styles.metaCellValue}
                              numberOfLines={2}
                            >
                              {item.value}
                            </Text>
                          </View>
                        </View>
                      ))}
                      {row.length === 1 ? (
                        <View style={styles.metaCell} />
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Customer Notes White Card */}
              {sample.decisionNote?.trim() ? (
                <View style={styles.customerNotesCard}>
                  <View style={styles.customerNotesHeader}>
                    <Ionicons
                      name="person-outline"
                      size={13}
                      color={samplePalette.primaryBlue}
                    />
                    <Text style={styles.customerNotesTitle}>
                      ملاحظات الزبون:
                    </Text>
                  </View>
                  <Text style={styles.customerNotesText}>
                    {sample.decisionNote.trim()}
                  </Text>
                </View>
              ) : null}

              {/* Decision Controls (Pending Only) */}
              {sample.status === "PENDING" ? (
                <View style={styles.formBox}>
                  <Text style={styles.fieldLabel}>
                    ملاحظات الزبون عند القرار (اختياري)
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder="أضف ملاحظة الزبون حول القبول أو الرفض..."
                    placeholderTextColor={colors.textMuted}
                    value={decisionNote}
                    onChangeText={onChangeDecisionNote}
                    multiline
                  />
                  <View style={styles.formFooterRow}>
                    <Pressable
                      style={[
                        styles.editBtn,
                        styles.editBtnFlex,
                        styles.approveBtn,
                        decidePending && { opacity: 0.5 },
                      ]}
                      disabled={decidePending}
                      onPress={() => onDecide("APPROVED")}
                    >
                      <Text style={styles.editBtnText}>قبول المسطرة</Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.deleteBtn,
                        styles.deleteBtnFlex,
                        decidePending && { opacity: 0.5 },
                      ]}
                      disabled={decidePending}
                      onPress={() => onDecide("REJECTED")}
                    >
                      <Text style={styles.deleteBtnText}>رفض</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {/* Footer: Delete + Edit */}
              <View style={styles.footerRow}>
                <Pressable
                  style={[styles.deleteBtn, deletePending && { opacity: 0.5 }]}
                  disabled={deletePending}
                  onPress={onDelete}
                >
                  <Text style={styles.deleteBtnText}>حذف</Text>
                </Pressable>

                <Pressable
                  style={[styles.editBtn, deletePending && { opacity: 0.5 }]}
                  disabled={deletePending}
                  onPress={onStartEdit}
                >
                  <Text style={styles.editBtnText}>تعديل</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

export function SampleStepPanel({
  step,
  order,
}: {
  step: OrderStep;
  order: OrderDetail;
}) {
  const qc = useQueryClient();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Add new attempt inline form
  const [isAdding, setIsAdding] = useState(false);
  const [performedBy, setPerformedBy] = useState("");
  const [sampleDate, setSampleDate] = useState<Date>(new Date());
  const [note, setNote] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [pendingUris, setPendingUris] = useState<string[]>([]);

  // Decision note for pending attempt
  const [decisionNote, setDecisionNote] = useState("");

  // Inline edit state for a specific attempt
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPerformedBy, setEditPerformedBy] = useState("");
  const [editSampleDate, setEditSampleDate] = useState<Date>(new Date());
  const [editNote, setEditNote] = useState("");
  const [editDecisionNote, setEditDecisionNote] = useState("");

  // iOS date picker target
  const [iosDateTarget, setIosDateTarget] = useState<"create" | "edit" | null>(
    null,
  );

  const openSampleDatePicker = (target: "create" | "edit") => {
    const current = target === "create" ? sampleDate : editSampleDate;
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: current,
        mode: "date",
        onChange: (event, selected) => {
          if (event.type === "set" && selected) {
            if (target === "create") setSampleDate(selected);
            else setEditSampleDate(selected);
          }
        },
      });
      return;
    }
    setIosDateTarget(target);
  };

  const onIosDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === "dismissed" || !selected || !iosDateTarget) {
      setIosDateTarget(null);
      return;
    }
    if (iosDateTarget === "create") setSampleDate(selected);
    else setEditSampleDate(selected);
    setIosDateTarget(null);
  };

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["order", order.id] });
    qc.invalidateQueries({ queryKey: ["orders"] });
  };

  const handlePickCreatePhoto = async () => {
    try {
      const uri = await pickPhoto();
      if (uri) {
        setPendingUris((prev) => [...prev, uri]);
      }
    } catch (err) {
      Alert.alert(
        "خطأ في اختيار الصورة",
        err instanceof ApiError ? err.message : "تعذر اختيار الصورة",
      );
    }
  };

  const resetCreateForm = () => {
    setPerformedBy("");
    setSampleDate(new Date());
    setNote("");
    setCustomerNote("");
    setPendingUris([]);
    setIsAdding(false);
  };

  const createSample = useMutation({
    mutationFn: async () => {
      const created = await apiFetch<{ id: string }>(
        `/orders/${order.id}/samples`,
        {
          method: "POST",
          body: {
            performedBy: performedBy.trim() || null,
            sampleDate: sampleDate.toISOString(),
            note: note.trim() || undefined,
            decisionNote: customerNote.trim() || undefined,
          },
        },
      );

      if (pendingUris.length > 0 && created?.id) {
        await Promise.all(
          pendingUris.map((uri) => uploadAttachment(uri, "SAMPLE", created.id)),
        );
      }

      return created;
    },
    onSuccess: (created) => {
      if (created?.id) {
        qc.invalidateQueries({
          queryKey: ["attachments", "SAMPLE", created.id],
        });
      }
      resetCreateForm();
      invalidate();
    },
    onError: (err) =>
      Alert.alert(
        "لا يمكن إنشاء مسطرة",
        err instanceof ApiError ? err.message : "تعذر إنشاء المسطرة",
      ),
  });

  const decide = useMutation({
    mutationFn: (v: { sampleId: string; decision: "APPROVED" | "REJECTED" }) =>
      apiFetch(`/samples/${v.sampleId}/decision`, {
        method: "POST",
        body: { decision: v.decision, note: decisionNote.trim() || undefined },
      }),
    onSuccess: () => {
      setDecisionNote("");
      invalidate();
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حفظ القرار",
      ),
  });

  const updateSample = useMutation({
    mutationFn: (v: {
      sampleId: string;
      performedBy: string | null;
      sampleDate: string;
      note: string | null;
      decisionNote: string | null;
    }) =>
      apiFetch(`/samples/${v.sampleId}`, {
        method: "PATCH",
        body: {
          performedBy: v.performedBy,
          sampleDate: v.sampleDate,
          note: v.note,
          decisionNote: v.decisionNote,
        },
      }),
    onSuccess: (_data, vars) => {
      setEditingId(null);
      setEditPerformedBy("");
      setEditNote("");
      setEditDecisionNote("");
      qc.invalidateQueries({
        queryKey: ["attachments", "SAMPLE", vars.sampleId],
      });
      invalidate();
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر تعديل المسطرة",
      ),
  });

  const deleteSample = useMutation({
    mutationFn: (sampleId: string) =>
      apiFetch(`/samples/${sampleId}`, { method: "DELETE" }),
    onSuccess: () => {
      if (editingId) setEditingId(null);
      invalidate();
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حذف المسطرة",
      ),
  });

  const confirmDelete = (sampleId: string, attemptNum: number) => {
    void confirmDialog({
      title: "حذف المسطرة",
      message: `هل تريد حذف محاولة المسطرة #${attemptNum}؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await deleteSample.mutateAsync(sampleId).catch(() => {});
      },
    });
  };

  const startEdit = (s: SampleItem) => {
    setEditingId(s.id);
    setEditPerformedBy(s.performedBy ?? "");
    const baseDate = s.sampleDate ?? s.createdAt;
    setEditSampleDate(baseDate ? new Date(baseDate) : new Date());
    setEditNote(s.note ?? "");
    setEditDecisionNote(s.decisionNote ?? "");
  };

  const cancelEdit = (sampleId: string) => {
    setEditingId(null);
    setEditPerformedBy("");
    setEditNote("");
    setEditDecisionNote("");
    qc.invalidateQueries({ queryKey: ["attachments", "SAMPLE", sampleId] });
  };

  const skipped = step.status === "SKIPPED";
  const hasPending = order.samples.some((s) => s.status === "PENDING");
  const hasApproved = order.samples.some((s) => s.status === "APPROVED");
  const canAddNew = !skipped && !hasPending && !hasApproved;

  return (
    <View style={styles.panel}>
      {/* Section Header + StepActionsBar */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          سجل محاولات المساطر{" "}
          {order.samples.length > 0 ? `(${order.samples.length})` : ""}
        </Text>

        <View style={styles.headerActions}>
          {canAddNew ? (
            <Pressable
              style={styles.headerAddBtn}
              onPress={() => setIsAdding((prev) => !prev)}
            >
              <Ionicons
                name={isAdding ? "close-circle-outline" : "add-circle-outline"}
                size={14}
                color={samplePalette.addGreen}
              />
              <Text style={styles.headerAddBtnText}>
                {isAdding ? "إغلاق" : "إضافة محاولة"}
              </Text>
            </Pressable>
          ) : null}

          <StepActionsBar step={step} />
        </View>
      </View>

      {skipped ? (
        <Text style={styles.empty}>
          هذه المرحلة غير مطلوبة لهذا الطلب. يمكنك إلغاء التخطي من القائمة.
        </Text>
      ) : (
        <>
          {/* Inline Add Attempt Form */}
          {canAddNew && isAdding ? (
            <View style={styles.addCard}>
              <Text style={styles.addCardTitle}>محاولة مسطرة جديدة</Text>

              <View style={styles.formBox}>
                <Text style={styles.fieldLabel}>من قام بعمل المسطرة</Text>
                <TextInput
                  style={styles.input}
                  placeholder="مثال: أبو محمد / خياط العينة..."
                  placeholderTextColor={colors.textMuted}
                  value={performedBy}
                  onChangeText={setPerformedBy}
                />

                <Text style={styles.fieldLabel}>تاريخ المسطرة</Text>
                <Pressable
                  style={styles.datePickerBtn}
                  onPress={() => openSampleDatePicker("create")}
                >
                  <Text style={styles.datePickerText}>
                    {formatDate(sampleDate)}
                  </Text>
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={samplePalette.primaryBlue}
                  />
                </Pressable>

                <Text style={styles.fieldLabel}>صور المسطرة (اختياري)</Text>
                <View style={styles.createPhotosRow}>
                  {pendingUris.map((uri, idx) => (
                    <View key={`${uri}-${idx}`} style={styles.createThumbWrap}>
                      <Image source={{ uri }} style={styles.createThumbImg} />
                      <Pressable
                        style={styles.createThumbRemove}
                        onPress={() =>
                          setPendingUris((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <Ionicons name="close" size={12} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  ))}

                  <Pressable
                    style={styles.createPhotoAddBtn}
                    disabled={createSample.isPending}
                    onPress={handlePickCreatePhoto}
                  >
                    <Ionicons
                      name="camera-outline"
                      size={20}
                      color={samplePalette.primaryBlue}
                    />
                    <Text style={styles.createPhotoAddText}>إضافة صورة</Text>
                  </Pressable>
                </View>

                <Text style={styles.fieldLabel}>ملاحظة المسطرة</Text>
                <TextInput
                  style={styles.input}
                  placeholder="ملاحظات المسطرة أو فحص الأبعاد..."
                  placeholderTextColor={colors.textMuted}
                  value={note}
                  onChangeText={setNote}
                  multiline
                />

                <Text style={styles.fieldLabel}>ملاحظات الزبون (اختياري)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="أضف ملاحظة الزبون..."
                  placeholderTextColor={colors.textMuted}
                  value={customerNote}
                  onChangeText={setCustomerNote}
                  multiline
                />

                <View style={styles.formFooterRow}>
                  <Pressable
                    style={[
                      styles.editBtn,
                      styles.editBtnFlex,
                      createSample.isPending && { opacity: 0.5 },
                    ]}
                    disabled={createSample.isPending}
                    onPress={() => createSample.mutate()}
                  >
                    <Text style={styles.editBtnText}>
                      {createSample.isPending ? "جاري الحفظ..." : "حفظ"}
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.deleteBtn,
                      styles.deleteBtnFlex,
                      createSample.isPending && { opacity: 0.5 },
                    ]}
                    disabled={createSample.isPending}
                    onPress={resetCreateForm}
                  >
                    <Text style={styles.deleteBtnText}>إلغاء</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          {/* Sample Attempt Cards */}
          {order.samples.length === 0 ? (
            <Text style={styles.empty}>لا توجد مساطر بعد</Text>
          ) : (
            order.samples.map((s, i) => (
              <SampleAttemptCard
                key={s.id}
                sample={s}
                defaultExpanded={i === 0}
                isEditing={editingId === s.id}
                editPerformedBy={editPerformedBy}
                editSampleDate={editSampleDate}
                editNote={editNote}
                editDecisionNote={editDecisionNote}
                decisionNote={decisionNote}
                updatePending={updateSample.isPending}
                decidePending={decide.isPending}
                deletePending={deleteSample.isPending}
                onChangeEditPerformedBy={setEditPerformedBy}
                onOpenEditDatePicker={() => openSampleDatePicker("edit")}
                onChangeEditNote={setEditNote}
                onChangeEditDecisionNote={setEditDecisionNote}
                onSaveEdit={() =>
                  updateSample.mutate({
                    sampleId: s.id,
                    performedBy: editPerformedBy.trim() || null,
                    sampleDate: editSampleDate.toISOString(),
                    note: editNote.trim() || null,
                    decisionNote: editDecisionNote.trim() || null,
                  })
                }
                onCancelEdit={() => cancelEdit(s.id)}
                onChangeDecisionNote={setDecisionNote}
                onDecide={(decision) =>
                  decide.mutate({ sampleId: s.id, decision })
                }
                onStartEdit={() => startEdit(s)}
                onDelete={() => confirmDelete(s.id, s.attemptNum)}
                onPressPhoto={(url) => setPreviewUrl(url)}
              />
            ))
          )}
        </>
      )}

      {Platform.OS === "ios" && iosDateTarget ? (
        <DateTimePicker
          value={iosDateTarget === "create" ? sampleDate : editSampleDate}
          mode="date"
          display="spinner"
          onChange={onIosDateChange}
        />
      ) : null}

      {/* Full-screen Image Preview Modal */}
      <Modal
        visible={Boolean(previewUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewUrl(null)}
      >
        <Pressable
          style={styles.previewBackdrop}
          onPress={() => setPreviewUrl(null)}
        >
          <Pressable
            style={styles.previewCloseBtn}
            onPress={() => setPreviewUrl(null)}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
          {previewUrl ? (
            <Image
              source={{ uri: previewUrl }}
              style={styles.previewImg}
              resizeMode="contain"
            />
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}
