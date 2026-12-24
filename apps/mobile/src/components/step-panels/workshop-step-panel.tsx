import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { CollapsibleCard } from "@/components/collapsible-card";
import { confirmDialog } from "@/components/confirm-modal";
import { StepActionsBar } from "@/components/step-actions-menu";
import { TabSwitcher } from "@/components/tab-switcher";
import {
  OrderDetail,
  Workshop,
  WorkshopCheckItem,
  WorkshopSection,
  WorkshopSummary,
  WorkshopTransferTarget,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { groupStyles } from "@/styles/cutting-groups.styles";
import { styles as panelStyles } from "@/styles/step-panel.styles";
import { colors, fonts, rtl, spacing } from "@/styles/theme";
import { checkStyles } from "@/styles/workshop-step-checks.styles";
import { styles } from "@/styles/workshop-step.styles";

type ReceiveDestination = "READY" | "SEWING" | "BUTTONHOLES" | "NEXT_STEP";

interface SendDraft {
  workshopId: string | null;
  workshopInput: string;
  sentQty: string;
  ratePerPiece: string;
  note: string;
}

interface ReceiveCheckDraft {
  status: "UNSET" | "PASSED" | "NEEDS_FIX";
  needsFixQty: string;
  note: string;
}

const EMPTY_DRAFT: SendDraft = {
  workshopId: null,
  workshopInput: "",
  sentQty: "",
  ratePerPiece: "",
  note: "",
};

const EMPTY_CHECK: ReceiveCheckDraft = {
  status: "UNSET",
  needsFixQty: "",
  note: "",
};

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

type GroupBy = "COLOR" | "SIZE";

function groupLinesBy<T extends { color: string; size: string }>(
  lines: T[],
  groupBy: GroupBy,
) {
  const map = new Map<string, { key: string; label: string; lines: T[] }>();
  for (const line of lines) {
    const key =
      groupBy === "COLOR"
        ? line.color.trim() || "بدون لون"
        : line.size.trim() || "بدون مقاس";
    const label = groupBy === "COLOR" ? key : `مقاس ${key}`;
    const existing = map.get(key);
    if (existing) {
      existing.lines.push(line);
    } else {
      map.set(key, { key, label, lines: [line] });
    }
  }
  return Array.from(map.values());
}

function groupBatchesByWorkshop(batches: WorkshopSummary["batches"]) {
  const map = new Map<
    string,
    {
      workshopId: string;
      workshopName: string;
      sentTotal: number;
      receivedTotal: number;
      remainingTotal: number;
      batches: WorkshopSummary["batches"];
    }
  >();

  for (const b of batches) {
    const key = b.workshop.id || b.workshop.name.trim() || "بدون مشغل";
    const existing = map.get(key);
    if (existing) {
      existing.sentTotal += b.sentQty;
      existing.receivedTotal += b.receivedQty;
      existing.remainingTotal += b.remainingQty;
      existing.batches.push(b);
    } else {
      map.set(key, {
        workshopId: key,
        workshopName: b.workshop.name,
        sentTotal: b.sentQty,
        receivedTotal: b.receivedQty,
        remainingTotal: b.remainingQty,
        batches: [b],
      });
    }
  }

  return Array.from(map.values());
}

export function WorkshopStepPanel({ order }: { order: OrderDetail }) {
  const id = order.id;
  const qc = useQueryClient();

  const workshopStep = order.steps.find((s) => s.type === "WORKSHOP");

  const [section, setSection] = useState<WorkshopSection>("SEWING");
  const [groupBy, setGroupBy] = useState<GroupBy>("COLOR");
  const [expandedColors, setExpandedColors] = useState<Record<string, boolean>>(
    {},
  );
  const [expandedLines, setExpandedLines] = useState<Record<string, boolean>>(
    {},
  );
  const [showCompletedBatches, setShowCompletedBatches] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, SendDraft>>({});
  const [receivingBatchId, setReceivingBatchId] = useState<string | null>(null);
  const [receiveQty, setReceiveQty] = useState("");
  const [receiveNote, setReceiveNote] = useState("");
  const [receiveDest, setReceiveDest] = useState<ReceiveDestination>("READY");
  const [receiveChecks, setReceiveChecks] = useState<
    Record<string, ReceiveCheckDraft>
  >({});
  const [returnedForFixOverride, setReturnedForFixOverride] = useState("");
  const [editingBatch, setEditingBatch] = useState<
    WorkshopSummary["batches"][number] | null
  >(null);
  const [editWorkshopId, setEditWorkshopId] = useState("");
  const [editOrderLineId, setEditOrderLineId] = useState("");
  const [editSentQty, setEditSentQty] = useState("");
  const [editRate, setEditRate] = useState("");
  const [editNote, setEditNote] = useState("");

  // Check-items manager state (SEWING only — applies to whole model)
  const [newCheckName, setNewCheckName] = useState("");

  const [transferQtyByLine, setTransferQtyByLine] = useState<
    Record<string, string>
  >({});

  const {
    data: summary,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["workshop-summary", id],
    queryFn: () => apiFetch<WorkshopSummary>(`/orders/${id}/workshop-summary`),
  });

  const { data: workshops = [] } = useQuery({
    queryKey: ["workshops"],
    queryFn: () => apiFetch<Workshop[]>("/workshops"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["workshop-summary", id] });
    qc.invalidateQueries({ queryKey: ["order-batches", id] });
    qc.invalidateQueries({ queryKey: ["production", id] });
    qc.invalidateQueries({ queryKey: ["fulfillment", id] });
    qc.invalidateQueries({ queryKey: ["workshops"] });
    qc.invalidateQueries({ queryKey: ["order", id] });
    qc.invalidateQueries({ queryKey: ["orders", "today"] });
  };

  const openEditBatch = (batch: WorkshopSummary["batches"][number]) => {
    setEditingBatch(batch);
    setEditWorkshopId(batch.workshop.id);
    setEditOrderLineId(batch.orderLine.id);
    setEditSentQty(String(batch.sentQty));
    setEditRate(String(batch.ratePerPieceMinor));
    setEditNote(batch.note ?? "");
  };

  const draftKey = (lineId: string) => `${section}:${lineId}`;
  const getDraft = (lineId: string): SendDraft =>
    drafts[draftKey(lineId)] ?? EMPTY_DRAFT;
  const updateDraft = (lineId: string, patch: Partial<SendDraft>) => {
    const key = draftKey(lineId);
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? EMPTY_DRAFT), ...patch },
    }));
  };

  const updateCheckDraft = (
    checkItemId: string,
    patch: Partial<ReceiveCheckDraft>,
  ) => {
    setReceiveChecks((prev) => ({
      ...prev,
      [checkItemId]: { ...(prev[checkItemId] ?? EMPTY_CHECK), ...patch },
    }));
  };

  const updateBatch = useMutation({
    mutationFn: (vars: {
      batchId: string;
      workshopId: string;
      orderLineId: string;
      sentQty: number;
      ratePerPieceMinor: number;
      note: string;
      autoCompletePrevious?: boolean;
    }) =>
      apiFetch(`/workshop-batches/${vars.batchId}`, {
        method: "PATCH",
        body: {
          workshopId: vars.workshopId,
          orderLineId: vars.orderLineId,
          sentQty: vars.sentQty,
          ratePerPieceMinor: vars.ratePerPieceMinor,
          note: vars.note,
          ...(vars.autoCompletePrevious ? { autoCompletePrevious: true } : {}),
        },
      }),
    onSuccess: () => {
      setEditingBatch(null);
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر تعديل الدفعة",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const deleteBatch = useMutation({
    mutationFn: (batchId: string) =>
      apiFetch(`/workshop-batches/${batchId}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر حذف الدفعة",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const handleConfirmDeleteBatch = (
    batch: WorkshopSummary["batches"][number],
  ) => {
    void confirmDialog({
      title: "حذف الدفعة",
      message: `هل أنت متأكد من حذف دفعة "${batch.workshop.name}" (${batch.orderLine.color} - مقاس ${batch.orderLine.size} · ${batch.sentQty} قطعة)؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await deleteBatch.mutateAsync(batch.id).catch(() => {});
      },
    });
  };

  const addCheckItem = useMutation({
    mutationFn: (name: string) =>
      apiFetch(`/orders/${id}/workshop-check-items`, {
        method: "POST",
        body: { name, applyToAllLines: true },
      }),
    onSuccess: () => {
      setNewCheckName("");
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر إضافة البند",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const deleteCheckItem = useMutation({
    mutationFn: (itemIds: string[]) =>
      Promise.all(
        itemIds.map((itemId) =>
          apiFetch(`/workshop-check-items/${itemId}`, { method: "DELETE" }),
        ),
      ),
    onSuccess: () => {
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر حذف البند",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const createWorkshop = useMutation({
    mutationFn: (vars: { lineId: string; name: string }) =>
      apiFetch<Workshop>("/workshops", {
        method: "POST",
        body: { name: vars.name },
      }),
    onSuccess: (created, vars) => {
      qc.invalidateQueries({ queryKey: ["workshops"] });
      updateDraft(vars.lineId, {
        workshopId: created.id,
        workshopInput: created.name,
      });
    },
    onError: (err) => {
      Alert.alert(
        "تعذر إضافة المشغل",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const sendBatch = useMutation({
    mutationFn: (vars: {
      orderLineId: string;
      workshopId: string;
      sentQty: number;
      ratePerPieceMinor: number;
      note?: string;
      autoCompletePrevious?: boolean;
    }) =>
      apiFetch(`/orders/${id}/workshop-batches`, {
        method: "POST",
        body: {
          orderLineId: vars.orderLineId,
          workshopId: vars.workshopId,
          section,
          sentQty: vars.sentQty,
          ratePerPieceMinor: vars.ratePerPieceMinor,
          note: vars.note,
          ...(vars.autoCompletePrevious ? { autoCompletePrevious: true } : {}),
        },
      }),
    onSuccess: (_data, vars) => {
      setDrafts((prev) => ({
        ...prev,
        [draftKey(vars.orderLineId)]: EMPTY_DRAFT,
      }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الإرسال",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const receiveBatch = useMutation({
    mutationFn: (vars: {
      batchId: string;
      quantity: number;
      destination: ReceiveDestination;
      returnedForFixQty?: number;
      checks?: Array<{
        checkItemId: string;
        passedAll: boolean;
        needsFixQty: number;
        note?: string;
      }>;
    }) =>
      apiFetch(`/workshop-batches/${vars.batchId}/receive`, {
        method: "POST",
        body: {
          quantity: vars.quantity,
          destination: vars.destination,
          note: receiveNote.trim() || undefined,
          ...(vars.returnedForFixQty !== undefined
            ? { returnedForFixQty: vars.returnedForFixQty }
            : {}),
          ...(vars.checks && vars.checks.length > 0
            ? { checks: vars.checks }
            : {}),
        },
      }),
    onSuccess: () => {
      setReceivingBatchId(null);
      setReceiveQty("");
      setReceiveNote("");
      setReceiveDest("READY");
      setReceiveChecks({});
      setReturnedForFixOverride("");
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الاستلام",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const transferPieces = useMutation({
    mutationFn: (vars: {
      orderLineId: string;
      toTarget: WorkshopTransferTarget;
      quantity: number;
      fromPool?: "AVAILABLE" | "READY";
    }) =>
      apiFetch(`/orders/${id}/workshop-transfers`, {
        method: "POST",
        body: {
          orderLineId: vars.orderLineId,
          fromSection: section,
          fromPool: vars.fromPool ?? "READY",
          toTarget: vars.toTarget,
          quantity: vars.quantity,
        },
      }),
    onSuccess: (_data, vars) => {
      setTransferQtyByLine((prev) => ({ ...prev, [vars.orderLineId]: "" }));
      setDrafts((prev) => ({
        ...prev,
        [draftKey(vars.orderLineId)]: EMPTY_DRAFT,
      }));
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "تعذر النقل",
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

  if (isError || !summary) {
    return (
      <View style={panelStyles.panel}>
        <Text style={styles.errorText}>
          {error instanceof ApiError
            ? `خطأ ${error.status}: ${error.message}`
            : "تعذر تحميل بيانات المشاغل"}
        </Text>
        <Pressable style={styles.saveBtn} onPress={() => refetch()}>
          <Text style={styles.saveBtnText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }

  const isSewing = section === "SEWING";
  const otherSection: WorkshopSection = isSewing ? "BUTTONHOLES" : "SEWING";
  const sectionLabel = isSewing ? "خياطة و تجميع" : "عراوي";
  const otherSectionLabel = isSewing ? "عراوي" : "خياطة و تجميع";

  const getStats = (line: WorkshopSummary["lines"][number]) =>
    isSewing ? line.sewing : line.buttonholes;

  const maxSendableOf = (line: WorkshopSummary["lines"][number]) => {
    const st = getStats(line);
    if (!isSewing) return st.availableToSend;
    const remainingOrdered = Math.max(0, line.orderedQty - st.sent);
    return Math.max(st.availableToSend, remainingOrdered);
  };

  const checkItemsByLineId = new Map<string, WorkshopCheckItem[]>(
    summary.lines.map((l) => [l.id, l.checkItems ?? []]),
  );

  const uniqueModelChecks = Array.from(
    summary.lines
      .reduce((map, line) => {
        for (const ci of line.checkItems ?? []) {
          const clean = ci.name.trim();
          const key = clean.toLowerCase();
          const existing = map.get(key);
          if (existing) {
            existing.ids.push(ci.id);
          } else {
            map.set(key, { name: clean, ids: [ci.id] });
          }
        }
        return map;
      }, new Map<string, { name: string; ids: string[] }>())
      .values(),
  );
  const totalCheckItemsCount = uniqueModelChecks.length;
  const openHolds = summary.openHolds ?? [];

  const sewingActiveCount = summary.lines.reduce(
    (s, l) =>
      s + l.sewing.availableToSend + l.sewing.atWorkshop + l.sewing.ready,
    0,
  );
  const buttonholesActiveCount = summary.lines.reduce(
    (s, l) =>
      s +
      l.buttonholes.availableToSend +
      l.buttonholes.atWorkshop +
      l.buttonholes.ready,
    0,
  );

  const availTotal = summary.lines.reduce(
    (s, l) => s + getStats(l).availableToSend,
    0,
  );
  const atWorkshopTotal = summary.lines.reduce(
    (s, l) => s + getStats(l).atWorkshop,
    0,
  );
  const readyTotal = summary.lines.reduce((s, l) => s + getStats(l).ready, 0);
  const nextStepTotal = summary.lines.reduce((s, l) => s + l.sentToNextStep, 0);

  const sectionBatches = summary.batches.filter(
    (b) => (b.section ?? "SEWING") === section,
  );
  const sendableLines = summary.lines.filter((l) => maxSendableOf(l) > 0);
  const readyLines = summary.lines.filter((l) => getStats(l).ready > 0);

  const readyGroups = groupLinesBy(readyLines, groupBy);
  const sendableGroups = groupLinesBy(sendableLines, groupBy);

  const activeBatches = sectionBatches.filter((b) => b.remainingQty > 0);
  const completedBatches = sectionBatches.filter((b) => b.remainingQty === 0);
  const visibleBatches = showCompletedBatches ? sectionBatches : activeBatches;
  const workshopBatchGroups = groupBatchesByWorkshop(visibleBatches);

  const handleConfirmDeleteCheckItem = (item: {
    name: string;
    ids: string[];
  }) => {
    void confirmDialog({
      title: "حذف بند الفحص",
      message: `هل تريد حذف بند "${item.name}" من كامل الموديل؟`,
      confirmText: "حذف",
      cancelText: "تراجع",
      tone: "danger",
      onConfirm: async () => {
        await deleteCheckItem.mutateAsync(item.ids).catch(() => {});
      },
    });
  };

  return (
    <View style={panelStyles.panel}>
      {/* 2-SECTION SWITCHER: خياطة و تجميع | عراوي */}
      <View style={{ flexDirection: "row-reverse", gap: 8 }}>
        {(
          [
            {
              key: "SEWING" as WorkshopSection,
              label: `خياطة و تجميع (${sewingActiveCount})`,
            },
            {
              key: "BUTTONHOLES" as WorkshopSection,
              label: `عراوي (${buttonholesActiveCount})`,
            },
          ] as const
        ).map((tab) => {
          const active = section === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[
                styles.chip,
                { flex: 1, alignItems: "center", paddingVertical: 8 },
                active && styles.chipActive,
              ]}
              onPress={() => {
                setSection(tab.key);
                setReceivingBatchId(null);
                setReceiveChecks({});
                setReturnedForFixOverride("");
                setShowCompletedBatches(false);
              }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* SECTION SUMMARY CARD */}
      <View style={styles.summaryCard}>
        <View style={local.summaryHeader}>
          <View style={local.summaryTopRow}>
            <Text style={local.summaryTitle} numberOfLines={1}>
              ملخص قسم {sectionLabel}
            </Text>
            {workshopStep ? (
              <View style={local.summaryActionsWrap}>
                <StepActionsBar step={workshopStep} />
              </View>
            ) : null}
          </View>

          <View style={local.summarySubRow}>
            <Text style={local.summarySub}>
              تم إرسال {nextStepTotal} قطعة للمرحلة التالية
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>متوفر للإرسال</Text>
            <Text style={styles.statValue}>{availTotal}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>عند المشغل</Text>
            <Text style={styles.statValue}>{atWorkshopTotal}</Text>
          </View>
          <View style={[styles.statBox, styles.statBoxAccent]}>
            <Text style={styles.statLabel}>جاهز</Text>
            <Text style={styles.statValueAccent}>{readyTotal}</Text>
          </View>
        </View>
      </View>

      {/* OPEN FIX HOLDS RETURNED FROM INSPECTION (SEWING ONLY) */}
      {isSewing && openHolds.length > 0 ? (
        <View style={checkStyles.holdsBox}>
          <View style={checkStyles.holdsHeader}>
            <Ionicons
              name="warning-outline"
              size={16}
              color={colors.dangerText}
            />
            <Text style={checkStyles.holdsTitle}>
              ملاحظات تصليح معلّقة ({openHolds.length})
            </Text>
          </View>
          {openHolds.map((h) => (
            <Text key={h.id} style={checkStyles.holdItemText}>
              • {h.orderLine.color} - مقاس {h.orderLine.size} ({h.quantity}{" "}
              قطعة): {h.reason}
            </Text>
          ))}
        </View>
      ) : null}

      {/* CHECK ITEMS MANAGER (SEWING ONLY) */}
      {isSewing && summary.lines.length > 0 ? (
        <CollapsibleCard
          title="بنود فحص الاستلام (خياطة وتجميع)"
          subtitle={
            totalCheckItemsCount > 0
              ? `${totalCheckItemsCount} بند مطبّق على كامل الموديل`
              : "أضف بنود الفحص مثل الجيبة أو الياقة لفحصها عند الاستلام"
          }
          badge={
            <View style={styles.availPill}>
              <Text style={styles.availPillText}>
                {totalCheckItemsCount} بنود
              </Text>
            </View>
          }
        >
          <View style={styles.workshopRow}>
            <TextInput
              style={[styles.inputSoft, { flex: 1 }]}
              placeholder="مثال: جيبة، ياقة، سحاب..."
              placeholderTextColor={colors.textMuted}
              value={newCheckName}
              onChangeText={setNewCheckName}
            />
            <Pressable
              style={[
                styles.addWorkshopBtn,
                (!newCheckName.trim() || addCheckItem.isPending) && {
                  opacity: 0.5,
                },
              ]}
              disabled={!newCheckName.trim() || addCheckItem.isPending}
              onPress={() => {
                const clean = newCheckName.trim();
                if (!clean) return;
                addCheckItem.mutate(clean);
              }}
            >
              <Text style={styles.addWorkshopBtnText}>
                {addCheckItem.isPending ? "جاري..." : "إضافة"}
              </Text>
            </Pressable>
          </View>

          {uniqueModelChecks.length > 0 ? (
            <View style={checkStyles.itemsListWrap}>
              <View style={styles.chipWrap}>
                {uniqueModelChecks.map((ci) => (
                  <View
                    key={ci.name.toLowerCase()}
                    style={checkStyles.itemChip}
                  >
                    <Text style={checkStyles.itemChipText}>{ci.name}</Text>
                    <Pressable
                      hitSlop={6}
                      disabled={deleteCheckItem.isPending}
                      onPress={() => handleConfirmDeleteCheckItem(ci)}
                    >
                      <Ionicons
                        name="close-circle"
                        size={15}
                        color={colors.dangerText}
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </CollapsibleCard>
      ) : null}

      {/* GROUPING SWITCHER FOR READY & SENDABLE LINES */}
      {readyGroups.length > 0 || sendableGroups.length > 0 ? (
        <TabSwitcher
          value={groupBy}
          onChange={setGroupBy}
          tabs={[
            { key: "COLOR", label: "حسب اللون" },
            { key: "SIZE", label: "حسب المقاس" },
          ]}
        />
      ) : null}

      {/* READY PIECES GROUPED BY COLOR OR SIZE */}
      {readyGroups.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>
            قطع جاهزة في {sectionLabel} ({readyTotal})
          </Text>
          {readyGroups.map((group) => {
            const groupKey = `ready:${section}:${groupBy}:${group.key}`;
            const isGroupOpen = Boolean(expandedColors[groupKey]);
            const groupReady = group.lines.reduce(
              (sum, l) => sum + getStats(l).ready,
              0,
            );

            return (
              <View key={groupKey} style={groupStyles.colorCard}>
                <Pressable
                  style={groupStyles.colorHeader}
                  onPress={() =>
                    setExpandedColors((prev) => ({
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
                        {group.lines.length}{" "}
                        {groupBy === "COLOR" ? "مقاس" : "لون"}
                      </Text>
                    </View>
                  </View>

                  <View style={groupStyles.headerLeft}>
                    <View style={groupStyles.countChip}>
                      <Text style={groupStyles.countChipText}>
                        جاهز {groupReady}
                      </Text>
                    </View>
                    <Ionicons
                      name={isGroupOpen ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={colors.textSecondary}
                    />
                  </View>
                </Pressable>

                {isGroupOpen ? (
                  <View style={groupStyles.sizesStack}>
                    {group.lines.map((line) => {
                      const lineKey = `ready-line:${section}:${groupBy}:${line.id}`;
                      const isLineOpen = Boolean(expandedLines[lineKey]);
                      const st = getStats(line);
                      const qtyStr =
                        transferQtyByLine[line.id] ?? String(st.ready);
                      const qtyNum = Number(qtyStr) || 0;
                      const validQty =
                        qtyNum > 0 &&
                        qtyNum <= st.ready &&
                        !transferPieces.isPending;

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
                                جاهز {st.ready}
                              </Text>
                              <Ionicons
                                name={
                                  isLineOpen ? "chevron-up" : "chevron-down"
                                }
                                size={15}
                                color={colors.textSecondary}
                              />
                            </View>
                          </Pressable>

                          {isLineOpen ? (
                            <View
                              style={[groupStyles.sizeBody, local.sizeBodyPad]}
                            >
                              <View style={styles.field}>
                                <Text style={styles.label}>
                                  العدد المراد نقله / إرساله
                                </Text>
                                <TextInput
                                  style={[
                                    styles.input,
                                    { textAlign: "center" },
                                  ]}
                                  placeholder={`حتى ${st.ready}`}
                                  placeholderTextColor={colors.textMuted}
                                  value={qtyStr}
                                  onChangeText={(v) =>
                                    setTransferQtyByLine((prev) => ({
                                      ...prev,
                                      [line.id]: digitsOnly(v),
                                    }))
                                  }
                                  keyboardType="number-pad"
                                  textAlign="center"
                                />
                              </View>

                              <View
                                style={{ flexDirection: "row-reverse", gap: 8 }}
                              >
                                <Pressable
                                  style={[
                                    styles.receiveBtn,
                                    { flex: 1 },
                                    !validQty && { opacity: 0.5 },
                                  ]}
                                  disabled={!validQty}
                                  onPress={() =>
                                    transferPieces.mutate({
                                      orderLineId: line.id,
                                      toTarget: otherSection,
                                      quantity: qtyNum,
                                    })
                                  }
                                >
                                  <Text style={styles.receiveBtnText}>
                                    نقل إلى {otherSectionLabel}
                                  </Text>
                                </Pressable>

                                <Pressable
                                  style={[
                                    styles.saveBtn,
                                    { flex: 1 },
                                    !validQty && { opacity: 0.5 },
                                  ]}
                                  disabled={!validQty}
                                  onPress={() =>
                                    transferPieces.mutate({
                                      orderLineId: line.id,
                                      toTarget: "NEXT_STEP",
                                      quantity: qtyNum,
                                    })
                                  }
                                >
                                  <Text style={styles.saveBtnText}>
                                    للمرحلة التالية
                                  </Text>
                                </Pressable>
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
          })}
        </>
      ) : null}

      {isSewing &&
      availTotal === 0 &&
      sewingActiveCount === 0 &&
      summary.lines.length > 0 ? (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryText}>
            لم يتم تسجيل القص بعد — يمكنك تسليم دفعة للمشغل هنا وسيتم إكمال
            مرحلة القص تلقائياً حسب العدد المدخل.
          </Text>
        </View>
      ) : null}

      {/* SEND BATCH CARDS GROUPED BY COLOR OR SIZE */}
      {summary.lines.length === 0 ? (
        <Text style={styles.empty}>
          حدد الألوان والمقاسات والكميات في مرحلة القماش أولاً
        </Text>
      ) : sendableGroups.length === 0 &&
        sectionBatches.length === 0 &&
        readyGroups.length === 0 ? (
        <Text style={styles.empty}>
          {isSewing
            ? "لا توجد قطع مقصوصة جاهزة للإرسال للخياطة بعد — سجّل القص أولاً"
            : "لا توجد قطع محوّلة إلى العراوي بعد — حوّل قطعاً من خياطة و تجميع أولاً"}
        </Text>
      ) : (
        sendableGroups.map((group) => {
          const groupKey = `send:${section}:${groupBy}:${group.key}`;
          const isGroupOpen = Boolean(expandedColors[groupKey]);
          const groupMaxSendable = group.lines.reduce(
            (sum, l) => sum + maxSendableOf(l),
            0,
          );

          return (
            <View key={groupKey} style={groupStyles.colorCard}>
              <Pressable
                style={groupStyles.colorHeader}
                onPress={() =>
                  setExpandedColors((prev) => ({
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
                      تسليم دفعة ({sectionLabel}) · {group.lines.length}{" "}
                      {groupBy === "COLOR" ? "مقاس" : "لون"}
                    </Text>
                  </View>
                </View>

                <View style={groupStyles.headerLeft}>
                  <View style={groupStyles.countChip}>
                    <Text style={groupStyles.countChipText}>
                      العدد {groupMaxSendable}
                    </Text>
                  </View>
                  <Ionicons
                    name={isGroupOpen ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={colors.textSecondary}
                  />
                </View>
              </Pressable>

              {isGroupOpen ? (
                <View style={groupStyles.sizesStack}>
                  {group.lines.map((line) => {
                    const lineKey = `send-line:${section}:${groupBy}:${line.id}`;
                    const isLineOpen = Boolean(expandedLines[lineKey]);
                    const available = getStats(line).availableToSend;
                    const maxCanSend = maxSendableOf(line);
                    const draft = getDraft(line.id);

                    const matchedWorkshop =
                      workshops.find((w) => w.id === draft.workshopId) ??
                      workshops.find(
                        (w) =>
                          w.name.trim().toLowerCase() ===
                          draft.workshopInput.trim().toLowerCase(),
                      );

                    const qtyNum = Number(draft.sentQty) || 0;
                    const willAutoFill = isSewing && qtyNum > available;
                    const canMoveBeforeSend =
                      qtyNum > 0 &&
                      qtyNum <= available &&
                      !transferPieces.isPending;
                    const canSend =
                      Boolean(matchedWorkshop) &&
                      qtyNum > 0 &&
                      qtyNum <= maxCanSend &&
                      !sendBatch.isPending;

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
                              العدد {maxCanSend}
                            </Text>
                            <Ionicons
                              name={isLineOpen ? "chevron-up" : "chevron-down"}
                              size={15}
                              color={colors.textSecondary}
                            />
                          </View>
                        </Pressable>

                        {isLineOpen ? (
                          <View
                            style={[groupStyles.sizeBody, local.sizeBodyPad]}
                          >
                            <View style={styles.formBox}>
                              <View style={styles.fieldRow}>
                                <View style={styles.field}>
                                  <Text style={styles.label}>العدد</Text>
                                  <TextInput
                                    style={[
                                      styles.input,
                                      { textAlign: "center" },
                                    ]}
                                    placeholder={`حتى ${maxCanSend}`}
                                    placeholderTextColor={colors.textMuted}
                                    value={draft.sentQty}
                                    onChangeText={(v) =>
                                      updateDraft(line.id, {
                                        sentQty: digitsOnly(v),
                                      })
                                    }
                                    keyboardType="number-pad"
                                    textAlign="center"
                                  />
                                  {willAutoFill ? (
                                    <Text style={styles.meta}>
                                      سيتم إكمال مرحلة القص تلقائياً لـ{" "}
                                      {qtyNum - available} قطعة
                                    </Text>
                                  ) : null}
                                </View>

                                <View style={styles.field}>
                                  <Text style={styles.label}>اجر القطعة</Text>
                                  <View style={styles.currencyInputWrap}>
                                    <TextInput
                                      style={styles.currencyInputInner}
                                      placeholder="0"
                                      placeholderTextColor={colors.textMuted}
                                      value={draft.ratePerPiece}
                                      onChangeText={(v) =>
                                        updateDraft(line.id, {
                                          ratePerPiece: digitsOnly(v),
                                        })
                                      }
                                      keyboardType="number-pad"
                                      textAlign="center"
                                    />
                                    <Text style={styles.currencySuffix}>
                                      ل.س
                                    </Text>
                                  </View>
                                </View>
                              </View>

                              <Text style={styles.label}>اسم المشغل :</Text>
                              <View style={styles.workshopRow}>
                                <TextInput
                                  style={[styles.inputSoft, { flex: 1 }]}
                                  placeholder="----"
                                  placeholderTextColor={colors.textMuted}
                                  value={draft.workshopInput}
                                  onChangeText={(v) =>
                                    updateDraft(line.id, {
                                      workshopInput: v,
                                      workshopId: null,
                                    })
                                  }
                                />

                                <Pressable
                                  style={[
                                    styles.addWorkshopBtn,
                                    (!draft.workshopInput.trim() ||
                                      createWorkshop.isPending) && {
                                      opacity: 0.5,
                                    },
                                  ]}
                                  disabled={
                                    !draft.workshopInput.trim() ||
                                    createWorkshop.isPending
                                  }
                                  onPress={() => {
                                    const clean = draft.workshopInput.trim();
                                    if (!clean) return;
                                    createWorkshop.mutate({
                                      lineId: line.id,
                                      name: clean,
                                    });
                                  }}
                                >
                                  <Text style={styles.addWorkshopBtnText}>
                                    إضافة مشغل
                                  </Text>
                                </Pressable>
                              </View>

                              {workshops.length > 0 ? (
                                <View style={styles.chipWrap}>
                                  {workshops.map((w) => {
                                    const active = matchedWorkshop?.id === w.id;
                                    return (
                                      <Pressable
                                        key={w.id}
                                        style={[
                                          styles.chip,
                                          active && styles.chipActive,
                                        ]}
                                        onPress={() =>
                                          updateDraft(line.id, {
                                            workshopId: w.id,
                                            workshopInput: w.name,
                                          })
                                        }
                                      >
                                        <Text
                                          style={[
                                            styles.chipText,
                                            active && styles.chipTextActive,
                                          ]}
                                        >
                                          {w.name}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              ) : null}

                              <Text style={styles.label}>
                                ملاحظات التسليم (اختياري):
                              </Text>
                              <TextInput
                                style={styles.inputSoft}
                                placeholder="أضف ملاحظة..."
                                placeholderTextColor={colors.textMuted}
                                value={draft.note}
                                onChangeText={(v) =>
                                  updateDraft(line.id, { note: v })
                                }
                              />
                            </View>

                            <View
                              style={{ flexDirection: "row-reverse", gap: 8 }}
                            >
                              <Pressable
                                style={[
                                  styles.receiveBtn,
                                  { flex: 1 },
                                  !canMoveBeforeSend && { opacity: 0.5 },
                                ]}
                                disabled={!canMoveBeforeSend}
                                onPress={() =>
                                  transferPieces.mutate({
                                    orderLineId: line.id,
                                    toTarget: otherSection,
                                    quantity: qtyNum,
                                    fromPool: "AVAILABLE",
                                  })
                                }
                              >
                                <Text style={styles.receiveBtnText}>
                                  نقل إلى {otherSectionLabel}
                                </Text>
                              </Pressable>

                              <Pressable
                                style={[
                                  styles.saveBtn,
                                  { flex: 1 },
                                  !canSend && { opacity: 0.5 },
                                ]}
                                disabled={!canSend}
                                onPress={() => {
                                  if (!matchedWorkshop) return;
                                  sendBatch.mutate({
                                    orderLineId: line.id,
                                    workshopId: matchedWorkshop.id,
                                    sentQty: qtyNum,
                                    ratePerPieceMinor:
                                      Number(draft.ratePerPiece) || 0,
                                    note: draft.note.trim() || undefined,
                                    autoCompletePrevious: willAutoFill,
                                  });
                                }}
                              >
                                <Ionicons
                                  name="checkmark"
                                  size={16}
                                  color={colors.onPrimary}
                                />
                                <Text style={styles.saveBtnText}>
                                  {sendBatch.isPending
                                    ? "جاري الحفظ..."
                                    : "تسليم للمشغل"}
                                </Text>
                              </Pressable>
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

      {/* SENT BATCHES GROUPED BY WORKSHOP */}
      {sectionBatches.length > 0 ? (
        <Text style={styles.sectionTitle}>
          دفعات {sectionLabel} ({activeBatches.length}
          {completedBatches.length > 0
            ? ` · ${completedBatches.length} مكتملة`
            : ""}
          )
        </Text>
      ) : null}

      {workshopBatchGroups.map((group) => {
        const wsKey = `ws:${section}:${group.workshopId}`;
        const isWorkshopOpen = Boolean(expandedColors[wsKey]);

        return (
          <View key={wsKey} style={groupStyles.colorCard}>
            <Pressable
              style={groupStyles.colorHeader}
              onPress={() =>
                setExpandedColors((prev) => ({
                  ...prev,
                  [wsKey]: !prev[wsKey],
                }))
              }
            >
              <View style={groupStyles.headerRight}>
                <Ionicons
                  name="business-outline"
                  size={16}
                  color={colors.primary}
                />
                <View style={groupStyles.titleCol}>
                  <Text style={groupStyles.colorTitle} numberOfLines={1}>
                    {group.workshopName}
                  </Text>
                  <Text style={groupStyles.lastCutText} numberOfLines={1}>
                    {group.batches.length} دفعة · متبقي {group.remainingTotal}
                  </Text>
                </View>
              </View>

              <View style={groupStyles.headerLeft}>
                <View style={groupStyles.countChip}>
                  <Text style={groupStyles.countChipText}>
                    {group.receivedTotal} / {group.sentTotal}
                  </Text>
                </View>
                <Ionicons
                  name={isWorkshopOpen ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={colors.textSecondary}
                />
              </View>
            </Pressable>

            {isWorkshopOpen ? (
              <View style={groupStyles.sizesStack}>
                {group.batches.map((b) => {
                  const batchKey = `batch:${b.id}`;
                  const isBatchOpen = Boolean(expandedLines[batchKey]);
                  const isReceiving = receivingBatchId === b.id;
                  const done = b.remainingQty === 0;
                  const recQtyNum = Number(receiveQty) || 0;
                  const lineChecks = isSewing
                    ? (checkItemsByLineId.get(b.orderLineId) ?? [])
                    : [];

                  const checksValid =
                    !isSewing ||
                    lineChecks.length === 0 ||
                    lineChecks.every((ci) => {
                      const entry = receiveChecks[ci.id] ?? EMPTY_CHECK;
                      if (entry.status === "PASSED") return true;
                      if (entry.status === "NEEDS_FIX") {
                        const fixNum = Number(entry.needsFixQty) || 0;
                        return fixNum >= 1 && fixNum <= recQtyNum;
                      }
                      return false;
                    });

                  const fixEntries = isSewing
                    ? lineChecks
                        .map((ci) => {
                          const entry = receiveChecks[ci.id];
                          const qty =
                            entry?.status === "NEEDS_FIX"
                              ? Number(entry.needsFixQty) || 0
                              : 0;
                          return { id: ci.id, qty };
                        })
                        .filter((e) => e.qty > 0)
                    : [];

                  const maxFixQty = fixEntries.reduce(
                    (m, e) => Math.max(m, e.qty),
                    0,
                  );
                  const sumFixQty = fixEntries.reduce((s, e) => s + e.qty, 0);
                  const maxPossibleReturned = Math.min(recQtyNum, sumFixQty);

                  const hasAnyFixes = fixEntries.length > 0;
                  const hasMultipleFixItems = fixEntries.length > 1;

                  const computedReturnedQty = !hasAnyFixes
                    ? 0
                    : hasMultipleFixItems && returnedForFixOverride !== ""
                      ? Number(returnedForFixOverride) || 0
                      : maxPossibleReturned;

                  const returnedOverrideValid =
                    !hasAnyFixes ||
                    (computedReturnedQty >= maxFixQty &&
                      computedReturnedQty <= maxPossibleReturned);

                  const acceptedQty = Math.max(
                    0,
                    recQtyNum - computedReturnedQty,
                  );

                  const canReceive =
                    recQtyNum > 0 &&
                    recQtyNum <= b.remainingQty &&
                    checksValid &&
                    returnedOverrideValid &&
                    !receiveBatch.isPending;

                  const destOptions: Array<{
                    value: ReceiveDestination;
                    label: string;
                  }> = [
                    { value: "READY", label: "جاهز في القسم" },
                    {
                      value: otherSection,
                      label: `غير جاهز — يحتاج ${otherSectionLabel}`,
                    },
                    {
                      value: "NEXT_STEP",
                      label: "إرسال مباشر للمرحلة التالية",
                    },
                  ];

                  return (
                    <View key={batchKey} style={groupStyles.sizeCard}>
                      <Pressable
                        style={groupStyles.sizeHeader}
                        onPress={() =>
                          setExpandedLines((prev) => ({
                            ...prev,
                            [batchKey]: !prev[batchKey],
                          }))
                        }
                      >
                        <View style={groupStyles.headerRight}>
                          <View
                            style={[
                              groupStyles.dot,
                              { backgroundColor: colorDot(b.orderLine.color) },
                            ]}
                          />
                          <Text style={groupStyles.sizeTitle} numberOfLines={1}>
                            {b.orderLine.color} - مقاس {b.orderLine.size}
                          </Text>
                        </View>

                        <View style={groupStyles.headerLeft}>
                          <Text style={groupStyles.sizeMeta}>
                            {b.receivedQty} / {b.sentQty}
                          </Text>
                          <Ionicons
                            name={isBatchOpen ? "chevron-up" : "chevron-down"}
                            size={15}
                            color={colors.textSecondary}
                          />
                        </View>
                      </Pressable>

                      {isBatchOpen ? (
                        <View style={[groupStyles.sizeBody, local.sizeBodyPad]}>
                          <View style={styles.batchStats}>
                            <View style={styles.batchStatCell}>
                              <Text style={styles.batchStatLabel}>مرسل</Text>
                              <Text style={styles.batchStatValue}>
                                {b.sentQty}
                              </Text>
                            </View>
                            <View style={styles.batchStatDivider} />
                            <View style={styles.batchStatCell}>
                              <Text style={styles.batchStatLabel}>مستلم</Text>
                              <Text style={styles.batchStatReceived}>
                                {b.receivedQty}
                              </Text>
                            </View>
                            <View style={styles.batchStatDivider} />
                            <View style={styles.batchStatCell}>
                              <Text style={styles.batchStatLabel}>متبقي</Text>
                              <Text
                                style={
                                  done
                                    ? styles.batchStatValue
                                    : styles.batchStatRemaining
                                }
                              >
                                {b.remainingQty}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.meta}>
                            أجر القطعة: {b.ratePerPieceMinor} ل.س
                          </Text>
                          {b.note ? (
                            <Text style={styles.batchNote}>
                              ملاحظة التسليم: {b.note}
                            </Text>
                          ) : null}

                          {/* Edit / Delete Batch Actions */}
                          <View style={checkStyles.batchActionsRow}>
                            <Pressable
                              style={checkStyles.batchEditBtn}
                              onPress={() => openEditBatch(b)}
                            >
                              <Ionicons
                                name="create-outline"
                                size={15}
                                color={colors.primary}
                              />
                              <Text style={checkStyles.batchEditBtnText}>
                                تعديل الدفعة
                              </Text>
                            </Pressable>

                            {(b.receipts?.length ?? 0) === 0 ? (
                              <Pressable
                                style={checkStyles.batchDeleteBtn}
                                disabled={deleteBatch.isPending}
                                onPress={() => handleConfirmDeleteBatch(b)}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={15}
                                  color={colors.dangerText}
                                />
                                <Text style={checkStyles.batchDeleteBtnText}>
                                  حذف
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>

                          {b.remainingQty > 0 ? (
                            <>
                              <Pressable
                                style={[
                                  styles.receiveBtn,
                                  isReceiving && styles.receiveBtnActive,
                                ]}
                                onPress={() => {
                                  setReceiveQty("");
                                  setReceiveNote("");
                                  setReceiveDest("READY");
                                  setReceiveChecks({});
                                  setReturnedForFixOverride("");
                                  setReceivingBatchId(
                                    isReceiving ? null : b.id,
                                  );
                                }}
                              >
                                <Text
                                  style={[
                                    styles.receiveBtnText,
                                    isReceiving && { color: colors.dangerText },
                                  ]}
                                >
                                  {isReceiving ? "إلغاء" : "استلام قطع"}
                                </Text>
                              </Pressable>

                              {isReceiving ? (
                                <View style={styles.formBox}>
                                  <View style={styles.field}>
                                    <Text style={styles.label}>
                                      العدد المستلم
                                    </Text>
                                    <TextInput
                                      style={[
                                        styles.input,
                                        { textAlign: "center" },
                                      ]}
                                      placeholder={`حتى ${b.remainingQty}`}
                                      placeholderTextColor={colors.textMuted}
                                      value={receiveQty}
                                      onChangeText={(v) => {
                                        setReceiveQty(digitsOnly(v));
                                        setReturnedForFixOverride("");
                                      }}
                                      keyboardType="number-pad"
                                      textAlign="center"
                                    />
                                  </View>

                                  {/* REQUIRED INSPECTION CHECKLIST (SEWING ONLY) */}
                                  {isSewing && lineChecks.length > 0 ? (
                                    <View style={checkStyles.checklistBox}>
                                      <Text style={checkStyles.checklistTitle}>
                                        فحص البنود قبل الحفظ (مطلوب)
                                      </Text>

                                      {lineChecks.map((ci) => {
                                        const entry =
                                          receiveChecks[ci.id] ?? EMPTY_CHECK;
                                        const isPassed =
                                          entry.status === "PASSED";
                                        const fixNum =
                                          Number(entry.needsFixQty) || 0;
                                        const fixExceeds =
                                          entry.status === "NEEDS_FIX" &&
                                          recQtyNum > 0 &&
                                          fixNum > recQtyNum;

                                        return (
                                          <View
                                            key={ci.id}
                                            style={checkStyles.checkRowCard}
                                          >
                                            <View
                                              style={checkStyles.checkRowTop}
                                            >
                                              <Pressable
                                                style={checkStyles.checkboxWrap}
                                                onPress={() => {
                                                  if (isPassed) {
                                                    updateCheckDraft(ci.id, {
                                                      status: "UNSET",
                                                      needsFixQty: "",
                                                    });
                                                  } else {
                                                    updateCheckDraft(ci.id, {
                                                      status: "PASSED",
                                                      needsFixQty: "",
                                                      note: "",
                                                    });
                                                  }
                                                }}
                                              >
                                                <View
                                                  style={[
                                                    checkStyles.checkbox,
                                                    isPassed &&
                                                      checkStyles.checkboxChecked,
                                                  ]}
                                                >
                                                  {isPassed ? (
                                                    <Ionicons
                                                      name="checkmark"
                                                      size={14}
                                                      color="#FFFFFF"
                                                    />
                                                  ) : null}
                                                </View>
                                                <View style={{ flexShrink: 1 }}>
                                                  <Text
                                                    style={
                                                      checkStyles.checkItemName
                                                    }
                                                  >
                                                    {ci.name}
                                                  </Text>
                                                  <Text
                                                    style={
                                                      checkStyles.checkItemHint
                                                    }
                                                  >
                                                    {isPassed
                                                      ? recQtyNum > 0
                                                        ? `سليم لكل القطع (${recQtyNum})`
                                                        : "سليم للكل"
                                                      : "حدّد إذا كان سليماً للكل"}
                                                  </Text>
                                                </View>
                                              </Pressable>

                                              <View
                                                style={checkStyles.fixInputCol}
                                              >
                                                <Text
                                                  style={
                                                    checkStyles.fixInputLabel
                                                  }
                                                >
                                                  عدد التصليح
                                                </Text>
                                                <TextInput
                                                  style={[
                                                    checkStyles.fixInput,
                                                    fixExceeds &&
                                                      checkStyles.fixInputError,
                                                  ]}
                                                  placeholder="0"
                                                  placeholderTextColor={
                                                    colors.textMuted
                                                  }
                                                  keyboardType="number-pad"
                                                  textAlign="center"
                                                  value={entry.needsFixQty}
                                                  onChangeText={(raw) => {
                                                    const clean =
                                                      digitsOnly(raw);
                                                    const n =
                                                      Number(clean) || 0;
                                                    if (n > 0) {
                                                      updateCheckDraft(ci.id, {
                                                        status: "NEEDS_FIX",
                                                        needsFixQty: clean,
                                                      });
                                                    } else {
                                                      updateCheckDraft(ci.id, {
                                                        status: "UNSET",
                                                        needsFixQty: "",
                                                        note: "",
                                                      });
                                                    }
                                                  }}
                                                />
                                              </View>
                                            </View>

                                            {fixExceeds ? (
                                              <Text
                                                style={checkStyles.errorHint}
                                              >
                                                عدد التصليح أكبر من العدد
                                                المستلم ({recQtyNum})
                                              </Text>
                                            ) : null}

                                            {entry.status === "NEEDS_FIX" ? (
                                              <TextInput
                                                style={checkStyles.fixNoteInput}
                                                placeholder={`ملاحظة تصليح ${ci.name} (اختياري)...`}
                                                placeholderTextColor={
                                                  colors.textMuted
                                                }
                                                value={entry.note}
                                                onChangeText={(txt) =>
                                                  updateCheckDraft(ci.id, {
                                                    note: txt,
                                                  })
                                                }
                                              />
                                            ) : null}
                                          </View>
                                        );
                                      })}

                                      {recQtyNum > 0 && !checksValid ? (
                                        <Text style={checkStyles.errorHint}>
                                          يرجى تحديد "سليم للكل" أو إدخال عدد
                                          تصليح صحيح لكل بند قبل الحفظ
                                        </Text>
                                      ) : null}

                                      {hasAnyFixes && recQtyNum > 0 ? (
                                        <View style={{ gap: 6 }}>
                                          {hasMultipleFixItems ? (
                                            <View
                                              style={checkStyles.checkRowTop}
                                            >
                                              <Text
                                                style={
                                                  checkStyles.checkItemHint
                                                }
                                              >
                                                إجمالي القطع المعادة (بين{" "}
                                                {maxFixQty} و{" "}
                                                {maxPossibleReturned}):
                                              </Text>
                                              <TextInput
                                                style={[
                                                  checkStyles.fixInput,
                                                  !returnedOverrideValid &&
                                                    checkStyles.fixInputError,
                                                ]}
                                                placeholder={String(
                                                  maxPossibleReturned,
                                                )}
                                                placeholderTextColor={
                                                  colors.textMuted
                                                }
                                                keyboardType="number-pad"
                                                textAlign="center"
                                                value={
                                                  returnedForFixOverride !== ""
                                                    ? returnedForFixOverride
                                                    : String(
                                                        maxPossibleReturned,
                                                      )
                                                }
                                                onChangeText={(raw) =>
                                                  setReturnedForFixOverride(
                                                    digitsOnly(raw),
                                                  )
                                                }
                                              />
                                            </View>
                                          ) : null}

                                          <Text style={checkStyles.fixInfoHint}>
                                            من أصل {recQtyNum} قطعة: سيتم استلام{" "}
                                            {acceptedQty} قطعة سليمة وإعادة{" "}
                                            {computedReturnedQty} قطعة للتصليح
                                            (تبقى عند المشغل حتى تعديلها
                                            واستلامها).
                                          </Text>
                                        </View>
                                      ) : null}
                                    </View>
                                  ) : null}

                                  <Text style={styles.label}>
                                    حالة القطع المستلمة:
                                  </Text>
                                  <View style={styles.chipWrap}>
                                    {destOptions.map((opt) => {
                                      const active = receiveDest === opt.value;
                                      return (
                                        <Pressable
                                          key={opt.value}
                                          style={[
                                            styles.chip,
                                            active && styles.chipActive,
                                          ]}
                                          onPress={() =>
                                            setReceiveDest(opt.value)
                                          }
                                        >
                                          <Text
                                            style={[
                                              styles.chipText,
                                              active && styles.chipTextActive,
                                            ]}
                                          >
                                            {opt.label}
                                          </Text>
                                        </Pressable>
                                      );
                                    })}
                                  </View>

                                  <Text style={styles.label}>
                                    ملاحظات الاستلام (اختياري):
                                  </Text>
                                  <TextInput
                                    style={styles.inputSoft}
                                    placeholder="أضف ملاحظة..."
                                    placeholderTextColor={colors.textMuted}
                                    value={receiveNote}
                                    onChangeText={setReceiveNote}
                                  />
                                  <View style={styles.saveRow}>
                                    <Pressable
                                      style={[
                                        styles.saveBtn,
                                        !canReceive && { opacity: 0.5 },
                                      ]}
                                      disabled={!canReceive}
                                      onPress={() => {
                                        const checksPayload =
                                          isSewing && lineChecks.length > 0
                                            ? lineChecks.map((ci) => {
                                                const entry =
                                                  receiveChecks[ci.id] ??
                                                  EMPTY_CHECK;
                                                const passedAll =
                                                  entry.status === "PASSED";
                                                return {
                                                  checkItemId: ci.id,
                                                  passedAll,
                                                  needsFixQty: passedAll
                                                    ? 0
                                                    : Number(
                                                        entry.needsFixQty,
                                                      ) || 0,
                                                  note:
                                                    entry.note.trim() ||
                                                    undefined,
                                                };
                                              })
                                            : undefined;

                                        receiveBatch.mutate({
                                          batchId: b.id,
                                          quantity: recQtyNum,
                                          destination: receiveDest,
                                          returnedForFixQty: hasAnyFixes
                                            ? computedReturnedQty
                                            : undefined,
                                          checks: checksPayload,
                                        });
                                      }}
                                    >
                                      <Ionicons
                                        name="checkmark"
                                        size={16}
                                        color={colors.onPrimary}
                                      />
                                      <Text style={styles.saveBtnText}>
                                        {receiveBatch.isPending
                                          ? "جاري الحفظ..."
                                          : "حفظ"}
                                      </Text>
                                    </Pressable>
                                  </View>
                                </View>
                              ) : null}
                            </>
                          ) : null}

                          {b.receipts && b.receipts.length > 0 ? (
                            <View style={styles.receiptsBox}>
                              <Text style={styles.receiptsTitle}>
                                سجل الاستلام ({b.receipts.length})
                              </Text>
                              {b.receipts.map((r) => (
                                <View key={r.id} style={styles.receiptRow}>
                                  <View style={styles.receiptTop}>
                                    <View style={local.receiptQtyWrap}>
                                      <Text style={styles.receiptQty}>
                                        {r.quantity > 0
                                          ? `${r.quantity} قطعة سليمة`
                                          : "0 قطعة سليمة (مُعاد للتصليح)"}
                                      </Text>
                                      {r.quantity > 0 ? (
                                        <View style={local.inspectedBadge}>
                                          <Ionicons
                                            name="checkmark-circle"
                                            size={13}
                                            color={colors.ok}
                                          />
                                          <Text
                                            style={local.inspectedBadgeText}
                                          >
                                            فحص
                                          </Text>
                                        </View>
                                      ) : null}
                                    </View>
                                    <Text style={styles.meta}>
                                      {fmtDate(r.createdAt)}
                                    </Text>
                                  </View>
                                  {r.note ? (
                                    <Text style={styles.receiptNote}>
                                      {r.note}
                                    </Text>
                                  ) : null}
                                  {r.checkResults &&
                                  r.checkResults.length > 0 ? (
                                    <View style={checkStyles.resultBadgesRow}>
                                      {r.checkResults.map((cr) => (
                                        <View
                                          key={cr.id}
                                          style={[
                                            checkStyles.resultBadge,
                                            cr.passedAll
                                              ? checkStyles.resultBadgeOk
                                              : checkStyles.resultBadgeFix,
                                          ]}
                                        >
                                          <Text
                                            style={[
                                              checkStyles.resultBadgeText,
                                              cr.passedAll
                                                ? checkStyles.resultBadgeTextOk
                                                : checkStyles.resultBadgeTextFix,
                                            ]}
                                          >
                                            {cr.passedAll
                                              ? `✓ ${cr.itemName}`
                                              : `⚠ ${cr.itemName}: ${cr.needsFixQty} تصليح${
                                                  cr.note ? ` (${cr.note})` : ""
                                                }`}
                                          </Text>
                                        </View>
                                      ))}
                                    </View>
                                  ) : null}
                                </View>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}

      {completedBatches.length > 0 ? (
        <Pressable
          style={({ pressed }) => [
            local.showMoreBtn,
            pressed && { opacity: 0.75 },
          ]}
          onPress={() => setShowCompletedBatches((prev) => !prev)}
        >
          <Ionicons
            name={showCompletedBatches ? "chevron-up" : "chevron-down"}
            size={15}
            color={colors.primary}
          />
          <Text style={local.showMoreBtnText}>
            {showCompletedBatches
              ? "إخفاء الدفعات المكتملة"
              : `عرض المزيد (${completedBatches.length} مكتملة)`}
          </Text>
        </Pressable>
      ) : null}

      {/* EDIT BATCH MODAL */}
      <Modal
        visible={editingBatch !== null}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => !updateBatch.isPending && setEditingBatch(null)}
      >
        <View style={checkStyles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => !updateBatch.isPending && setEditingBatch(null)}
          />

          {editingBatch
            ? (() => {
                const hasReceipts = (editingBatch.receipts?.length ?? 0) > 0;
                const targetLine = summary.lines.find(
                  (l) => l.id === editOrderLineId,
                );
                const sameLine = editOrderLineId === editingBatch.orderLine.id;
                const isBatchSewing =
                  (editingBatch.section ?? "SEWING") === "SEWING";
                const targetStats = targetLine
                  ? isBatchSewing
                    ? targetLine.sewing
                    : targetLine.buttonholes
                  : null;

                const editQtyNum = Number(editSentQty) || 0;
                const availOnTarget = targetStats
                  ? targetStats.availableToSend +
                    (sameLine ? editingBatch.sentQty : 0)
                  : 0;
                const remOrderedOnTarget =
                  targetLine && targetStats
                    ? Math.max(0, targetLine.orderedQty - targetStats.sent) +
                      (sameLine ? editingBatch.sentQty : 0)
                    : 0;
                const maxEditable = isBatchSewing
                  ? Math.max(availOnTarget, remOrderedOnTarget)
                  : availOnTarget;

                const requiredExtra = sameLine
                  ? Math.max(0, editQtyNum - editingBatch.sentQty)
                  : editQtyNum;
                const willAutoFillEdit =
                  isBatchSewing &&
                  targetStats !== null &&
                  requiredExtra > targetStats.availableToSend;

                const qtyValid =
                  editQtyNum >= Math.max(1, editingBatch.receivedQty) &&
                  editQtyNum <= maxEditable;
                const canSaveEdit =
                  Boolean(editWorkshopId) &&
                  Boolean(editOrderLineId) &&
                  qtyValid &&
                  !updateBatch.isPending;

                return (
                  <View style={checkStyles.modalCard}>
                    <View style={checkStyles.modalHeader}>
                      <Text style={checkStyles.modalTitle}>
                        تعديل بيانات الدفعة
                      </Text>
                      <Pressable
                        hitSlop={8}
                        disabled={updateBatch.isPending}
                        onPress={() => setEditingBatch(null)}
                      >
                        <Ionicons
                          name="close"
                          size={20}
                          color={colors.textPrimary}
                        />
                      </Pressable>
                    </View>

                    <ScrollView
                      style={{ maxHeight: 460 }}
                      contentContainerStyle={{ gap: 10, paddingVertical: 4 }}
                      keyboardShouldPersistTaps="handled"
                    >
                      {/* Workshop Selector */}
                      <View style={{ gap: 6 }}>
                        <Text style={styles.label}>المشغل:</Text>
                        <View style={styles.chipWrap}>
                          {workshops.map((w) => {
                            const active = editWorkshopId === w.id;
                            return (
                              <Pressable
                                key={w.id}
                                style={[
                                  styles.chip,
                                  active && styles.chipActive,
                                ]}
                                onPress={() => setEditWorkshopId(w.id)}
                              >
                                <Text
                                  style={[
                                    styles.chipText,
                                    active && styles.chipTextActive,
                                  ]}
                                >
                                  {w.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      {/* Color / Size Selector */}
                      <View style={{ gap: 6 }}>
                        <Text style={styles.label}>اللون والمقاس:</Text>
                        {hasReceipts ? (
                          <Text style={checkStyles.lockedHint}>
                            لا يمكن تغيير اللون/المقاس بعد تسجيل استلامات ({" "}
                            {editingBatch.orderLine.color} - مقاس{" "}
                            {editingBatch.orderLine.size})
                          </Text>
                        ) : (
                          <View style={styles.chipWrap}>
                            {summary.lines.map((l) => {
                              const active = editOrderLineId === l.id;
                              return (
                                <Pressable
                                  key={l.id}
                                  style={[
                                    styles.chip,
                                    active && styles.chipActive,
                                  ]}
                                  onPress={() => setEditOrderLineId(l.id)}
                                >
                                  <Text
                                    style={[
                                      styles.chipText,
                                      active && styles.chipTextActive,
                                    ]}
                                  >
                                    {l.color} - {l.size}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        )}
                      </View>

                      {/* Quantity & Rate */}
                      <View style={styles.fieldRow}>
                        <View style={styles.field}>
                          <Text style={styles.label}>
                            العدد المرسل (حتى {maxEditable})
                          </Text>
                          <TextInput
                            style={[styles.input, { textAlign: "center" }]}
                            keyboardType="number-pad"
                            textAlign="center"
                            value={editSentQty}
                            onChangeText={(v) => setEditSentQty(digitsOnly(v))}
                          />
                          {editingBatch.receivedQty > 0 &&
                          editQtyNum < editingBatch.receivedQty ? (
                            <Text style={checkStyles.errorHint}>
                              أقل من المستلم ({editingBatch.receivedQty})
                            </Text>
                          ) : editQtyNum > maxEditable ? (
                            <Text style={checkStyles.errorHint}>
                              أكثر من المتوفر ({maxEditable})
                            </Text>
                          ) : willAutoFillEdit && targetStats ? (
                            <Text style={styles.meta}>
                              سيُكمل القص تلقائياً لـ{" "}
                              {requiredExtra - targetStats.availableToSend} قطعة
                            </Text>
                          ) : null}
                        </View>

                        <View style={styles.field}>
                          <Text style={styles.label}>أجر القطعة</Text>
                          <View style={styles.currencyInputWrap}>
                            <TextInput
                              style={styles.currencyInputInner}
                              keyboardType="number-pad"
                              textAlign="center"
                              value={editRate}
                              onChangeText={(v) => setEditRate(digitsOnly(v))}
                            />
                            <Text style={styles.currencySuffix}>ل.س</Text>
                          </View>
                        </View>
                      </View>

                      {/* Note */}
                      <View style={{ gap: 4 }}>
                        <Text style={styles.label}>
                          ملاحظة التسليم (اختياري):
                        </Text>
                        <TextInput
                          style={styles.inputSoft}
                          placeholder="أضف ملاحظة..."
                          placeholderTextColor={colors.textMuted}
                          value={editNote}
                          onChangeText={setEditNote}
                        />
                      </View>

                      {hasReceipts ? (
                        <Text style={checkStyles.fixInfoHint}>
                          عند تغيير المشغل أو الأجر، سيتم تحديث قيود الحساب
                          تلقائياً للكميات المستلمة سابقاً.
                        </Text>
                      ) : null}
                    </ScrollView>

                    <View style={checkStyles.modalFooter}>
                      <Pressable
                        style={[
                          styles.saveBtn,
                          { flex: 1 },
                          !canSaveEdit && { opacity: 0.5 },
                        ]}
                        disabled={!canSaveEdit}
                        onPress={() =>
                          updateBatch.mutate({
                            batchId: editingBatch.id,
                            workshopId: editWorkshopId,
                            orderLineId: editOrderLineId,
                            sentQty: editQtyNum,
                            ratePerPieceMinor: Number(editRate) || 0,
                            note: editNote.trim(),
                            autoCompletePrevious: willAutoFillEdit,
                          })
                        }
                      >
                        <Ionicons
                          name="checkmark"
                          size={16}
                          color={colors.onPrimary}
                        />
                        <Text style={styles.saveBtnText}>
                          {updateBatch.isPending
                            ? "جاري الحفظ..."
                            : "حفظ التعديل"}
                        </Text>
                      </Pressable>

                      <Pressable
                        style={checkStyles.modalCancelBtn}
                        disabled={updateBatch.isPending}
                        onPress={() => setEditingBatch(null)}
                      >
                        <Text style={checkStyles.modalCancelText}>إلغاء</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })()
            : null}
        </View>
      </Modal>
    </View>
  );
}

const local = StyleSheet.create({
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
  sizeBodyPad: {
    paddingTop: 10,
  },
  receiptQtyWrap: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  inspectedBadge: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "rgba(15, 157, 88, 0.12)",
  },
  inspectedBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.ok,
    writingDirection: "rtl",
  },
  showMoreBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  showMoreBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
    writingDirection: "rtl",
  },
});
