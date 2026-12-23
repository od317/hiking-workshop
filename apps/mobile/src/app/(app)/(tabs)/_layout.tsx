import { Pressable, Text } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useAuthStore } from "@/store/auth.store";

export default function TabsLayout() {
  const logout = useAuthStore((s) => s.logout);

  return (
    <Tabs
      screenOptions={{
        headerTitleAlign: "center",
        tabBarActiveTintColor: "#1D4ED8",
        tabBarInactiveTintColor: "#334155",
        tabBarLabelStyle: {
          fontSize: 16,
          fontWeight: "600",
        },
        tabBarStyle: {
          height: 80,
          paddingBottom: 12,
          paddingTop: 8,
        },
        headerRight: () => (
          <Pressable onPress={logout} style={{ paddingHorizontal: 14 }}>
            <Text style={{ color: "#dc2626", fontWeight: "600" }}>خروج</Text>
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "الطلبات",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "receipt" : "receipt-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="models"
        options={{
          title: "الموديلات",
          headerShown: false,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "shirt" : "shirt-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="materials"
        options={{
          title: "المخزون",
          headerShown: false,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "layers" : "layers-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="workshops"
        options={{
          title: "المشاغل",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "storefront" : "storefront-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: "التقارير",
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bar-chart-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
