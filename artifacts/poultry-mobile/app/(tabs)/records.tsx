import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  Modal,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Platform,
  Alert,
  KeyboardAvoidingView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";

import { Colors } from "@/constants/colors";
import { useAuth } from "@/contexts/auth-context";
import { useGetDailyRecords, useCreateDailyRecord } from "@workspace/api-client-react";

/** Returns today's date in EAT (UTC+3) — matches Uganda / Kenya / Tanzania local calendar */
function today(): string {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
}

function formatDate(d: string): string {
  const dt = new Date(d + "T00:00:00");
  return dt.toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" });
}

export default function RecordsScreen() {
  const { canEdit } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useGetDailyRecords();
  const createMutation = useCreateDailyRecord();
  const [showModal, setShowModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [form, setForm] = useState({
    date: today(),
    feedConsumedKg: "",
    eggsCollected: "",
    eggsSold: "",
    eggRevenueUgx: "",
    deadBirdsToday: "",
    notes: "",
  });

  const handleSave = async () => {
    if (!form.date) {
      Alert.alert("Error", "Date is required");
      return;
    }
    try {
      await createMutation.mutateAsync({
        data: {
          date: form.date,
          feedConsumedKg: form.feedConsumedKg ? parseFloat(form.feedConsumedKg) : undefined,
          eggsCollected: form.eggsCollected ? parseInt(form.eggsCollected) : undefined,
          eggsSold: form.eggsSold ? parseInt(form.eggsSold) : undefined,
          eggRevenueUgx: form.eggRevenueUgx ? parseFloat(form.eggRevenueUgx) : undefined,
          deadBirdsToday: form.deadBirdsToday ? parseInt(form.deadBirdsToday) : undefined,
          notes: form.notes || undefined,
        },
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
      queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/egg-production"] });
      setShowModal(false);
      setForm({ date: today(), feedConsumedKg: "", eggsCollected: "", eggsSold: "", eggRevenueUgx: "", deadBirdsToday: "", notes: "" });
    } catch (e: any) {
      Alert.alert("Error", e.message || "Failed to save record");
    }
  };

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 84 : 80);

  const records = data ?? [];

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPad }]}>
        <Text style={styles.title}>Daily Records</Text>
        {canEdit && (
          <Pressable style={styles.addButton} onPress={() => setShowModal(true)}>
            <Feather name="plus" size={20} color="#FFF" />
          </Pressable>
        )}
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.primary} size="large" />
        </View>
      ) : records.length === 0 ? (
        <View style={styles.center}>
          <Feather name="clipboard" size={48} color={Colors.border} />
          <Text style={styles.emptyText}>No records yet</Text>
          <Text style={styles.emptyHint}>Tap + to add your first daily record</Text>
        </View>
      ) : (
        <FlatList
          data={records}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: botPad, paddingTop: 8 }}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={async () => { setRefreshing(true); await refetch(); setRefreshing(false); }}
          renderItem={({ item }) => (
            <View style={styles.recordCard}>
              <View style={styles.recordHeader}>
                <Text style={styles.recordDate}>{formatDate(item.date)}</Text>
                {item.feedCostUgx != null && (
                  <Text style={styles.feedCost}>UGX {Math.round(item.feedCostUgx).toLocaleString()}</Text>
                )}
              </View>
              <View style={styles.recordGrid}>
                {item.feedConsumedKg != null && (
                  <View style={styles.recordStat}>
                    <Feather name="wind" size={13} color={Colors.primary} />
                    <Text style={styles.recordStatText}>{item.feedConsumedKg} kg feed</Text>
                  </View>
                )}
                {item.eggsCollected != null && (
                  <View style={styles.recordStat}>
                    <Feather name="package" size={13} color={Colors.accent} />
                    <Text style={styles.recordStatText}>{item.eggsCollected} eggs</Text>
                  </View>
                )}
                {item.eggsSold != null && (
                  <View style={styles.recordStat}>
                    <Feather name="shopping-bag" size={13} color={Colors.success} />
                    <Text style={styles.recordStatText}>{item.eggsSold} sold</Text>
                  </View>
                )}
                {item.deadBirdsToday != null && item.deadBirdsToday > 0 && (
                  <View style={styles.recordStat}>
                    <Feather name="alert-triangle" size={13} color={Colors.error} />
                    <Text style={[styles.recordStatText, { color: Colors.error }]}>{item.deadBirdsToday} dead</Text>
                  </View>
                )}
              </View>
              {item.notes ? <Text style={styles.recordNotes}>{item.notes}</Text> : null}
            </View>
          )}
        />
      )}

      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowModal(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Daily Record</Text>
              <Pressable onPress={() => setShowModal(false)}>
                <Feather name="x" size={24} color={Colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
              {[
                { label: "Date", key: "date", placeholder: "YYYY-MM-DD", keyboard: "default" as const },
                { label: "Feed Consumed (kg)", key: "feedConsumedKg", placeholder: "e.g. 52.5", keyboard: "numeric" as const },
                { label: "Eggs Collected", key: "eggsCollected", placeholder: "e.g. 180", keyboard: "numeric" as const },
                { label: "Eggs Sold", key: "eggsSold", placeholder: "e.g. 150", keyboard: "numeric" as const },
                { label: "Egg Revenue (UGX)", key: "eggRevenueUgx", placeholder: "e.g. 60000", keyboard: "numeric" as const },
                { label: "Dead Birds", key: "deadBirdsToday", placeholder: "e.g. 0", keyboard: "numeric" as const },
              ].map(({ label, key, placeholder, keyboard }) => (
                <View key={key} style={styles.formField}>
                  <Text style={styles.formLabel}>{label}</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder={placeholder}
                    placeholderTextColor={Colors.textLight}
                    value={form[key as keyof typeof form]}
                    onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
                    keyboardType={keyboard}
                  />
                </View>
              ))}
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Notes</Text>
                <TextInput
                  style={[styles.formInput, styles.textArea]}
                  placeholder="Optional notes..."
                  placeholderTextColor={Colors.textLight}
                  value={form.notes}
                  onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))}
                  multiline
                  numberOfLines={3}
                />
              </View>
              <Pressable
                style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.85 }, createMutation.isPending && { opacity: 0.6 }]}
                onPress={handleSave}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.saveButtonText}>Save Record</Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: Colors.background,
  },
  title: { fontSize: 26, fontFamily: "Inter_700Bold", color: Colors.text },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 18, fontFamily: "Inter_600SemiBold", color: Colors.textSecondary },
  emptyHint: { fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.textLight },
  recordCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  recordHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  recordDate: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: Colors.text },
  feedCost: { fontSize: 13, fontFamily: "Inter_500Medium", color: Colors.primary },
  recordGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  recordStat: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: Colors.background, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  recordStatText: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.text },
  recordNotes: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.textSecondary, fontStyle: "italic" },
  modalContainer: { flex: 1, backgroundColor: Colors.card },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, borderBottomWidth: 1, borderBottomColor: Colors.border },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: Colors.text },
  modalContent: { padding: 20, gap: 16, paddingBottom: 40 },
  formField: { gap: 6 },
  formLabel: { fontSize: 14, fontFamily: "Inter_500Medium", color: Colors.text },
  formInput: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.text,
    backgroundColor: Colors.background,
  },
  textArea: { minHeight: 80, textAlignVertical: "top", paddingTop: 12 },
  saveButton: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  saveButtonText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#FFF" },
});
