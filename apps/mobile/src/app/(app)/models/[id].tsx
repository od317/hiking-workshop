import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TabSwitcher } from "@/components/tab-switcher";
import {
  ModelDetailResponse,
  ModelDetailRun,
  OrderStepStatus,
  OrderStepType,
} from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/models.styles";
import { colors } from "@/styles/theme";

type DetailTab = "SPECS" | "REPEATS" | "STEPS";

const STEP_AR: Record<OrderStepType, string> = {
  PATTERN: "الباترون",
  SAMPLE: "المسطرة",
  ACCESSORIES: "الإكسسوارات",
  CLOTH: "القماش",
  CUTTING: "القص",
  WORKSHOP: "الخياطة والتجميع",
  IRONING: "كوي و امبلاج",
  ACCESSORY_FITTING: "تركيب الإكسسوارات",
  FINAL_CHECK: "الفحص النهائي",
  DELIVERY: "التسليم والمرتجع",
};

const STATUS_META: Record<
  OrderStepStatus,
  { label: string; box?: object; text?: object }
> = {
  NOT_STARTED: { label: "لم يبدأ" },
  IN_PROGRESS: {
    label: "قيد العمل",
    box: styles.badgeWarn,
    text: styles.badgeWarnText,
  },
  DONE: {
    label: "مكتمل",
    box: styles.badgeOk,
    text: styles.badgeOkText,
  },
  BLOCKED: {
    label: "متوقف",
    box: styles.badgeDanger,
    text: styles.badgeDangerText,
  },
  SKIPPED: { label: "متجاوز" },
};

const SAMPLE_AR: Record<
  string,
  { label: string; box?: object; text?: object }
> = {
  PENDING: {
    label: "قيد الانتظار",
    box: styles.badgeWarn,
    text: styles.badgeWarnText,
  },
  APPROVED: {
    label: "مقبولة",
    box: styles.badgeOk,
    text: styles.badgeOkText,
  },
  REJECTED: {
    label: "مرفوضة",
    box: styles.badgeDanger,
    text: styles.badgeDangerText,
  },
};

function fullImg(url?: string | null) {
  if (!url) return null;
  return url.startsWith("http") ? url : `${API_URL}${url}`;
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export default function ModelDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<DetailTab>("SPECS");
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ["model-detail", id],
    queryFn: () => apiFetch<ModelDetailResponse>(`/orders/models/${id}`),
    enabled: Boolean(id),
  });

  const openRepeatFrom = (source: ModelDetailRun) => {
    router.push({
      pathname: "/(app)/orders/new",
      params: {
        sourceOrderId: source.id,
        sourceOrderNumber: source.orderNumber,
        title: source.title ?? "",
        season: source.season ?? "",
        customerId: source.customer.id,
      },
    } as any);
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <View style={styles.headerRight}>
            <Pressable
              style={styles.backBtn}
              onPress={() => router.back()}
              hitSlop={6}
            >
              <Ionicons name="chevron-forward" size={18} color="#334155" />
            </Pressable>
            <Text style={styles.screenTitle}>تفاصيل الموديل</Text>
          </View>
        </View>
        <ActivityIndicator style={styles.loader} size="large" color="#1D4ED8" />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <View style={styles.headerRight}>
            <Pressable
              style={styles.backBtn}
              onPress={() => router.back()}
              hitSlop={6}
            >
              <Ionicons name="chevron-forward" size={18} color="#334155" />
            </Pressable>
            <Text style={styles.screenTitle}>تفاصيل الموديل</Text>
          </View>
        </View>
        <Text style={styles.errorText}>
          {error instanceof ApiError
            ? error.message
            : "تعذر تحميل تفاصيل الموديل"}
        </Text>
      </View>
    );
  }

  const { baseModel, repeats, totals } = data;
  const fabrics = baseModel.materials.filter((m) => m.kind === "FABRIC");
  const accessories = baseModel.materials.filter(
    (m) => m.kind === "ACCESSORY" || m.kind === "ACCESSORY_ASSEMBLY",
  );

  // Merge unique photos across base model and its repeats for the gallery
  const galleryPhotos = [
    ...new Set([
      ...baseModel.images,
      ...repeats.flatMap((r) => r.images),
      ...baseModel.materials
        .map((m) => m.imageUrl)
        .filter((u): u is string => Boolean(u)),
    ]),
  ];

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
            {baseModel.title?.trim() || `موديل ${baseModel.orderNumber}`}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.listContent, { paddingTop: 10 }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {/* Photo Gallery */}
        {galleryPhotos.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.galleryContent}
          >
            {galleryPhotos.map((relUrl) => {
              const uri = fullImg(relUrl);
              if (!uri) return null;
              return (
                <Pressable key={relUrl} onPress={() => setPreviewUri(uri)}>
                  <Image
                    source={{ uri }}
                    style={styles.galleryPhoto}
                    resizeMode="cover"
                  />
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Base Model Overview & Family Totals */}
        <View style={styles.card}>
          <View style={styles.cardHeadRow}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {baseModel.orderNumber} — {baseModel.customer.name}
            </Text>
            {baseModel.season ? (
              <View style={[styles.badge, styles.badgeRepeat]}>
                <Text style={[styles.badgeText, styles.badgeRepeatText]}>
                  {baseModel.season}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={13} color="#605850" />
            <Text style={styles.metaText}>
              تاريخ الإنشاء: {fmtDate(baseModel.createdAt)}
            </Text>
          </View>

          {baseModel.note ? (
            <Text style={styles.noteText}>{baseModel.note}</Text>
          ) : null}

          {totals.distinctSeasons.length > 1 ||
          totals.distinctCustomers.length > 1 ? (
            <View style={styles.tagsWrap}>
              {totals.distinctSeasons.map((s) => (
                <View key={`s-${s}`} style={styles.tagChip}>
                  <Text style={styles.tagChipText}>موسم: {s}</Text>
                </View>
              ))}
              {totals.distinctCustomers.map((c) => (
                <View key={`c-${c.id}`} style={styles.tagChip}>
                  <Text style={styles.tagChipText}>زبون: {c.name}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.tintBox}>
            <View style={styles.statsRow}>
              <View style={styles.statCell}>
                <Text style={styles.statLabel}>إجمالي المرات</Text>
                <Text style={[styles.statValue, styles.statValuePrimary]}>
                  {totals.totalRuns}
                </Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCell}>
                <Text style={styles.statLabel}>المطلوب</Text>
                <Text style={styles.statValue}>
                  {totals.totalOrderedAllRuns}
                </Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCell}>
                <Text style={styles.statLabel}>المقصوص</Text>
                <Text style={styles.statValue}>{totals.totalCutAllRuns}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCell}>
                <Text style={styles.statLabel}>المسلّم</Text>
                <Text style={[styles.statValue, styles.statValueOk]}>
                  {totals.totalDeliveredAllRuns}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.cardFooter}>
            <Pressable
              style={styles.linkBtn}
              onPress={() => router.push(`/(app)/orders/${baseModel.id}`)}
            >
              <Text style={styles.linkBtnText}>فتح الطلب الأصلي</Text>
              <Ionicons name="chevron-back" size={14} color="#1D4ED8" />
            </Pressable>
          </View>
        </View>

        {/* Sub-Tabs */}
        <TabSwitcher
          value={tab}
          onChange={setTab}
          textStyle={styles.tabText}
          tabs={[
            { key: "SPECS", label: "المواصفات" },
            { key: "REPEATS", label: `التكرارات (${repeats.length})` },
            { key: "STEPS", label: "المراحل" },
          ]}
        />

        {tab === "SPECS" ? (
          <>
            {/* Fabrics */}
            <View style={styles.card}>
              <Text style={styles.sectionHeading}>
                الأقمشة ({fabrics.length})
              </Text>
              {fabrics.length === 0 ? (
                <Text style={styles.metaText}>لم يتم تسجيل أقمشة بعد</Text>
              ) : (
                <View style={styles.tintBox}>
                  {fabrics.map((f, idx) => {
                    const colors = [
                      ...new Set(f.breakdowns.map((b) => b.color)),
                    ];
                    return (
                      <View
                        key={f.id}
                        style={[styles.subRow, idx > 0 && styles.subRowDivider]}
                      >
                        <View style={styles.subRowHead}>
                          <Text style={styles.subRowTitle}>{f.name}</Text>
                          <Text style={styles.badgeText}>
                            {f.quantity} {f.unit}
                          </Text>
                        </View>
                        {colors.length > 0 ? (
                          <Text style={styles.subRowMeta}>
                            الألوان: {colors.join("، ")}
                          </Text>
                        ) : null}
                        {f.note ? (
                          <Text style={styles.subRowMeta}>
                            ملاحظة: {f.note}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Accessories */}
            <View style={styles.card}>
              <Text style={styles.sectionHeading}>
                الإكسسوارات ({accessories.length})
              </Text>
              {accessories.length === 0 ? (
                <Text style={styles.metaText}>لم يتم تسجيل إكسسوارات بعد</Text>
              ) : (
                <View style={styles.tintBox}>
                  {accessories.map((a, idx) => (
                    <View
                      key={a.id}
                      style={[styles.subRow, idx > 0 && styles.subRowDivider]}
                    >
                      <View style={styles.subRowHead}>
                        <Text style={styles.subRowTitle}>{a.name}</Text>
                        <Text style={styles.badgeText}>
                          {a.quantity} {a.unit}
                        </Text>
                      </View>
                      {a.breakdowns.length > 0 ? (
                        <Text style={styles.subRowMeta}>
                          {a.breakdowns
                            .map((b) =>
                              b.clothColors.length > 0
                                ? `${b.color} (${b.clothColors.join("، ")})`
                                : b.color,
                            )
                            .join(" • ")}
                        </Text>
                      ) : null}
                      {a.note ? (
                        <Text style={styles.subRowMeta}>ملاحظة: {a.note}</Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Patterns */}
            <View style={styles.card}>
              <Text style={styles.sectionHeading}>
                الباترون ({baseModel.patterns.length})
              </Text>
              {baseModel.patterns.length === 0 ? (
                <Text style={styles.metaText}>لا توجد نسخ باترون مسجلة</Text>
              ) : (
                <View style={styles.tintBox}>
                  {baseModel.patterns.map((p, idx) => (
                    <View
                      key={p.id}
                      style={[styles.subRow, idx > 0 && styles.subRowDivider]}
                    >
                      <View style={styles.subRowHead}>
                        <Text style={styles.subRowTitle}>
                          نسخة #{p.versionNum}
                        </Text>
                        <Text style={styles.subRowMeta}>
                          {p.designerName ?? "—"} • {fmtDate(p.receivedAt)}
                        </Text>
                      </View>
                      {p.spreadingLocation ? (
                        <Text style={styles.subRowMeta}>
                          المد: {p.spreadingLocation}{" "}
                          {p.spreadingDate
                            ? `(${fmtDate(p.spreadingDate)})`
                            : ""}
                        </Text>
                      ) : null}
                      {p.note ? (
                        <Text style={styles.subRowMeta}>{p.note}</Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Samples */}
            <View style={styles.card}>
              <Text style={styles.sectionHeading}>
                المسطرة ({baseModel.samples.length})
              </Text>
              {baseModel.samples.length === 0 ? (
                <Text style={styles.metaText}>لا توجد محاولات مساطر مسجلة</Text>
              ) : (
                <View style={styles.tintBox}>
                  {baseModel.samples.map((s, idx) => {
                    const sm = SAMPLE_AR[s.status] ?? { label: s.status };
                    return (
                      <View
                        key={s.id}
                        style={[styles.subRow, idx > 0 && styles.subRowDivider]}
                      >
                        <View style={styles.subRowHead}>
                          <Text style={styles.subRowTitle}>
                            محاولة #{s.attemptNum}
                            {s.performedBy ? ` — ${s.performedBy}` : ""}
                          </Text>
                          <View style={[styles.badge, sm.box]}>
                            <Text style={[styles.badgeText, sm.text]}>
                              {sm.label}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.subRowMeta}>
                          {fmtDate(s.sampleDate ?? s.createdAt)}
                        </Text>
                        {s.note ? (
                          <Text style={styles.subRowMeta}>فحص: {s.note}</Text>
                        ) : null}
                        {s.decisionNote ? (
                          <Text style={styles.subRowMeta}>
                            الزبون: {s.decisionNote}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        ) : tab === "REPEATS" ? (
          repeats.length === 0 ? (
            <Text style={styles.empty}>
              لم يتم تكرار هذا الموديل بعد. اضغط على «تكرار الموديل» لإنشاء طلب
              جديد منه.
            </Text>
          ) : (
            repeats.map((r) => (
              <View key={r.id} style={styles.card}>
                <View style={styles.cardHeadRow}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    تكرار #{r.repeatIndex} — {r.orderNumber}
                  </Text>
                  {r.season ? (
                    <View style={[styles.badge, styles.badgeRepeat]}>
                      <Text style={[styles.badgeText, styles.badgeRepeatText]}>
                        {r.season}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.metaText}>
                  {r.customer.name} • {fmtDate(r.createdAt)}
                </Text>

                {r.repeatNote ? (
                  <Text style={styles.noteText}>
                    ملاحظة التكرار: {r.repeatNote}
                  </Text>
                ) : null}

                <View style={styles.tintBox}>
                  <View style={styles.statsRow}>
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>المطلوب</Text>
                      <Text style={styles.statValue}>{r.orderedQty}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>المقصوص</Text>
                      <Text style={styles.statValue}>{r.cutQty}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>المسلّم</Text>
                      <Text style={[styles.statValue, styles.statValueOk]}>
                        {r.deliveredQty}
                      </Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statLabel}>المراحل</Text>
                      <Text style={[styles.statValue, styles.statValuePrimary]}>
                        {r.doneStepsCount}/{r.totalStepsCount}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <Pressable
                    style={styles.cloneBtn}
                    onPress={() => openRepeatFrom(r)}
                  >
                    <Ionicons name="copy-outline" size={14} color="#FFFFFF" />
                    <Text style={styles.cloneBtnText}>تكرار من هذه النسخة</Text>
                  </Pressable>
                  <Pressable
                    style={styles.detailsBtn}
                    onPress={() => router.push(`/(app)/orders/${r.id}`)}
                  >
                    <Text style={styles.detailsBtnText}>فتح الطلب</Text>
                    <Ionicons name="chevron-back" size={14} color="#1D4ED8" />
                  </Pressable>
                </View>
              </View>
            ))
          )
        ) : (
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>
              مراحل الطلب الأصلي ({baseModel.doneStepsCount}/
              {baseModel.totalStepsCount})
            </Text>
            <View style={styles.tintBox}>
              {baseModel.steps.map((st, idx) => {
                const sm = STATUS_META[st.status];
                return (
                  <View
                    key={st.id}
                    style={[styles.stepRow, idx > 0 && styles.subRowDivider]}
                  >
                    <Text style={styles.stepTitle}>
                      {idx + 1}. {STEP_AR[st.type]}
                    </Text>
                    <View style={[styles.badge, sm.box]}>
                      <Text style={[styles.badgeText, sm.text]}>
                        {sm.label}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Sticky Bottom Action */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <Pressable
          style={styles.bottomPrimaryBtn}
          onPress={() => openRepeatFrom(baseModel)}
        >
          <Text style={styles.bottomPrimaryText}>تكرار الموديل</Text>
        </Pressable>
      </View>

      {/* Full-Screen Image Preview */}
      <Modal
        visible={Boolean(previewUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewUri(null)}
      >
        <Pressable
          style={styles.previewBackdrop}
          onPress={() => setPreviewUri(null)}
        >
          <Pressable
            style={styles.previewCloseBtn}
            onPress={() => setPreviewUri(null)}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
          {previewUri ? (
            <Image
              source={{ uri: previewUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}
