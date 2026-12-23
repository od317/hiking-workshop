import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { CollapsibleCard } from "@/components/collapsible-card";
import { ScreenHeader } from "@/components/ScreenHeader";
import { WorkshopsReportResponse } from "@/lib/api";
import { apiFetch } from "@/lib/api-client";
import { styles } from "@/styles/reports.styles";
import { colors } from "@/styles/theme";

export default function WorkshopReportDetailScreen() {
  const router = useRouter();
  const { workshopId, from, to, steps } = useLocalSearchParams<{
    workshopId: string;
    from: string;
    to: string;
    steps?: string;
  }>();

  const qs = new URLSearchParams({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(steps ? { steps } : {}),
    ...(workshopId ? { workshopId } : {}),
  }).toString();

  const { data, isLoading } = useQuery({
    queryKey: ["reports", "workshops", "detail", qs],
    queryFn: () =>
      apiFetch<WorkshopsReportResponse>(`/reports/workshops?${qs}`),
    enabled: Boolean(workshopId),
  });

  const ws = data?.workshops?.[0];

  return (
    <View style={styles.container}>
      <ScreenHeader title={ws ? `تقرير: ${ws.name}` : "تقرير المشغل"} />

      {isLoading ? (
        <ActivityIndicator
          style={{ marginTop: 32 }}
          size="large"
          color={colors.primary}
        />
      ) : !ws ? (
        <View style={styles.content}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              لا يوجد نشاط لهذا المشغل في الفترة المحددة
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.filterCard}>
            <Text style={styles.sectionLabel}>
              الفترة: {data?.range.from} ← {data?.range.to}
            </Text>
            <View style={styles.miniStatsRow}>
              <View style={styles.miniStat}>
                <Text style={[styles.miniStatVal, styles.miniStatValOk]}>
                  {ws.sewingReceived}
                </Text>
                <Text style={styles.miniStatLabel}>
                  خياطة مستلم (مرسل {ws.sewingSent})
                </Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={[styles.miniStatVal, styles.miniStatValOk]}>
                  {ws.buttonholesReceived}
                </Text>
                <Text style={styles.miniStatLabel}>
                  عراوي مستلم (مرسل {ws.buttonholesSent})
                </Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={[styles.miniStatVal, styles.miniStatValOk]}>
                  {ws.accessoryReady}
                </Text>
                <Text style={styles.miniStatLabel}>
                  إكسسوار جاهز (مرسل {ws.accessorySent})
                </Text>
              </View>
            </View>
          </View>

          <Text style={styles.sectionLabel}>
            الأعمال حسب الموديل ({ws.models.length})
          </Text>

          {ws.models.map((m) => (
            <CollapsibleCard
              key={m.orderId}
              defaultExpanded
              title={`${m.orderNumber}${m.title ? ` · ${m.title}` : ""}`}
              subtitle={m.customerName}
              badge={
                <View style={styles.badgePill}>
                  <Text style={styles.badgePillText}>
                    مستلم{" "}
                    {m.sewingReceived +
                      m.buttonholesReceived +
                      m.accessoryReady}
                  </Text>
                </View>
              }
            >
              {m.lines.map((line) => (
                <View key={line.key} style={styles.colorRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.colorName}>{line.stageLabel}</Text>
                    <Text style={styles.modelSub}>{line.itemLabel}</Text>
                  </View>
                  <View style={styles.modelMetrics}>
                    <Text style={styles.modelQty}>
                      مستلم {line.receivedQty} {line.unit}
                    </Text>
                    <Text style={styles.modelSub}>
                      مرسل {line.sentQty}
                      {line.needsFixQty > 0
                        ? ` · تعديل ${line.needsFixQty}`
                        : ""}
                    </Text>
                  </View>
                </View>
              ))}

              <Pressable
                style={styles.detailBtn}
                onPress={() => router.push(`/(app)/orders/${m.orderId}` as any)}
              >
                <Text style={styles.detailBtnText}>فتح الطلب</Text>
                <Ionicons
                  name="chevron-back"
                  size={16}
                  color={colors.primary}
                />
              </Pressable>
            </CollapsibleCard>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
