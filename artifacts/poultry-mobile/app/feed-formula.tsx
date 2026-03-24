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
import { useGetFeedFormulation, useUpdateFeedFormulation } from "@workspace/api-client-react";
import type { FeedIngredient } from "@workspace/api-client-react";

const PHASES = ["preStarter", "starter", "grower", "developer", "preLayer", "prePeak", "layer1", "layer2"] as const;
const PHASE_LABELS = ["Pre St.", "Starter", "Grower", "Dev.", "Pre L.", "Pre Pk.", "Layer1", "Layer2"];

export default function FeedFormulaScreen() {
  const { canEdit } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data, isLoading } = useGetFeedFormulation();
  const updateMutation = useUpdateFeedFormulation();
  const [ingredients, setIngredients] = useState<FeedIngredient[]>([]);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (data?.ingredients) {
      setIngredients(data.ingredients);
      setHasChanges(false);
    }
  }, [data]);

  const handleChange = (index: number, field: keyof FeedIngredient, value: string) => {
    const updated = [...ingredients];
    updated[index] = {
      ...updated[index],
      [field]: field === "name" ? value : (value === "" ? 0 : parseFloat(value)),
    };
    setIngredients(updated);
    setHasChanges(true);
  };

  const handleSave = async () => {
    try {
      await updateMutation.mutateAsync({ data: { ingredients } });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/feed-formulation"] });
      queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
      setHasChanges(false);
      Alert.alert("Saved", "Feed formula updated successfully.");
    } catch (e: any) {
      Alert.alert("Error", e.message || "Failed to save");
    }
  };

  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 16);

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: botPad + 80 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.infoBox}>
          <Feather name="info" size={14} color={Colors.primary} />
          <Text style={styles.infoText}>
            kg per batch · Prices in UGX/kg · Scroll right to see all phases
          </Text>
        </View>

        {ingredients.map((ing, i) => (
          <View key={ing.name} style={styles.ingredientCard}>
            <View style={styles.ingHeader}>
              <Text style={styles.ingName}>{ing.name}</Text>
            </View>

            <View style={styles.priceRow}>
              <Text style={styles.fieldLabel}>Price/kg (UGX)</Text>
              <TextInput
                style={[styles.priceInput, !canEdit && styles.readOnly]}
                value={String(ing.pricePerKgUgx || "")}
                onChangeText={(v) => handleChange(i, "pricePerKgUgx", v)}
                keyboardType="numeric"
                editable={canEdit}
                placeholder="0"
                placeholderTextColor={Colors.textLight}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.phasesRow}>
                {PHASES.map((phase, pi) => (
                  <View key={phase} style={styles.phaseCell}>
                    <Text style={styles.phaseLabel}>{PHASE_LABELS[pi]}</Text>
                    <TextInput
                      style={[styles.phaseInput, !canEdit && styles.readOnly]}
                      value={String(ing[phase] || "")}
                      onChangeText={(v) => handleChange(i, phase, v)}
                      keyboardType="numeric"
                      editable={canEdit}
                      placeholder="0"
                      placeholderTextColor={Colors.textLight}
                    />
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        ))}

        <View style={styles.totalCard}>
          <Text style={styles.totalTitle}>Total Mix Size (kg)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.phasesRow}>
              {PHASES.map((phase, pi) => {
                const total = ingredients.reduce((sum, ing) => sum + (ing[phase] || 0), 0);
                return (
                  <View key={phase} style={styles.phaseCell}>
                    <Text style={styles.phaseLabel}>{PHASE_LABELS[pi]}</Text>
                    <Text style={styles.totalValue}>{total}</Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </ScrollView>

      {canEdit && hasChanges && (
        <View style={[styles.saveBar, { paddingBottom: botPad + 8 }]}>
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
                <Text style={styles.saveButtonText}>Save Formula</Text>
              </>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  infoBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: Colors.successLight, borderRadius: 10,
    padding: 12, marginBottom: 16,
  },
  infoText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.text },
  ingredientCard: {
    backgroundColor: Colors.card, borderRadius: 14, padding: 14,
    marginBottom: 12, gap: 10,
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  ingHeader: { flexDirection: "row", alignItems: "center" },
  ingName: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: Colors.text },
  priceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fieldLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: Colors.textSecondary },
  priceInput: {
    borderWidth: 1.5, borderColor: Colors.border, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 7,
    fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.text,
    width: 120, textAlign: "right",
    backgroundColor: Colors.background,
  },
  phasesRow: { flexDirection: "row", gap: 8 },
  phaseCell: { alignItems: "center", gap: 4, width: 68 },
  phaseLabel: { fontSize: 10, fontFamily: "Inter_500Medium", color: Colors.textSecondary },
  phaseInput: {
    borderWidth: 1.5, borderColor: Colors.border, borderRadius: 8,
    paddingHorizontal: 6, paddingVertical: 7,
    fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.text,
    width: 68, textAlign: "center",
    backgroundColor: Colors.background,
  },
  readOnly: { backgroundColor: Colors.border, borderColor: "transparent", opacity: 0.7 },
  totalCard: {
    backgroundColor: Colors.primary, borderRadius: 14, padding: 14, gap: 10,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3, shadowRadius: 6, elevation: 3,
  },
  totalTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#FFF" },
  totalValue: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#FFF" },
  saveBar: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: Colors.card, padding: 16,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  saveButton: {
    backgroundColor: Colors.primary, borderRadius: 14, paddingVertical: 15,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 6, elevation: 3,
  },
  saveButtonText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#FFF" },
});
