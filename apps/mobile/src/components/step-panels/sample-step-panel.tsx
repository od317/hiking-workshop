import { useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { EditDeleteActions } from "@/components/edit-delete-actions";
import { PhotoGallery } from "@/components/photo-gallery";
import { Attachment, OrderDetail } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { pickPhoto } from "@/lib/pick-photo";
import { uploadAttachment } from "@/lib/upload-attachment";
import { styles } from "@/styles/sample-step-panel.styles";
import { colors } from "@/styles/theme";

type SampleStatus = "PENDING" | "APPROVED" | "REJECTED";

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

function resolveUrl(url: string) {
  return url.startsWith("http") ? url : `${API_URL}${url}`;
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
        <Ionicons name="camera-outline" size={20} color={colors.primary} />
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

export function SampleStepPanel({ order }: { order: OrderDetail }) {
  const qc = useQueryClient();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Add new attempt inline form
  const [isAdding, setIsAdding] = useState(false);
  const [note, setNote] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [pendingUris, setPendingUris] = useState<string[]>([]);

  // Decision note for pending attempt
  const [decisionNote, setDecisionNote] = useState("");

  // Inline edit state for a specific attempt
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState("");
  const [editDecisionNote, setEditDecisionNote] = useState("");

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
      note: string | null;
      decisionNote: string | null;
    }) =>
      apiFetch(`/samples/${v.sampleId}`, {
        method: "PATCH",
        body: {
          note: v.note,
          decisionNote: v.decisionNote,
        },
      }),
    onSuccess: (_data, vars) => {
      setEditingId(null);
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
    Alert.alert("حذف المسطرة", `هل تريد حذف محاولة المسطرة #${attemptNum}؟`, [
      { text: "إلغاء", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: () => deleteSample.mutate(sampleId),
      },
    ]);
  };

  const startEdit = (s: OrderDetail["samples"][number]) => {
    setEditingId(s.id);
    setEditNote(s.note ?? "");
    setEditDecisionNote(s.decisionNote ?? "");
  };

  const cancelEdit = (sampleId: string) => {
    setEditingId(null);
    setEditNote("");
    setEditDecisionNote("");
    qc.invalidateQueries({ queryKey: ["attachments", "SAMPLE", sampleId] });
  };

  const hasPending = order.samples.some((s) => s.status === "PENDING");
  const hasApproved = order.samples.some((s) => s.status === "APPROVED");
  const canAddNew = !hasPending && !hasApproved;

  return (
    <View style={styles.panel}>
      {/* Section Header */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>
          سجل محاولات المساطر ({order.samples.length})
        </Text>

        {canAddNew ? (
          <Pressable
            style={styles.headerAddBtn}
            onPress={() => setIsAdding((prev) => !prev)}
          >
            <Ionicons
              name={isAdding ? "close-circle-outline" : "add-circle-outline"}
              size={14}
              color={colors.primary}
            />
            <Text style={styles.headerAddBtnText}>
              {isAdding ? "إغلاق" : "إضافة محاولة جديدة"}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Inline Add Attempt Form */}
      {canAddNew && isAdding ? (
        <View style={styles.addCard}>
          <Text style={styles.addCardTitle}>محاولة مسطرة جديدة</Text>

          <Text style={styles.fieldLabel}>صور المسطرة (اختياري)</Text>
          <View style={styles.createPhotosRow}>
            {pendingUris.map((uri, idx) => (
              <View key={`${uri}-${idx}`} style={styles.createThumbWrap}>
                <Image source={{ uri }} style={styles.createThumbImg} />
                <Pressable
                  style={styles.createThumbRemove}
                  onPress={() =>
                    setPendingUris((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Ionicons name="close" size={12} color={colors.onPrimary} />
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
                color={colors.primary}
              />
              <Text style={styles.createPhotoAddText}>إضافة صورة</Text>
            </Pressable>
          </View>

          <Text style={styles.fieldLabel}>ملاحظة الفحص</Text>
          <TextInput
            style={styles.input}
            placeholder="تم فحص الأبعاد الأولية..."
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

          <EditDeleteActions
            showDivider={false}
            editLabel={createSample.isPending ? "جاري الحفظ..." : "حفظ"}
            deleteLabel="إلغاء"
            disabled={createSample.isPending}
            onEdit={() => createSample.mutate()}
            onDelete={resetCreateForm}
          />
        </View>
      ) : null}

      {/* Sample Attempt Cards */}
      {order.samples.length === 0 ? (
        <Text style={styles.empty}>لا توجد مساطر بعد</Text>
      ) : (
        order.samples.map((s) => {
          const ui = SAMPLE_STATUS_UI[s.status];
          const isApproved = s.status === "APPROVED";
          const isEditing = editingId === s.id;

          return (
            <View
              key={s.id}
              style={[styles.itemCard, isApproved && styles.itemCardApproved]}
            >
              {/* Header: Number Badge + Title */}
              <View style={styles.itemHeader}>
                <View
                  style={[
                    styles.itemBadge,
                    isApproved && styles.itemBadgeApproved,
                  ]}
                >
                  <Text
                    style={[
                      styles.itemBadgeText,
                      isApproved && styles.itemBadgeTextApproved,
                    ]}
                  >
                    {s.attemptNum}
                  </Text>
                </View>

                <Text style={styles.itemTitle} numberOfLines={1}>
                  محاولة {s.attemptNum}: {ui.titleSuffix}
                </Text>
              </View>

              {isEditing ? (
                <View style={styles.formBox}>
                  <PhotoGallery
                    entityType="SAMPLE"
                    entityId={s.id}
                    label="صور المسطرة"
                  />

                  <Text style={styles.fieldLabel}>ملاحظة الفحص</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ملاحظة الفحص..."
                    placeholderTextColor={colors.textMuted}
                    value={editNote}
                    onChangeText={setEditNote}
                    multiline
                  />

                  <Text style={styles.fieldLabel}>ملاحظات الزبون</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ملاحظات الزبون..."
                    placeholderTextColor={colors.textMuted}
                    value={editDecisionNote}
                    onChangeText={setEditDecisionNote}
                    multiline
                  />

                  <EditDeleteActions
                    showDivider={false}
                    editLabel={updateSample.isPending ? "جاري الحفظ..." : "حفظ"}
                    deleteLabel="إلغاء"
                    disabled={updateSample.isPending}
                    onEdit={() =>
                      updateSample.mutate({
                        sampleId: s.id,
                        note: editNote.trim() || null,
                        decisionNote: editDecisionNote.trim() || null,
                      })
                    }
                    onDelete={() => cancelEdit(s.id)}
                  />
                </View>
              ) : (
                <>
                  {/* Body Row: 1-2 Photos on Right + Decision Pill & Inspection Note on Left */}
                  <View style={styles.bodyRow}>
                    <SamplePhotosStrip
                      sampleId={s.id}
                      onPressPhoto={(url) => setPreviewUrl(url)}
                      onPressAdd={() => startEdit(s)}
                    />

                    <View style={styles.bodyTextCol}>
                      <View style={styles.pillEndRow}>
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

                      {s.note ? (
                        <Text style={styles.itemNote}>{s.note}</Text>
                      ) : (
                        <Text style={styles.itemNoteEmpty}>
                          --------------------------------
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* Customer Notes Box */}
                  {s.decisionNote ? (
                    <View style={styles.customerNotesBox}>
                      <View style={styles.customerNotesHeader}>
                        <Ionicons
                          name="person-outline"
                          size={14}
                          color={colors.primary}
                        />
                        <Text style={styles.customerNotesTitle}>
                          ملاحظات الزبون:
                        </Text>
                      </View>
                      <Text style={styles.customerNotesText}>
                        {s.decisionNote}
                      </Text>
                    </View>
                  ) : null}

                  {/* Decision Controls (Pending Only) */}
                  {s.status === "PENDING" ? (
                    <View style={styles.formBox}>
                      <Text style={styles.fieldLabel}>
                        ملاحظات الزبون عند القرار (اختياري)
                      </Text>
                      <TextInput
                        style={styles.input}
                        placeholder="أضف ملاحظة الزبون حول القبول أو الرفض..."
                        placeholderTextColor={colors.textMuted}
                        value={decisionNote}
                        onChangeText={setDecisionNote}
                        multiline
                      />
                      <EditDeleteActions
                        showDivider={false}
                        editLabel="قبول المسطرة"
                        deleteLabel="رفض"
                        disabled={decide.isPending}
                        onEdit={() =>
                          decide.mutate({
                            sampleId: s.id,
                            decision: "APPROVED",
                          })
                        }
                        onDelete={() =>
                          decide.mutate({
                            sampleId: s.id,
                            decision: "REJECTED",
                          })
                        }
                      />
                    </View>
                  ) : null}

                  {/* Footer: Edit / Delete */}
                  <EditDeleteActions
                    onEdit={() => startEdit(s)}
                    onDelete={() => confirmDelete(s.id, s.attemptNum)}
                    disabled={deleteSample.isPending}
                  />
                </>
              )}
            </View>
          );
        })
      )}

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
            <Ionicons name="close" size={22} color={colors.onPrimary} />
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
