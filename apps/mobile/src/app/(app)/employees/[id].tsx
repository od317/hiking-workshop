import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmployeeFormModal } from "@/components/EmployeeFormModal";
import {
  ACTION_META,
  employeesApi,
  ENTITY_LABELS_AR,
  formatActivityDateTime,
  UpdateEmployeePayload,
} from "@/lib/employees-api";
import { useAuthStore } from "@/store/auth.store";
import { styles } from "@/styles/employees.styles";
import { colors } from "@/styles/theme";

export default function EmployeeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const currentUser = useAuthStore((s) => s.user);

  const [entityFilter, setEntityFilter] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(50);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    if (currentUser && currentUser.role !== "admin") {
      router.replace("/(app)");
    }
  }, [currentUser, router]);

  const userQuery = useQuery({
    queryKey: ["employees", "detail", id],
    queryFn: () => employeesApi.getOne(id!),
    enabled: Boolean(id) && currentUser?.role === "admin",
  });

  const activitiesQuery = useQuery({
    queryKey: [
      "employees",
      "detail-activities",
      id,
      entityFilter,
      search,
      limit,
    ],
    queryFn: () =>
      employeesApi.listUserActivities(id!, {
        entityType: entityFilter || undefined,
        search: search.trim() || undefined,
        limit,
        offset: 0,
      }),
    enabled: Boolean(id) && currentUser?.role === "admin",
  });

  const employee = userQuery.data;
  const activities = activitiesQuery.data?.items ?? [];
  const total = activitiesQuery.data?.total ?? 0;
  const isSelf = Boolean(employee && employee.id === currentUser?.id);

  const handleUpdate = async (payload: UpdateEmployeePayload) => {
    if (!id) return;
    await employeesApi.update(id, payload);
    qc.invalidateQueries({ queryKey: ["employees"] });
  };

  const handleDelete = () => {
    if (!employee) return;
    Alert.alert(
      "حذف / إيقاف الموظف",
      `هل أنت متأكد من حذف "${employee.fullName}"؟`,
      [
        { text: "إلغاء", style: "cancel" },
        {
          text: "تأكيد",
          style: "destructive",
          onPress: async () => {
            try {
              const res = await employeesApi.remove(employee.id);
              qc.invalidateQueries({ queryKey: ["employees"] });
              if (res.deactivated && res.message) {
                Alert.alert("تم إيقاف الحساب", res.message);
              } else {
                router.back();
              }
            } catch (err) {
              Alert.alert(
                "تعذر التنفيذ",
                err instanceof Error ? err.message : "حدث خطأ",
              );
            }
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View
        style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}
      >
        <Pressable style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-forward" size={20} color="#1E293B" />
        </Pressable>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {employee?.fullName ?? "تفاصيل الموظف"}
          </Text>
          {employee ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              @{employee.username} ·{" "}
              {employee.role === "admin" ? "مدير" : "موظف"}
            </Text>
          ) : null}
        </View>

        {employee ? (
          <View style={styles.headerActions}>
            <Pressable style={styles.iconBtn} onPress={() => setEditOpen(true)}>
              <Ionicons name="create-outline" size={19} color="#1D4ED8" />
            </Pressable>
            {!isSelf ? (
              <Pressable
                style={[styles.iconBtn, styles.iconBtnDanger]}
                onPress={handleDelete}
              >
                <Ionicons name="trash-outline" size={19} color="#DC2626" />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {userQuery.isLoading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : employee ? (
        <>
          {/* Summary Card */}
          <View style={styles.profileCard}>
            <View style={styles.empNameRow}>
              <View
                style={[
                  styles.badge,
                  employee.role === "admin"
                    ? styles.badgeAdmin
                    : styles.badgeEmp,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    employee.role === "admin"
                      ? styles.badgeTextAdmin
                      : styles.badgeTextEmp,
                  ]}
                >
                  {employee.role === "admin" ? "مدير" : "موظف"}
                </Text>
              </View>
              <View
                style={[
                  styles.badge,
                  employee.isActive
                    ? { backgroundColor: "#DCFCE7" }
                    : styles.badgeInactive,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    employee.isActive
                      ? { color: "#15803D" }
                      : styles.badgeTextInactive,
                  ]}
                >
                  {employee.isActive ? "حساب مفعّل" : "حساب موقوف"}
                </Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statPill}>
                <Text style={styles.statVal}>{employee.todayActivities}</Text>
                <Text style={styles.statLbl}>نشاط اليوم</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statVal}>{employee.totalActivities}</Text>
                <Text style={styles.statLbl}>إجمالي الحركات</Text>
              </View>
            </View>

            <Text style={styles.lastSeenText}>
              آخر نشاط: {formatActivityDateTime(employee.lastActivityAt)}
            </Text>
          </View>

          {/* Breakdown Filter Chips */}
          {employee.breakdown.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsScroll}
              contentContainerStyle={styles.chipsContent}
            >
              <Pressable
                style={[styles.chip, entityFilter === "" && styles.chipActive]}
                onPress={() => setEntityFilter("")}
              >
                <Text
                  style={[
                    styles.chipText,
                    entityFilter === "" && styles.chipTextActive,
                  ]}
                >
                  الكل ({employee.totalActivities})
                </Text>
              </Pressable>
              {employee.breakdown.map((b) => {
                const active = entityFilter === b.entityType;
                return (
                  <Pressable
                    key={b.entityType}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setEntityFilter(b.entityType)}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {ENTITY_LABELS_AR[b.entityType] ?? b.entityType} (
                      {b.count})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Search inside this employee's activities */}
          <View style={styles.searchWrap}>
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                textAlign="right"
                value={search}
                onChangeText={setSearch}
                placeholder="ابحث في حركات هذا الموظف..."
                placeholderTextColor="#94A3B8"
              />
            </View>
          </View>

          {/* Activities List */}
          {activitiesQuery.isLoading ? (
            <ActivityIndicator
              style={styles.loader}
              size="large"
              color={colors.primary}
            />
          ) : (
            <FlatList
              data={activities}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={
                    userQuery.isRefetching || activitiesQuery.isRefetching
                  }
                  onRefresh={() => {
                    userQuery.refetch();
                    activitiesQuery.refetch();
                  }}
                  tintColor={colors.primary}
                />
              }
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Ionicons name="time-outline" size={36} color="#94A3B8" />
                  <Text style={styles.emptyText}>
                    لا توجد حركات مسجّلة لهذا الموظف بعد
                  </Text>
                </View>
              }
              ListFooterComponent={
                activities.length < total ? (
                  <Pressable
                    style={styles.loadMoreBtn}
                    onPress={() => setLimit((n) => n + 50)}
                  >
                    <Text style={styles.loadMoreText}>
                      تحميل المزيد ({activities.length} / {total})
                    </Text>
                  </Pressable>
                ) : null
              }
              renderItem={({ item }) => {
                const meta = ACTION_META[item.action] ?? {
                  label: item.action,
                  bg: "#F1F5F9",
                  color: "#334155",
                };
                const entityAr =
                  ENTITY_LABELS_AR[item.entityType] ?? item.entityType;

                return (
                  <View style={styles.actCard}>
                    <View style={styles.actTopRow}>
                      <View style={styles.actBadgesRow}>
                        <View
                          style={[styles.actPill, { backgroundColor: meta.bg }]}
                        >
                          <Text
                            style={[styles.actPillText, { color: meta.color }]}
                          >
                            {meta.label}
                          </Text>
                        </View>
                        <View style={styles.entityTag}>
                          <Text style={styles.entityTagText}>{entityAr}</Text>
                        </View>
                      </View>
                      <Text style={styles.actTime}>
                        {formatActivityDateTime(item.createdAt)}
                      </Text>
                    </View>
                    <Text style={styles.actSummary}>{item.summary}</Text>
                  </View>
                );
              }}
            />
          )}

          <EmployeeFormModal
            visible={editOpen}
            onClose={() => setEditOpen(false)}
            editingUser={employee}
            isSelf={isSelf}
            onSubmit={handleUpdate}
          />
        </>
      ) : null}
    </View>
  );
}
