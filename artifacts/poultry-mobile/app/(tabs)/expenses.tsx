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
import { useGetExpenses, useCreateExpense } from "@workspace/api-client-react";

const CATEGORIES = [
  "Dewormers","Disinfectants","Electricity","Galdus Layer","KBC 30/35","KLC 5",
  "Labor","Limestone/Shells","Maize Bran","Maize Broken","Other","Soya Cake",
  "Sunflower Cake","Transport","Utilities","Vaccinations","Vitamins","Water",
];

/** Returns today's date in EAT (UTC+3) — matches Uganda / Kenya / Tanzania local calendar */
function today(): string {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
}

function formatDate(d: string): string {
  const dt = new Date(d + "T00:00:00");
  return dt.toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" });
}

const CATEGORY_COLORS: Record<string, string> = {
  Labor: "#7C3AED", Electricity: "#D97706", Water: "#0EA5E9",
  Vaccinations: "#DC2626", Transport: "#10B981",
};

function categoryColor(cat: string): string {
  return CATEGORY_COLORS[cat] ?? Colors.primary;
}

export default function ExpensesScreen() {
  const { canEdit } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useGetExpenses();
  const createMutation = useCreateExpense();
  const [showModal, setShowModal] = useState(false);
  const [showCatPicker, setShowCatPicker] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [form, setForm] = useState({ date: today(), category: "", amountUgx: "", notes: "" });

  const handleSave = async () => {
    if (!form.category || !form.amountUgx) {
      Alert.alert("Error", "Category and amount are required");
      return;
    }
    try {
      await createMutation.mutateAsync({
        data: {
          date: form.date,
          category: form.category,
          amountUgx: parseFloat(form.amountUgx),
          notes: form.notes || undefined,
        },
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
      queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
      setShowModal(false);
      setForm({ date: today(), category: "", amountUgx: "", notes: "" });
    } catch (e: any) {
      Alert.alert("Error", e.message || "Failed to save expense");
    }
  };

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 84 : 80);
  const expenses = data ?? [];

  const total = expenses.reduce((sum, e) => sum + e.amountUgx, 0);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPad }]}>
        <View>
          <Text style={styles.title}>Expenses</Text>
          {expenses.length > 0 && (
            <Text style={styles.totalText}>Total: UGX {Math.round(total).toLocaleString()}</Text>
          )}
        </View>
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
      ) : expenses.length === 0 ? (
        <View style={styles.center}>
          <Feather name="credit-card" size={48} color={Colors.border} />
          <Text style={styles.emptyText}>No expenses yet</Text>
        </View>
      ) : (
        <FlatList
          data={expenses}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: botPad, paddingTop: 4 }}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={async () => { setRefreshing(true); await refetch(); setRefreshing(false); }}
          renderItem={({ item }) => (
            <View style={styles.expenseCard}>
              <View style={[styles.catDot, { backgroundColor: `${categoryColor(item.category)}20` }]}>
                <Feather name="tag" size={16} color={categoryColor(item.category)} />
              </View>
              <View style={styles.expenseInfo}>
                <Text style={styles.catName}>{item.category}</Text>
                <Text style={styles.expenseDate}>{formatDate(item.date)}</Text>
                {item.notes ? <Text style={styles.expenseNotes}>{item.notes}</Text> : null}
              </View>
              <Text style={styles.expenseAmount}>UGX {Math.round(item.amountUgx).toLocaleString()}</Text>
            </View>
          )}
        />
      )}

      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowModal(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Expense</Text>
              <Pressable onPress={() => setShowModal(false)}>
                <Feather name="x" size={24} color={Colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Date</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={Colors.textLight}
                  value={form.date}
                  onChangeText={(v) => setForm((f) => ({ ...f, date: v }))}
                />
              </View>
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Category</Text>
                <Pressable style={styles.formInput} onPress={() => setShowCatPicker(true)}>
                  <Text style={form.category ? styles.selectedCat : styles.placeholder}>
                    {form.category || "Select category..."}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Amount (UGX)</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="e.g. 50000"
                  placeholderTextColor={Colors.textLight}
                  value={form.amountUgx}
                  onChangeText={(v) => setForm((f) => ({ ...f, amountUgx: v }))}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Notes (optional)</Text>
                <TextInput
                  style={[styles.formInput, styles.textArea]}
                  placeholder="Any notes..."
                  placeholderTextColor={Colors.textLight}
                  value={form.notes}
                  onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))}
                  multiline
                />
              </View>
              <Pressable
                style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.85 }]}
                onPress={handleSave}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveButtonText}>Save Expense</Text>}
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showCatPicker} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowCatPicker(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Category</Text>
            <Pressable onPress={() => setShowCatPicker(false)}>
              <Feather name="x" size={24} color={Colors.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            {CATEGORIES.map((cat) => (
              <Pressable
                key={cat}
                style={({ pressed }) => [styles.catOption, pressed && { backgroundColor: Colors.background }]}
                onPress={() => { setForm((f) => ({ ...f, category: cat })); setShowCatPicker(false); }}
              >
                <View style={[styles.catOptionDot, { backgroundColor: `${categoryColor(cat)}20` }]}>
                  <Feather name="tag" size={14} color={categoryColor(cat)} />
                </View>
                <Text style={styles.catOptionText}>{cat}</Text>
                {form.category === cat && <Feather name="check" size={16} color={Colors.primary} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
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
  },
  title: { fontSize: 26, fontFamily: "Inter_700Bold", color: Colors.text },
  totalText: { fontSize: 13, fontFamily: "Inter_500Medium", color: Colors.textSecondary, marginTop: 2 },
  addButton: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primary,
    alignItems: "center", justifyContent: "center",
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 6, elevation: 4,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 18, fontFamily: "Inter_600SemiBold", color: Colors.textSecondary },
  expenseCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  catDot: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  expenseInfo: { flex: 1 },
  catName: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: Colors.text },
  expenseDate: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.textSecondary, marginTop: 2 },
  expenseNotes: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.textLight, marginTop: 2 },
  expenseAmount: { fontSize: 15, fontFamily: "Inter_700Bold", color: Colors.text },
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
    backgroundColor: Colors.background, justifyContent: "center",
  },
  placeholder: { fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.textLight },
  selectedCat: { fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.text },
  textArea: { minHeight: 80, textAlignVertical: "top", paddingTop: 12 },
  saveButton: {
    backgroundColor: Colors.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: "center", marginTop: 8,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 6, elevation: 3,
  },
  saveButtonText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#FFF" },
  catOption: {
    flexDirection: "row", alignItems: "center", gap: 14,
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  catOptionDot: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  catOptionText: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.text },
});
