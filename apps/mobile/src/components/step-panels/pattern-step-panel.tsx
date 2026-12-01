import { useState } from "react";
import { Alert, Image, Modal, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { EditDeleteActions } from "@/components/edit-delete-actions";
import { Attachment, OrderDetail, Pattern } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/pattern-step-panel.styles";
import { colors } from "@/styles/theme";

const pad = (n: number) => String(n).padStart(2, "0");

function formatDateTime(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return `${date} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function resolveUrl(url: string) {
  return url.startsWith("http") ? url : `${API_URL}${url}`;
}

function PatternThumbnail({
  patternId,
  onPressPreview,
  onPressAdd,
}: {
  patternId: string;
  onPressPreview: (urls: string[]) => void;
  onPressAdd: () => void;
}) {
  const { data: photos = [] } = useQuery({
    queryKey: ["attachments", "PATTERN", patternId],
    queryFn: () =>
      apiFetch<Attachment[]>(
        `/attachments?entityType=PATTERN&entityId=${patternId}`,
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

  const urls = photos.map((att) => resolveUrl(att.url));

  return (
    <Pressable style={styles.thumbWrap} onPress={() => onPressPreview(urls)}>
      <Image source={{ uri: urls[0] }} style={styles.thumbImg} />
      {urls.length > 1 ? (
        <View style={styles.thumbMoreOverlay}>
          <Text style={styles.thumbMoreText}>+{urls.length - 1}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Pattern step content inside the expanded card: the list of versions.
 * Adding and editing happen on their own screen (pattern-form).
 */
export function PatternStepPanel({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const qc = useQueryClient();

  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [previewIdx, setPreviewIdx] = useState(0);

  const openPreview = (urls: string[]) => {
    setPreviewUrls(urls);
    setPreviewIdx(0);
  };

  const closePreview = () => {
    setPreviewUrls([]);
    setPreviewIdx(0);
  };

  const openForm = (patternId?: string) =>
    router.push(
      `/(app)/orders/${order.id}/pattern-form${
        patternId ? `?patternId=${patternId}` : ""
      }` as any,
    );

  const deletePattern = useMutation({
    mutationFn: (patternId: string) =>
      apiFetch(`/patterns/${patternId}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["order", order.id] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر حذف النسخة",
      ),
  });

  const confirmDelete = (p: Pattern) => {
    Alert.alert(
      "حذف النسخة",
      `هل تريد حذف نسخة الباترون رقم ${p.versionNum}؟`,
      [
        { text: "إلغاء", style: "cancel" },
        {
          text: "حذف",
          style: "destructive",
          onPress: () => deletePattern.mutate(p.id),
        },
      ],
    );
  };

  const latestVersion = Math.max(0, ...order.patterns.map((p) => p.versionNum));

  return (
    <View style={styles.panel}>
      {/* Section Header */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>
          سجل نسخ الباترون ({order.patterns.length})
        </Text>
        <Pressable style={styles.headerAddBtn} onPress={() => openForm()}>
          <Ionicons
            name="add-circle-outline"
            size={14}
            color={colors.primary}
          />
          <Text style={styles.headerAddBtnText}>إضافة نسخة جديدة</Text>
        </Pressable>
      </View>

      {/* Pattern Version Cards */}
      {order.patterns.length === 0 ? (
        <Text style={styles.empty}>لا يوجد باترون بعد</Text>
      ) : (
        order.patterns.map((p) => {
          const isLatest = p.versionNum === latestVersion;
          const formattedDate = formatDateTime(p.receivedAt);

          return (
            <View
              key={p.id}
              style={[styles.itemCard, isLatest && styles.itemCardLatest]}
            >
              {/* Header: Badge + Title, with Approved Pill on its own row */}
              <View style={styles.headerBlock}>
                <View style={styles.itemHeader}>
                  <View
                    style={[
                      styles.itemBadge,
                      isLatest && styles.itemBadgeLatest,
                    ]}
                  >
                    <Text
                      style={[
                        styles.itemBadgeText,
                        isLatest && styles.itemBadgeTextLatest,
                      ]}
                    >
                      {p.versionNum}
                    </Text>
                  </View>

                  <Text style={styles.itemTitle}>
                    {isLatest
                      ? `نسخة ${p.versionNum}: نهائية معتمدة`
                      : `نسخة ${p.versionNum}: مبدئية`}
                  </Text>
                </View>

                {isLatest ? (
                  <View style={styles.approvedRow}>
                    <View style={styles.approvedPill}>
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={12}
                        color={colors.primary}
                      />
                      <Text style={styles.approvedPillText}>
                        معتمدة للإنتاج
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>

              {/* Body: Square Thumbnail + Notes */}
              <View style={styles.bodyRow}>
                <PatternThumbnail
                  patternId={p.id}
                  onPressPreview={openPreview}
                  onPressAdd={() => openForm(p.id)}
                />

                <View style={styles.bodyTextCol}>
                  <Text style={styles.noteLabel}>ملاحظة الفحص</Text>

                  {p.note?.trim() ? (
                    <Text style={styles.itemNote}>{p.note.trim()}</Text>
                  ) : (
                    <Text style={styles.itemNoteEmpty}>
                      لا توجد ملاحظات مسجلة
                    </Text>
                  )}
                </View>
              </View>

              {/* Full-width Meta Chips (Designer & Received Date) */}
              {p.designerName || formattedDate ? (
                <View style={styles.metaRow}>
                  {p.designerName ? (
                    <View style={styles.metaChip}>
                      <Ionicons
                        name="person-outline"
                        size={12}
                        color={colors.primary}
                      />
                      <Text style={styles.metaText}>
                        المصمم: {p.designerName}
                      </Text>
                    </View>
                  ) : null}

                  {formattedDate ? (
                    <View style={styles.metaChip}>
                      <Ionicons
                        name="time-outline"
                        size={12}
                        color={colors.primary}
                      />
                      <Text style={styles.metaText}>
                        الاستلام: {formattedDate}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Footer: Edit / Delete */}
              <EditDeleteActions
                onEdit={() => openForm(p.id)}
                onDelete={() => confirmDelete(p)}
                disabled={deletePattern.isPending}
              />
            </View>
          );
        })
      )}

      {/* Full-screen Image Preview Modal */}
      <Modal
        visible={previewUrls.length > 0}
        transparent
        animationType="fade"
        onRequestClose={closePreview}
      >
        <View style={styles.previewBackdrop}>
          <Pressable style={styles.previewCloseBtn} onPress={closePreview}>
            <Ionicons name="close" size={22} color={colors.onPrimary} />
          </Pressable>

          {previewUrls[previewIdx] ? (
            <Image
              source={{ uri: previewUrls[previewIdx] }}
              style={styles.previewImg}
              resizeMode="contain"
            />
          ) : null}

          {previewUrls.length > 1 ? (
            <View style={styles.previewThumbsRow}>
              {previewUrls.map((uri, idx) => (
                <Pressable
                  key={uri}
                  style={[
                    styles.previewThumbBtn,
                    idx === previewIdx && styles.previewThumbBtnActive,
                  ]}
                  onPress={() => setPreviewIdx(idx)}
                >
                  <Image source={{ uri }} style={styles.thumbImg} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
