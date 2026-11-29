import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { PhotoGallery } from "@/components/photo-gallery";
import { StepHeader } from "@/components/step-header";
import { OrderDetail } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

/**
 * Same content as the old PatternScreen, rendered inside the expanded
 * step card. It receives the order from the parent screen, so it shares
 * the already-loaded data instead of fetching again.
 */
export function PatternStepPanel({ order }: { order: OrderDetail }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");

  const createPattern = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${order.id}/patterns`, {
        method: "POST",
        body: { note: note.trim() || undefined },
      }),
    onSuccess: () => {
      setNote("");
      qc.invalidateQueries({ queryKey: ["order", order.id] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (err) =>
      Alert.alert(
        "خطأ",
        err instanceof ApiError ? err.message : "تعذر إضافة الباترون",
      ),
  });

  const latestVersion = Math.max(0, ...order.patterns.map((p) => p.versionNum));

  return (
    <View style={styles.panel}>
      <StepHeader orderId={order.id} stepType="PATTERN" />

      <Text style={styles.sectionTitle}>
        سجل الباترون ({order.patterns.length})
      </Text>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="ملاحظة على الباترون..."
          placeholderTextColor={colors.textMuted}
          value={note}
          onChangeText={setNote}
          textAlign="right"
        />
        <Pressable
          style={[
            styles.addBtn,
            createPattern.isPending && styles.addBtnDisabled,
          ]}
          disabled={createPattern.isPending}
          onPress={() => createPattern.mutate()}
        >
          <Ionicons
            name="add-circle-outline"
            size={18}
            color={colors.primary}
          />
          <Text style={styles.addBtnText}>إصدار</Text>
        </Pressable>
      </View>

      {order.patterns.length === 0 ? (
        <Text style={styles.empty}>لا يوجد باترون بعد</Text>
      ) : (
        order.patterns.map((p) => {
          const isLatest = p.versionNum === latestVersion;
          return (
            <View
              key={p.id}
              style={[styles.itemCard, isLatest && styles.itemCardLatest]}
            >
              <View style={styles.itemHeader}>
                <View
                  style={[styles.itemBadge, isLatest && styles.itemBadgeLatest]}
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
                <Text style={styles.itemTitle}>باترون v{p.versionNum}</Text>
              </View>
              {p.note ? <Text style={styles.itemNote}>{p.note}</Text> : null}
              <PhotoGallery
                entityType="PATTERN"
                entityId={p.id}
                label="صور الباترون"
              />
            </View>
          );
        })
      )}
    </View>
  );
}
