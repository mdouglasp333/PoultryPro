import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";

import { Colors } from "@/constants/colors";
import { useAuth } from "@/contexts/auth-context";
import { useGetFlock, useUpdateFlock } from "@workspace/api-client-react";

export default function SettingsScreen() {
  const { canEdit } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data: flock, isLoading } = useGetFlock();
  const updateMutation = useUpdateFlock();

  const [form, setForm] = useState({
    name: "",
    numberOfBirds: "",
    startDate: "",
    profitMarginPct: "",
    avgMarketEggPriceTray: "",
    expectedSalePriceSpentHen: "",
    endOfCycleWeek: "",
    floorSpaceSqm: "",
    feeders: "",
    drinkers: "",
    nestBoxes: "",
  });

  useEffect(() => {
    if (flock) {
      setForm({
        name: flock.name ?? "",
        numberOfBirds: String(flock.numberOfBirds ?? ""),
        startDate: flock.startDate ?? "",
        profitMarginPct: flock.profitMarginPct != null ? String(flock.profitMarginPct) : "",
        avgMarketEggPriceTray: flock.avgMarketEggPriceTray != null ? String(flock.avgMarketEggPriceTray) : "",
        expectedSalePriceSpentHen: flock.expectedSalePriceSpentHen != null ? String(flock.expectedSalePriceSpentHen) : "",
        endOfCycleWeek: flock.endOfCycleWeek != null ? String(flock.endOfCycleWeek) : "",
        floorSpaceSqm: flock.floorSpaceSqm != null ? String(flock.floorSpaceSqm) : "",
        feeders: flock.feeders != null ? String(flock.feeders) : "",
        drinkers: flock.drinkers != null ? String(flock.drinkers) : "",
        nestBoxes: flock.nestBoxes != null ? String(flock.nestBoxes) : "",
      });
    }
  }, [flock]);

  const handleSave = async () => {
    try {
      await updateMutation.mutateAsync({
        data: {
          name: form.name || undefined,
          numberOfBirds: form.numberOfBirds ? parseInt(form.numberOfBirds) : undefined,
          startDate: form.startDate || undefined,
          profitMarginPct: form.profitMarginPct ? parseFloat(form.profitMarginPct) : undefined,
          avgMarketEggPriceTray: form.avgMarketEggPriceTray ? parseFloat(form.avgMarketEggPriceTray) : undefined,
          expectedSalePriceSpentHen: form.expectedSalePriceSpentHen ? parseFloat(form.expectedSalePriceSpentHen) : undefined,
          endOfCycleWeek: form.endOfCycleWeek ? parseInt(form.endOfCycleWeek) : undefined,
          floorSpaceSqm: form.floorSpaceSqm ? parseFloat(form.floorSpaceSqm) : undefined,
          feeders: form.feeders ? parseInt(form.feeders) : undefined,
          drinkers: form.drinkers ? parseInt(form.drinkers) : undefined,
          nestBoxes: form.nestBoxes ? parseInt(form.nestBoxes) : undefined,
        },
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/flock"] });
      queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
      Alert.alert("Saved", "Flock settings updated successfully.");
    } catch (e: any) {
      Alert.alert("Error", e.message || "Failed to save settings");
    }
  };

  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 16);

  const fields: { label: string; key: keyof typeof form; keyboard?: "default" | "numeric" | "decimal-pad"; hint?: string }[] = [
    { label: "Flock Name", key: "name" },
    { label: "Number of Birds", key: "numberOfBirds", keyboard: "numeric" },
    { label: "Start Date", key: "startDate", hint: "YYYY-MM-DD" },
    { label: "Profit Margin", key: "profitMarginPct", keyboard: "decimal-pad", hint: "e.g. 0.3 = 30%" },
    { label: "Market Price / Tray (UGX)", key: "avgMarketEggPriceTray", keyboard: "numeric" },
    { label: "Sale Price / Spent Hen (UGX)", key: "expectedSalePriceSpentHen", keyboard: "numeric" },
    { label: "End of Cycle (Weeks)", key: "endOfCycleWeek", keyboard: "numeric" },
    { label: "Floor Space (sqm)", key: "floorSpaceSqm", keyboard: "decimal-pad" },
    { label: "Feeders", key: "feeders", keyboard: "numeric" },
    { label: "Drinkers", key: "drinkers", keyboard: "numeric" },
    { label: "Nest Boxes", key: "nestBoxes", keyboard: "numeric" },
  ];

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: botPad + 80 }}
      showsVerticalScrollIndicator={false}
    >
      {fields.map(({ label, key, keyboard, hint }) => (
        <View key={key} style={styles.field}>
          <Text style={styles.label}>{label}</Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          <TextInput
            style={[styles.input, !canEdit && styles.readOnly]}
            value={form[key]}
            onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
            keyboardType={keyboard ?? "default"}
            editable={canEdit}
            placeholder={hint ?? label}
            placeholderTextColor={Colors.textLight}
          />
        </View>
      ))}

      {canEdit && (
        <Pressable
          style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.85 }, updateMutation.isPending && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={updateMutation.isPending}
        >
          {updateMutation.isPending ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <>
              <Feather name="save" size={18} color="#FFF" />
              <Text style={styles.saveButtonText}>Save Settings</Text>
            </>
          )}
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  field: { marginBottom: 14 },
  label: { fontSize: 14, fontFamily: "Inter_500Medium", color: Colors.text, marginBottom: 2 },
  hint: { fontSize: 11, fontFamily: "Inter_400Regular", color: Colors.textLight, marginBottom: 4 },
  input: {
    borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.text,
    backgroundColor: Colors.card,
  },
  readOnly: { backgroundColor: Colors.background, opacity: 0.7 },
  saveButton: {
    backgroundColor: Colors.primary, borderRadius: 14, paddingVertical: 16,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    marginTop: 8,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 6, elevation: 3,
  },
  saveButtonText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#FFF" },
});
