import { Alert, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { EditDeleteActions } from "@/components/edit-delete-actions";
import { PhotoGallery } from "@/components/photo-gallery";
import { StepHeader } from "@/components/step-header";
import { OrderDetail, Pattern } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/pattern-step-panel.styles";
import { colors } from "@/styles/theme";

const pad = (n: number) => String(n).padStart(2, "0");

function formatDateTime(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return `${date} — ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Pattern step content inside the expanded card: the list of versions.
 * Adding and editing happen on their own screen (pattern-form).
 */
export function PatternStepPanel({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const qc = useQueryClient();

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
      <StepHeader orderId={order.id} stepType="PATTERN" hidePhotos />

      {/* Section header */}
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

      {/* Pattern version cards */}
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
              {/* Header */}
              <View style={styles.itemHeader}>
                <View style={styles.itemHeaderRight}>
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

                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {isLatest
                      ? `نسخة ${p.versionNum}: نهائية معتمدة`
                      : `نسخة ${p.versionNum}: مبدئية`}
                  </Text>
                </View>

                {isLatest ? (
                  <View style={styles.approvedPill}>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={12}
                      color={colors.primary}
                    />
                    <Text style={styles.approvedPillText}>معتمدة للإنتاج</Text>
                  </View>
                ) : null}
              </View>

              {/* Meta chips */}
              {p.designerName || formattedDate ? (
                <View style={styles.metaGrid}>
                  {p.designerName ? (
                    <View style={styles.metaChip}>
                      <Ionicons
                        name="person-outline"
                        size={12}
                        color={colors.primary}
                      />
                      <Text style={styles.metaChipText}>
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
                      <Text style={styles.metaChipText}>
                        الاستلام: {formattedDate}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {p.note ? <Text style={styles.itemNote}>{p.note}</Text> : null}

              <PhotoGallery
                entityType="PATTERN"
                entityId={p.id}
                label="صور النسخة"
              />

              <EditDeleteActions
                onEdit={() => openForm(p.id)}
                onDelete={() => confirmDelete(p)}
                disabled={deletePattern.isPending}
              />
            </View>
          );
        })
      )}
    </View>
  );
}
