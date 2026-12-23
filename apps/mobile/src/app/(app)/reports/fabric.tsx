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
import { FabricsReportResponse } from "@/lib/api";
import { apiFetch } from "@/lib/api-client";
import { colorDot } from "@/lib/color-dot";
import { styles } from "@/styles/reports.styles";
import { colors } from "@/styles/theme";

export default function FabricReportDetailScreen() {
  const router = useRouter();
  const { fabricKey, from, to, steps } = useLocalSearchParams<{
    fabricKey: string;
    from: string;
    to: string;
    steps?: string;
  }>();

  const qs = new URLSearchParams({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(steps ? { steps } : {}),
    ...(fabricKey ? { fabricKey } : {}),
  }).toString();

  const { data, isLoading } = useQuery({
    queryKey: ["reports", "fabrics", "detail", qs],
    queryFn: () => apiFetch<FabricsReportResponse>(`/reports/fabrics?${qs}`),
    enabled: Boolean(fabricKey),
  });

  const fabric = data?.fabrics?.[0];

  return (
    <View style={styles.container}>
      <ScreenHeader title={fabric ? `قماش: ${fabric.name}` : "تقرير القماش"} />

      {isLoading ? (
        <ActivityIndicator
          style={{ marginTop: 32 }}
          size="large"
          color={colors.primary}
        />
      ) : !fabric ? (
        <View style={styles.content}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              لا يوجد نشاط لهذا القماش في الفترة المحددة
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.filterCard}>
            <Text style={styles.sectionLabel}>
              الفترة: {data?.range.from} ← {data?.range.to}
              {fabric.supplier ? ` · المورد: ${fabric.supplier}` : ""}
            </Text>
            <View style={styles.miniStatsRow}>
              <View style={styles.miniStat}>
                <Text style={styles.miniStatVal}>
                  {fabric.consumedQty} {fabric.unit}
                </Text>
                <Text style={styles.miniStatLabel}>مستهلك</Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={styles.miniStatVal}>{fabric.cutQty}</Text>
                <Text style={styles.miniStatLabel}>مقصوص</Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={styles.miniStatVal}>
                  {fabric.workshopReceivedQty}
                </Text>
                <Text style={styles.miniStatLabel}>مشغل</Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={styles.miniStatVal}>
                  {fabric.ironedQty + fabric.packagedQty}
                </Text>
                <Text style={styles.miniStatLabel}>كوي وامبلاج</Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={styles.miniStatVal}>{fabric.qcPassedQty}</Text>
                <Text style={styles.miniStatLabel}>فحص نهائي</Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={[styles.miniStatVal, styles.miniStatValOk]}>
                  {fabric.deliveredQty}
                </Text>
                <Text style={styles.miniStatLabel}>مسلّم</Text>
              </View>
            </View>
          </View>

          <Text style={styles.sectionLabel}>
            حسب اللون ({fabric.colors.length})
          </Text>
          <View style={{ gap: 6 }}>
            {fabric.colors.map((c) => (
              <View key={c.color} style={styles.colorRow}>
                <View style={styles.colorNameRow}>
                  <View
                    style={[
                      styles.colorDot,
                      { backgroundColor: colorDot(c.color) },
                    ]}
                  />
                  <Text style={styles.colorName}>{c.color}</Text>
                </View>
                <Text style={styles.colorMeta}>
                  {c.consumedQty > 0
                    ? `${c.consumedQty} ${fabric.unit} · `
                    : ""}
                  قص {c.cutQty} · مشغل {c.workshopReceivedQty} · تسليم{" "}
                  {c.deliveredQty}
                </Text>
              </View>
            ))}
          </View>

          <Text style={styles.sectionLabel}>
            حسب الموديل ({fabric.models.length})
          </Text>
          {fabric.models.map((m) => (
            <CollapsibleCard
              key={m.orderId}
              title={`${m.orderNumber}${m.title ? ` · ${m.title}` : ""}`}
              subtitle={`${m.customerName}${m.colors.length ? ` · ${m.colors.join("، ")}` : ""}`}
              badge={
                <View style={styles.badgePill}>
                  <Text style={styles.badgePillText}>قص {m.cutQty}</Text>
                </View>
              }
            >
              <View style={styles.miniStatsRow}>
                {m.consumedQty > 0 ? (
                  <View style={styles.miniStat}>
                    <Text style={styles.miniStatVal}>
                      {m.consumedQty} {fabric.unit}
                    </Text>
                    <Text style={styles.miniStatLabel}>مستهلك</Text>
                  </View>
                ) : null}
                <View style={styles.miniStat}>
                  <Text style={styles.miniStatVal}>{m.cutQty}</Text>
                  <Text style={styles.miniStatLabel}>مقصوص</Text>
                </View>
                <View style={styles.miniStat}>
                  <Text style={styles.miniStatVal}>
                    {m.workshopReceivedQty}
                  </Text>
                  <Text style={styles.miniStatLabel}>مشغل</Text>
                </View>
                <View style={styles.miniStat}>
                  <Text style={[styles.miniStatVal, styles.miniStatValOk]}>
                    {m.deliveredQty}
                  </Text>
                  <Text style={styles.miniStatLabel}>مسلّم</Text>
                </View>
              </View>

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
