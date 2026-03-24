import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  Platform,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";

import { Colors } from "@/constants/colors";
import { useAuth } from "@/contexts/auth-context";
import { useGetVaccinationSchedule, useUpdateVaccinationEntry } from "@workspace/api-client-react";
import type { VaccinationEntry } from "@workspace/api-client-react";

export default function VaccinationsScreen() {
  const { canEdit } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useGetVaccinationSchedule();
  const updateMutation = useUpdateVaccination();
  const [refreshing, setRefreshing] = useState(false);

  const handleToggle = async (entry: VaccinationEntry) => {
    if (!canEdit) return;
    try {
      await updateMutation.mutateAsync({ data: { id: entry.id, done: !entry.done } });
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      queryClient.invalidateQueries({ queryKey: ["/api/vaccination-schedule"] });
    } catch (e: any) {
      Alert.alert("Error", e.message || "Failed to update");
    }
  };

  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 16);
  const schedule = data ?? [];
  const done = schedule.filter(v => v.done).length;

  return (
    <View style={styles.container}>
      {schedule.length > 0 && (
        <View style={styles.progressBar}>
          <Text style={styles.progressLabel}>
            {done} of {schedule.length} completed
          </Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${(done / schedule.length) * 100}%` as any }]} />
          </View>
        </View>
      )}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.primary} size="large" />
        </View>
      ) : schedule.length === 0 ? (
        <View style={styles.center}>
          <Feather name="shield" size={48} color={Colors.border} />
          <Text style={styles.emptyText}>No vaccination schedule</Text>
          <Text style={styles.emptyHint}>Configure the flock start date first</Text>
        </View>
      ) : (
        <FlatList
          data={schedule}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: botPad }}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={async () => { setRefreshing(true); await refetch(); setRefreshing(false); }}
          renderItem={({ item }) => {
            const isPast = new Date(item.dueDate) < new Date();
            const isDue = !item.done && isPast;
            return (
              <Pressable
                style={({ pressed }) => [styles.card, item.done && styles.cardDone, pressed && { opacity: 0.8 }]}
                onPress={() => handleToggle(item)}
                disabled={!canEdit || updateMutation.isPending}
              >
                <View style={[styles.checkbox, item.done && styles.checkboxDone]}>
                  {item.done && <Feather name="check" size={14} color="#FFF" />}
                </View>
                <View style={styles.content}>
                  <View style={styles.topRow}>
                    <Text style={[styles.vaccine, item.done && styles.textDone]}>{item.vaccine}</Text>
                    {isDue && (
                      <View style={styles.overdueTag}>
                        <Text style={styles.overdueText}>Overdue</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.method}>{item.method} · {item.ageLabel}</Text>
                  <Text style={styles.dueDate}>
                    Due: {new Date(item.dueDate).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" })}
                  </Text>
                  {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  progressBar: { padding: 16, paddingBottom: 8, gap: 8 },
  progressLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: Colors.textSecondary },
  barTrack: { height: 6, backgroundColor: Colors.border, borderRadius: 3 },
  barFill: { height: 6, backgroundColor: Colors.primary, borderRadius: 3 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 16, fontFamily: "Inter_500Medium", color: Colors.textSecondary },
  emptyHint: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.textLight },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: Colors.card,
    borderRadius: 14, padding: 14, marginBottom: 10, gap: 14,
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  cardDone: { opacity: 0.6 },
  checkbox: {
    width: 24, height: 24, borderRadius: 6,
    borderWidth: 2, borderColor: Colors.border,
    alignItems: "center", justifyContent: "center",
    marginTop: 1, flexShrink: 0,
  },
  checkboxDone: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  content: { flex: 1, gap: 3 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  vaccine: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: Colors.text, flex: 1 },
  textDone: { textDecorationLine: "line-through", color: Colors.textSecondary },
  overdueTag: {
    backgroundColor: Colors.errorLight, borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  overdueText: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: Colors.error },
  method: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.textSecondary },
  dueDate: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.textLight },
  notes: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.textLight, fontStyle: "italic" },
});
