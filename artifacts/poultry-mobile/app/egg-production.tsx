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
import { useGetEggProduction, useUpdateEggProductionWeek } from "@workspace/api-client-react";

const BASE_URL = process.env.EXPO_PUBLIC_DOMAIN ? `https://${process.env.EXPO_PUBLIC_DOMAIN}` : "";

export default function EggProductionScreen() {
  const { canEdit } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useGetEggProduction();
  const updateMutation = useUpdateEggProductionWeek();
  const [showModal, setShowModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [form, setForm] = useState({
    week: "",
    actualEggs: "",
  });

  const handleSave = async () => {
    if (!form.week) { Alert.alert("Error", "Week number is required"); return; }
    try {
      await updateMutation.mutateAsync({
        data: {
          week: parseInt(form.week),
          actualEggs: form.actualEggs ? parseFloat(form.actualEggs) : 0,
        },
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/egg-production"] });
      queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
      setShowModal(false);
      setForm({ week: "", actualEggs: "" });
    } catch (e: any) {
      Alert.alert("Error", e.message || "Failed to save record");
    }
  };

  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 16);
  const records = (data ?? []).filter(r => r.actualEggs && r.actualEggs > 0 || false);
  const allRecords = data ?? [];

  return (
    <View style={styles.container}>
      {canEdit && (
        <View style={styles.addRow}>
          <Pressable style={styles.addButton} onPress={() => setShowModal(true)}>
            <Feather name="plus" size={18} color="#FFF" />
            <Text style={styles.addButtonText}>Update Week</Text>
          </Pressable>
        </View>
      )}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.primary} size="large" />
        </View>
      ) : allRecords.length === 0 ? (
        <View style={styles.center}>
          <Feather name="package" size={48} color={Colors.border} />
          <Text style={styles.emptyText}>No egg production data yet</Text>
          <Text style={styles.emptyHint}>Configure flock start date first</Text>
        </View>
      ) : (
        <FlatList
          data={allRecords}
          keyExtractor={(item) => String(item.week)}
          contentContainerStyle={{ padding: 16, paddingBottom: botPad }}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={async () => { setRefreshing(true); await refetch(); setRefreshing(false); }}
          renderItem={({ item }) => {
            const isPreLaying = item.productionPct === 0;
            const hasActual = item.actualEggs != null && item.actualEggs > 0;
            const achievement = item.projectedEggs > 0 && hasActual
              ? (item.actualEggs! / item.projectedEggs) * 100
              : null;
            return (
              <View style={[styles.card, !hasActual && styles.cardMuted]}>
                <View style={styles.cardHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={[styles.weekBadge, !hasActual && { backgroundColor: Colors.border }]}>
                      <Text style={[styles.weekText, !hasActual && { color: Colors.textLight }]}>
                        Wk {item.week}
                      </Text>
                    </View>
                    {isPreLaying && (
                      <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                        <Text style={{ fontSize: 9, color: '#d97706', fontWeight: '700', textTransform: 'uppercase' }}>Pre-lay</Text>
                      </View>
                    )}
                  </View>
                  {achievement != null && (
                    <View style={[styles.achieveBadge, { backgroundColor: achievement >= 90 ? Colors.successLight : Colors.warningLight }]}>
                      <Text style={[styles.achieveText, { color: achievement >= 90 ? Colors.success : Colors.warning }]}>
                        {achievement.toFixed(1)}%
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.statsRow}>
                  <View style={styles.stat}>
                    {isPreLaying ? (
                      <Text style={[styles.statValue, { color: Colors.textLight }]}>—</Text>
                    ) : (
                      <Text style={styles.statValue}>{Math.round(item.projectedEggs).toLocaleString()}</Text>
                    )}
                    <Text style={styles.statLabel}>Projected</Text>
                  </View>
                  {hasActual && (
                    <View style={styles.stat}>
                      <Text style={[styles.statValue, { color: Colors.success }]}>
                        {Math.round(item.actualEggs!).toLocaleString()}
                      </Text>
                      <Text style={styles.statLabel}>Actual</Text>
                    </View>
                  )}
                  <View style={styles.stat}>
                    {isPreLaying ? (
                      <>
                        <Text style={[styles.statValue, { color: Colors.textLight }]}>—</Text>
                        <Text style={styles.statLabel}>Lay Rate</Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.statValue}>{(item.productionPct * 100).toFixed(1)}%</Text>
                        <Text style={styles.statLabel}>Target Rate</Text>
                      </>
                    )}
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowModal(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Update Egg Production</Text>
              <Pressable onPress={() => setShowModal(false)}>
                <Feather name="x" size={24} color={Colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Week Number</Text>
                <TextInput
                  style={styles.formInput}
                  value={form.week}
                  onChangeText={(v) => setForm((f) => ({ ...f, week: v }))}
                  keyboardType="numeric"
                  placeholder="e.g. 24"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Actual Eggs Collected (7-day total)</Text>
                <TextInput
                  style={styles.formInput}
                  value={form.actualEggs}
                  onChangeText={(v) => setForm((f) => ({ ...f, actualEggs: v }))}
                  keyboardType="numeric"
                  placeholder="e.g. 1260"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
              <Pressable
                style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.85 }, updateMutation.isPending && { opacity: 0.6 }]}
                onPress={handleSave}
                disabled={updateMutation.isPending}
              >
                {updateMutation.isPending ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveButtonText}>Save Record</Text>}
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
  addRow: { padding: 16, paddingBottom: 8 },
  addButton: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: Colors.primary, borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 18, alignSelf: "flex-start",
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 6, elevation: 3,
  },
  addButtonText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#FFF" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 16, fontFamily: "Inter_500Medium", color: Colors.textSecondary },
  emptyHint: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.textLight },
  card: {
    backgroundColor: Colors.card, borderRadius: 14, padding: 14,
    marginBottom: 10, gap: 12,
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  cardMuted: { opacity: 0.6 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  weekBadge: {
    backgroundColor: Colors.successLight, borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 5,
  },
  weekText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: Colors.primary },
  achieveBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  achieveText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  statsRow: { flexDirection: "row", gap: 16 },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 18, fontFamily: "Inter_700Bold", color: Colors.text },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: Colors.textSecondary },
  modalContainer: { flex: 1, backgroundColor: Colors.card },
  modalHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 20, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: Colors.text },
  modalContent: { padding: 20, gap: 16, paddingBottom: 40 },
  formField: { gap: 6 },
  formLabel: { fontSize: 14, fontFamily: "Inter_500Medium", color: Colors.text },
  formInput: {
    borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.text,
    backgroundColor: Colors.background,
  },
  saveButton: {
    backgroundColor: Colors.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: "center", marginTop: 8,
  },
  saveButtonText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#FFF" },
});
