import { useMemo, useState } from "react";
import { Layout } from "@/components/layout";
import {
  useGetDailyRecords,
  useGetExpenses,
  useGetSummary,
  useGetEggSales,
  useGetBirdSales,
  customFetch,
} from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import {
  FileDown,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  CheckCircle2,
  Egg,
  Wallet,
  Drumstick,
  HeartPulse,
  Pill,
  Receipt,
  ShoppingCart,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from "recharts";

 type Period = "daily" | "weekly" | "monthly" | "quarterly" | "yearly" | "custom";

const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const dayOf = (v: any) => String(v ?? "").split("T")[0];

function getRange(period: Period, customStart: string, customEnd: string) {
  const now = new Date();
  let start: Date;
  let end: Date;
  let label: string;

  switch (period) {
    case "daily":
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      label = "Today";
      break;
    case "weekly": {
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      start = new Date(end);
      start.setDate(start.getDate() - 6);
      label = "Last 7 days";
      break;
    }
    case "monthly":
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      label = now.toLocaleString("en-GB", { month: "long", year: "numeric" });
      break;
    case "quarterly": {
      const q = Math.floor(now.getMonth() / 3);
      start = new Date(now.getFullYear(), q * 3, 1);
      end = new Date(now.getFullYear(), q * 3 + 3, 0);
      label = `Q${q + 1} ${now.getFullYear()}`;
      break;
    }
    case "yearly":
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear(), 11, 31);
      label = String(now.getFullYear());
      break;
    default: {
      if (customStart && customEnd) {
        start = new Date(customStart + "T00:00:00");
        end = new Date(customEnd + "T00:00:00");
        if (end.getTime() < start.getTime()) {
          const tmp = start;
          start = end;
          end = tmp;
        }
        label = `${toISO(start)} to ${toISO(end)}`;
      } else {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        label = `${now.toLocaleString("en-GB", { month: "long", year: "numeric" })} (select custom dates)`;
      }
    }
  }

  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));

  return {
    start: toISO(start),
    end: toISO(end),
    label,
    days,
    prevStart: toISO(prevStart),
    prevEnd: toISO(prevEnd),
  };
}

const inRange = (date: string, s: string, e: string) => date >= s && date <= e;

function ugx(n: number) {
  return `UGX ${Math.round(n).toLocaleString()}`;
}

function Trend({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) {
    return <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><Minus className="w-3 h-3" /> No change</span>;
  }
  if (previous === 0) {
    return <span className="text-xs text-green-700 inline-flex items-center gap-1"><TrendingUp className="w-3 h-3" /> New activity</span>;
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  if (pct > 0.5) {
    return <span className="text-xs text-green-700 inline-flex items-center gap-1"><TrendingUp className="w-3 h-3" /> +{pct.toFixed(0)}% vs previous</span>;
  }
  if (pct < -0.5) {
    return <span className="text-xs text-red-700 inline-flex items-center gap-1"><TrendingDown className="w-3 h-3" /> {pct.toFixed(0)}% vs previous</span>;
  }
  return <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><Minus className="w-3 h-3" /> Stable</span>;
}

function saleDate(x: any): string {
  return dayOf(x?.date ?? x?.saleDate ?? x?.createdAt ?? "");
}

function saleAmount(x: any): number {
  return Number(x?.totalUgx ?? 0) || 0;
}

const PIE_COLORS = ["#10b981", "#f59e0b", "#3b82f6", "#ef4444", "#8b5cf6", "#14b8a6"];

const pickVariant = (n: number) => Math.floor(Math.random() * n);

export default function FarmReportPage() {
  const [period, setPeriod] = useState<Period>("monthly");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [narrativeSeed] = useState(() => ({
    exec: pickVariant(5),
    revenue: pickVariant(5),
    expense: pickVariant(5),
  }));

  const { data: records } = useGetDailyRecords();
  const { data: expenses } = useGetExpenses();
  const { data: summary } = useGetSummary();
  const { data: eggSales } = useGetEggSales();
  const { data: birdSales } = useGetBirdSales();
  const { data: treatments } = useQuery({
    queryKey: ["/api/treatments"],
    queryFn: () => customFetch<any[]>("/api/treatments"),
  });

  const range = useMemo(
    () => getRange(period, customStart, customEnd),
    [period, customStart, customEnd],
  );

  const stats = useMemo(() => {
  const recs = (records ?? []).filter((r: any) => inRange(dayOf(r.date), range.start, range.end));
  const exps = (expenses ?? []).filter((e: any) => inRange(dayOf(e.date), range.start, range.end));
  const prevRecs = (records ?? []).filter((r: any) => inRange(dayOf(r.date), range.prevStart, range.prevEnd));
  const prevExps = (expenses ?? []).filter((e: any) => inRange(dayOf(e.date), range.prevStart, range.prevEnd));

    const sum = (arr: any[], key: string) => arr.reduce((t, x) => t + (Number(x[key]) || 0), 0);

    const eggs = sum(recs, "eggsCollected");
    const prevEggs = sum(prevRecs, "eggsCollected");
    const deaths = sum(recs, "deadBirdsToday");
    const prevDeaths = sum(prevRecs, "deadBirdsToday");
    const feedKg = sum(recs, "feedConsumedKg");
    // Feed cost is tracked for context only — it is NOT added to expenses,
    // because raw material costs are already captured under Expenses.
    const feedCost = sum(recs, "feedCostUgx");

    const eggSalesInPeriod = (eggSales ?? []).filter((s: any) => inRange(saleDate(s), range.start, range.end));
    const birdSalesInPeriod = (birdSales ?? []).filter((s: any) => inRange(saleDate(s), range.start, range.end));
    const prevEggSales = (eggSales ?? []).filter((s: any) => inRange(saleDate(s), range.prevStart, range.prevEnd));
    const prevBirdSales = (birdSales ?? []).filter((s: any) => inRange(saleDate(s), range.prevStart, range.prevEnd));

    const eggSalesRevenue = eggSalesInPeriod.reduce((t, s) => t + saleAmount(s), 0);
    const birdSalesRevenue = birdSalesInPeriod.reduce((t, s) => t + saleAmount(s), 0);
    const prevEggSalesRevenue = prevEggSales.reduce((t, s) => t + saleAmount(s), 0);
    const prevBirdSalesRevenue = prevBirdSales.reduce((t, s) => t + saleAmount(s), 0);

    const cullRevenue = sum(recs, "cullRevenueUgx");
    const pooRevenue = sum(recs, "pooRevenueUgx");
    const legacyEggRevenue = sum(recs, "eggRevenueUgx");

    const eggRevenue = eggSalesRevenue > 0 ? eggSalesRevenue : legacyEggRevenue;
    const revenue = eggRevenue + birdSalesRevenue + cullRevenue + pooRevenue;

    const prevCullRevenue = sum(prevRecs, "cullRevenueUgx");
    const prevPooRevenue = sum(prevRecs, "pooRevenueUgx");
    const prevLegacyEggRevenue = sum(prevRecs, "eggRevenueUgx");
    const prevEggRevenue = prevEggSalesRevenue > 0 ? prevEggSalesRevenue : prevLegacyEggRevenue;
    const prevRevenue = prevEggRevenue + prevBirdSalesRevenue + prevCullRevenue + prevPooRevenue;

    const expenseTotal = sum(exps, "amountUgx");
    const prevExpenseTotal = sum(prevExps, "amountUgx");
    const profit = revenue - expenseTotal;
    const prevProfit = prevRevenue - prevExpenseTotal;

    const byCategory: Record<string, number> = {};
    for (const e of exps) {
      const c = e.category || "Other";
      byCategory[c] = (byCategory[c] ?? 0) + (Number(e.amountUgx) || 0);
    }
    const topCategories = Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 5);

    const bestDay = recs.length
      ? [...recs].sort((a, b) => (b.eggsCollected ?? 0) - (a.eggsCollected ?? 0))[0]
      : null;

    const periodTreatments = (treatments ?? []).filter((t: any) =>
      inRange(dayOf(t.treatmentDate), range.start, range.end),
    );
    const activeWithdrawal = (treatments ?? []).find(
      (t: any) => dayOf(t.withdrawalEndDate) >= toISO(new Date()),
    );

    const dailyTrend = recs
      .slice()
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((r: any) => ({
        date: dayOf(r.date).slice(5),
        eggs: Number(r.eggsCollected) || 0,
        feed: Number(r.feedConsumedKg) || 0,
      }));

    return {
      recs,
      exps,
      eggs,
      prevEggs,
      deaths,
      prevDeaths,
      feedKg,
      feedCost,
      eggRevenue,
      birdSalesRevenue,
      cullRevenue,
      pooRevenue,
      revenue,
      prevRevenue,
      expenseTotal,
      prevExpenseTotal,
      profit,
      prevProfit,
      topCategories,
      bestDay,
      periodTreatments,
      activeWithdrawal,
      eggSalesCount: eggSalesInPeriod.length,
      birdSalesCount: birdSalesInPeriod.length,
      avgEggsPerDay: recs.length ? eggs / recs.length : 0,
      avgFeedPerDay: recs.length ? feedKg / recs.length : 0,
      dailyTrend,
    };
  }, [records, expenses, treatments, eggSales, birdSales, range]);

  const financialChartData = useMemo(
    () => [
      { name: "Revenue", value: stats.revenue },
      { name: "Expenses", value: stats.expenseTotal },
      { name: "Profit", value: stats.profit },
    ],
    [stats],
  );

  const expensePieData = useMemo(
    () =>
      stats.topCategories.map(([name, value]) => ({
        name,
        value,
      })),
    [stats],
  );

  const revenuePieData = useMemo(
    () =>
      [
        { name: "Egg sales", value: stats.eggRevenue },
        { name: "Bird sales", value: stats.birdSalesRevenue },
        { name: "Cull sales", value: stats.cullRevenue },
        { name: "Manure sales", value: stats.pooRevenue },
      ].filter((d) => d.value > 0),
    [stats],
  );

  // Executive summary: 5 variants, tone adapts to profit/loss
  const execNarrative = useMemo(() => {
    const s = stats;
    const isLoss = s.profit < 0;
    const profitWord = isLoss ? "loss" : "profit";
    const variants = isLoss
      ? [
          `During ${range.label}, the farm collected ${s.eggs.toLocaleString()} eggs and generated ${ugx(s.revenue)} in revenue against ${ugx(s.expenseTotal)} in expenses, resulting in a loss of ${ugx(Math.abs(s.profit))}. Immediate attention is needed on cost control and egg pricing.`,
          `For ${range.label}, egg output reached ${s.eggs.toLocaleString()} while revenue stood at ${ugx(s.revenue)} against costs of ${ugx(s.expenseTotal)}, leaving a loss of ${ugx(Math.abs(s.profit))}. This signals an urgent need to review the biggest cost drivers and sales performance.`,
          `Across ${range.label}, the operation produced ${s.eggs.toLocaleString()} eggs, brought in ${ugx(s.revenue)}, and incurred ${ugx(s.expenseTotal)} in costs — a net loss of ${ugx(Math.abs(s.profit))}. Management should act quickly to identify and reduce the main cost pressures.`,
          `The farm recorded ${s.eggs.toLocaleString()} eggs and ${ugx(s.revenue)} in revenue this period, but expenses of ${ugx(s.expenseTotal)} outweighed income, producing a loss of ${ugx(Math.abs(s.profit))}. Cost discipline and pricing review are now priorities.`,
          `With ${s.eggs.toLocaleString()} eggs collected and ${ugx(s.revenue)} earned, the farm still ended ${range.label} with a loss of ${ugx(Math.abs(s.profit))}. This is a clear signal to tighten cost control and improve revenue capture.`,
        ]
      : [
          `During ${range.label}, the farm collected ${s.eggs.toLocaleString()} eggs and generated ${ugx(s.revenue)} in revenue against ${ugx(s.expenseTotal)} in expenses, resulting in a profit of ${ugx(s.profit)}.`,
          `For ${range.label}, egg output reached ${s.eggs.toLocaleString()} while revenue stood at ${ugx(s.revenue)} against costs of ${ugx(s.expenseTotal)}, leaving a healthy profit of ${ugx(s.profit)}.`,
          `Across ${range.label}, the operation produced ${s.eggs.toLocaleString()} eggs, brought in ${ugx(s.revenue)}, and incurred ${ugx(s.expenseTotal)} in costs — a net profit of ${ugx(s.profit)}.`,
          `The farm recorded ${s.eggs.toLocaleString()} eggs and ${ugx(s.revenue)} in revenue this period, comfortably covering expenses of ${ugx(s.expenseTotal)} for a profit of ${ugx(s.profit)}.`,
          `With ${s.eggs.toLocaleString()} eggs collected and ${ugx(s.revenue)} earned, the farm closed ${range.label} with a solid profit of ${ugx(s.profit)}.`,
        ];
    let text = variants[narrativeSeed.exec % variants.length];
    if (s.recs.length > 0) {
      text += ` Average daily collection was ${s.avgEggsPerDay.toFixed(0)} eggs with ${s.avgFeedPerDay.toFixed(1)} kg of feed consumed per day.`;
    }
    if (s.topCategories.length > 0) {
      text += ` The largest cost driver was ${s.topCategories[0][0]} at ${ugx(s.topCategories[0][1])}.`;
    }
    return text;
  }, [stats, range, narrativeSeed]);

  // Revenue narrative: 5 variants, tone adapts to concentration/diversification
  const revenueNarrative = useMemo(() => {
    const s = stats;
    if (s.revenue <= 0) {
      return "No revenue was recorded in this period. Record egg, bird, cull, or manure sales to see a revenue breakdown and analysis.";
    }
    const sources = [
      { name: "egg sales", value: s.eggRevenue },
      { name: "bird sales", value: s.birdSalesRevenue },
      { name: "cull sales", value: s.cullRevenue },
      { name: "manure sales", value: s.pooRevenue },
    ].filter((x) => x.value > 0);
    const top = sources.sort((a, b) => b.value - a.value)[0];
    const share = ((top.value / s.revenue) * 100).toFixed(0);
    const diversified = sources.length > 1;
    const variants = [
      `Total revenue of ${ugx(s.revenue)} was driven primarily by ${top.name}, which contributed ${ugx(top.value)} (${share}% of revenue).`,
      `Revenue for this period totalled ${ugx(s.revenue)}, with ${top.name} leading at ${ugx(top.value)} — about ${share}% of the total.`,
      `The farm generated ${ugx(s.revenue)} in revenue, of which ${top.name} accounted for the largest share (${ugx(top.value)}, or ${share}%).`,
      `Income this period reached ${ugx(s.revenue)}, anchored by ${top.name} at ${ugx(top.value)} (${share}% of the mix).`,
      `Of the ${ugx(s.revenue)} earned, ${top.name} was the dominant contributor at ${ugx(top.value)}, representing ${share}% of revenue.`,
    ];
    let text = variants[narrativeSeed.revenue % variants.length];
    if (diversified) {
      text += ` The farm also earned income from ${sources.filter((x) => x !== top).map((x) => x.name).join(", ")}, providing a degree of income diversification beyond the core egg enterprise.`;
    } else {
      text += ` This period relied on a single income stream (${top.name}), which increases exposure to price or demand shocks in that channel.`;
    }
    if (s.eggRevenue === 0 && s.revenue > 0) {
      text += " Notably, no egg revenue was recorded despite this being a layer operation — verify that egg sales were entered or that sales are being captured in the correct period.";
    }
    return text;
  }, [stats, narrativeSeed]);

  // Expense narrative: 5 variants, tone adapts to concentration and feed context
  const expenseNarrative = useMemo(() => {
    const s = stats;
    if (s.expenseTotal <= 0) {
      return "No expenses were recorded in this period. Record costs as they occur to enable cost control and accurate profit analysis.";
    }
    const top = s.topCategories[0];
    const share = ((top[1] / s.expenseTotal) * 100).toFixed(0);
    const isLoss = s.profit < 0;
    const variants = [
      `Total expenses of ${ugx(s.expenseTotal)} were dominated by “${top[0]}”, which accounted for ${ugx(top[1])} (${share}% of spending).`,
      `Spending this period reached ${ugx(s.expenseTotal)}, with “${top[0]}” as the leading cost at ${ugx(top[1])} — roughly ${share}% of the total.`,
      `The farm incurred ${ugx(s.expenseTotal)} in costs, of which “${top[0]}” was the largest component (${ugx(top[1])}, or ${share}%).`,
      `Costs totalled ${ugx(s.expenseTotal)} this period, with “${top[0]}” consuming the biggest share (${ugx(top[1])}, or ${share}%).`,
      `Of the ${ugx(s.expenseTotal)} spent, “${top[0]}” stood out as the main cost driver at ${ugx(top[1])}, representing ${share}% of expenses.`,
    ];
    let text = variants[narrativeSeed.expense % variants.length];
    if (Number(share) > 50) {
      text += isLoss
        ? " With the farm already in a loss position, this heavy cost concentration demands urgent action — negotiate prices, reduce waste, or find cheaper alternatives."
        : " This high concentration means the farm’s cost structure is heavily exposed to movements in this single category — monitor it closely for savings or price negotiation opportunities.";
    } else {
      text += " Costs are reasonably spread across categories, reducing dependence on any single cost driver.";
    }
    if (s.feedCost > 0) {
      text += ` For context, feed cost of ${ugx(s.feedCost)} was recorded in daily records; it is already reflected in the raw-material expenses and is not double-counted here.`;
    }
    return text;
  }, [stats, narrativeSeed]);

  const insights = useMemo(() => {
    const out: { tone: "good" | "warn" | "info"; text: string }[] = [];
    const s = stats;

    if (s.recs.length === 0) {
      out.push({ tone: "info", text: "No daily records fall in this period yet. Record daily data to unlock trends and recommendations." });
      return out;
    }

    if (s.prevEggs > 0) {
      const diff = ((s.eggs - s.prevEggs) / s.prevEggs) * 100;
      out.push({
        tone: diff >= 0 ? "good" : "warn",
        text: `Egg collection is ${diff >= 0 ? "up" : "down"} ${Math.abs(diff).toFixed(0)}% compared with the previous ${range.days}-day period.`,
      });
    }

    if (s.prevRevenue > 0) {
      const diff = ((s.revenue - s.prevRevenue) / s.prevRevenue) * 100;
      out.push({
        tone: diff >= 0 ? "good" : "warn",
        text: `Farm revenue is ${diff >= 0 ? "up" : "down"} ${Math.abs(diff).toFixed(0)}% versus the previous period.`,
      });
    }

    if (s.expenseTotal > 0 && s.prevExpenseTotal > 0) {
      const diff = ((s.expenseTotal - s.prevExpenseTotal) / s.prevExpenseTotal) * 100;
      out.push({
        tone: diff > 15 ? "warn" : "info",
        text: `Expenses are ${diff >= 0 ? "up" : "down"} ${Math.abs(diff).toFixed(0)}% versus the previous period.`,
      });
    }

    if (s.topCategories.length > 0) {
      const [cat, amt] = s.topCategories[0];
      const share = s.expenseTotal > 0 ? ((amt / s.expenseTotal) * 100).toFixed(0) : "0";
      out.push({ tone: "info", text: `Your biggest cost area is “${cat}” at ${ugx(amt)} (${share}% of expenses).` });
    }

    const live = Number(summary?.currentLiveBirds) || 0;
    if (live > 0 && s.deaths > 0) {
      const rate = (s.deaths / live) * 100;
      out.push({
        tone: rate > 2 ? "warn" : "info",
        text: `${s.deaths} bird(s) died in this period (${rate.toFixed(1)}% of the current flock).`,
      });
    }

    if (s.bestDay) {
      out.push({ tone: "good", text: `Best collection day was ${s.bestDay.date} with ${s.bestDay.eggsCollected ?? 0} eggs.` });
    }

    if (s.activeWithdrawal) {
      out.push({ tone: "warn", text: `Egg withdrawal is active for “${s.activeWithdrawal.medicine}” until ${s.activeWithdrawal.withdrawalEndDate}. Restrict egg sales until it ends.` });
    }

    if (s.profit >= 0 && s.recs.length > 0) {
      out.push({ tone: "good", text: `The farm made a profit of ${ugx(s.profit)} in this period.` });
    } else if (s.recs.length > 0) {
      out.push({ tone: "warn", text: `The farm made a loss of ${ugx(Math.abs(s.profit))} in this period. Review the biggest cost areas and egg pricing.` });
    }

    return out;
  }, [stats, range, summary]);

  const periodOptions: { id: Period; label: string }[] = [
    { id: "daily", label: "Daily" },
    { id: "weekly", label: "Weekly" },
    { id: "monthly", label: "Monthly" },
    { id: "quarterly", label: "Quarterly" },
    { id: "yearly", label: "Yearly" },
    { id: "custom", label: "Custom" },
  ];

  return (
    <Layout>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #farm-report-print, #farm-report-print * { visibility: visible; }
          #farm-report-print { position: absolute; left: 0; top: 0; width: 100%; padding: 16px; }
        }
      `}</style>

      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-display font-bold">Farm Report</h1>
            <p className="text-sm text-muted-foreground">
              Analytical report across the whole farm — filter by period and download as PDF.
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold shadow-sm hover:opacity-90 transition-opacity text-sm"
          >
            <FileDown className="w-4 h-4" />
            Download PDF
          </button>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <div className="flex gap-1 bg-muted/50 p-1 rounded-xl border border-border">
            {periodOptions.map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  period === p.id
                    ? "bg-card text-foreground shadow-sm border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {period === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="border border-border rounded-lg px-2 py-1.5 text-sm bg-background"
              />
              <span className="text-sm text-muted-foreground">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="border border-border rounded-xl px-2 py-1.5 text-sm bg-background"
              />
            </div>
          )}
        </div>

        <div id="farm-report-print" className="space-y-6">
          <div className="bg-card border border-border rounded-2xl p-5">
            <h2 className="font-display font-bold text-lg">Farm Report — {range.label}</h2>
            <p className="text-sm text-muted-foreground">
              {range.start} to {range.end} · {range.days} day(s)
              {summary?.flockName ? ` · Flock: ${summary.flockName}` : ""}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="bg-card border border-border rounded-2xl p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Egg className="w-4 h-4" /> Eggs collected</div>
              <p className="text-2xl font-bold mt-1">{stats.eggs.toLocaleString()}</p>
              <Trend current={stats.eggs} previous={stats.prevEggs} />
            </div>
            <div className="bg-card border border-border rounded-2xl p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Wallet className="w-4 h-4" /> Revenue</div>
              <p className="text-2xl font-bold mt-1">{ugx(stats.revenue)}</p>
              <Trend current={stats.revenue} previous={stats.prevRevenue} />
            </div>
            <div className="bg-card border border-border rounded-2xl p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Receipt className="w-4 h-4" /> Expenses</div>
              <p className="text-2xl font-bold mt-1">{ugx(stats.expenseTotal)}</p>
              <Trend current={stats.expenseTotal} previous={stats.prevExpenseTotal} />
            </div>
            <div className="bg-card border border-border rounded-2xl p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><TrendingUp className="w-4 h-4" /> Profit / Loss</div>
              <p className={`text-2xl font-bold mt-1 ${stats.profit >= 0 ? "text-green-700" : "text-red-700"}`}>
                {ugx(stats.profit)}
              </p>
              <Trend current={stats.profit} previous={stats.prevProfit} />
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-semibold mb-2">Executive summary</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{execNarrative}</p>
          </div>

          {stats.dailyTrend.length > 1 && (
            <div className="bg-card border border-border rounded-2xl p-5">
              <h3 className="font-semibold mb-3">Egg production & feed trend</h3>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={stats.dailyTrend}>
                  <defs>
                    <linearGradient id="eggGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis yAxisId="left" fontSize={11} />
                  <YAxis yAxisId="right" orientation="right" fontSize={11} />
                  <Tooltip />
                  <Legend />
                  <Area yAxisId="left" type="monotone" dataKey="eggs" name="Eggs collected" stroke="#f59e0b" fill="url(#eggGrad)" />
                  <Line yAxisId="right" type="monotone" dataKey="feed" name="Feed (kg)" stroke="#3b82f6" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-semibold mb-3">Revenue vs expenses vs profit</h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={financialChartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}K`} />
                <Tooltip formatter={(v: any) => ugx(Number(v))} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  <Cell fill="#10b981" />
                  <Cell fill="#f97316" />
                  <Cell fill={stats.profit >= 0 ? "#059669" : "#ef4444"} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {expensePieData.length > 0 && (
              <div className="bg-card border border-border rounded-2xl p-5">
                <h3 className="font-semibold mb-3">Expenses by category</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={expensePieData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={3}>
                      {expensePieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any) => ugx(Number(v))} />
                    <Legend fontSize={11} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
            {revenuePieData.length > 0 && (
              <div className="bg-card border border-border rounded-2xl p-5">
                <h3 className="font-semibold mb-3">Revenue by source</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={revenuePieData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={3}>
                      {revenuePieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[(i + 2) % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any) => ugx(Number(v))} />
                    <Legend fontSize={11} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-semibold mb-3">Farm overview</h3>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div className="flex items-center gap-2"><HeartPulse className="w-4 h-4 text-red-500" /> Live birds: <strong>{Math.round(summary?.currentLiveBirds ?? 0).toLocaleString()}</strong></div>
              <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-500" /> Deaths this period: <strong>{stats.deaths}</strong></div>
              <div className="flex items-center gap-2"><Egg className="w-4 h-4 text-amber-500" /> Avg eggs/day: <strong>{stats.avgEggsPerDay.toFixed(0)}</strong></div>
              <div className="flex items-center gap-2"><Drumstick className="w-4 h-4 text-orange-500" /> Avg feed/day: <strong>{stats.avgFeedPerDay.toFixed(1)} kg</strong></div>
              <div className="flex items-center gap-2"><Pill className="w-4 h-4 text-blue-500" /> Treatments this period: <strong>{stats.periodTreatments.length}</strong></div>
              <div className="flex items-center gap-2">
                {stats.activeWithdrawal ? (
                  <><AlertTriangle className="w-4 h-4 text-red-500" /> Withdrawal active until <strong>{stats.activeWithdrawal.withdrawalEndDate}</strong></>
                ) : (
                  <><CheckCircle2 className="w-4 h-4 text-green-600" /> No active egg withdrawal</>
                )}
              </div>
              <div className="flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-blue-500" /> Egg sales recorded: <strong>{stats.eggSalesCount}</strong></div>
              <div className="flex items-center gap-2"><Drumstick className="w-4 h-4 text-orange-500" /> Bird sales recorded: <strong>{stats.birdSalesCount}</strong></div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-semibold mb-2">Revenue breakdown</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-3">{revenueNarrative}</p>
            <table className="w-full text-sm">
              <tbody>
                <tr className="border-b border-border/60"><td className="py-2">Egg sales</td><td className="py-2 text-right font-medium">{ugx(stats.eggRevenue)}</td></tr>
                <tr className="border-b border-border/60"><td className="py-2">Bird sales</td><td className="py-2 text-right font-medium">{ugx(stats.birdSalesRevenue)}</td></tr>
                <tr className="border-b border-border/60"><td className="py-2">Cull sales</td><td className="py-2 text-right font-medium">{ugx(stats.cullRevenue)}</td></tr>
                <tr><td className="py-2">Manure sales</td><td className="py-2 text-right font-medium">{ugx(stats.pooRevenue)}</td></tr>
              </tbody>
            </table>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-semibold mb-2">Expenses by category</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-3">{expenseNarrative}</p>
            {stats.topCategories.length === 0 ? (
              <p className="text-sm text-muted-foreground">No expenses recorded in this period.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="py-2">Category</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topCategories.map(([cat, amt]) => (
                    <tr key={cat} className="border-b border-border/60 last:border-0">
                      <td className="py-2">{cat}</td>
                      <td className="py-2 text-right font-medium">{ugx(amt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-semibold mb-3">Insights & recommendations</h3>
            <ul className="space-y-2">
              {insights.map((i, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm">
                  {i.tone === "good" ? (
                    <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                  ) : i.tone === "warn" ? (
                    <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                  ) : (
                    <Minus className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                  )}
                  <span>{i.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Layout>
  );
}
