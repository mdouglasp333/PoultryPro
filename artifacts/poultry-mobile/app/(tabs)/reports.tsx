import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { Colors } from "@/constants/colors";
import { useGetSummary } from "@workspace/api-client-react";

function Row({ label, value, highlight, color }: { label: string; value: string; highlight?: boolean; color?: string }) {
  return (
    <View style={[styles.row, highlight && styles.rowHighlight]}>
      <Text style={[styles.rowLabel, highlight && styles.rowLabelBold]}>{label}</Text>
      <Text style={[styles.rowValue, highlight && styles.rowLabelBold, color ? { color } : null]}>
        {value}
      </Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

function fmtUgx(n: number | null | undefined): string {
  if (n == null) return "—";
  const abs = Math.abs(Math.round(n));
  return `${n < 0 ? "-" : ""}UGX ${abs.toLocaleString()}`;
}

function fmtNum(n: number | null | undefined, decimals = 0): string {
  if (n == null) return "—";
  return n.toFixed(decimals);
}

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const { data: s, isLoading, refetch } = useGetSummary();
  const [refreshing, setRefreshing] = useState(false);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 84 : 80);

  const profitColor = (s?.netProfit ?? 0) >= 0 ? Colors.success : Colors.error;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad, paddingBottom: botPad }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => { setRefreshing(true); await refetch(); setRefreshing(false); }}
          tintColor={Colors.primary}
        />
      }
    >
      <Text style={styles.pageTitle}>Reports</Text>

      {isLoading ? (
        <View style={styles.center}>
          <Feather name="loader" size={32} color={Colors.textLight} />
          <Text style={styles.loadingText}>Loading report...</Text>
        </View>
      ) : (
        <>
          <Section title="Revenue Breakdown">
            <Row label="Egg Revenue" value={fmtUgx(s?.totalEggRevenue)} />
            <Row label="Cull Revenue" value={fmtUgx(s?.totalCullRevenue)} />
            <Row label="Poo Revenue" value={fmtUgx(s?.totalPooRevenue)} />
            <Row label="Total Revenue" value={fmtUgx(s?.totalRevenue)} highlight color={Colors.success} />
          </Section>

          <Section title="Expense Breakdown">
            <Row label="Feed Cost" value={fmtUgx(s?.totalFeedCost)} />
            <Row label="Other Expenses" value={fmtUgx(s?.totalOtherExpenses)} />
            <Row label="Total Expenses" value={fmtUgx(s?.totalExpenses)} highlight color={Colors.error} />
          </Section>

          <View style={[styles.profitBanner, { backgroundColor: (s?.netProfit ?? 0) >= 0 ? Colors.successLight : Colors.errorLight }]}>
            <Feather name={(s?.netProfit ?? 0) >= 0 ? "trending-up" : "trending-down"} size={28} color={profitColor} />
            <View>
              <Text style={[styles.profitLabel, { color: profitColor }]}>Net Profit / Loss</Text>
              <Text style={[styles.profitValue, { color: profitColor }]}>{fmtUgx(s?.netProfit)}</Text>
            </View>
          </View>

          <Section title="Egg Statistics">
            <Row label="Projected Eggs" value={fmtNum(s?.totalProjectedEggs)} />
            <Row label="Actual Eggs" value={fmtNum(s?.totalActualEggs)} />
            <Row label="Cost per Egg" value={fmtUgx(s?.costPerEgg)} />
            <Row label="Suggested Price/Tray" value={fmtUgx(s?.suggestedPricePerTray)} />
            <Row label="Break-even Price/Tray" value={fmtUgx(s?.breakEvenPricePerTray)} />
            <Row label="Market Price/Tray" value={fmtUgx(s?.marketPricePerTray)} />
          </Section>

          <Section title="Flock Health">
            <Row label="Mortality Rate" value={s?.mortalityRate != null ? `${(s.mortalityRate * 100).toFixed(2)}%` : "—"} />
            <Row label="Live Birds" value={fmtNum(s?.currentLiveBirds)} />
            <Row label="Daily Feed Need" value={s?.dailyFeedRequirementKg != null ? `${s.dailyFeedRequirementKg.toFixed(1)} kg` : "—"} />
            <Row label="Feed Phase" value={s?.currentFeedPhase ?? "—"} />
          </Section>

          <Section title="Upcoming Health Events">
            <Row label="Next NCD/IB Vax" value={s?.nextNcdIbDate ?? "Not scheduled"} />
            <Row label="Next Deworming" value={s?.nextDewormingDate ?? "Not scheduled"} />
          </Section>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  pageTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: Colors.text,
    paddingHorizontal: 20,
    marginBottom: 16,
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
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  rowHighlight: { backgroundColor: Colors.background },
  rowLabel: { fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.textSecondary },
  rowLabelBold: { fontFamily: "Inter_600SemiBold", color: Colors.text },
  rowValue: { fontSize: 14, fontFamily: "Inter_500Medium", color: Colors.text },
  profitBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  profitLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  profitValue: { fontSize: 24, fontFamily: "Inter_700Bold" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingTop: 80 },
  loadingText: { fontSize: 16, fontFamily: "Inter_400Regular", color: Colors.textSecondary },
});
