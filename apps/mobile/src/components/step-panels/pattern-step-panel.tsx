import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { confirmDialog } from "@/components/confirm-modal";
import { StepActionsBar } from "@/components/step-actions-menu";
import { Attachment, OrderDetail, Pattern } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { tokenStorage } from "@/lib/token-storage";
import { patternPalette, styles } from "@/styles/pattern-step-panel.styles";

const pad = (n: number) => String(n).padStart(2, "0");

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

type MetaEntry = {
  key: string;
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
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

function buildMetaEntries(p: PatternWithExtras): MetaEntry[] {
  const entries: MetaEntry[] = [];
  const formattedDate = formatDateTime(p.receivedAt);
  const formattedStepDate = formatDateOnly(p.stepDate);
  const formattedSpreadingDate = formatDateOnly(p.spreadingDate);
  const lengthLabel = formatMeasure(p.length);
  const widthLabel = formatMeasure(p.width);
  const sizeLabel = p.size?.trim() || null;

  if (p.designerName?.trim()) {
    entries.push({
      key: "designer",
      label: "المصمم",
      value: p.designerName.trim(),
      icon: "person-outline",
    });
  }
  if (formattedDate) {
    entries.push({
      key: "receivedAt",
      label: "الاستلام",
      value: formattedDate,
      icon: "time-outline",
    });
  }
  if (formattedStepDate) {
    entries.push({
      key: "stepDate",
      label: "تاريخ المرحلة",
      value: formattedStepDate,
      icon: "calendar-outline",
    });
  }
  if (p.spreadingLocation?.trim()) {
    entries.push({
      key: "spreadingLocation",
      label: "مكان مد الباترون",
      value: p.spreadingLocation.trim(),
      icon: "location-outline",
    });
  }
  if (formattedSpreadingDate) {
    entries.push({
      key: "spreadingDate",
      label: "تاريخ مد الباترون",
      value: formattedSpreadingDate,
      icon: "calendar-outline",
    });
  }
  if (sizeLabel) {
    entries.push({
      key: "size",
      label: "القياس",
      value: sizeLabel,
      icon: "pricetag-outline",
    });
  }
  if (lengthLabel) {
    entries.push({
      key: "length",
      label: "الطول",
      value: lengthLabel,
      icon: "resize-outline",
    });
  }
  if (widthLabel) {
    entries.push({
      key: "width",
      label: "العرض",
      value: widthLabel,
      icon: "swap-horizontal-outline",
    });
  }

  return entries;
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
        <Ionicons
          name="camera-outline"
          size={20}
          color={patternPalette.primaryBlue}
        />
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

function PatternVersionCard({
  pattern,
  isLatest,
  defaultExpanded,
  downloadingKey,
  deletePending,
  onPressPreview,
  onEdit,
  onDelete,
  onDownloadFile,
}: {
  pattern: PatternWithExtras;
  isLatest: boolean;
  defaultExpanded: boolean;
  downloadingKey: string | null;
  deletePending: boolean;
  onPressPreview: (urls: string[]) => void;
  onEdit: () => void;
  onDelete: () => void;
  onDownloadFile: (
    patternId: string,
    attachmentId: string,
    fileName: string,
  ) => void;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const photoUrls = getPatternPhotoUrls(pattern);
  const metaEntries = buildMetaEntries(pattern);
  const metaRows: MetaEntry[][] = [];
  for (let idx = 0; idx < metaEntries.length; idx += 2) {
    metaRows.push(metaEntries.slice(idx, idx + 2));
  }

  const patternFiles = (pattern.attachments ?? []).filter((link) => {
    const k = link.attachment?.key?.toLowerCase() ?? "";
    return k.endsWith(".plt") || k.endsWith(".zip");
  });

  return (
    <View style={styles.versionCard}>
      {/* Collapsible Header */}
      <Pressable
        style={styles.versionHeader}
        onPress={() => setExpanded((prev) => !prev)}
      >
        <View style={styles.versionBadge}>
          <Text style={styles.versionBadgeText}>{pattern.versionNum}</Text>
        </View>

        <Text style={styles.versionTitle} numberOfLines={1}>
          {isLatest
            ? `نسخة ${pattern.versionNum}: معتمدة`
            : `نسخة ${pattern.versionNum}: مبدئية`}
        </Text>

        <Ionicons
          style={styles.versionChevron}
          name={expanded ? "chevron-down" : "chevron-back"}
          size={16}
          color={patternPalette.chevron}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.versionBody}>
          {/* Square Thumbnail + Notes */}
          <View style={styles.bodyRow}>
            <PatternThumbnail
              photoUrls={photoUrls}
              onPressPreview={onPressPreview}
              onPressAdd={onEdit}
            />

            <View style={styles.bodyTextCol}>
              <Text style={styles.noteLabel}>ملاحظة الفحص</Text>
              {pattern.note?.trim() ? (
                <Text style={styles.itemNote}>{pattern.note.trim()}</Text>
              ) : (
                <Text style={styles.itemNoteEmpty}>لا توجد ملاحظات مسجلة</Text>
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
                    rowIdx > 0 && rowIdx % 2 === 0 && styles.metaGridRowDivided,
                  ]}
                >
                  {row.map((item) => (
                    <View
                      key={item.key}
                      style={[
                        styles.metaCell,
                        item.key === "receivedAt" && styles.metaCellWide,
                      ]}
                    >
                      <View style={styles.metaIconTile}>
                        <Ionicons
                          name={item.icon}
                          size={12}
                          color={patternPalette.primaryBlue}
                        />
                      </View>
                      <View style={styles.metaTextCol}>
                        <Text style={styles.metaCellLabel} numberOfLines={1}>
                          {item.label}
                        </Text>
                        <Text style={styles.metaCellValue} numberOfLines={2}>
                          {item.value}
                        </Text>
                      </View>
                    </View>
                  ))}

                  {row.length === 1 ? <View style={styles.metaCell} /> : null}
                </View>
              ))}
            </View>
          ) : null}

          {/* White Attachment / File Cards */}
          {patternFiles.length > 0 ? (
            <View style={styles.filesWrap}>
              {patternFiles.map((link) => {
                const fileName =
                  link.attachment?.key?.split("/").pop() ||
                  `${link.attachmentId}.plt`;
                const isBusy =
                  downloadingKey === `${pattern.id}:${link.attachmentId}`;

                return (
                  <View key={link.attachmentId} style={styles.fileCard}>
                    <View style={styles.fileTopRow}>
                      <Ionicons
                        name="document-text-outline"
                        size={15}
                        color={patternPalette.chevron}
                      />
                      <Text
                        style={styles.fileName}
                        numberOfLines={1}
                        ellipsizeMode="middle"
                      >
                        {fileName}
                      </Text>
                      <Pressable
                        style={styles.fileDownloadBtn}
                        disabled={isBusy}
                        onPress={() =>
                          onDownloadFile(
                            pattern.id,
                            link.attachmentId,
                            fileName,
                          )
                        }
                      >
                        {isBusy ? (
                          <ActivityIndicator
                            size="small"
                            color={patternPalette.primaryBlue}
                          />
                        ) : (
                          <Ionicons
                            name="download-outline"
                            size={16}
                            color={patternPalette.primaryBlue}
                          />
                        )}
                      </Pressable>
                    </View>

                    {link.note?.trim() ? (
                      <Text style={styles.fileNote}>
                        ملاحظة: {link.note.trim()}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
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
              onPress={onEdit}
            >
              <Text style={styles.editBtnText}>تعديل</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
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
      {/* Section Header + StepActionsBar */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          سجل نسخ الباترون{" "}
          {order.patterns.length > 0 ? `(${order.patterns.length})` : ""}
        </Text>

        <View style={styles.headerActions}>
          {!skipped ? (
            <Pressable style={styles.headerAddBtn} onPress={() => openForm()}>
              <Ionicons
                name="add-circle-outline"
                size={14}
                color={patternPalette.addGreen}
              />
              <Text style={styles.headerAddBtnText}>إضافة نسخة</Text>
            </Pressable>
          ) : null}

          {patternStep ? <StepActionsBar step={patternStep} /> : null}
        </View>
      </View>

      {skipped ? (
        <Text style={styles.empty}>
          هذه المرحلة غير مطلوبة لهذا الطلب. يمكنك إلغاء التخطي من القائمة.
        </Text>
      ) : order.patterns.length === 0 ? (
        <Text style={styles.empty}>لا يوجد باترون بعد</Text>
      ) : (
        order.patterns.map((rawP, i) => {
          const p = rawP as PatternWithExtras;
          return (
            <PatternVersionCard
              key={p.id}
              pattern={p}
              isLatest={p.versionNum === latestVersion}
              defaultExpanded={i === 0}
              downloadingKey={downloadingKey}
              deletePending={deletePattern.isPending}
              onPressPreview={openPreview}
              onEdit={() => openForm(p.id)}
              onDelete={() => confirmDelete(p)}
              onDownloadFile={handleDownloadFile}
            />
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
            <Ionicons name="close" size={22} color="#FFFFFF" />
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
