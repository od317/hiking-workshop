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
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmployeeFormModal } from "@/components/EmployeeFormModal";
import {
  ACTION_META,
  CreateEmployeePayload,
  EmployeeSummary,
  employeesApi,
  ENTITY_LABELS_AR,
  formatActivityDateTime,
  UpdateEmployeePayload,
} from "@/lib/employees-api";
import { useAuthStore } from "@/store/auth.store";
import { styles } from "@/styles/employees.styles";
import { colors } from "@/styles/theme";

type TabMode = "EMPLOYEES" | "ACTIVITIES";

const ENTITY_FILTERS = [
  { key: "", label: "الكل" },
  { key: "ORDER", label: "الطلبات" },
  { key: "ORDER_STEP", label: "المراحل" },
  { key: "MATERIAL", label: "القماش والمواد" },
  { key: "CUTTING", label: "القص" },
  { key: "WORKSHOP", label: "المشاغل" },
  { key: "IRONING", label: "الكوي والامبلاج" },
  { key: "DELIVERY", label: "التسليم" },
];

export default function EmployeesScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const currentUser = useAuthStore((s) => s.user);

  const [tab, setTab] = useState<TabMode>("EMPLOYEES");
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [actLimit, setActLimit] = useState(40);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<EmployeeSummary | null>(null);

  useEffect(() => {
    if (currentUser && currentUser.role !== "admin") {
      router.replace("/(app)");
    }
  }, [currentUser, router]);

  const employeesQuery = useQuery({
    queryKey: ["employees", search],
    queryFn: () => employeesApi.list(search.trim() || undefined),
    enabled: currentUser?.role === "admin",
  });

  const activitiesQuery = useQuery({
    queryKey: ["employees", "activities", search, entityFilter, actLimit],
    queryFn: () =>
      employeesApi.listAllActivities({
        search: search.trim() || undefined,
        entityType: entityFilter || undefined,
        limit: actLimit,
        offset: 0,
      }),
    enabled: currentUser?.role === "admin" && tab === "ACTIVITIES",
  });

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["employees"] });
  };

  const openCreate = () => {
    setEditingUser(null);
    setModalOpen(true);
  };

  const openEdit = (emp: EmployeeSummary) => {
    setEditingUser(emp);
    setModalOpen(true);
  };

  const handleSaveEmployee = async (
    payload: CreateEmployeePayload | UpdateEmployeePayload,
  ) => {
    if (editingUser) {
      await employeesApi.update(
        editingUser.id,
        payload as UpdateEmployeePayload,
      );
    } else {
      await employeesApi.create(payload as CreateEmployeePayload);
    }
    refreshAll();
  };

  const handleDeleteEmployee = (emp: EmployeeSummary) => {
    Alert.alert(
      "حذف / إيقاف الموظف",
      `هل أنت متأكد من حذف "${emp.fullName}"؟\nإذا كان لديه سجلات سابقة سيتم إيقاف حسابه حفاظاً على البيانات.`,
      [
        { text: "إلغاء", style: "cancel" },
        {
          text: "تأكيد",
          style: "destructive",
          onPress: async () => {
            try {
              const res = await employeesApi.remove(emp.id);
              refreshAll();
              if (res.deactivated && res.message) {
                Alert.alert("تم إيقاف الحساب", res.message);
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

  const employees = employeesQuery.data ?? [];
  const activities = activitiesQuery.data?.items ?? [];
  const totalActivities = activitiesQuery.data?.total ?? 0;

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
            الموظفون والنشاطات
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {employees.length} حساب مسجّل
          </Text>
        </View>

        <Pressable style={styles.addHeaderBtn} onPress={openCreate}>
          <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
          <Text style={styles.addHeaderBtnText}>إضافة</Text>
        </Pressable>
      </View>

      {/* Mode Switcher */}
      <View style={styles.switchOuter}>
        <View style={styles.switchWrap}>
          {(
            [
              ["EMPLOYEES", "الموظفون"],
              ["ACTIVITIES", "سجل النشاطات"],
            ] as const
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                style={[styles.switchBtn, active && styles.switchBtnActive]}
                onPress={() => setTab(key)}
              >
                <Text
                  style={[styles.switchText, active && styles.switchTextActive]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={19} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            textAlign="right"
            value={search}
            onChangeText={setSearch}
            placeholder={
              tab === "EMPLOYEES"
                ? "ابحث باسم الموظف أو اسم المستخدم..."
                : "ابحث في النشاطات (مثال: قماش، قص، مرحلة)..."
            }
            placeholderTextColor="#94A3B8"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </Pressable>
          ) : null}
        </View>
      </View>

      {tab === "ACTIVITIES" ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chipsContent}
        >
          {ENTITY_FILTERS.map((f) => {
            const active = entityFilter === f.key;
            return (
              <Pressable
                key={f.key || "ALL"}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  setEntityFilter(f.key);
                  setActLimit(40);
                }}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Content */}
      {tab === "EMPLOYEES" ? (
        employeesQuery.isLoading ? (
          <ActivityIndicator
            style={styles.loader}
            size="large"
            color={colors.primary}
          />
        ) : (
          <FlatList
            data={employees}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={employeesQuery.isRefetching}
                onRefresh={() => employeesQuery.refetch()}
                tintColor={colors.primary}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="people-outline" size={38} color="#94A3B8" />
                <Text style={styles.emptyText}>
                  لا يوجد موظفون مطابقون للبحث
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isAdmin = item.role === "admin";
              const isSelf = item.id === currentUser?.id;
              const initial = (item.fullName || item.username || "?")
                .trim()
                .charAt(0)
                .toUpperCase();

              return (
                <Pressable
                  style={[
                    styles.empCard,
                    !item.isActive && styles.empCardInactive,
                  ]}
                  onPress={() => router.push(`/(app)/employees/${item.id}`)}
                >
                  <View style={styles.empTopRow}>
                    <View
                      style={[styles.avatar, isAdmin && styles.avatarAdmin]}
                    >
                      <Text
                        style={[
                          styles.avatarText,
                          isAdmin && styles.avatarTextAdmin,
                        ]}
                      >
                        {initial}
                      </Text>
                    </View>

                    <View style={styles.empInfo}>
                      <View style={styles.empNameRow}>
                        <Text style={styles.empName} numberOfLines={1}>
                          {item.fullName}
                        </Text>
                        <View
                          style={[
                            styles.badge,
                            isAdmin ? styles.badgeAdmin : styles.badgeEmp,
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              isAdmin
                                ? styles.badgeTextAdmin
                                : styles.badgeTextEmp,
                            ]}
                          >
                            {isAdmin ? "مدير" : "موظف"}
                          </Text>
                        </View>
                        {!item.isActive ? (
                          <View style={[styles.badge, styles.badgeInactive]}>
                            <Text
                              style={[
                                styles.badgeText,
                                styles.badgeTextInactive,
                              ]}
                            >
                              موقوف
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.empUsername}>@{item.username}</Text>
                    </View>

                    <Ionicons name="chevron-back" size={18} color="#64748B" />
                  </View>

                  <View style={styles.statsRow}>
                    <View style={styles.statPill}>
                      <Text style={styles.statVal}>{item.todayActivities}</Text>
                      <Text style={styles.statLbl}>نشاط اليوم</Text>
                    </View>
                    <View style={styles.statPill}>
                      <Text style={styles.statVal}>{item.totalActivities}</Text>
                      <Text style={styles.statLbl}>إجمالي الحركات</Text>
                    </View>
                  </View>

                  <View style={styles.empFooterRow}>
                    <Text style={styles.lastSeenText} numberOfLines={1}>
                      آخر نشاط: {formatActivityDateTime(item.lastActivityAt)}
                    </Text>

                    <View style={styles.cardActionRow}>
                      <Pressable
                        style={styles.miniActionBtn}
                        onPress={(e) => {
                          e.stopPropagation();
                          openEdit(item);
                        }}
                      >
                        <Ionicons
                          name="create-outline"
                          size={14}
                          color="#1D4ED8"
                        />
                        <Text style={styles.miniActionText}>تعديل</Text>
                      </Pressable>

                      {!isSelf ? (
                        <Pressable
                          style={[
                            styles.miniActionBtn,
                            styles.miniActionDanger,
                          ]}
                          onPress={(e) => {
                            e.stopPropagation();
                            handleDeleteEmployee(item);
                          }}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={14}
                            color="#DC2626"
                          />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            }}
          />
        )
      ) : activitiesQuery.isLoading ? (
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
              refreshing={activitiesQuery.isRefetching}
              onRefresh={() => activitiesQuery.refetch()}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="time-outline" size={38} color="#94A3B8" />
              <Text style={styles.emptyText}>لا توجد نشاطات مسجّلة بعد</Text>
            </View>
          }
          ListFooterComponent={
            activities.length < totalActivities ? (
              <Pressable
                style={styles.loadMoreBtn}
                onPress={() => setActLimit((n) => n + 40)}
              >
                <Text style={styles.loadMoreText}>
                  تحميل المزيد ({activities.length} / {totalActivities})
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
              <Pressable
                style={styles.actCard}
                onPress={() => router.push(`/(app)/employees/${item.userId}`)}
              >
                <View style={styles.actTopRow}>
                  <View style={styles.actBadgesRow}>
                    <View
                      style={[styles.actPill, { backgroundColor: meta.bg }]}
                    >
                      <Text style={[styles.actPillText, { color: meta.color }]}>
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

                <View style={styles.actActorRow}>
                  <Ionicons
                    name="person-circle-outline"
                    size={15}
                    color="#64748B"
                  />
                  <Text style={styles.actActorText}>
                    {item.user.fullName} (@{item.user.username})
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <EmployeeFormModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        editingUser={editingUser}
        isSelf={Boolean(editingUser && editingUser.id === currentUser?.id)}
        onSubmit={handleSaveEmployee}
      />
    </View>
  );
}
