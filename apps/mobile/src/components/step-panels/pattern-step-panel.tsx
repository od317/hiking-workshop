import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { CollapsibleCard } from "@/components/collapsible-card";
import { confirmDialog } from "@/components/confirm-modal";
import { EditDeleteActions } from "@/components/edit-delete-actions";
import { StepActionsBar } from "@/components/step-actions-menu";
import { Attachment, OrderDetail, Pattern } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { tokenStorage } from "@/lib/token-storage";
import { styles } from "@/styles/pattern-step-panel.styles";
import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * True only for image attachments. Rejects .plt / .zip regardless of mimeType.
 */
function isImageAttachment(
  key?: string | null,
  mimeType?: string | null,
): boolean {
  const k = (key ?? "").toLowerCase();
  if (k.endsWith(".plt") || k.endsWith(".zip")) return false;
  if (/^image\/(jpe?g|png|webp|heic)$/i.test(mimeType ?? "")) return true;
  return /\.(jpe?g|png|webp|heic)$/i.test(k);
}

function formatDateTime(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return `${date} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDateOnly(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatMeasure(v?: number | string | null): string | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(v);
}

function resolveUrl(url: string) {
  return url.startsWith("http") ? url : `${API_URL}${url}`;
}

type PatternAttachmentLink = {
  patternId: string;
  attachmentId: string;
  note?: string | null;
  attachment: Attachment;
};

type PatternWithExtras = Pattern & {
  stepDate?: string | null;
  spreadingLocation?: string | null;
  spreadingDate?: string | null;
  attachments?: PatternAttachmentLink[];
};

function getPatternPhotoUrls(p: PatternWithExtras): string[] {
  const links = p.attachments ?? [];
  return links
    .filter((link) =>
      isImageAttachment(link.attachment?.key, link.attachment?.mimeType),
    )
    .map((link) =>
      resolveUrl(
        link.attachment?.url ?? `/uploads/${link.attachment?.key ?? ""}`,
      ),
    )
    .filter((u) => Boolean(u));
}

function PatternThumbnail({
  photoUrls,
  onPressPreview,
  onPressAdd,
}: {
  photoUrls: string[];
  onPressPreview: (urls: string[]) => void;
  onPressAdd: () => void;
}) {
  if (photoUrls.length === 0) {
    return (
      <Pressable style={styles.emptyPhotoTile} onPress={onPressAdd}>
        <Ionicons name="camera-outline" size={20} color={colors.primary} />
        <Text style={styles.emptyPhotoText}>إضافة صور</Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      style={styles.thumbWrap}
      onPress={() => onPressPreview(photoUrls)}
    >
      <Image source={{ uri: photoUrls[0] }} style={styles.thumbImg} />
      {photoUrls.length > 1 ? (
        <View style={styles.thumbMoreOverlay}>
          <Text style={styles.thumbMoreText}>+{photoUrls.length - 1}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function PatternStepPanel({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const qc = useQueryClient();
  const patternStep = order.steps.find((s) => s.type === "PATTERN");

  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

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

  const handleDownloadFile = async (
    patternId: string,
    attachmentId: string,
    fileName: string,
  ) => {
    const key = `${patternId}:${attachmentId}`;
    setDownloadingKey(key);
    try {
      const token = await tokenStorage.getAccessToken();
      const downloadUrl = `${API_URL}/patterns/${patternId}/attachments/${attachmentId}/download`;
      const destFile = new File(Paths.cache, fileName);
      const downloaded = await File.downloadFileAsync(downloadUrl, destFile, {
        idempotent: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloaded.uri);
      } else {
        Alert.alert("تم التنزيل", `تم حفظ الملف: ${fileName}`);
      }
    } catch (err) {
      console.error("handleDownloadFile error:", err);
      Alert.alert(
        "خطأ",
        err instanceof Error && err.message ? err.message : "تعذر تنزيل الملف",
      );
    } finally {
      setDownloadingKey(null);
    }
  };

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
    void confirmDialog({
      title: "حذف النسخة",
      message: `هل تريد حذف نسخة الباترون رقم ${p.versionNum}؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await deletePattern.mutateAsync(p.id).catch(() => {});
      },
    });
  };

  const skipped = patternStep?.status === "SKIPPED";
  const latestVersion = Math.max(0, ...order.patterns.map((p) => p.versionNum));

  return (
    <View style={styles.panel}>
      {/* SUMMARY CARD */}
      <View style={local.summaryCard}>
        <View style={local.summaryHeader}>
          <View style={local.summaryTopRow}>
            <Text style={local.summaryTitle} numberOfLines={1}>
              ملخص الباترون
            </Text>
            {patternStep ? (
              <View style={local.summaryActionsWrap}>
                <StepActionsBar step={patternStep} />
              </View>
            ) : null}
          </View>

          <View style={local.summarySubRow}>
            <Text style={local.summarySub}>
              {order.patterns.length > 0
                ? `${order.patterns.length} نسخة باترون · المعتمدة رقم ${latestVersion}`
                : "لا يوجد باترون مسجل بعد"}
            </Text>
          </View>
        </View>
      </View>

      {skipped ? (
        <Text style={styles.empty}>
          هذه المرحلة غير مطلوبة لهذا الطلب. يمكنك إلغاء التخطي من القائمة.
        </Text>
      ) : (
        <>
          {/* Section Header */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>سجل نسخ الباترون</Text>
            <Pressable style={styles.headerAddBtn} onPress={() => openForm()}>
              <Ionicons
                name="add-circle-outline"
                size={14}
                color={colors.primary}
              />
              <Text style={styles.headerAddBtnText}>إضافة نسخة</Text>
            </Pressable>
          </View>

          {/* Pattern Version Cards */}
          {order.patterns.length === 0 ? (
            <Text style={styles.empty}>لا يوجد باترون بعد</Text>
          ) : (
            order.patterns.map((rawP, i) => {
              const p = rawP as PatternWithExtras;
              const isLatest = p.versionNum === latestVersion;
              const formattedDate = formatDateTime(p.receivedAt);
              const formattedStepDate = formatDateOnly(p.stepDate);
              const formattedSpreadingDate = formatDateOnly(p.spreadingDate);
              const lengthLabel = formatMeasure(p.length);
              const widthLabel = formatMeasure(p.width);
              const sizeLabel = p.size?.trim() || null;
              const hasMeta = Boolean(
                p.designerName ||
                formattedDate ||
                formattedStepDate ||
                p.spreadingLocation ||
                formattedSpreadingDate ||
                lengthLabel ||
                widthLabel ||
                sizeLabel,
              );

              const patternFiles = (p.attachments ?? []).filter((link) => {
                const k = link.attachment?.key?.toLowerCase() ?? "";
                return k.endsWith(".plt") || k.endsWith(".zip");
              });

              const photoUrls = getPatternPhotoUrls(p);

              return (
                <CollapsibleCard
                  key={p.id}
                  title={
                    isLatest
                      ? `نسخة ${p.versionNum}: معتمدة`
                      : `نسخة ${p.versionNum}: مبدئية`
                  }
                  subtitle={
                    p.designerName?.trim() || formattedDate || undefined
                  }
                  completed={isLatest}
                  completedLabel="معتمدة"
                  defaultExpanded={i === 0}
                >
                  {/* Body: Square Thumbnail + Notes */}
                  <View style={styles.bodyRow}>
                    <PatternThumbnail
                      photoUrls={photoUrls}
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

                  {/* Meta Chips */}
                  {hasMeta ? (
                    <View style={styles.metaRow}>
                      {lengthLabel ? (
                        <View style={styles.metaChip}>
                          <Ionicons
                            name="resize-outline"
                            size={12}
                            color={colors.primary}
                          />
                          <Text style={styles.metaText}>
                            الطول: {lengthLabel}
                          </Text>
                        </View>
                      ) : null}

                      {widthLabel ? (
                        <View style={styles.metaChip}>
                          <Ionicons
                            name="swap-horizontal-outline"
                            size={12}
                            color={colors.primary}
                          />
                          <Text style={styles.metaText}>
                            العرض: {widthLabel}
                          </Text>
                        </View>
                      ) : null}

                      {sizeLabel ? (
                        <View style={styles.metaChip}>
                          <Ionicons
                            name="pricetag-outline"
                            size={12}
                            color={colors.primary}
                          />
                          <Text style={styles.metaText}>
                            القياس: {sizeLabel}
                          </Text>
                        </View>
                      ) : null}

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

                      {formattedStepDate ? (
                        <View style={styles.metaChip}>
                          <Ionicons
                            name="calendar-outline"
                            size={12}
                            color={colors.primary}
                          />
                          <Text style={styles.metaText}>
                            تاريخ المرحلة: {formattedStepDate}
                          </Text>
                        </View>
                      ) : null}

                      {p.spreadingLocation ? (
                        <View style={styles.metaChip}>
                          <Ionicons
                            name="location-outline"
                            size={12}
                            color={colors.primary}
                          />
                          <Text style={styles.metaText}>
                            مكان مد الباترون: {p.spreadingLocation}
                          </Text>
                        </View>
                      ) : null}

                      {formattedSpreadingDate ? (
                        <View style={styles.metaChip}>
                          <Ionicons
                            name="calendar-outline"
                            size={12}
                            color={colors.primary}
                          />
                          <Text style={styles.metaText}>
                            تاريخ مد الباترون: {formattedSpreadingDate}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Attached .plt / .zip Files + Notes + Download */}
                  {patternFiles.length > 0 ? (
                    <View style={{ gap: 6, marginTop: 6 }}>
                      {patternFiles.map((link) => {
                        const fileName =
                          link.attachment?.key?.split("/").pop() ||
                          `${link.attachmentId}.plt`;
                        const isBusy =
                          downloadingKey === `${p.id}:${link.attachmentId}`;

                        return (
                          <View key={link.attachmentId} style={styles.metaChip}>
                            <Ionicons
                              name="document-outline"
                              size={14}
                              color={colors.primary}
                            />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.metaText}>{fileName}</Text>
                              {link.note?.trim() ? (
                                <Text style={styles.metaText}>
                                  ملاحظة: {link.note.trim()}
                                </Text>
                              ) : null}
                            </View>
                            <Pressable
                              disabled={isBusy}
                              onPress={() =>
                                handleDownloadFile(
                                  p.id,
                                  link.attachmentId,
                                  fileName,
                                )
                              }
                            >
                              {isBusy ? (
                                <ActivityIndicator
                                  size="small"
                                  color={colors.primary}
                                />
                              ) : (
                                <Ionicons
                                  name="download-outline"
                                  size={16}
                                  color={colors.primary}
                                />
                              )}
                            </Pressable>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  {/* Footer: Edit / Delete */}
                  <EditDeleteActions
                    onEdit={() => openForm(p.id)}
                    onDelete={() => confirmDelete(p)}
                    disabled={deletePattern.isPending}
                  />
                </CollapsibleCard>
              );
            })
          )}
        </>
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

const local = StyleSheet.create({
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  summaryHeader: {
    width: "100%",
    gap: 4,
  },
  summaryTopRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  summaryTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  summaryActionsWrap: {
    flexShrink: 0,
  },
  summarySubRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  summarySub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
});
