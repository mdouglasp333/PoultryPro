import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";

import { Colors } from "@/constants/colors";
import { useAuth } from "@/contexts/auth-context";

function MenuItem({
  icon,
  label,
  desc,
  color,
  bg,
  onPress,
  danger,
}: {
  icon: string;
  label: string;
  desc?: string;
  color?: string;
  bg?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
      onPress={onPress}
    >
      <View style={[styles.menuIcon, { backgroundColor: bg ?? Colors.successLight }]}>
        <Feather name={icon as any} size={20} color={color ?? Colors.primary} />
      </View>
      <View style={styles.menuText}>
        <Text style={[styles.menuLabel, danger && { color: Colors.error }]}>{label}</Text>
        {desc ? <Text style={styles.menuDesc}>{desc}</Text> : null}
      </View>
      {!danger && <Feather name="chevron-right" size={18} color={Colors.textLight} />}
    </Pressable>
  );
}

function MenuSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

export default function MoreScreen() {
  const { user, logout, canEdit, canAdmin } = useAuth();
  const insets = useSafeAreaInsets();

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 84 : 80);

  const handleLogout = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          await logout();
          router.replace("/login");
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad, paddingBottom: botPad }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.profileCard}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>
            {(user?.displayName ?? user?.username ?? "U")[0].toUpperCase()}
          </Text>
        </View>
        <View>
          <Text style={styles.profileName}>{user?.displayName ?? user?.username}</Text>
          <Text style={styles.profileRole}>{user?.role?.toUpperCase()}</Text>
        </View>
      </View>

      <MenuSection title="Farm Data">
        <MenuItem
          icon="egg"
          label="Egg Production"
          desc="Track weekly egg records"
          color="#D97706"
          bg="#FEF3C7"
          onPress={() => router.push("/egg-production")}
        />
        <MenuItem
          icon="activity"
          label="Feed Formula"
          desc="Ingredient costs & ratios"
          color="#7C3AED"
          bg="#EDE9FE"
          onPress={() => router.push("/feed-formula")}
        />
        <MenuItem
          icon="shield"
          label="Vaccination Calendar"
          desc="Scheduled health events"
          color="#DC2626"
          bg="#FEE2E2"
          onPress={() => router.push("/vaccinations")}
        />
      </MenuSection>

      {(canEdit || canAdmin) && (
        <MenuSection title="Farm Configuration">
          <MenuItem
            icon="settings"
            label="Flock Settings"
            desc="Birds, dates, pricing"
            color={Colors.primary}
            bg={Colors.successLight}
            onPress={() => router.push("/settings")}
          />
        </MenuSection>
      )}

      <MenuSection title="Account">
        <MenuItem
          icon="log-out"
          label="Sign Out"
          onPress={handleLogout}
          danger
          color={Colors.error}
          bg={Colors.errorLight}
        />
      </MenuSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: Colors.card,
    marginHorizontal: 20,
    marginBottom: 24,
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#FFF" },
  profileName: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: Colors.text },
  profileRole: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: Colors.textSecondary,
    marginTop: 2,
    letterSpacing: 0.5,
  },
  section: { paddingHorizontal: 20, marginBottom: 16 },
  sectionTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  sectionCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuItemPressed: { backgroundColor: Colors.background },
  menuIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  menuText: { flex: 1 },
  menuLabel: { fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.text },
  menuDesc: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.textSecondary, marginTop: 1 },
});
