import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Platform,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";

import { Colors } from "@/constants/colors";
import { useAuth } from "@/contexts/auth-context";
import { useGetSummary } from "@workspace/api-client-react";

function fmt(n: number | undefined | null): string {
  if (n == null) return "—";
  return Math.round(n).toLocaleString();
}

function fmtUgx(n: number | undefined | null): string {
  if (n == null) return "—";
  return `UGX ${Math.round(n).toLocaleString()}`;
}

function StatCard({
  icon,
  label,
  value,
  sub,
  color,
  bg,
}: {
  icon: string;
  label: string;
  value: string;
  sub?: string;
  color: string;
  bg: string;
}) {
  return (
    <View style={[styles.card, { flex: 1 }]}>
      <View style={[styles.iconCircle, { backgroundColor: bg }]}>
        <Feather name={icon as any} size={20} color={color} />
      </View>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={styles.cardValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? <Text style={styles.cardSub}>{sub}</Text> : null}
    </View>
  );
}

export default function DashboardScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data: summary, isLoading, refetch } = useGetSummary();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 84 : 80);

  const profitColor =
    (summary?.netProfit ?? 0) >= 0 ? Colors.success : Colors.error;
  const profitBg =
    (summary?.netProfit ?? 0) >= 0 ? Colors.successLight : Colors.errorLight;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad, paddingBottom: botPad }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.greeting}>Good day,</Text>
          <Text style={styles.name}>{user?.displayName ?? user?.username}</Text>
        </View>
        <View style={styles.farmBadge}>
          <Image
            source={require("@/assets/images/chicken-icon.png")}
            style={styles.chickenIconBadge}
            resizeMode="cover"
          />
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.skeletonRow}>
              <View style={[styles.skeleton, { flex: 1 }]} />
              <View style={[styles.skeleton, { flex: 1 }]} />
            </View>
          ))}
        </View>
      ) : (
        <>
          <Text style={styles.sectionTitle}>Flock Overview</Text>
          <View style={styles.row}>
            <StatCard
              icon="users"
              label="Live Birds"
              value={fmt(summary?.currentLiveBirds)}
              color={Colors.primary}
              bg={Colors.successLight}
            />
            <StatCard
              icon="clock"
              label="Age"
              value={(() => {
                if (summary?.flockAgeWeeks == null) return "—";
                const _d = Math.round(summary.flockAgeWeeks * 7);
                const _r = _d % 7;
                const wk = _d === 0 ? 1 : _r === 0 ? _d / 7 : Math.floor(_d / 7) + 1;
                const dy = _d === 0 ? 1 : _r === 0 ? 7 : _r;
                return `Wk ${wk}, D${dy}`;
              })()}
              sub={summary?.currentFeedPhase ?? undefined}
              color="#7C3AED"
              bg="#EDE9FE"
            />
          </View>

          <Text style={styles.sectionTitle}>Egg Performance</Text>
          <View style={styles.row}>
            <StatCard
              icon="package"
              label="Total Eggs"
              value={fmt(summary?.totalActualEggs)}
              color={Colors.accent}
              bg={Colors.accentLight}
            />
            <StatCard
              icon="trending-up"
              label="Projected"
              value={fmt(summary?.totalProjectedEggs)}
              color={Colors.primary}
              bg={Colors.successLight}
            />
          </View>

          <Text style={styles.sectionTitle}>Financials</Text>
          <View style={styles.row}>
            <StatCard
              icon="dollar-sign"
              label="Revenue"
              value={fmtUgx(summary?.totalRevenue)}
              color={Colors.success}
              bg={Colors.successLight}
            />
            <StatCard
              icon="shopping-cart"
              label="Expenses"
              value={fmtUgx(summary?.totalExpenses)}
              color={Colors.error}
              bg={Colors.errorLight}
            />
          </View>

          <View style={[styles.profitCard, { backgroundColor: profitBg }]}>
            <View style={styles.profitLeft}>
              <Feather
                name={(summary?.netProfit ?? 0) >= 0 ? "trending-up" : "trending-down"}
                size={24}
                color={profitColor}
              />
              <View>
                <Text style={[styles.profitLabel, { color: profitColor }]}>Net Profit / Loss</Text>
                <Text style={[styles.profitValue, { color: profitColor }]}>
                  {(summary?.netProfit ?? 0) < 0 ? "-" : ""}UGX {Math.abs(Math.round(summary?.netProfit ?? 0)).toLocaleString()}
                </Text>
              </View>
            </View>
          </View>

          {summary?.suggestedPricePerTray != null && (
            <View style={styles.infoCard}>
              <Feather name="info" size={16} color={Colors.primary} />
              <Text style={styles.infoText}>
                Suggested price: <Text style={styles.infoHighlight}>UGX {Math.round(summary.suggestedPricePerTray).toLocaleString()}/tray</Text>
                {summary?.marketPricePerTray != null
                  ? ` · Market: UGX ${Math.round(summary.marketPricePerTray).toLocaleString()}/tray`
                  : ""}
              </Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  greeting: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.textSecondary,
  },
  name: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: Colors.text,
  },
  farmBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.successLight,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  chickenIconBadge: {
    width: 44,
    height: 44,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    paddingHorizontal: 20,
    marginBottom: 10,
    marginTop: 4,
  },
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    gap: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardLabel: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: Colors.textSecondary,
  },
  cardValue: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.text,
  },
  cardSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.textLight,
  },
  profitCard: {
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  profitLeft: { flexDirection: "row", alignItems: "center", gap: 14 },
  profitLabel: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  profitValue: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginHorizontal: 20,
    backgroundColor: Colors.successLight,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.text,
    lineHeight: 18,
  },
  infoHighlight: {
    fontFamily: "Inter_600SemiBold",
    color: Colors.primary,
  },
  loadingContainer: { paddingHorizontal: 20, gap: 12 },
  skeletonRow: { flexDirection: "row", gap: 12 },
  skeleton: {
    height: 110,
    borderRadius: 16,
    backgroundColor: Colors.border,
    opacity: 0.6,
  },
});
