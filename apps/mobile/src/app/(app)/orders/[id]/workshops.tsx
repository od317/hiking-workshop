import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StepHeader } from "@/components/step-header";
import { TabSwitcher } from "@/components/tab-switcher";
import {
  ProductionBoard,
  Workshop,
  WorkshopBatch,
  WorkshopDetail,
} from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/workshops.styles";
import { colors } from "@/styles/theme";

type ScreenTab = "WORKSHOPS" | "ORDER_BATCHES";
type HistoryTab = "BATCHES" | "LEDGER";
type WorkFilter = "ACTIVE" | "COMPLETED";

const SECTION_LABEL: Record<string, string> = {
  SEWING: "خياطة وتجميع",
  BUTTONHOLES: "عراوي",
};

const LEDGER_LABEL: Record<string, string> = {
  CHARGE: "مستحق للمشغل",
  PAYMENT: "دفعة مسددة",
  ADJUST: "تعديل رصيد",
};

function digitsOnly(v: string) {
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
  }
  return out;
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

function notifyError(title: string, msg: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}: ${msg}`);
  } else {
    Alert.alert(title, msg);
  }
}

export default function OrderWorkshopsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const hasOrderContext = Boolean(id);
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();

  const [screenTab, setScreenTab] = useState<ScreenTab>("WORKSHOPS");
  const [search, setSearch] = useState("");

  // Add Workshop Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newNote, setNewNote] = useState("");

  // Workshop Current Work / Ledger Modal
  const [historyWorkshopId, setHistoryWorkshopId] = useState<string | null>(
    null,
  );
  const [historyTab, setHistoryTab] = useState<HistoryTab>("BATCHES");
  const [workFilter, setWorkFilter] = useState<WorkFilter>("ACTIVE");

  // Order Batch Send / Receive state
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState<string | null>(
    null,
  );
  const [sentQty, setSentQty] = useState("");
  const [ratePerPiece, setRatePerPiece] = useState("");
  const [sendNote, setSendNote] = useState("");

  const [receivingBatchId, setReceivingBatchId] = useState<string | null>(null);
  const [receiveQty, setReceiveQty] = useState("");
  const [receiveNote, setReceiveNote] = useState("");

  const workshopsQuery = useQuery({
    queryKey: ["workshops"],
    queryFn: () => apiFetch<Workshop[]>("/workshops"),
  });

  const batchesQuery = useQuery({
    queryKey: ["order-batches", id],
    queryFn: () => apiFetch<WorkshopBatch[]>(`/orders/${id}/workshop-batches`),
    enabled: hasOrderContext,
  });

  const boardQuery = useQuery({
    queryKey: ["production", id],
    queryFn: () => apiFetch<ProductionBoard>(`/orders/${id}/production`),
    enabled: hasOrderContext,
  });

  const detailQuery = useQuery({
    queryKey: ["workshop-detail", historyWorkshopId],
    queryFn: () => apiFetch<WorkshopDetail>(`/workshops/${historyWorkshopId}`),
    enabled: Boolean(historyWorkshopId),
  });

  const workshops = workshopsQuery.data ?? [];
  const batches = batchesQuery.data ?? [];
  const board = boardQuery.data;

  const filteredWorkshops = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workshops;
    return workshops.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        (w.phone ?? "").toLowerCase().includes(q) ||
        (w.address ?? "").toLowerCase().includes(q) ||
        (w.activeSteps ?? []).some((st) => st.label.toLowerCase().includes(q)),
    );
  }, [workshops, search]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["workshops"] });
    if (id) {
      qc.invalidateQueries({ queryKey: ["order-batches", id] });
      qc.invalidateQueries({ queryKey: ["workshop-summary", id] });
      qc.invalidateQueries({ queryKey: ["order", id] });
    }
    if (historyWorkshopId) {
      qc.invalidateQueries({
        queryKey: ["workshop-detail", historyWorkshopId],
      });
    }
  };

  const resetAddForm = () => {
    setNewName("");
    setNewPhone("");
    setNewAddress("");
    setNewNote("");
  };

  const createWorkshop = useMutation({
    mutationFn: () =>
      apiFetch<Workshop>("/workshops", {
        method: "POST",
        body: {
          name: newName.trim(),
          phone: newPhone.trim() || undefined,
          address: newAddress.trim() || undefined,
          note: newNote.trim() || undefined,
        },
      }),
    onSuccess: (created) => {
      resetAddForm();
      setAddModalOpen(false);
      setSelectedWorkshopId(created.id);
      invalidateAll();
    },
    onError: (err) => {
      notifyError(
        "تعذر إضافة المشغل",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const sendBatch = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${id}/workshop-batches`, {
        method: "POST",
        body: {
          orderLineId: selectedLineId,
          workshopId: selectedWorkshopId,
          sentQty: Number(sentQty),
          ratePerPieceMinor: Number(ratePerPiece) || 0,
          note: sendNote.trim() || undefined,
        },
      }),
    onSuccess: () => {
      setSentQty("");
      setRatePerPiece("");
      setSendNote("");
      invalidateAll();
    },
    onError: (err) => {
      notifyError(
        "تعذر الإرسال",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const receiveBatch = useMutation({
    mutationFn: (vars: { batchId: string; quantity: number; note?: string }) =>
      apiFetch(`/workshop-batches/${vars.batchId}/receive`, {
        method: "POST",
        body: { quantity: vars.quantity, note: vars.note },
      }),
    onSuccess: () => {
      setReceivingBatchId(null);
      setReceiveQty("");
      setReceiveNote("");
      invalidateAll();
    },
    onError: (err) => {
      notifyError(
        "تعذر الاستلام",
        err instanceof ApiError ? err.message : "حدث خطأ",
      );
    },
  });

  const openWorkshopHistory = (workshopId: string) => {
    setHistoryTab("BATCHES");
    setWorkFilter("ACTIVE");
    setHistoryWorkshopId(workshopId);
  };

  const canAdd = newName.trim().length > 0 && !createWorkshop.isPending;
  const canSend =
    Boolean(selectedLineId && selectedWorkshopId) &&
    Number(sentQty) > 0 &&
    !sendBatch.isPending;

  const activeDetail = detailQuery.data;

  const workGroups = useMemo(() => {
    const prodBatches = activeDetail?.batches ?? [];
    const prepBatches = activeDetail?.accessoryPrepBatches ?? [];

    const activeProd = prodBatches.filter((b) => b.remainingQty > 0);
    const doneProd = prodBatches.filter((b) => b.remainingQty <= 0);
    const activePrep = prepBatches.filter((pb) => pb.remainingQty > 0);
    const donePrep = prepBatches.filter((pb) => pb.remainingQty <= 0);

    const activeCount = activeProd.length + activePrep.length;
    const completedCount = doneProd.length + donePrep.length;

    const totalSent =
      activeProd.reduce((sum, b) => sum + b.sentQty, 0) +
      activePrep.reduce((sum, pb) => sum + pb.sentQty, 0);
    const totalReceived =
      activeProd.reduce((sum, b) => sum + b.receivedQty, 0) +
      activePrep.reduce((sum, pb) => sum + pb.receivedQty, 0);
    const totalRemaining =
      activeProd.reduce((sum, b) => sum + b.remainingQty, 0) +
      activePrep.reduce((sum, pb) => sum + pb.remainingQty, 0);

    return {
      visibleProd: workFilter === "ACTIVE" ? activeProd : doneProd,
      visiblePrep: workFilter === "ACTIVE" ? activePrep : donePrep,
      activeCount,
      completedCount,
      totalSent: Math.round(totalSent * 1000) / 1000,
      totalReceived: Math.round(totalReceived * 1000) / 1000,
      totalRemaining: Math.round(totalRemaining * 1000) / 1000,
    };
  }, [activeDetail, workFilter]);

  const balanceBadge = (balance: number) => {
    if (balance > 0) {
      return {
        label: `له: ${balance} ل.س`,
        box: styles.pillWarn,
        text: styles.pillWarnText,
      };
    }
    if (balance < 0) {
      return {
        label: `عليه: ${Math.abs(balance)} ل.س`,
        box: styles.pillDanger,
        text: styles.pillDangerText,
      };
    }
    return {
      label: "متوازن",
      box: styles.pillOk,
      text: styles.pillOkText,
    };
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerRight}>
          <Pressable
            style={styles.backBtn}
            onPress={() => router.back()}
            hitSlop={6}
          >
            <Ionicons name="chevron-forward" size={18} color="#334155" />
          </Pressable>
          <Text style={styles.screenTitle} numberOfLines={1}>
            المشاغل
          </Text>
        </View>

        <Pressable
          style={styles.addBtn}
          onPress={() => {
            resetAddForm();
            setAddModalOpen(true);
          }}
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.addBtnText}>إضافة مشغل</Text>
        </Pressable>
      </View>

      {/* Switcher when opened from inside an order */}
      {hasOrderContext ? (
        <View style={styles.controlsWrap}>
          <TabSwitcher
            value={screenTab}
            onChange={setScreenTab}
            tabs={[
              { key: "WORKSHOPS", label: `المشاغل (${workshops.length})` },
              {
                key: "ORDER_BATCHES",
                label: `دفعات الطلب (${batches.length})`,
              },
            ]}
          />
        </View>
      ) : null}

      {screenTab === "WORKSHOPS" || !hasOrderContext ? (
        <>
          {/* Search Bar */}
          <View
            style={[styles.controlsWrap, hasOrderContext && { paddingTop: 4 }]}
          >
            <View style={styles.searchWrap}>
              <Ionicons name="search" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="ابحث باسم المشغل أو المرحلة..."
                placeholderTextColor="#9A9088"
                value={search}
                onChangeText={setSearch}
                returnKeyType="search"
              />
            </View>
          </View>

          <ScrollView
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: Math.max(insets.bottom + 24, 48) },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={workshopsQuery.isRefetching}
                onRefresh={() => void workshopsQuery.refetch()}
                tintColor={colors.primary}
              />
            }
          >
            {workshopsQuery.isLoading ? (
              <ActivityIndicator
                style={styles.loader}
                size="large"
                color="#1D4ED8"
              />
            ) : workshopsQuery.isError ? (
              <Text style={styles.errorText}>
                {workshopsQuery.error instanceof ApiError
                  ? workshopsQuery.error.message
                  : "تعذر تحميل قائمة المشاغل"}
              </Text>
            ) : filteredWorkshops.length === 0 ? (
              <Text style={styles.empty}>
                {search.trim()
                  ? "لا يوجد مشغل مطابق للبحث"
                  : "لا توجد مشاغل مضافة بعد"}
              </Text>
            ) : (
              filteredWorkshops.map((w) => {
                const badge = balanceBadge(w.balanceMinor);
                const steps = w.activeSteps ?? [];
                return (
                  <Pressable
                    key={w.id}
                    style={({ pressed }) => [
                      styles.card,
                      pressed && styles.cardPressed,
                    ]}
                    onPress={() => openWorkshopHistory(w.id)}
                  >
                    <View style={styles.cardHeaderGroup}>
                      <View style={styles.cardHeadRow}>
                        <View style={styles.cardTitleRow}>
                          <View style={styles.avatarCircle}>
                            <Ionicons
                              name="cut-outline"
                              size={17}
                              color="#1D4ED8"
                            />
                          </View>
                          <Text style={styles.cardTitle} numberOfLines={1}>
                            {w.name}
                          </Text>
                        </View>

                        <View style={[styles.kindPill, badge.box]}>
                          <Text style={[styles.kindPillText, badge.text]}>
                            {badge.label}
                          </Text>
                        </View>
                      </View>

                      {w.phone ? (
                        <View style={styles.metaRow}>
                          <Ionicons
                            name="call-outline"
                            size={13}
                            color="#605850"
                          />
                          <Text style={styles.metaText} numberOfLines={1}>
                            {w.phone}
                          </Text>
                        </View>
                      ) : null}

                      {w.address ? (
                        <View style={styles.metaRow}>
                          <Ionicons
                            name="location-outline"
                            size={13}
                            color="#605850"
                          />
                          <Text style={styles.metaText} numberOfLines={1}>
                            {w.address}
                          </Text>
                        </View>
                      ) : null}

                      {w.note ? (
                        <Text style={styles.noteText} numberOfLines={2}>
                          {w.note}
                        </Text>
                      ) : null}
                    </View>

                    {/* Active Steps This Workshop Is Currently Working On */}
                    <View style={styles.activeStepsBlock}>
                      <Text style={styles.activeStepsLabel}>
                        المراحل الحالية:
                      </Text>
                      {steps.length > 0 ? (
                        <View style={styles.activeStepsWrap}>
                          {steps.map((st) => (
                            <View key={st.key} style={styles.stepChip}>
                              <View style={styles.stepChipDot} />
                              <Text style={styles.stepChipText}>
                                {st.label}
                              </Text>
                              <Text style={styles.stepChipQty}>
                                ({st.remainingQty})
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <Text style={styles.stepIdleText}>
                          لا توجد مراحل قيد العمل حالياً
                        </Text>
                      )}
                    </View>

                    <View style={styles.cardFooter}>
                      <View style={styles.historyPillBtn}>
                        <Ionicons
                          name="briefcase-outline"
                          size={14}
                          color="#1D4ED8"
                        />
                        <Text style={styles.historyPillText}>
                          {w.activeBatchesCount && w.activeBatchesCount > 0
                            ? `أعمال حالية (${w.activeBatchesCount})`
                            : "أعمال حالية"}
                        </Text>
                      </View>

                      <View style={styles.linkBtn}>
                        <Text style={styles.linkBtnText}>التفاصيل</Text>
                        <Ionicons
                          name="chevron-back"
                          size={14}
                          color="#1D4ED8"
                        />
                      </View>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom + 24, 48) },
          ]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={batchesQuery.isRefetching}
              onRefresh={() => {
                batchesQuery.refetch();
                boardQuery.refetch();
              }}
              tintColor={colors.primary}
            />
          }
        >
          {id ? <StepHeader orderId={id} stepType="WORKSHOP" /> : null}

          {/* Send Batch Card */}
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>إرسال دفعة للمشغل</Text>

            <View style={styles.fieldBlock}>
              <Text style={styles.label}>اختر اللون والمقاس:</Text>
              <View style={styles.chipWrap}>
                {(board?.lines ?? []).map((l) => {
                  const active = l.id === selectedLineId;
                  return (
                    <Pressable
                      key={l.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setSelectedLineId(l.id)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {l.color} ({l.size}) — مقصوص: {l.cutQty}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldBlock}>
              <Text style={styles.label}>اختر المشغل:</Text>
              <View style={styles.chipWrap}>
                {workshops.map((w) => {
                  const active = w.id === selectedWorkshopId;
                  return (
                    <Pressable
                      key={w.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setSelectedWorkshopId(w.id)}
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
                <Pressable
                  style={[styles.chip, styles.chipAdd]}
                  onPress={() => {
                    resetAddForm();
                    setAddModalOpen(true);
                  }}
                >
                  <Ionicons name="add" size={14} color="#1D4ED8" />
                  <Text style={[styles.chipText, styles.chipAddText]}>
                    مشغل جديد
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.row}>
              <TextInput
                style={[styles.input, styles.flex1]}
                placeholder="العدد المرسل"
                placeholderTextColor="#9A9088"
                value={sentQty}
                onChangeText={(v) => setSentQty(digitsOnly(v))}
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, styles.flex1]}
                placeholder="أجرة القطعة"
                placeholderTextColor="#9A9088"
                value={ratePerPiece}
                onChangeText={(v) => setRatePerPiece(digitsOnly(v))}
                keyboardType="numeric"
              />
            </View>

            <TextInput
              style={styles.input}
              placeholder="ملاحظة على الدفعة (اختياري)"
              placeholderTextColor="#9A9088"
              value={sendNote}
              onChangeText={setSendNote}
            />

            <Pressable
              style={[styles.primaryBtn, !canSend && styles.btnDisabled]}
              disabled={!canSend}
              onPress={() => sendBatch.mutate()}
            >
              <Ionicons name="send-outline" size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {sendBatch.isPending ? "جاري الإرسال..." : "إرسال للمشغل"}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.sectionHeading}>
            الدفعات المرسلة ({batches.length})
          </Text>

          {batchesQuery.isLoading ? (
            <ActivityIndicator style={styles.loader} color="#1D4ED8" />
          ) : batches.length === 0 ? (
            <Text style={styles.empty}>لا توجد دفعات مرسلة لهذا الطلب بعد</Text>
          ) : (
            batches.map((b) => {
              const isReceiving = receivingBatchId === b.id;
              const isDone = b.remainingQty <= 0;
              return (
                <View key={b.id} style={styles.card}>
                  <View style={styles.cardHeadRow}>
                    <Pressable
                      style={styles.flex1}
                      onPress={() => openWorkshopHistory(b.workshop.id)}
                    >
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {b.workshop.name}
                      </Text>
                    </Pressable>
                    <View
                      style={[
                        styles.kindPill,
                        isDone ? styles.pillOk : styles.pillWarn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.kindPillText,
                          isDone ? styles.pillOkText : styles.pillWarnText,
                        ]}
                      >
                        {b.orderLine.color} ({b.orderLine.size})
                      </Text>
                    </View>
                  </View>

                  <View style={styles.tintBox}>
                    <View style={styles.statsRow}>
                      <View style={styles.statCell}>
                        <Text style={styles.statLabel}>مرسل</Text>
                        <Text style={styles.statValue}>{b.sentQty}</Text>
                      </View>
                      <View style={styles.statDivider} />
                      <View style={styles.statCell}>
                        <Text style={styles.statLabel}>مستلم</Text>
                        <Text style={[styles.statValue, styles.statValueOk]}>
                          {b.receivedQty}
                        </Text>
                      </View>
                      <View style={styles.statDivider} />
                      <View style={styles.statCell}>
                        <Text style={styles.statLabel}>متبقي</Text>
                        <Text
                          style={[
                            styles.statValue,
                            b.remainingQty > 0
                              ? styles.statValueDanger
                              : styles.statValueOk,
                          ]}
                        >
                          {b.remainingQty}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {b.note ? (
                    <Text style={styles.noteText}>ملاحظة الدفعة: {b.note}</Text>
                  ) : null}

                  {b.receipts.length > 0 ? (
                    <View style={styles.receiptsBox}>
                      <Text style={styles.receiptsTitle}>
                        ما تم إنجازه واستلامه ({b.receipts.length})
                      </Text>
                      {b.receipts.map((r, rIdx) => (
                        <View
                          key={r.id}
                          style={[
                            styles.receiptRow,
                            rIdx === 0 && styles.receiptRowFirst,
                          ]}
                        >
                          <Text style={styles.receiptQty}>+{r.quantity}</Text>
                          <View style={styles.flex1}>
                            <Text style={styles.receiptDate}>
                              {fmtDate(r.createdAt)}
                            </Text>
                            {r.note ? (
                              <Text style={styles.receiptNote}>{r.note}</Text>
                            ) : null}
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {b.remainingQty > 0 ? (
                    <>
                      <Pressable
                        style={[styles.primaryBtn, styles.primaryBtnSuccess]}
                        onPress={() => {
                          setReceiveQty("");
                          setReceiveNote("");
                          setReceivingBatchId(isReceiving ? null : b.id);
                        }}
                      >
                        <Text style={styles.primaryBtnText}>
                          {isReceiving ? "إلغاء" : "استلام قطع جاهزة"}
                        </Text>
                      </Pressable>

                      {isReceiving ? (
                        <View style={{ gap: 8 }}>
                          <View style={styles.row}>
                            <TextInput
                              style={[styles.input, styles.flex1]}
                              placeholder={`العدد المستلم (حتى ${b.remainingQty})`}
                              placeholderTextColor="#9A9088"
                              value={receiveQty}
                              onChangeText={(v) => setReceiveQty(digitsOnly(v))}
                              keyboardType="numeric"
                            />
                            <Pressable
                              style={[
                                styles.confirmBtn,
                                (!Number(receiveQty) ||
                                  receiveBatch.isPending) &&
                                  styles.btnDisabled,
                              ]}
                              disabled={
                                !Number(receiveQty) || receiveBatch.isPending
                              }
                              onPress={() =>
                                receiveBatch.mutate({
                                  batchId: b.id,
                                  quantity: Number(receiveQty),
                                  note: receiveNote.trim() || undefined,
                                })
                              }
                            >
                              <Text style={styles.primaryBtnText}>تأكيد</Text>
                            </Pressable>
                          </View>
                          <TextInput
                            style={styles.input}
                            placeholder="ماذا أنجز المشغل؟ (ملاحظة اختيارية)"
                            placeholderTextColor="#9A9088"
                            value={receiveNote}
                            onChangeText={setReceiveNote}
                          />
                        </View>
                      ) : null}
                    </>
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* ── Add Workshop Modal ──────────────────────────────── */}
      <Modal
        visible={addModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>إضافة مشغل جديد</Text>
              <Pressable
                style={styles.backBtn}
                onPress={() => setAddModalOpen(false)}
              >
                <Ionicons name="close" size={18} color="#334155" />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>اسم المشغل *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="مثال: مشغل النور"
                  placeholderTextColor="#9A9088"
                  value={newName}
                  onChangeText={setNewName}
                />
              </View>

              <View style={styles.fieldBlock}>
                <Text style={styles.label}>رقم الهاتف (اختياري)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="09xxxxxxxx"
                  placeholderTextColor="#9A9088"
                  value={newPhone}
                  onChangeText={setNewPhone}
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.fieldBlock}>
                <Text style={styles.label}>العنوان (اختياري)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="المنطقة أو الشارع"
                  placeholderTextColor="#9A9088"
                  value={newAddress}
                  onChangeText={setNewAddress}
                />
              </View>

              <View style={styles.fieldBlock}>
                <Text style={styles.label}>ملاحظة (اختياري)</Text>
                <TextInput
                  style={[styles.input, styles.textarea]}
                  placeholder="تخصص المشغل أو ملاحظات إضافية..."
                  placeholderTextColor="#9A9088"
                  value={newNote}
                  onChangeText={setNewNote}
                  multiline
                />
              </View>
            </ScrollView>

            <View
              style={[
                styles.bottomBar,
                { paddingBottom: Math.max(insets.bottom, 12) },
              ]}
            >
              <Pressable
                style={[styles.saveBarBtn, !canAdd && styles.btnDisabled]}
                disabled={!canAdd}
                onPress={() => createWorkshop.mutate()}
              >
                <Text style={styles.primaryBtnText}>
                  {createWorkshop.isPending ? "جاري الحفظ..." : "حفظ المشغل"}
                </Text>
              </Pressable>

              <Pressable
                style={styles.cancelSquareBtn}
                disabled={createWorkshop.isPending}
                onPress={() => setAddModalOpen(false)}
              >
                <Ionicons name="close" size={20} color="#1D4ED8" />
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Workshop Current Work & Ledger Modal ────────────── */}
      <Modal
        visible={Boolean(historyWorkshopId)}
        animationType="slide"
        onRequestClose={() => setHistoryWorkshopId(null)}
      >
        <View style={styles.historyScreen}>
          <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
            <View style={styles.headerRight}>
              <Pressable
                style={styles.backBtn}
                onPress={() => setHistoryWorkshopId(null)}
                hitSlop={6}
              >
                <Ionicons name="chevron-forward" size={18} color="#334155" />
              </Pressable>
              <Text style={styles.screenTitle} numberOfLines={1}>
                {activeDetail?.name ?? "أعمال المشغل"}
              </Text>
            </View>

            {activeDetail ? (
              <View
                style={[
                  styles.kindPill,
                  balanceBadge(activeDetail.balanceMinor).box,
                ]}
              >
                <Text
                  style={[
                    styles.kindPillText,
                    balanceBadge(activeDetail.balanceMinor).text,
                  ]}
                >
                  {balanceBadge(activeDetail.balanceMinor).label}
                </Text>
              </View>
            ) : null}
          </View>

          {detailQuery.isLoading ? (
            <ActivityIndicator
              style={styles.loader}
              size="large"
              color="#1D4ED8"
            />
          ) : detailQuery.isError || !activeDetail ? (
            <Text style={styles.errorText}>
              {detailQuery.error instanceof ApiError
                ? detailQuery.error.message
                : "تعذر تحميل بيانات المشغل"}
            </Text>
          ) : (
            <>
              <View style={styles.historySummaryWrap}>
                <View style={styles.card}>
                  {activeDetail.phone ? (
                    <View style={styles.metaRow}>
                      <Ionicons name="call-outline" size={13} color="#605850" />
                      <Text style={styles.metaText}>{activeDetail.phone}</Text>
                    </View>
                  ) : null}
                  {activeDetail.address ? (
                    <View style={styles.metaRow}>
                      <Ionicons
                        name="location-outline"
                        size={13}
                        color="#605850"
                      />
                      <Text style={styles.metaText}>
                        {activeDetail.address}
                      </Text>
                    </View>
                  ) : null}
                  {activeDetail.note ? (
                    <Text style={styles.noteText}>{activeDetail.note}</Text>
                  ) : null}

                  <View style={styles.tintBox}>
                    <View style={styles.statsRow}>
                      <View style={styles.statCell}>
                        <Text style={styles.statLabel}>دفعات حالية</Text>
                        <Text
                          style={[styles.statValue, styles.statValuePrimary]}
                        >
                          {workGroups.activeCount}
                        </Text>
                      </View>
                      <View style={styles.statDivider} />
                      <View style={styles.statCell}>
                        <Text style={styles.statLabel}>مرسل</Text>
                        <Text style={styles.statValue}>
                          {workGroups.totalSent}
                        </Text>
                      </View>
                      <View style={styles.statDivider} />
                      <View style={styles.statCell}>
                        <Text style={styles.statLabel}>مستلم</Text>
                        <Text style={[styles.statValue, styles.statValueOk]}>
                          {workGroups.totalReceived}
                        </Text>
                      </View>
                      <View style={styles.statDivider} />
                      <View style={styles.statCell}>
                        <Text style={styles.statLabel}>متبقي</Text>
                        <Text
                          style={[
                            styles.statValue,
                            workGroups.totalRemaining > 0
                              ? styles.statValueDanger
                              : styles.statValueOk,
                          ]}
                        >
                          {workGroups.totalRemaining}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Active Steps Overview Inside Modal */}
                  <View style={styles.activeStepsBlock}>
                    <Text style={styles.activeStepsLabel}>
                      المراحل التي يعمل عليها حالياً:
                    </Text>
                    {(activeDetail.activeSteps ?? []).length > 0 ? (
                      <View style={styles.activeStepsWrap}>
                        {(activeDetail.activeSteps ?? []).map((st) => (
                          <View key={st.key} style={styles.stepChip}>
                            <View style={styles.stepChipDot} />
                            <Text style={styles.stepChipText}>{st.label}</Text>
                            <Text style={styles.stepChipQty}>
                              ({st.remainingQty})
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={styles.stepIdleText}>
                        لا توجد مراحل قيد العمل حالياً
                      </Text>
                    )}
                  </View>
                </View>

                <TabSwitcher
                  value={historyTab}
                  onChange={setHistoryTab}
                  tabs={[
                    {
                      key: "BATCHES",
                      label: `أعمال حالية (${workGroups.activeCount})`,
                    },
                    {
                      key: "LEDGER",
                      label: `سجل الحساب (${activeDetail.ledgerEntries.length})`,
                    },
                  ]}
                />

                {historyTab === "BATCHES" ? (
                  <View style={styles.filterRow}>
                    <Pressable
                      style={[
                        styles.chip,
                        workFilter === "ACTIVE" && styles.chipActive,
                      ]}
                      onPress={() => setWorkFilter("ACTIVE")}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          workFilter === "ACTIVE" && styles.chipTextActive,
                        ]}
                      >
                        الحالية ({workGroups.activeCount})
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.chip,
                        workFilter === "COMPLETED" && styles.chipActive,
                      ]}
                      onPress={() => setWorkFilter("COMPLETED")}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          workFilter === "COMPLETED" && styles.chipTextActive,
                        ]}
                      >
                        المكتملة ({workGroups.completedCount})
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <ScrollView
                contentContainerStyle={[
                  styles.listContent,
                  { paddingBottom: Math.max(insets.bottom + 24, 48) },
                ]}
                refreshControl={
                  <RefreshControl
                    refreshing={detailQuery.isRefetching}
                    onRefresh={() => void detailQuery.refetch()}
                    tintColor={colors.primary}
                  />
                }
              >
                {historyTab === "BATCHES" ? (
                  workGroups.visibleProd.length === 0 &&
                  workGroups.visiblePrep.length === 0 ? (
                    <Text style={styles.empty}>
                      {workFilter === "ACTIVE"
                        ? "لا توجد أعمال حالية مع هذا المشغل"
                        : "لا توجد أعمال مكتملة مع هذا المشغل بعد"}
                    </Text>
                  ) : (
                    <>
                      {/* Sewing & Buttonholes Batches */}
                      {workGroups.visibleProd.map((b) => {
                        const isDone = b.remainingQty <= 0;
                        const sectionText = b.section
                          ? (SECTION_LABEL[b.section] ?? "خياطة وتجميع")
                          : "خياطة وتجميع";
                        return (
                          <View key={b.id} style={styles.card}>
                            <View style={styles.cardHeadRow}>
                              <View style={styles.flex1}>
                                <Text style={styles.cardTitle} numberOfLines={1}>
                                  طلب {b.order.orderNumber}
                                  {b.order.title ? ` — ${b.order.title}` : ""}
                                </Text>
                                <Text style={styles.metaText}>
                                  {b.orderLine.color} ({b.orderLine.size}) •{" "}
                                  {fmtDate(b.createdAt)}
                                </Text>
                              </View>

                              <View
                                style={[
                                  styles.kindPill,
                                  isDone ? styles.pillOk : styles.pillWarn,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.kindPillText,
                                    isDone
                                      ? styles.pillOkText
                                      : styles.pillWarnText,
                                  ]}
                                >
                                  {isDone
                                    ? "مكتملة"
                                    : `متبقي ${b.remainingQty}`}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.stepBadgeRow}>
                              <View style={styles.stepBadge}>
                                <Text style={styles.stepBadgeText}>
                                  المرحلة: {sectionText}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.tintBox}>
                              <View style={styles.statsRow}>
                                <View style={styles.statCell}>
                                  <Text style={styles.statLabel}>مرسل</Text>
                                  <Text style={styles.statValue}>
                                    {b.sentQty}
                                  </Text>
                                </View>
                                <View style={styles.statDivider} />
                                <View style={styles.statCell}>
                                  <Text style={styles.statLabel}>مستلم</Text>
                                  <Text
                                    style={[
                                      styles.statValue,
                                      styles.statValueOk,
                                    ]}
                                  >
                                    {b.receivedQty}
                                  </Text>
                                </View>
                                <View style={styles.statDivider} />
                                <View style={styles.statCell}>
                                  <Text style={styles.statLabel}>
                                    الأجر/قطعة
                                  </Text>
                                  <Text
                                    style={[
                                      styles.statValue,
                                      styles.statValuePrimary,
                                    ]}
                                  >
                                    {b.ratePerPieceMinor}
                                  </Text>
                                </View>
                              </View>
                            </View>

                            {b.note ? (
                              <Text style={styles.noteText}>
                                ملاحظة: {b.note}
                              </Text>
                            ) : null}

                            {b.receipts.length > 0 ? (
                              <View style={styles.receiptsBox}>
                                <Text style={styles.receiptsTitle}>
                                  سجل الاستلامات ({b.receipts.length})
                                </Text>
                                {b.receipts.map((r, rIdx) => (
                                  <View
                                    key={r.id}
                                    style={[
                                      styles.receiptRow,
                                      rIdx === 0 && styles.receiptRowFirst,
                                    ]}
                                  >
                                    <Text style={styles.receiptQty}>
                                      +{r.quantity}
                                    </Text>
                                    <View style={styles.flex1}>
                                      <Text style={styles.receiptDate}>
                                        {fmtDate(r.createdAt)}
                                      </Text>
                                      {r.note ? (
                                        <Text style={styles.receiptNote}>
                                          {r.note}
                                        </Text>
                                      ) : null}
                                    </View>
                                  </View>
                                ))}
                              </View>
                            ) : null}

                            <View style={styles.cardFooter}>
                              <View />
                              <Pressable
                                style={styles.linkBtn}
                                onPress={() => {
                                  setHistoryWorkshopId(null);
                                  router.push(`/(app)/orders/${b.order.id}`);
                                }}
                              >
                                <Text style={styles.linkBtnText}>
                                  فتح الطلب
                                </Text>
                                <Ionicons
                                  name="chevron-back"
                                  size={14}
                                  color="#1D4ED8"
                                />
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}

                      {/* Accessory Prep Batches */}
                      {workGroups.visiblePrep.map((pb) => {
                        const isDone = pb.remainingQty <= 0;
                        const colorLabel = pb.clothColor
                          ? `${pb.accessoryColor} (قماش ${pb.clothColor})`
                          : pb.accessoryColor;
                        return (
                          <View key={pb.id} style={styles.card}>
                            <View style={styles.cardHeadRow}>
                              <View style={styles.flex1}>
                                <Text style={styles.cardTitle} numberOfLines={1}>
                                  طلب {pb.order.orderNumber}
                                  {pb.order.title ? ` — ${pb.order.title}` : ""}
                                </Text>
                                <Text style={styles.metaText}>
                                  {pb.accessoryName} · {colorLabel} •{" "}
                                  {fmtDate(pb.createdAt)}
                                </Text>
                              </View>

                              <View
                                style={[
                                  styles.kindPill,
                                  isDone ? styles.pillOk : styles.pillWarn,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.kindPillText,
                                    isDone
                                      ? styles.pillOkText
                                      : styles.pillWarnText,
                                  ]}
                                >
                                  {isDone
                                    ? "مكتملة"
                                    : `متبقي ${pb.remainingQty}`}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.stepBadgeRow}>
                              <View style={styles.stepBadge}>
                                <Text style={styles.stepBadgeText}>
                                  المرحلة: تجهيز إكسسوار · {pb.processName}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.tintBox}>
                              <View style={styles.statsRow}>
                                <View style={styles.statCell}>
                                  <Text style={styles.statLabel}>مرسل</Text>
                                  <Text style={styles.statValue}>
                                    {pb.sentQty}
                                  </Text>
                                </View>
                                <View style={styles.statDivider} />
                                <View style={styles.statCell}>
                                  <Text style={styles.statLabel}>جاهز</Text>
                                  <Text
                                    style={[
                                      styles.statValue,
                                      styles.statValueOk,
                                    ]}
                                  >
                                    {pb.receivedReadyQty}
                                  </Text>
                                </View>
                                <View style={styles.statDivider} />
                                <View style={styles.statCell}>
                                  <Text style={styles.statLabel}>تعديل</Text>
                                  <Text
                                    style={[
                                      styles.statValue,
                                      pb.receivedNeedsFixQty > 0
                                        ? styles.statValueDanger
                                        : styles.statValuePrimary,
                                    ]}
                                  >
                                    {pb.receivedNeedsFixQty}
                                  </Text>
                                </View>
                              </View>
                            </View>

                            {pb.note ? (
                              <Text style={styles.noteText}>
                                ملاحظة: {pb.note}
                              </Text>
                            ) : null}

                            {pb.receipts.length > 0 ? (
                              <View style={styles.receiptsBox}>
                                <Text style={styles.receiptsTitle}>
                                  سجل الاستلامات ({pb.receipts.length})
                                </Text>
                                {pb.receipts.map((r, rIdx) => (
                                  <View
                                    key={r.id}
                                    style={[
                                      styles.receiptRow,
                                      rIdx === 0 && styles.receiptRowFirst,
                                    ]}
                                  >
                                    <Text style={styles.receiptQty}>
                                      +{r.readyQty}
                                    </Text>
                                    <View style={styles.flex1}>
                                      <Text style={styles.receiptDate}>
                                        {fmtDate(r.createdAt)}
                                        {r.needsFixQty > 0
                                          ? ` • تعديل: ${r.needsFixQty}`
                                          : ""}
                                      </Text>
                                      {r.note ? (
                                        <Text style={styles.receiptNote}>
                                          {r.note}
                                        </Text>
                                      ) : null}
                                    </View>
                                  </View>
                                ))}
                              </View>
                            ) : null}

                            <View style={styles.cardFooter}>
                              <View />
                              <Pressable
                                style={styles.linkBtn}
                                onPress={() => {
                                  setHistoryWorkshopId(null);
                                  router.push(`/(app)/orders/${pb.order.id}`);
                                }}
                              >
                                <Text style={styles.linkBtnText}>
                                  فتح الطلب
                                </Text>
                                <Ionicons
                                  name="chevron-back"
                                  size={14}
                                  color="#1D4ED8"
                                />
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}
                    </>
                  )
                ) : activeDetail.ledgerEntries.length === 0 ? (
                  <Text style={styles.empty}>
                    لا توجد حركات مالية مسجلة مع هذا المشغل بعد
                  </Text>
                ) : (
                  activeDetail.ledgerEntries.map((entry) => {
                    const isPayment = entry.amountMinor < 0;
                    return (
                      <View key={entry.id} style={styles.card}>
                        <View style={styles.ledgerRow}>
                          <View style={styles.ledgerInfo}>
                            <Text style={styles.ledgerType}>
                              {LEDGER_LABEL[entry.type] ?? entry.type}
                            </Text>
                            <Text style={styles.receiptDate}>
                              {fmtDate(entry.createdAt)}
                            </Text>
                            {entry.note ? (
                              <Text style={styles.receiptNote}>
                                {entry.note}
                              </Text>
                            ) : null}
                          </View>

                          <Text
                            style={[
                              styles.ledgerAmount,
                              isPayment
                                ? styles.statValueOk
                                : styles.statValuePrimary,
                            ]}
                          >
                            {entry.amountMinor > 0 ? "+" : ""}
                            {entry.amountMinor} ل.س
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </>
          )}
        </View>
      </Modal>
    </View>
  );
}