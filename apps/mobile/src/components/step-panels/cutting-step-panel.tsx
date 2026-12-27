import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { StepActionsBar } from "@/components/step-actions-menu";
import { TabSwitcher } from "@/components/tab-switcher";
import { OrderDetail, ProductionBoard } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { groupStyles } from "@/styles/cutting-groups.styles";
import { styles } from "@/styles/cutting-step.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors } from "@/styles/theme";

type LineMode = "TOTAL" | "CUT";
type GroupBy = "COLOR" | "SIZE";

type BoardLine = ProductionBoard["lines"][number] & {
  lastCutAt?: string | null;
  lastCuttingAt?: string | null;
  updatedAt?: string | null;
};

interface LineGroup {
  key: string;
  label: string;
  orderedQty: number;
  cutQty: number;
  lastCutMs: number | null;
  lines: BoardLine[];
}

const MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

const pad = (n: number) => String(n).padStart(2, "0");

function extractLineCutMs(line: BoardLine): number | null {
  const raw = line.lastCutAt ?? line.lastCuttingAt ?? line.updatedAt ?? null;
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function formatLastCutDate(ms: number | null): string {
  if (ms === null) return "—";
  const d = new Date(ms);
  const h = d.getHours();
  const period = h >= 12 ? "م" : "ص";
  const h12 = h % 12 || 12;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}، ${pad(h12)}:${pad(d.getMinutes())} ${period}`;
}

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

export function CuttingStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const qc = useQueryClient();
  const cuttingStep = order.steps.find((s) => s.type === "CUTTING");

  const [groupBy, setGroupBy] = useState<GroupBy>("COLOR");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [expandedLines, setExpandedLines] = useState<Record<string, boolean>>(
    {},
  );
  const [modeMap, setModeMap] = useState<Record<string, LineMode>>({});
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});

  const {
    data: board,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["production", id],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${id}/production`),
  });

  const groups = useMemo<LineGroup[]>(() => {
    const rawLines = (board?.lines ?? []) as BoardLine[];
    if (rawLines.length === 0) return [];

    const map = new Map<string, LineGroup>();

    for (const line of rawLines) {
      const key =
        groupBy === "COLOR"
          ? line.color.trim() || "بدون لون"
          : line.size.trim() || "بدون مقاس";
      const label = groupBy === "COLOR" ? key : `مقاس ${key}`;
      const lineCutMs = line.cutQty > 0 ? extractLineCutMs(line) : null;
      const existing = map.get(key);

      if (existing) {
        existing.orderedQty += line.orderedQty;
        existing.cutQty += line.cutQty;
        if (
          lineCutMs !== null &&
          (existing.lastCutMs === null || lineCutMs > existing.lastCutMs)
        ) {
          existing.lastCutMs = lineCutMs;
        }
        existing.lines.push(line);
      } else {
        map.set(key, {
          key,
          label,
          orderedQty: line.orderedQty,
          cutQty: line.cutQty,
          lastCutMs: lineCutMs,
          lines: [line],
        });
      }
    }

    return Array.from(map.values());
  }, [board?.lines, groupBy]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["production", id] });
    qc.invalidateQueries({ queryKey: ["workshop-summary", id] });
    qc.invalidateQueries({ queryKey: ["fulfillment", id] });
    qc.invalidateQueries({ queryKey: ["order", id] });
    qc.invalidateQueries({ queryKey: ["orders", "today"] });
  };

  const recordCutting = useMutation({
    mutationFn: (vars: { orderLineId: string; quantity: number }) =>
      apiFetch(`/orders/${id}/cutting`, {
        method: "POST",
        body: {
          entries: [{ orderLineId: vars.orderLineId, quantity: vars.quantity }],
        },
      }),
    onSuccess: (_data, vars) => {
      setQtyMap((prev) => ({ ...prev, [vars.orderLineId]: "" }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "لا يمكن تسجيل القص",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const updateOrderedQty = useMutation({
    mutationFn: (vars: {
      orderLineId: string;
      color: string;
      size: string;
      orderedQty: number;
    }) =>
      apiFetch(`/orders/${id}/lines`, {
        method: "POST",
        body: {
          lines: [
            {
              color: vars.color,
              size: vars.size,
              orderedQty: vars.orderedQty,
            },
          ],
        },
      }),
    onSuccess: (_data, vars) => {
      setQtyMap((prev) => ({ ...prev, [vars.orderLineId]: "" }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر تعديل العدد الكلي",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  if (isLoading) {
    return (
      <View style={panelStyles.panel}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError || !board) {
    return (
      <View style={panelStyles.panel}>
        <Text style={styles.errorText}>
          {error instanceof ApiError
            ? `خطأ ${error.status}: ${error.message}`
            : "تعذر تحميل بيانات الإنتاج"}
        </Text>
        <Pressable style={styles.saveBtn} onPress={() => refetch()}>
          <Text style={styles.saveBtnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const { orderedQty, cutQty } = board.totals;
  const isBusy = recordCutting.isPending || updateOrderedQty.isPending;

  return (
    <View style={panelStyles.panel}>
      {/* SUMMARY CARD */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryHeader}>
          <View style={styles.summaryTopRow}>
            <Text style={styles.summaryTitle} numberOfLines={1}>
              ملخص إنجاز عمليات القص
            </Text>
            {cuttingStep ? (
              <View style={styles.summaryActionsWrap}>
                <StepActionsBar step={cuttingStep} />
              </View>
            ) : null}
          </View>

          <View style={styles.summarySubRow}>
            <Text style={styles.summarySub}>
              تم قص {cutQty} من أصل {orderedQty} قطعة
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBoxTotal}>
            <Text style={styles.statLabel}>الإجمالي المطلوب</Text>
            <Text style={styles.statValue}>{orderedQty} قطعة</Text>
          </View>

          <View style={styles.statBoxCut}>
            <Text style={styles.statLabelCut}>تم قصها</Text>
            <Text style={styles.statValueCut}>{cutQty} قطعة</Text>
          </View>
        </View>
      </View>

      {/* GROUPING SWITCHER */}
      {groups.length > 0 ? (
        <TabSwitcher
          value={groupBy}
          onChange={setGroupBy}
          tabs={[
            { key: "COLOR", label: "حسب اللون" },
            { key: "SIZE", label: "حسب المقاس" },
          ]}
        />
      ) : null}

      {/* GROUPS */}
      {groups.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : (
        groups.map((group) => {
          const groupKey = `${groupBy}:${group.key}`;
          const isGroupOpen = Boolean(expandedGroups[groupKey]);

          return (
            <View key={groupKey} style={groupStyles.colorCard}>
              <Pressable
                style={[
                  groupStyles.colorHeader,
                  isGroupOpen && groupStyles.colorHeaderOpen,
                ]}
                onPress={() =>
                  setExpandedGroups((prev) => ({
                    ...prev,
                    [groupKey]: !prev[groupKey],
                  }))
                }
              >
                <View style={groupStyles.headerRight}>
                  {groupBy === "COLOR" ? (
                    <View
                      style={[
                        groupStyles.dot,
                        { backgroundColor: colorDot(group.key) },
                      ]}
                    />
                  ) : (
                    <Ionicons
                      name="resize-outline"
                      size={16}
                      color={colors.primary}
                    />
                  )}
                  <View style={groupStyles.titleCol}>
                    <Text style={groupStyles.colorTitle} numberOfLines={1}>
                      {group.label}
                    </Text>
                    <Text style={groupStyles.lastCutText} numberOfLines={1}>
                      آخر قص: {formatLastCutDate(group.lastCutMs)}
                    </Text>
                  </View>
                </View>

                <View style={groupStyles.headerLeft}>
                  <View style={groupStyles.countChip}>
                    <Text style={groupStyles.countChipText}>
                      {group.cutQty} / {group.orderedQty}
                    </Text>
                  </View>
                  <Ionicons
                    name={isGroupOpen ? "chevron-up" : "chevron-down"}
                    size={16}
                    color="#64748B"
                  />
                </View>
              </Pressable>

              {isGroupOpen ? (
                <View style={groupStyles.sizesStack}>
                  {group.lines.map((line) => {
                    const lineKey = `${groupBy}:${line.id}`;
                    const isLineOpen = Boolean(expandedLines[lineKey]);
                    const mode: LineMode = modeMap[line.id] ?? "CUT";
                    const qtyValue = qtyMap[line.id] ?? "";
                    const numVal = Number(qtyValue);

                    const handleSave = () => {
                      if (!numVal || numVal <= 0) return;

                      if (mode === "CUT") {
                        recordCutting.mutate({
                          orderLineId: line.id,
                          quantity: numVal,
                        });
                      } else {
                        updateOrderedQty.mutate({
                          orderLineId: line.id,
                          color: line.color,
                          size: line.size,
                          orderedQty: numVal,
                        });
                      }
                    };

                    return (
                      <View key={lineKey} style={groupStyles.sizeCard}>
                        <Pressable
                          style={groupStyles.sizeHeader}
                          onPress={() =>
                            setExpandedLines((prev) => ({
                              ...prev,
                              [lineKey]: !prev[lineKey],
                            }))
                          }
                        >
                          {groupBy === "COLOR" ? (
                            <Text
                              style={groupStyles.sizeTitle}
                              numberOfLines={1}
                            >
                              مقاس {line.size}
                            </Text>
                          ) : (
                            <View style={groupStyles.headerRight}>
                              <View
                                style={[
                                  groupStyles.dot,
                                  { backgroundColor: colorDot(line.color) },
                                ]}
                              />
                              <Text
                                style={groupStyles.sizeTitle}
                                numberOfLines={1}
                              >
                                {line.color}
                              </Text>
                            </View>
                          )}

                          <View style={groupStyles.headerLeft}>
                            <Text style={groupStyles.sizeMeta}>
                              قص {line.cutQty} · مطلوب {line.orderedQty}
                            </Text>
                            <Ionicons
                              name={isLineOpen ? "chevron-up" : "chevron-down"}
                              size={15}
                              color="#64748B"
                            />
                          </View>
                        </Pressable>

                        {isLineOpen ? (
                          <View style={groupStyles.sizeBody}>
                            <View style={styles.lineStatsBar}>
                              <Pressable
                                style={[
                                  styles.lineStatCell,
                                  mode === "TOTAL" && styles.lineStatCellActive,
                                ]}
                                onPress={() => {
                                  setModeMap((prev) => ({
                                    ...prev,
                                    [line.id]: "TOTAL",
                                  }));
                                  setQtyMap((prev) => ({
                                    ...prev,
                                    [line.id]: String(line.orderedQty),
                                  }));
                                }}
                              >
                                <Text
                                  style={[
                                    styles.lineStatLabel,
                                    mode === "TOTAL" &&
                                      styles.lineStatLabelActive,
                                  ]}
                                >
                                  العدد الكلي
                                </Text>
                                <Text
                                  style={[
                                    styles.lineStatValue,
                                    mode === "TOTAL" &&
                                      styles.lineStatValueActive,
                                  ]}
                                >
                                  {line.orderedQty} قطعة
                                </Text>
                              </Pressable>

                              <View style={styles.lineStatDivider} />

                              <Pressable
                                style={[
                                  styles.lineStatCell,
                                  mode === "CUT" && styles.lineStatCellActive,
                                ]}
                                onPress={() => {
                                  setModeMap((prev) => ({
                                    ...prev,
                                    [line.id]: "CUT",
                                  }));
                                  setQtyMap((prev) => ({
                                    ...prev,
                                    [line.id]: "",
                                  }));
                                }}
                              >
                                <Text
                                  style={[
                                    styles.lineStatLabel,
                                    mode === "CUT" &&
                                      styles.lineStatLabelActive,
                                  ]}
                                >
                                  تم قصه
                                </Text>
                                <Text
                                  style={[
                                    styles.lineStatValue,
                                    mode === "CUT" &&
                                      styles.lineStatValueActive,
                                  ]}
                                >
                                  {line.cutQty} قطعة
                                </Text>
                              </Pressable>
                            </View>

                            <View style={styles.inputBlock}>
                              <Text style={styles.inputLabel}>
                                {mode === "TOTAL"
                                  ? "تعديل العدد الكلي :"
                                  : "إضافة للقص :"}
                              </Text>

                              <View style={styles.inputRow}>
                                <TextInput
                                  style={styles.input}
                                  placeholder="----"
                                  placeholderTextColor="#9A9088"
                                  value={qtyValue}
                                  onChangeText={(v) =>
                                    setQtyMap((prev) => ({
                                      ...prev,
                                      [line.id]: digitsOnly(v),
                                    }))
                                  }
                                  keyboardType="number-pad"
                                />

                                <Pressable
                                  style={[
                                    styles.saveBtn,
                                    (!numVal || isBusy) && { opacity: 0.5 },
                                  ]}
                                  disabled={!numVal || isBusy}
                                  onPress={handleSave}
                                >
                                  <Text style={styles.saveBtnText}>حفظ</Text>
                                </Pressable>
                              </View>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}
