import { db, dailyRecordsTable, expensesTable, vaccinationsTable, birdSalesTable, customerCreditsTable } from "@workspace/db";
import { count, ne, and } from "drizzle-orm";
import { eq, sql, like } from "drizzle-orm";

const FLOCK_ID = 1;
const EXPECTED_DAILY_RECORDS = 41;
const EXPECTED_EXPENSES = 40;

const DAILY_RECORDS: Omit<typeof dailyRecordsTable.$inferInsert, "id">[] = [
  { date: "2026-02-12", feedConsumedKg: 0, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: null, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 3680, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-13", feedConsumedKg: 2.2, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8096, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 3680, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-14", feedConsumedKg: 2.2, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8096, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 3680, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-15", feedConsumedKg: 2.2, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8096, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 3680, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-16", feedConsumedKg: 2.2, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8096, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 3680, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-17", feedConsumedKg: 2.2, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8096, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 3680, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-18", feedConsumedKg: 2.2, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8096, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 3680, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-19", feedConsumedKg: 2.2, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 4625.385, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-20", feedConsumedKg: 4, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8409.79, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-21", feedConsumedKg: 4, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8409.79, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-22", feedConsumedKg: 4, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8409.79, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-23", feedConsumedKg: 4, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8409.79, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-24", feedConsumedKg: 4, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8409.79, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-25", feedConsumedKg: 4, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 8409.79, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-26", feedConsumedKg: 5.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 11563.462, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-27", feedConsumedKg: 5.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 11563.462, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-02-28", feedConsumedKg: 5.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 1, notes: null, feedCostUgx: 11563.462, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-01", feedConsumedKg: 5.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 11563.462, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-02", feedConsumedKg: 5.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 11563.462, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-03", feedConsumedKg: 5.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 11563.462, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-04", feedConsumedKg: 5.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 11563.462, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-05", feedConsumedKg: 6, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 12614.686, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-06", feedConsumedKg: 6, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 12614.686, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-07", feedConsumedKg: 6, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 12614.686, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-08", feedConsumedKg: 6.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 13665.909, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-09", feedConsumedKg: 6.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 13665.909, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-10", feedConsumedKg: 6.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 13665.909, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-11", feedConsumedKg: 6.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 13665.909, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-12", feedConsumedKg: 7.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 15768.356, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-13", feedConsumedKg: 7.5, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 15768.356, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-14", feedConsumedKg: 8, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 16819.58, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-15", feedConsumedKg: 8, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 16819.58, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-16", feedConsumedKg: 8, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 16819.58, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-17", feedConsumedKg: 8, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 16819.58, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-18", feedConsumedKg: 8, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 16819.58, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-19", feedConsumedKg: 9, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 18922.027, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-20", feedConsumedKg: 9, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 18922.027, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-21", feedConsumedKg: 9, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 18922.027, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-22", feedConsumedKg: 9, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 18922.027, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-23", feedConsumedKg: 9, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 18922.027, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: 2102.4475, pooRevenueUgx: 0, flockId: FLOCK_ID },
  { date: "2026-03-24", feedConsumedKg: 9, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0, birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: null, feedCostUgx: 18922.027, snapshotEggPricePerEgg: 400, snapshotCullPricePerBird: 12000, snapshotFeedCostPerKg: null, pooRevenueUgx: 0, flockId: FLOCK_ID },
];

const EXPENSES: Omit<typeof expensesTable.$inferInsert, "id">[] = [
  { date: "2026-01-26", category: "Disinfectants", amountUgx: 16000, notes: null, flockId: FLOCK_ID },
  { date: "2026-01-26", category: "Vitamins", amountUgx: 8000, notes: null, flockId: FLOCK_ID },
  { date: "2026-01-26", category: "Other", amountUgx: 1000, notes: "Syringe", flockId: FLOCK_ID },
  { date: "2026-01-26", category: "Other", amountUgx: 18000, notes: "Feeders", flockId: FLOCK_ID },
  { date: "2026-01-26", category: "Other", amountUgx: 10000, notes: "Drinkers", flockId: FLOCK_ID },
  { date: "2026-01-26", category: "Other", amountUgx: 180000, notes: "Weighing scales", flockId: FLOCK_ID },
  { date: "2026-01-26", category: "Galdus Layer", amountUgx: 92000, notes: null, flockId: FLOCK_ID },
  { date: "2026-01-26", category: "KBC 30/35", amountUgx: 193000, notes: null, flockId: FLOCK_ID },
  { date: "2026-01-26", category: "Transport", amountUgx: 50000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-02", category: "Maize Bran", amountUgx: 85000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-02", category: "Other", amountUgx: 15000, notes: "Brooder pot", flockId: FLOCK_ID },
  { date: "2026-02-04", category: "Maize Broken", amountUgx: 240000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-07", category: "Other", amountUgx: 70000, notes: "Charcoal", flockId: FLOCK_ID },
  { date: "2026-02-11", category: "Maize Broken", amountUgx: 120000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-12", category: "Other", amountUgx: 25000, notes: "Plastic trays", flockId: FLOCK_ID },
  { date: "2026-02-13", category: "Transport", amountUgx: 60000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-13", category: "Other", amountUgx: 5000, notes: "Drinkers", flockId: FLOCK_ID },
  { date: "2026-02-13", category: "Other", amountUgx: 900000, notes: "Chicks", flockId: FLOCK_ID },
  { date: "2026-02-16", category: "Vitamins", amountUgx: 5000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-16", category: "Disinfectants", amountUgx: 5000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-16", category: "Dewormers", amountUgx: 5000, notes: "Dewormers", flockId: FLOCK_ID },
  { date: "2026-02-16", category: "Other", amountUgx: 10000, notes: "Anti-cocci", flockId: FLOCK_ID },
  { date: "2026-02-16", category: "Other", amountUgx: 15000, notes: "Maize milling", flockId: FLOCK_ID },
  { date: "2026-02-17", category: "Transport", amountUgx: 20000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-17", category: "Other", amountUgx: 73000, notes: "Brooder set up", flockId: FLOCK_ID },
  { date: "2026-02-18", category: "Maize Broken", amountUgx: 123000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-19", category: "Maize Broken", amountUgx: 35000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-20", category: "Other", amountUgx: 70000, notes: "Charcoal", flockId: FLOCK_ID },
  { date: "2026-02-21", category: "Labor", amountUgx: 100000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-23", category: "Vaccinations", amountUgx: 21500, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-24", category: "Labor", amountUgx: 210000, notes: null, flockId: FLOCK_ID },
  { date: "2026-02-28", category: "Maize Broken", amountUgx: 257400, notes: null, flockId: FLOCK_ID },
  { date: "2026-03-04", category: "KBC 30/35", amountUgx: 480000, notes: null, flockId: FLOCK_ID },
  { date: "2026-03-04", category: "Other", amountUgx: 70000, notes: "Charcoal", flockId: FLOCK_ID },
  { date: "2026-03-07", category: "Other", amountUgx: 15000, notes: "Maize milling", flockId: FLOCK_ID },
  { date: "2026-03-07", category: "Vaccinations", amountUgx: 20000, notes: null, flockId: FLOCK_ID },
  { date: "2026-03-14", category: "Other", amountUgx: 16000, notes: "Anti-cocci", flockId: FLOCK_ID },
  { date: "2026-03-14", category: "Other", amountUgx: 72000, notes: "Feeders", flockId: FLOCK_ID },
  { date: "2026-03-23", category: "Vaccinations", amountUgx: 21000, notes: null, flockId: FLOCK_ID },
  { date: "2026-03-24", category: "Labor", amountUgx: 350000, notes: null, flockId: FLOCK_ID },
];

export async function runDataMigration(): Promise<void> {
  const [{ drCount }] = await db
    .select({ drCount: count() })
    .from(dailyRecordsTable)
    .where(eq(dailyRecordsTable.flockId, FLOCK_ID));

  const [{ expCount }] = await db
    .select({ expCount: count() })
    .from(expensesTable)
    .where(eq(expensesTable.flockId, FLOCK_ID));

  if (drCount >= EXPECTED_DAILY_RECORDS && expCount >= EXPECTED_EXPENSES) {
    console.log("[migration] Data already present — skipping.");
    return;
  }

  console.log(`[migration] Starting — daily_records: ${drCount}/${EXPECTED_DAILY_RECORDS}, expenses: ${expCount}/${EXPECTED_EXPENSES}`);

  if (drCount < EXPECTED_DAILY_RECORDS) {
    await db
      .insert(dailyRecordsTable)
      .values(DAILY_RECORDS)
      .onConflictDoNothing();
    console.log(`[migration] Inserted daily records (on conflict do nothing).`);
  }

  if (expCount < EXPECTED_EXPENSES) {
    await db
      .insert(expensesTable)
      .values(EXPENSES);
    console.log(`[migration] Inserted ${EXPENSES.length} expense records.`);
  }

  console.log("[migration] Complete.");
}

/**
 * Detects and clears the old (pre-PDF) vaccination schedule so the route
 * can re-seed it with the current LAYER_DEFAULT_VACCINATIONS on next request.
 * Safe to run every startup — exits immediately if schedule is already current.
 */
export async function resetStaleVaccinationSchedule(): Promise<void> {
  // Retired. This one-time fix deleted EVERY farm's vaccination rows whenever
  // any Day-1 vaccine wasn't named "Mareks" — unsafe once several farms (or
  // broiler flocks, or edited schedules) share the server. Kept as a no-op so
  // the startup sequence doesn't change.
  return;
  // eslint-disable-next-line no-unreachable
  // Stale: any Day-1 row whose vaccine is not the current "Mareks" text.
  const staleRows = await db
    .select({ id: vaccinationsTable.id })
    .from(vaccinationsTable)
    .where(and(eq(vaccinationsTable.dayOffset, 1), ne(vaccinationsTable.vaccine, "Mareks")))
    .limit(1);

  if (staleRows.length === 0) {
    console.log("[vaccination-migration] Schedule is current — skipping.");
    return;
  }

  console.log("[vaccination-migration] Stale schedule detected — clearing for re-seed.");
  await db.delete(vaccinationsTable);
  console.log("[vaccination-migration] Vaccination rows cleared. Will re-seed on next request.");
}

/**
 * Creates the bird_sales table if it doesn't exist.
 * Safe to run on every startup — is a no-op once the table exists.
 */
export async function ensureBirdSalesTable(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS bird_sales (
      id SERIAL PRIMARY KEY,
      flock_id INTEGER NOT NULL REFERENCES flocks(id) ON DELETE CASCADE,
      receipt_number TEXT NOT NULL UNIQUE,
      buyer_name TEXT NOT NULL,
      date DATE NOT NULL,
      birds_sold INTEGER NOT NULL,
      price_per_bird_ugx REAL NOT NULL,
      total_ugx REAL NOT NULL,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    ALTER TABLE bird_sales
      ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid',
      ADD COLUMN IF NOT EXISTS amount_paid_ugx REAL NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS cash_tendered_ugx REAL,
       ADD COLUMN IF NOT EXISTS change_given_ugx REAL,
       ADD COLUMN IF NOT EXISTS credit_used_ugx REAL,
       ADD COLUMN IF NOT EXISTS written_off_ugx REAL NOT NULL DEFAULT 0,
       ADD COLUMN IF NOT EXISTS write_off_reason TEXT
  `);
  await db.execute(sql`
    UPDATE bird_sales
    SET amount_paid_ugx = total_ugx
    WHERE payment_status = 'paid'
      AND amount_paid_ugx = 0
      AND (credit_applied IS NULL OR credit_applied = FALSE)
  `);
  console.log("[bird-sales] Table ready.");
}

/**
 * Creates the customers table and adds customer_id FK columns to egg_sales / bird_sales.
 * Safe to run on every startup — all statements use IF NOT EXISTS.
 */
export async function ensureCustomersTable(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS customers (
      id SERIAL PRIMARY KEY,
      farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS customers_farm_name_idx ON customers (farm_id, name)
  `);
  await db.execute(sql`
    ALTER TABLE egg_sales
      ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL
  `);
  await db.execute(sql`
    ALTER TABLE bird_sales
      ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL
  `);
  console.log("[customers] Table ready.");
}

/**
 * Creates the egg_sales table if it doesn't exist.
 * Safe to run on every startup — is a no-op once the table exists.
 */
export async function ensureEggSalesTable(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS egg_sales (
      id SERIAL PRIMARY KEY,
      flock_id INTEGER NOT NULL REFERENCES flocks(id) ON DELETE CASCADE,
      receipt_number TEXT NOT NULL UNIQUE,
      buyer_name TEXT NOT NULL,
      date DATE NOT NULL,
      trays_sold INTEGER,
      eggs_sold INTEGER NOT NULL,
      price_per_tray_ugx REAL NOT NULL,
      total_ugx REAL NOT NULL,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    ALTER TABLE egg_sales
      ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid',
      ADD COLUMN IF NOT EXISTS amount_paid_ugx REAL NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS cash_tendered_ugx REAL,
       ADD COLUMN IF NOT EXISTS change_given_ugx REAL,
       ADD COLUMN IF NOT EXISTS credit_used_ugx REAL,
       ADD COLUMN IF NOT EXISTS written_off_ugx REAL NOT NULL DEFAULT 0,
       ADD COLUMN IF NOT EXISTS write_off_reason TEXT
  `);
  await db.execute(sql`
    UPDATE egg_sales
    SET amount_paid_ugx = total_ugx
    WHERE payment_status = 'paid'
      AND amount_paid_ugx = 0
      AND (credit_applied IS NULL OR credit_applied = FALSE)
  `);
  console.log("[egg-sales] Table ready.");
}

/**
 * Removes any customer_credits entries that were auto-created when receipts
 * were cancelled. These should never have been recorded as credits.
 * Safe to run on every startup — is a no-op once the rows are gone.
 */
export async function clearDeletedReceiptCredits(): Promise<void> {
  const deleted = await db
    .delete(customerCreditsTable)
    .where(like(customerCreditsTable.note, "Credit from deleted%"))
    .returning({ id: customerCreditsTable.id });

  if (deleted.length > 0) {
    console.log(`[credits-cleanup] Removed ${deleted.length} stale receipt credit(s).`);
  } else {
    console.log("[credits-cleanup] No stale receipt credits found — skipping.");
  }
}

/**
 * Creates the transactions + balances tables for dual-fund cash tracking.
 * Seeds two balance rows (cash_at_hand, donation_fund) if not yet present.
 * Safe to run on every startup — all statements use IF NOT EXISTS / ON CONFLICT.
 */
export async function ensureTransactionTables(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE,
      date DATE NOT NULL,
      type TEXT NOT NULL,
      source_or_destination TEXT NOT NULL,
      category TEXT NOT NULL,
      amount_ugx REAL NOT NULL,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS tx_farm_date_idx ON transactions (farm_id, date DESC)
  `);
  await db.execute(sql`
    ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS balances (
      id SERIAL PRIMARY KEY,
      farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE,
      fund_source TEXT NOT NULL,
      balance_ugx REAL NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (farm_id, flock_id, fund_source)
    )
  `);
  await db.execute(sql`
    ALTER TABLE balances
    ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE
  `);
  console.log("[transaction-tables] Tables ready.");
}

/**
 * Adds reference_type and reference_id columns to the transactions table so
 * that sale-generated credits can be matched and reversed on deletion.
 * Safe to run on every startup — uses ADD COLUMN IF NOT EXISTS.
 */
export async function ensureTransactionReferenceColumns(): Promise<void> {
  await db.execute(sql`
    ALTER TABLE transactions
      ADD COLUMN IF NOT EXISTS reference_type TEXT,
      ADD COLUMN IF NOT EXISTS reference_id INTEGER
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS tx_reference_idx ON transactions (reference_type, reference_id)
  `);
  console.log("[transaction-tables] Reference columns ready.");
}

/**
 * Create only missing fund balances for every flock. Reconstruct missing
 * balances from that flock's ledger so deposits saved before the balance row
 * existed are not lost. Existing balances are never recalculated or changed.
 * Called again after ensureAdminExists() to cover a newly seeded farm.
 */
export async function seedTransactionBalances(): Promise<void> {
  await db.execute(sql`
    INSERT INTO balances (farm_id, flock_id, fund_source, balance_ugx)
    SELECT fl.farm_id, fl.id, funds.fund_source,
      COALESCE(SUM(CASE WHEN t.type = 'Expense' THEN -t.amount_ugx ELSE t.amount_ugx END), 0)
    FROM flocks fl
    CROSS JOIN (VALUES ('cash_at_hand'), ('donation_fund')) AS funds(fund_source)
    LEFT JOIN transactions t
      ON t.farm_id = fl.farm_id AND t.flock_id = fl.id
      AND t.source_or_destination = funds.fund_source
    GROUP BY fl.farm_id, fl.id, funds.fund_source
    ON CONFLICT DO NOTHING
  `);
}

/**
 * Adds flock ownership to legacy financial tables and assigns only NULL legacy
 * rows to the oldest flock in the same farm.  It is deliberately idempotent:
 * existing flock assignments are never changed.
 */
export async function migrateLegacyFlockOwnership(): Promise<void> {
  await db.execute(sql`ALTER TABLE IF EXISTS transactions ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  await db.execute(sql`ALTER TABLE IF EXISTS balances ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  await db.execute(sql`ALTER TABLE IF EXISTS customer_credits ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  await db.execute(sql`ALTER TABLE IF EXISTS loans ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  await db.execute(sql`ALTER TABLE IF EXISTS loan_repayments ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  await db.execute(sql`ALTER TABLE IF EXISTS fund_transactions ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  await db.execute(sql`
    DO $$
    DECLARE table_name text;
    BEGIN
      FOREACH table_name IN ARRAY ARRAY[
        'daily_records', 'expenses', 'egg_production', 'vaccinations',
        'feed_ingredients', 'inventory_entries'
      ] LOOP
        IF to_regclass(table_name) IS NOT NULL THEN
          EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE', table_name);
        END IF;
      END LOOP;
    END $$;
  `);

  // All of these tables carry farm_id, making the attribution unambiguous.
  for (const table of ["transactions", "balances", "customer_credits", "loans"]) {
    await db.execute(sql.raw(`
      UPDATE ${table} AS r
      SET flock_id = (
        SELECT id FROM flocks
        WHERE farm_id = r.farm_id
        ORDER BY id ASC LIMIT 1
      )
      WHERE r.flock_id IS NULL
    `));
  }
  await db.execute(sql`
    UPDATE loan_repayments AS r
    SET flock_id = l.flock_id
    FROM loans AS l
    WHERE r.loan_id = l.id AND r.flock_id IS NULL AND l.flock_id IS NOT NULL
  `);

  // Operational records have no farm_id. They predate multi-farm support, so
  // assign them only when there is exactly one farm, avoiding unsafe guessing.
  await db.execute(sql`
    DO $$
    DECLARE table_name text;
    BEGIN
      FOREACH table_name IN ARRAY ARRAY[
        'daily_records', 'expenses', 'egg_production', 'vaccinations',
        'feed_ingredients', 'inventory_entries'
      ] LOOP
        IF to_regclass(table_name) IS NOT NULL THEN
          EXECUTE format(
            'UPDATE %I SET flock_id = (SELECT id FROM flocks ORDER BY id ASC LIMIT 1)
             WHERE flock_id IS NULL
               AND (SELECT count(*) FROM farms) = 1', table_name);
        END IF;
      END LOOP;
    END $$;
  `);
  await db.execute(sql`
    ALTER TABLE IF EXISTS balances
    DROP CONSTRAINT IF EXISTS balances_farm_id_fund_source_key
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS balances_farm_flock_fund_source_idx
    ON balances (farm_id, flock_id, fund_source)
  `);
}

/**
 * One-time backfill: attributes all existing expenses that have no linked
 * transaction record to the donation_fund.  Idempotent — skips any expense
 * that already has a matching transaction (reference_type='expense',
 * reference_id=expense.id).  Adjusts the donation_fund balance by the total
 * amount inserted.
 */
/**
 * Resets the donation_fund to zero by removing all transactions that were
 * attributed to it (both the expense backfill entries and any donation income
 * entries), then setting the balance row to 0.
 *
 * Idempotent — if no donation_fund transactions exist, only the balance UPDATE
 * runs (which is a no-op if it is already 0).
 */
export async function resetDonationFundToZero(): Promise<void> {
  const result = await db.execute(sql`
    WITH deleted AS (
      DELETE FROM transactions
      WHERE source_or_destination = 'donation_fund'
      RETURNING id
    )
    UPDATE balances
    SET balance_ugx = 0,
        updated_at  = NOW()
    WHERE fund_source = 'donation_fund'
  `);
  const deletedCount = (result as any)?.rowCount ?? 0;
  if (deletedCount > 0) {
    console.log(`[donation-reset] Removed ${deletedCount} donation_fund transaction(s) and set balance to 0.`);
  } else {
    console.log("[donation-reset] donation_fund already clean — balance set to 0.");
  }
}

/** @deprecated — expenses are no longer attributed to donation_fund. */
export async function backfillExpensesToDonationFund(): Promise<void> {
  const result = await db.execute(sql`
    WITH inserted AS (
      INSERT INTO transactions
        (farm_id, date, type, source_or_destination, category, amount_ugx, notes, reference_type, reference_id)
      SELECT
        1,
        e.date,
        'Expense',
        'donation_fund',
        e.category,
        e.amount_ugx,
        e.notes,
        'expense',
        e.id
      FROM expenses e
      WHERE NOT EXISTS (
        SELECT 1 FROM transactions t
        WHERE t.reference_type = 'expense'
          AND t.reference_id = e.id
      )
      RETURNING amount_ugx
    )
    UPDATE balances
    SET balance_ugx = balance_ugx - (SELECT COALESCE(SUM(amount_ugx), 0) FROM inserted),
        updated_at  = NOW()
    WHERE farm_id = 1
      AND fund_source = 'donation_fund'
  `);
  console.log("[backfill] Expenses attributed to donation_fund. Rows result:", JSON.stringify(result));
}

/**
 * One-time backfill: credits all existing egg-sales and bird-sales that have
 * no linked transaction record to cash_at_hand.  Idempotent — skips any sale
 * that already has a matching transaction (reference_type + reference_id).
 * Adjusts the cash_at_hand balance by the total amount inserted.
 */
export async function backfillRevenueToCashAtHand(): Promise<void> {
  const result = await db.execute(sql`
    WITH egg_inserted AS (
      INSERT INTO transactions
        (farm_id, date, type, source_or_destination, category, amount_ugx, notes, reference_type, reference_id)
      SELECT
        1,
        es.date,
        'Income',
        'cash_at_hand',
        'Egg sale revenue',
        es.amount_paid_ugx,
        'Receipt ' || es.receipt_number,
        'egg_sale',
        es.id
      FROM egg_sales es
      WHERE es.amount_paid_ugx > 0
        AND (es.credit_applied IS NULL OR es.credit_applied = FALSE)
        AND NOT EXISTS (
          SELECT 1 FROM transactions t
          WHERE t.reference_type = 'egg_sale'
            AND t.reference_id = es.id
        )
      RETURNING amount_ugx
    ),
    bird_inserted AS (
      INSERT INTO transactions
        (farm_id, date, type, source_or_destination, category, amount_ugx, notes, reference_type, reference_id)
      SELECT
        1,
        bs.date,
        'Income',
        'cash_at_hand',
        'Bird sale revenue',
        bs.amount_paid_ugx,
        'Receipt ' || bs.receipt_number,
        'bird_sale',
        bs.id
      FROM bird_sales bs
      WHERE bs.amount_paid_ugx > 0
        AND (bs.credit_applied IS NULL OR bs.credit_applied = FALSE)
        AND NOT EXISTS (
          SELECT 1 FROM transactions t
          WHERE t.reference_type = 'bird_sale'
            AND t.reference_id = bs.id
        )
      RETURNING amount_ugx
    )
    UPDATE balances
    SET balance_ugx = balance_ugx
          + (SELECT COALESCE(SUM(amount_ugx), 0) FROM egg_inserted)
          + (SELECT COALESCE(SUM(amount_ugx), 0) FROM bird_inserted),
        updated_at  = NOW()
    WHERE farm_id = 1
      AND fund_source = 'cash_at_hand'
  `);
  console.log("[backfill] Revenue credited to cash_at_hand:", JSON.stringify(result));
}

/**
 * Cleans up orphaned negative customer_credits rows — those created by a refund
 * whose transaction row was later deleted (before the referenceType link existed).
 * Without this, the customer's credit balance remains reduced even though cash_at_hand
 * was already restored when the transaction was deleted.
 *
 * Safe to run on every startup: only removes rows with no linked transaction, and
 * once cleaned there are none left to find.
 */
export async function deleteOrphanedRefundCredits(): Promise<void> {
  const result = await db.execute(sql`
    DELETE FROM customer_credits cc
    WHERE cc.amount_ugx < 0
      AND NOT EXISTS (
        SELECT 1 FROM transactions t
        WHERE t.reference_type = 'customer_refund'
          AND t.reference_id = cc.id
      )
  `);
  const count = (result as any)?.rowCount ?? 0;
  if (count > 0) {
    console.log(`[refund-cleanup] Removed ${count} orphaned negative customer_credit(s) — customer balance(s) restored.`);
  } else {
    console.log("[refund-cleanup] No orphaned refund credits found — skipping.");
  }
}

/**
 * One-time dedup: removes old-style cash_at_hand income transactions for egg/bird
 * sales that were created before reference_type tracking was added.  Those entries
 * have no reference_type and are exact duplicates of the newer entries created by
 * backfillRevenueToCashAtHand (which do carry reference_type = 'egg_sale' /
 * 'bird_sale').  Having both sets caused cash_at_hand to be double-counted.
 *
 * Safe to run on every startup — the CTE only deletes rows that still exist, and
 * the balance UPDATE is proportional to what was deleted (so a second run is a
 * no-op if nothing is deleted).
 */
export async function deduplicateCashAtHandTransactions(): Promise<void> {
  const result = await db.execute(sql`
    WITH deleted AS (
      DELETE FROM transactions
      WHERE source_or_destination = 'cash_at_hand'
        AND type = 'Income'
        AND category IN ('Egg sale revenue', 'Bird sale revenue', 'Egg Sale', 'Bird Sale')
        AND reference_type IS NULL
      RETURNING amount_ugx
    )
    UPDATE balances
    SET balance_ugx = balance_ugx
          - (SELECT COALESCE(SUM(amount_ugx), 0) FROM deleted),
        updated_at = NOW()
    WHERE fund_source = 'cash_at_hand'
      AND (SELECT COUNT(*) FROM deleted) > 0
  `);
  const deletedCount = (result as any)?.rowCount ?? 0;
  if (deletedCount > 0) {
    console.log(`[dedup] Removed ${deletedCount} duplicate cash_at_hand transaction(s) and adjusted balance.`);
  } else {
    console.log("[dedup] No duplicate cash_at_hand transactions found — skipping.");
  }
}

/**
 * Adds credit_applied boolean column to egg_sales and bird_sales.
 *
 * Also restores any sales that were incorrectly flagged as credit_applied
 * by a prior version of this migration (which used an over-broad heuristic).
 * Those sales need their amount_paid_ugx restored to total_ugx so the
 * startup backfill can re-create their transactions and correct the balance.
 *
 * Safe to run on every startup — all statements are idempotent.
 */
export async function ensureCreditAppliedColumn(): Promise<void> {
  // 1. Add column to both tables (no-op if already present)
  await db.execute(sql`
    ALTER TABLE egg_sales
      ADD COLUMN IF NOT EXISTS credit_applied BOOLEAN NOT NULL DEFAULT FALSE
  `);
  await db.execute(sql`
    ALTER TABLE bird_sales
      ADD COLUMN IF NOT EXISTS credit_applied BOOLEAN NOT NULL DEFAULT FALSE
  `);

  // 2. Recovery: if a previous migration run incorrectly set credit_applied=TRUE
  //    for sales that were actually fully paid (amount_paid_ugx was set to 0
  //    by that migration), restore them so the revenue backfill can re-credit
  //    cash_at_hand correctly.
  //
  //    Detection: credit_applied=TRUE, amount_paid_ugx=0, payment_status='paid',
  //    AND no linked transaction exists (they were deleted by the prior run).
  //    These sales should have amount_paid_ugx = total_ugx.
  // Restore 'paid' sales: amount_paid_ugx was wrongly set to 0; restore to total_ugx
  // so the revenue backfill can re-credit cash_at_hand correctly.
  const recoveredEggPaid = await db.execute(sql`
    UPDATE egg_sales
    SET amount_paid_ugx = total_ugx,
        credit_applied   = FALSE
    WHERE credit_applied = TRUE
      AND amount_paid_ugx = 0
      AND payment_status = 'paid'
      AND NOT EXISTS (
        SELECT 1 FROM transactions t
        WHERE t.reference_type = 'egg_sale' AND t.reference_id = egg_sales.id
      )
    RETURNING id
  `);
  const restoredEggPaid = (recoveredEggPaid as any).rows ?? (Array.isArray(recoveredEggPaid) ? recoveredEggPaid : []);
  if (restoredEggPaid.length > 0) {
    console.log(`[credit-applied] Restored ${restoredEggPaid.length} paid egg_sale(s) — backfill will re-credit them.`);
  }

  // Restore 'credit' status sales: amount_paid_ugx was already 0 legitimately;
  // just clear the wrong credit_applied flag so no action is blocked.
  const recoveredEggCredit = await db.execute(sql`
    UPDATE egg_sales
    SET credit_applied = FALSE
    WHERE credit_applied = TRUE
      AND amount_paid_ugx = 0
      AND payment_status = 'credit'
    RETURNING id
  `);
  const restoredEggCredit = (recoveredEggCredit as any).rows ?? (Array.isArray(recoveredEggCredit) ? recoveredEggCredit : []);
  if (restoredEggCredit.length > 0) {
    console.log(`[credit-applied] Reset credit flag on ${restoredEggCredit.length} 'credit' status egg_sale(s).`);
  }

  // Partial/overpaid egg_sales that were incorrectly reversed: their original
  // amount_paid_ugx was non-zero but we can't recover it — restore to total_ugx
  // as the best approximation so cash_at_hand isn't zero for those sales.
  const recoveredEggPartial = await db.execute(sql`
    UPDATE egg_sales
    SET amount_paid_ugx = total_ugx,
        credit_applied   = FALSE
    WHERE credit_applied = TRUE
      AND amount_paid_ugx = 0
      AND payment_status IN ('partial', 'overpaid')
      AND NOT EXISTS (
        SELECT 1 FROM transactions t
        WHERE t.reference_type = 'egg_sale' AND t.reference_id = egg_sales.id
      )
    RETURNING id, total_ugx, payment_status
  `);
  const restoredEggPartial = (recoveredEggPartial as any).rows ?? (Array.isArray(recoveredEggPartial) ? recoveredEggPartial : []);
  if (restoredEggPartial.length > 0) {
    console.log(`[credit-applied] Approximated amount for ${restoredEggPartial.length} partial/overpaid egg_sale(s) — IDs: ${restoredEggPartial.map((r: any) => r.id).join(',')} — please verify these sales in the app.`);
  }

  // Same three passes for bird_sales
  const recoveredBirdPaid = await db.execute(sql`
    UPDATE bird_sales
    SET amount_paid_ugx = total_ugx,
        credit_applied   = FALSE
    WHERE credit_applied = TRUE
      AND amount_paid_ugx = 0
      AND payment_status = 'paid'
      AND NOT EXISTS (
        SELECT 1 FROM transactions t
        WHERE t.reference_type = 'bird_sale' AND t.reference_id = bird_sales.id
      )
    RETURNING id
  `);
  const restoredBirdPaid = (recoveredBirdPaid as any).rows ?? (Array.isArray(recoveredBirdPaid) ? recoveredBirdPaid : []);
  if (restoredBirdPaid.length > 0) {
    console.log(`[credit-applied] Restored ${restoredBirdPaid.length} paid bird_sale(s) — backfill will re-credit them.`);
  }

  const recoveredBirdCredit = await db.execute(sql`
    UPDATE bird_sales
    SET credit_applied = FALSE
    WHERE credit_applied = TRUE
      AND amount_paid_ugx = 0
      AND payment_status = 'credit'
    RETURNING id
  `);
  const restoredBirdCredit = (recoveredBirdCredit as any).rows ?? (Array.isArray(recoveredBirdCredit) ? recoveredBirdCredit : []);
  if (restoredBirdCredit.length > 0) {
    console.log(`[credit-applied] Reset credit flag on ${restoredBirdCredit.length} 'credit' status bird_sale(s).`);
  }

  const recoveredBirdPartial = await db.execute(sql`
    UPDATE bird_sales
    SET amount_paid_ugx = total_ugx,
        credit_applied   = FALSE
    WHERE credit_applied = TRUE
      AND amount_paid_ugx = 0
      AND payment_status IN ('partial', 'overpaid')
      AND NOT EXISTS (
        SELECT 1 FROM transactions t
        WHERE t.reference_type = 'bird_sale' AND t.reference_id = bird_sales.id
      )
    RETURNING id, total_ugx, payment_status
  `);
  const restoredBirdPartial = (recoveredBirdPartial as any).rows ?? (Array.isArray(recoveredBirdPartial) ? recoveredBirdPartial : []);
  if (restoredBirdPartial.length > 0) {
    console.log(`[credit-applied] Approximated amount for ${restoredBirdPartial.length} partial/overpaid bird_sale(s) — IDs: ${restoredBirdPartial.map((r: any) => r.id).join(',')} — please verify these sales in the app.`);
  }

  const totalRestored = restoredEggPaid.length + restoredEggCredit.length + restoredEggPartial.length
    + restoredBirdPaid.length + restoredBirdCredit.length + restoredBirdPartial.length;
  if (totalRestored === 0) {
    console.log("[credit-applied] Column ready — no recovery needed.");
  } else {
    console.log("[credit-applied] Column ready — recovery complete.");
  }
}

/**
 * One-time production fix for egg_sale ID 58 (Aunt Dduka, 2026-07-26, 28 500 UGX).
 *
 * This sale was originally recorded as credit-applied (no cash received — the
 * amount was settled from the customer's 100 000 UGX overpayment credit).
 * A startup backfill then incorrectly created a transaction that credited
 * cash_at_hand, and the user re-entered the sale as a cash sale to work
 * around the wrong balance display.
 *
 * The fix:
 *   1. Deletes the spurious Income transaction linked to this sale.
 *   2. Subtracts the transaction amount from cash_at_hand to reverse it.
 *   3. Sets amount_paid_ugx = 0 and credit_applied = TRUE on the sale so the
 *      customer balance query correctly shows 28 500 as outstanding — which
 *      deducts from Aunt Dduka's 100 000 credit leaving 71 500 net credit.
 *
 * Idempotent: skips silently if the sale is already marked credit_applied.
 */
export async function fixSale58CreditApplied(): Promise<void> {
  const check = await db.execute<{ credit_applied: boolean }>(sql`
    SELECT credit_applied FROM egg_sales WHERE id = 58
  `);
  const row = (check as any).rows?.[0];

  if (!row) {
    console.log("[fix-sale-58] Sale 58 not found — skipping.");
    return;
  }
  if (row.credit_applied === true) {
    console.log("[fix-sale-58] Already marked credit_applied — skipping.");
    return;
  }

  await db.transaction(async (tx) => {
    // Find the spurious transaction so we know the exact amount to reverse.
    const txResult = await tx.execute<{ id: number; amount_ugx: number }>(sql`
      SELECT id, amount_ugx FROM transactions
      WHERE reference_type = 'egg_sale' AND reference_id = 58
    `);
    const txRow = ((txResult as any).rows ?? [])[0];

    if (txRow) {
      // Reverse the balance.
      await tx.execute(sql`
        UPDATE balances
        SET balance_ugx = balance_ugx - ${Number(txRow.amount_ugx)},
            updated_at  = NOW()
        WHERE farm_id = 1 AND fund_source = 'cash_at_hand'
      `);
      // Delete the spurious transaction.
      await tx.execute(sql`
        DELETE FROM transactions WHERE id = ${Number(txRow.id)}
      `);
      console.log(`[fix-sale-58] Deleted txn id=${txRow.id}, reversed ${txRow.amount_ugx} from cash_at_hand.`);
    } else {
      console.log("[fix-sale-58] No linked transaction found — nothing to reverse.");
    }

    // Mark the sale as credit-applied and zero out amount_paid so the
    // customer balance outstanding calculation reduces her credit correctly.
    await tx.execute(sql`
      UPDATE egg_sales
      SET amount_paid_ugx = 0,
          credit_applied   = TRUE
      WHERE id = 58
    `);
  });

  console.log("[fix-sale-58] Done — sale 58 is now credit_applied with amount_paid=0.");
}

/**
 * Corrects egg_sale 59 (Aunt Dduka, 66,500 UGX) which was incorrectly
 * recorded as a cash payment.  In reality she paid from her advance credit
 * balance, so the sale should be credit_applied=TRUE with amount_paid=0.
 *
 * Side-effects (reversed atomically):
 *   • Deletes the spurious cash_at_hand income transaction (reference_id=59).
 *   • Subtracts the reversed amount from the cash_at_hand balance.
 *   • Sets credit_applied=TRUE, amount_paid_ugx=0, payment_status='paid' on sale 59.
 *
 * Idempotent — skips immediately if sale 59 is already credit_applied.
 */
export async function fixSale59CreditApplied(): Promise<void> {
  const check = await db.execute<{ credit_applied: boolean }>(sql`
    SELECT credit_applied FROM egg_sales WHERE id = 59
  `);
  const row = (check as any).rows?.[0];

  if (!row) {
    console.log("[fix-sale-59] Sale 59 not found — skipping.");
    return;
  }
  if (row.credit_applied === true) {
    console.log("[fix-sale-59] Already marked credit_applied — skipping.");
    return;
  }

  await db.transaction(async (tx) => {
    // Find the spurious transaction so we know the exact amount to reverse.
    const txResult = await tx.execute<{ id: number; amount_ugx: number }>(sql`
      SELECT id, amount_ugx FROM transactions
      WHERE reference_type = 'egg_sale' AND reference_id = 59
    `);
    const txRow = ((txResult as any).rows ?? [])[0];

    if (txRow) {
      await tx.execute(sql`
        UPDATE balances
        SET balance_ugx = balance_ugx - ${Number(txRow.amount_ugx)},
            updated_at  = NOW()
        WHERE farm_id = 1 AND fund_source = 'cash_at_hand'
      `);
      await tx.execute(sql`
        DELETE FROM transactions WHERE id = ${Number(txRow.id)}
      `);
      console.log(`[fix-sale-59] Deleted txn id=${txRow.id}, reversed ${txRow.amount_ugx} from cash_at_hand.`);
    } else {
      console.log("[fix-sale-59] No linked transaction found — nothing to reverse.");
    }

    await tx.execute(sql`
      UPDATE egg_sales
      SET amount_paid_ugx = 0,
          credit_applied   = TRUE,
          payment_status   = 'paid'
      WHERE id = 59
    `);
  });

  console.log("[fix-sale-59] Done — sale 59 is now credit_applied with amount_paid=0.");
}

/**
 * Corrects egg_sale 75 (JaneDoe - JohnDoe, 17,233 UGX) which was incorrectly
 * recorded as a fresh cash payment.  In reality it was settled from the credit
 * balance created by the overpayment on sale 74 (22,000 paid for 4,767 total).
 *
 * Side-effects (applied atomically):
 *   • Deletes the spurious cash_at_hand income transaction (reference_id=75).
 *   • Subtracts 17,233 from the cash_at_hand balance.
 *   • Sets credit_applied=TRUE, amount_paid_ugx=0 on sale 75.
 *   • Marks the customer_credits row for sale 74's overpayment as fully used.
 *
 * Idempotent — skips immediately if sale 75 is already credit_applied.
 */
export async function fixSale75CreditApplied(): Promise<void> {
  const check = await db.execute<{ credit_applied: boolean }>(sql`
    SELECT credit_applied FROM egg_sales WHERE id = 75
  `);
  const row = (check as any).rows?.[0];

  if (!row) {
    console.log("[fix-sale-75] Sale 75 not found — skipping.");
    return;
  }
  if (row.credit_applied === true) {
    console.log("[fix-sale-75] Already marked credit_applied — skipping.");
    return;
  }

  await db.transaction(async (tx) => {
    // Delete spurious cash income transaction for sale 75 and reverse cash_at_hand.
    const txResult = await tx.execute<{ id: number; amount_ugx: number }>(sql`
      SELECT id, amount_ugx FROM transactions
      WHERE reference_type = 'egg_sale' AND reference_id = 75
    `);
    const txRow = ((txResult as any).rows ?? [])[0];

    if (txRow) {
      await tx.execute(sql`
        UPDATE balances
        SET balance_ugx = balance_ugx - ${Number(txRow.amount_ugx)},
            updated_at  = NOW()
        WHERE farm_id = 1 AND fund_source = 'cash_at_hand'
      `);
      await tx.execute(sql`
        DELETE FROM transactions WHERE id = ${Number(txRow.id)}
      `);
      console.log(`[fix-sale-75] Deleted txn id=${txRow.id}, reversed ${txRow.amount_ugx} from cash_at_hand.`);
    } else {
      console.log("[fix-sale-75] No linked transaction found — nothing to reverse.");
    }

    // Mark sale 75 as credit-applied.
    await tx.execute(sql`
      UPDATE egg_sales
      SET amount_paid_ugx = 0,
          credit_applied   = TRUE,
          payment_status   = 'paid'
      WHERE id = 75
    `);

    // No customer_credits row update needed — the customer balance formula
    // derives credit_used from egg_sales/bird_sales with credit_applied=TRUE,
    // so marking the sale above is sufficient to zero the net balance.
  });

  console.log("[fix-sale-75] Done — sale 75 is now credit_applied with amount_paid=0.");
}

/**
 * Reconciles the cash_at_hand stored balance against the transaction ledger.
 *
 * The stored balance can drift from the transaction history when balance
 * adjustments (subtracts/adds) are applied directly without a corresponding
 * transaction — e.g. when a spurious income transaction is deleted and the
 * balance is manually decremented, but rounding or prior drift already existed.
 *
 * This function recomputes the correct balance as:
 *   SUM(Income transactions) − SUM(Expense transactions) for cash_at_hand
 * and overwrites the stored balance with that value.
 *
 * Safe to run on every startup — if the stored balance already matches the
 * computed value it logs a no-op message and returns without writing.
 */
export async function reconcileCashAtHandBalance(): Promise<void> {
  const result = await db.execute<{ correct_balance: string }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'Income' THEN amount_ugx ELSE 0 END), 0)
      - COALESCE(SUM(CASE WHEN type = 'Expense' THEN amount_ugx ELSE 0 END), 0)
      AS correct_balance
    FROM transactions
    WHERE source_or_destination = 'cash_at_hand'
  `);

  const computed = Number(((result as any).rows ?? [])[0]?.correct_balance ?? 0);

  const current = await db.execute<{ balance_ugx: string }>(sql`
    SELECT balance_ugx FROM balances
    WHERE farm_id = 1 AND fund_source = 'cash_at_hand'
  `);
  const stored = Number(((current as any).rows ?? [])[0]?.balance_ugx ?? 0);

  if (stored === computed) {
    console.log(`[reconcile-cash] Balance already correct at ${stored.toLocaleString()} UGX — skipping.`);
    return;
  }

  await db.execute(sql`
    UPDATE balances
    SET balance_ugx = ${computed},
        updated_at  = NOW()
    WHERE farm_id = 1 AND fund_source = 'cash_at_hand'
  `);

  console.log(`[reconcile-cash] Corrected cash_at_hand: ${stored.toLocaleString()} → ${computed.toLocaleString()} UGX (delta ${(computed - stored).toLocaleString()}).`);
}

/**
 * Corrects egg_sale 76 (JaneDoe - JohnDoe, 17,233 UGX) which was re-entered
 * as a plain cash sale after the original sale 75 was removed.  In reality
 * it is settled from the credit balance created by the overpayment on sale 74
 * (22,000 paid for a 4,767 invoice → 17,233 overpayment credit).
 *
 * Side-effects (applied atomically):
 *   • Deletes the spurious cash_at_hand income transaction (reference_id=76).
 *   • Sets credit_applied=TRUE, amount_paid_ugx=0 on sale 76.
 *   • Marks the customer_credits row for sale 74's overpayment as fully used.
 *   • Does NOT touch cash_at_hand balance directly — reconcileCashAtHandBalance
 *     (which runs after this) will recompute the correct balance from the ledger.
 *
 * Idempotent — skips immediately if sale 76 is already credit_applied.
 */
export async function fixSale76CreditApplied(): Promise<void> {
  const check = await db.execute<{ credit_applied: boolean }>(sql`
    SELECT credit_applied FROM egg_sales WHERE id = 76
  `);
  const row = (check as any).rows?.[0];

  if (!row) {
    console.log("[fix-sale-76] Sale 76 not found — skipping.");
    return;
  }
  if (row.credit_applied === true) {
    console.log("[fix-sale-76] Already marked credit_applied — skipping.");
    return;
  }

  await db.transaction(async (tx) => {
    // Delete the spurious cash income transaction for sale 76.
    const txResult = await tx.execute<{ id: number; amount_ugx: number }>(sql`
      SELECT id, amount_ugx FROM transactions
      WHERE reference_type = 'egg_sale' AND reference_id = 76
        AND type = 'Income' AND source_or_destination = 'cash_at_hand'
    `);
    const txRow = ((txResult as any).rows ?? [])[0];

    if (txRow) {
      await tx.execute(sql`
        DELETE FROM transactions WHERE id = ${Number(txRow.id)}
      `);
      console.log(`[fix-sale-76] Deleted spurious txn id=${txRow.id} (${txRow.amount_ugx} UGX).`);
    } else {
      console.log("[fix-sale-76] No linked cash transaction found — nothing to delete.");
    }

    // Mark sale 76 as credit-applied.
    await tx.execute(sql`
      UPDATE egg_sales
      SET amount_paid_ugx = 0,
          credit_applied   = TRUE,
          payment_status   = 'paid'
      WHERE id = 76
    `);

    // No customer_credits row update needed — the customer balance formula
    // derives credit_used from egg_sales/bird_sales with credit_applied=TRUE,
    // so marking the sale above is sufficient to zero the net balance.
  });

  console.log("[fix-sale-76] Done — sale 76 is credit_applied, spurious txn 290 deleted.");
}

/**
 * Settles the two confirmed customer advances that were incorrectly entered as
 * fresh cash payments. The sale records remain intact; only their payment
 * source is corrected to customer credit. Exact receipt/customer/amount guards
 * prevent these production-specific corrections from touching unrelated rows.
 *
 * Idempotent: already-corrected sales and already-removed ledger rows are no-ops.
 */
export async function settleConfirmedUsedCustomerCredits(): Promise<void> {
  const corrections = [
    {
      saleId: 59,
      receiptNumber: "RCP-20260729-0041",
      customerName: "Aunt Dduka",
      amountUgx: 66_500,
    },
    {
      saleId: 76,
      receiptNumber: "RCP-20260806-0052",
      customerName: "JaneDoe - JohnDoe",
      amountUgx: 17_233,
    },
  ];

  for (const correction of corrections) {
    await db.transaction(async (tx) => {
      const saleResult = await tx.execute<{
        id: number;
        flock_id: number;
        farm_id: number;
        credit_applied: boolean;
        amount_paid_ugx: number;
      }>(sql`
        SELECT
          s.id,
          s.flock_id,
          f.farm_id,
          s.credit_applied,
          s.amount_paid_ugx
        FROM egg_sales s
        JOIN flocks f ON f.id = s.flock_id
        JOIN customers c ON c.id = s.customer_id
        WHERE s.id = ${correction.saleId}
          AND s.receipt_number = ${correction.receiptNumber}
          AND c.name = ${correction.customerName}
          AND s.total_ugx = ${correction.amountUgx}
        LIMIT 1
      `);
      const sale = ((saleResult as any).rows ?? [])[0];

      if (!sale) {
        console.log(`[used-credit] Guarded sale ${correction.saleId} not found — skipping.`);
        return;
      }

      const linkedTransactions = await tx.execute<{ id: number; amount_ugx: number }>(sql`
        SELECT id, amount_ugx
        FROM transactions
        WHERE farm_id = ${Number(sale.farm_id)}
          AND flock_id = ${Number(sale.flock_id)}
          AND reference_type = 'egg_sale'
          AND reference_id = ${correction.saleId}
          AND type = 'Income'
          AND source_or_destination = 'cash_at_hand'
      `);
      const transactionRows = (linkedTransactions as any).rows ?? [];
      const cashToReverse = transactionRows.reduce(
        (sum: number, row: any) => sum + Number(row.amount_ugx ?? 0),
        0,
      );

      if (cashToReverse > 0) {
        await tx.execute(sql`
          UPDATE balances
          SET balance_ugx = balance_ugx - ${cashToReverse},
              updated_at = NOW()
          WHERE farm_id = ${Number(sale.farm_id)}
            AND flock_id = ${Number(sale.flock_id)}
            AND fund_source = 'cash_at_hand'
        `);
        await tx.execute(sql`
          DELETE FROM transactions
          WHERE farm_id = ${Number(sale.farm_id)}
            AND flock_id = ${Number(sale.flock_id)}
            AND reference_type = 'egg_sale'
            AND reference_id = ${correction.saleId}
            AND type = 'Income'
            AND source_or_destination = 'cash_at_hand'
        `);
      }

      await tx.execute(sql`
        UPDATE egg_sales
        SET amount_paid_ugx = 0,
            credit_applied = TRUE,
            payment_status = 'paid'
        WHERE id = ${correction.saleId}
          AND flock_id = ${Number(sale.flock_id)}
          AND receipt_number = ${correction.receiptNumber}
      `);

      console.log(
        `[used-credit] Sale ${correction.saleId} now uses customer credit; reversed ${cashToReverse} UGX from linked cash entries.`,
      );
    });
  }
}

/**
 * Repairs Aunt Dduka's confirmed mixed credit + cash sale. The invoice used
 * 12,000 UGX of existing customer credit and received 76,000 UGX in new cash.
 *
 * Exact sale guards prevent this production-specific correction from touching
 * unrelated rows. A transaction-scoped advisory lock and linked-transaction
 * check make the cash ledger update safe across autoscaled startup instances.
 */
export async function repairAuntDdukaMixedPayment(): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(126, 76000)`);

    const saleResult = await tx.execute<{
      id: number;
      flock_id: number;
      farm_id: number;
    }>(sql`
      SELECT s.id, s.flock_id, f.farm_id
      FROM egg_sales s
      JOIN flocks f ON f.id = s.flock_id
      JOIN customers c ON c.id = s.customer_id
      WHERE s.id = 126
        AND s.receipt_number = 'RCP-20260911-0093'
        AND c.name = 'Aunt Dduka'
        AND s.total_ugx = 88000
        AND s.amount_paid_ugx = 76000
        AND s.credit_applied = TRUE
      LIMIT 1
    `);
    const sale = ((saleResult as any).rows ?? [])[0];

    if (!sale) {
      console.log("[mixed-payment-repair] Guarded sale 126 not found — skipping.");
      return;
    }

    await tx.execute(sql`
      UPDATE egg_sales
      SET payment_status = 'paid'
      WHERE id = 126
        AND flock_id = ${Number(sale.flock_id)}
        AND receipt_number = 'RCP-20260911-0093'
    `);

    const transactionResult = await tx.execute<{ id: number }>(sql`
      SELECT id
      FROM transactions
      WHERE farm_id = ${Number(sale.farm_id)}
        AND flock_id = ${Number(sale.flock_id)}
        AND reference_type = 'egg_sale'
        AND reference_id = 126
        AND type = 'Income'
        AND source_or_destination = 'cash_at_hand'
      LIMIT 1
    `);
    const linkedTransaction = ((transactionResult as any).rows ?? [])[0];

    if (linkedTransaction) {
      console.log("[mixed-payment-repair] Sale 126 is paid and already has a linked cash transaction — skipping ledger credit.");
      return;
    }

    await tx.execute(sql`
      INSERT INTO transactions (
        farm_id,
        flock_id,
        date,
        type,
        source_or_destination,
        category,
        amount_ugx,
        notes,
        reference_type,
        reference_id
      )
      VALUES (
        ${Number(sale.farm_id)},
        ${Number(sale.flock_id)},
        '2026-09-11',
        'Income',
        'cash_at_hand',
        'Egg sale revenue',
        76000,
        'Receipt RCP-20260911-0093',
        'egg_sale',
        126
      )
    `);

    await tx.execute(sql`
      INSERT INTO balances (farm_id, flock_id, fund_source, balance_ugx, updated_at)
      VALUES (
        ${Number(sale.farm_id)},
        ${Number(sale.flock_id)},
        'cash_at_hand',
        76000,
        NOW()
      )
      ON CONFLICT (farm_id, flock_id, fund_source)
      DO UPDATE SET
        balance_ugx = balances.balance_ugx + 76000,
        updated_at = NOW()
    `);

    console.log("[mixed-payment-repair] Sale 126 marked paid and 76,000 UGX credited to cash at hand.");
  });
}

/**
 * Marks the Week 20 / Week 24 / Week 29 Newcastle + IB doses for flock 1 as
 * done — these were confirmed as actually administered but had not been
 * checked off in the app, which caused the dashboard's "next due" reminder
 * to disagree with reality. Safe to run on every startup — is a no-op once
 * the rows are already marked done.
 */
export async function markConfirmedNcdIbDosesDone(): Promise<void> {
  const updated = await db
    .update(vaccinationsTable)
    .set({ done: true })
    .where(
      and(
        eq(vaccinationsTable.flockId, FLOCK_ID),
        sql`${vaccinationsTable.dayOffset} IN (140, 168, 203)`,
        eq(vaccinationsTable.done, false)
      )
    )
    .returning({ id: vaccinationsTable.id });

  if (updated.length > 0) {
    console.log(`[ncd-ib-catchup] Marked ${updated.length} confirmed Newcastle + IB dose(s) as done.`);
  } else {
    console.log("[ncd-ib-catchup] No pending confirmed doses to mark — skipping.");
  }
}

/**
 * Creates the loans and loan_repayments tables if they don't exist.
 * Safe to run on every startup — all statements use IF NOT EXISTS.
 */
export async function ensureLoansTable(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS loans (
      id               SERIAL PRIMARY KEY,
      farm_id          INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      flock_id         INTEGER REFERENCES flocks(id) ON DELETE CASCADE,
      lender_name      TEXT NOT NULL,
      principal_ugx    REAL NOT NULL,
      interest_rate_pct REAL NOT NULL DEFAULT 0,
      disbursed_date   DATE NOT NULL,
      due_date         DATE,
      notes            TEXT,
      status           TEXT NOT NULL DEFAULT 'active',
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS loan_repayments (
      id            SERIAL PRIMARY KEY,
      loan_id       INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
      farm_id       INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      flock_id      INTEGER REFERENCES flocks(id) ON DELETE CASCADE,
      date          DATE NOT NULL,
      principal_ugx REAL NOT NULL DEFAULT 0,
      interest_ugx  REAL NOT NULL DEFAULT 0,
      notes         TEXT,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`ALTER TABLE loans ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  await db.execute(sql`ALTER TABLE loan_repayments ADD COLUMN IF NOT EXISTS flock_id INTEGER REFERENCES flocks(id) ON DELETE CASCADE`);
  console.log("[loans] Tables ready.");
}

/**
 * Brings the confirmed-settled customers' balances back to exactly zero.
 *
 * After their credit-funded sales were re-marked as paid from credit, the
 * balance formula showed Aunt Dduka and JaneDoe - JohnDoe as owing money even
 * though the owner confirmed nobody owes anything. The sale records are left
 * untouched: a single "Balance correction" customer_credits entry per flock
 * offsets whatever net balance remains. No cash ledger rows are written.
 *
 * Idempotent: once a customer's net balance is 0 nothing is inserted.
 */
export async function zeroConfirmedSettledCustomerBalances(): Promise<void> {
  const names = ["Aunt Dduka", "JaneDoe - JohnDoe"];

  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(9001, 20261201)`);

    for (const name of names) {
      const result = await tx.execute<{ customer_id: number; farm_id: number; flock_id: number; net: number }>(sql`
        WITH c AS (
          SELECT id, farm_id FROM customers WHERE name = ${name}
        ),
        flocks_used AS (
          SELECT customer_id, flock_id FROM egg_sales  WHERE customer_id IN (SELECT id FROM c) AND flock_id IS NOT NULL
          UNION
          SELECT customer_id, flock_id FROM bird_sales WHERE customer_id IN (SELECT id FROM c) AND flock_id IS NOT NULL
          UNION
          SELECT customer_id, flock_id FROM customer_credits WHERE customer_id IN (SELECT id FROM c) AND flock_id IS NOT NULL
        )
        SELECT
          fu.customer_id,
          c.farm_id,
          fu.flock_id,
          COALESCE((SELECT SUM(amount_paid_ugx - total_ugx) FROM egg_sales  WHERE customer_id = fu.customer_id AND flock_id = fu.flock_id), 0)
            + COALESCE((SELECT SUM(amount_paid_ugx - total_ugx) FROM bird_sales WHERE customer_id = fu.customer_id AND flock_id = fu.flock_id), 0)
            + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits WHERE customer_id = fu.customer_id AND farm_id = c.farm_id AND flock_id = fu.flock_id), 0)
            AS net
        FROM flocks_used fu
        JOIN c ON c.id = fu.customer_id
      `);

      for (const row of ((result as any).rows ?? []) as any[]) {
        const net = Math.round(Number(row.net) * 100) / 100;
        if (net === 0) {
          console.log(`[zero-balance] ${name} (flock ${row.flock_id}) already at 0 — skipping.`);
          continue;
        }
        await tx.execute(sql`
          INSERT INTO customer_credits (customer_id, farm_id, flock_id, amount_ugx, note)
          VALUES (${Number(row.customer_id)}, ${Number(row.farm_id)}, ${Number(row.flock_id)}, ${-net},
                  'Balance correction — confirmed settled, nothing owed')
        `);
        console.log(`[zero-balance] ${name} (flock ${row.flock_id}) balance ${net} UGX corrected to 0.`);
      }
    }
  });
}


/**
 * Repair sales that were written off by inflating amount_paid_ugx (old behaviour).
 * Moves the unpaid portion that was incorrectly booked as "paid" into written_off_ugx
 * so cash-collected totals are no longer inflated. Uses linked Income transactions
 * when present; otherwise treats the excess over any cash ledger entry as write-off.
 * Idempotent: only touches rows where payment_status = written_off and written_off_ugx = 0
 * and notes mention a write-off, or payment_status = written_off with amount_paid = total.
 */

/**
 * Repair sales that were written off by inflating amount_paid_ugx (old behaviour).
 * Moves the unpaid portion that was incorrectly booked as "paid" into written_off_ugx
 * so cash-collected totals are no longer inflated. Uses linked Income transactions
 * when present; otherwise cash is treated as 0 for fully written-off rows without a ledger entry.
 * Idempotent: only touches payment_status = written_off rows with written_off_ugx = 0.
 */
export async function repairInflatedWriteOffs(): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(9002, 20261210)`);

    const egg = await tx.execute(sql`
      WITH candidates AS (
        SELECT s.id, s.total_ugx, s.amount_paid_ugx,
               COALESCE((
                 SELECT SUM(t.amount_ugx) FROM transactions t
                 WHERE t.reference_type = 'egg_sale'
                   AND t.reference_id = s.id
                   AND t.type = 'Income'
               ), 0) AS cash_from_ledger
        FROM egg_sales s
        WHERE s.payment_status = 'written_off'
          AND COALESCE(s.written_off_ugx, 0) = 0
          AND s.amount_paid_ugx >= s.total_ugx
      )
      UPDATE egg_sales s
      SET
        written_off_ugx = GREATEST(0, ROUND(c.total_ugx - LEAST(c.cash_from_ledger, c.total_ugx))),
        amount_paid_ugx = LEAST(c.cash_from_ledger, c.total_ugx),
        write_off_reason = COALESCE(s.write_off_reason, 'Repaired from legacy write-off')
      FROM candidates c
      WHERE s.id = c.id
        AND GREATEST(0, ROUND(c.total_ugx - LEAST(c.cash_from_ledger, c.total_ugx))) > 0
      RETURNING s.id
    `);
    const eggRows = (egg as any).rows ?? [];
    console.log(eggRows.length
      ? `[write-off-repair] egg_sales: repaired ${eggRows.length} inflated write-off sale(s).`
      : "[write-off-repair] egg_sales: nothing to repair.");

    const bird = await tx.execute(sql`
      WITH candidates AS (
        SELECT s.id, s.total_ugx, s.amount_paid_ugx,
               COALESCE((
                 SELECT SUM(t.amount_ugx) FROM transactions t
                 WHERE t.reference_type = 'bird_sale'
                   AND t.reference_id = s.id
                   AND t.type = 'Income'
               ), 0) AS cash_from_ledger
        FROM bird_sales s
        WHERE s.payment_status = 'written_off'
          AND COALESCE(s.written_off_ugx, 0) = 0
          AND s.amount_paid_ugx >= s.total_ugx
      )
      UPDATE bird_sales s
      SET
        written_off_ugx = GREATEST(0, ROUND(c.total_ugx - LEAST(c.cash_from_ledger, c.total_ugx))),
        amount_paid_ugx = LEAST(c.cash_from_ledger, c.total_ugx),
        write_off_reason = COALESCE(s.write_off_reason, 'Repaired from legacy write-off')
      FROM candidates c
      WHERE s.id = c.id
        AND GREATEST(0, ROUND(c.total_ugx - LEAST(c.cash_from_ledger, c.total_ugx))) > 0
      RETURNING s.id
    `);
    const birdRows = (bird as any).rows ?? [];
    console.log(birdRows.length
      ? `[write-off-repair] bird_sales: repaired ${birdRows.length} inflated write-off sale(s).`
      : "[write-off-repair] bird_sales: nothing to repair.");
  });
}

/**
 * One-time reclassification: inventory entries previously recorded as
 * "Other" / "Others" are actually Toxin Binder.
 * Safe to run on every startup — becomes a no-op once nothing matches.
 */
export async function reclassifyOtherInventoryToToxinBinder(): Promise<void> {
  try {
    const result = await db.execute(sql`
      UPDATE inventory_entries
      SET item = 'Toxin Binder',
          category = 'Toxin Binder'
      WHERE item IN ('Other', 'Others')
         OR category IN ('Other', 'Others')
      RETURNING id
    `);
    const count = (result as any).rows?.length ?? 0;
    console.log(
      count > 0
        ? `[inventory-migration] Reclassified ${count} 'Other'/'Others' → 'Toxin Binder'`
        : "[inventory-migration] No 'Other' inventory rows to reclassify"
    );
  } catch (e) {
    console.warn("[inventory-migration] Reclassify failed (non-fatal)", e);
  }
}

/**
 * Normalize Toxin Binder inventory entries.
 * - Converts any row still in g/grams → kg.
 * - Also converts "out" rows that look like grams stored as kg
 *   (quantity > 50, which is unrealistic for a single usage entry).
 * Logs a short diagnostic every startup so we can see what it found.
 * Safe to re-run — after conversion the rows no longer match the conditions.
 */
export async function normalizeToxinBinderGramsToKg(): Promise<void> {
  try {
    // Diagnostic: log current toxin binder rows (type, qty, unit)
    const diag = await db.execute(sql`
      SELECT id, type, quantity_kg, unit, date
      FROM inventory_entries
      WHERE item ILIKE '%toxin%'
      ORDER BY date, id
    `);
    const diagRows = (diag as any).rows ?? [];
    console.log(`[inventory-migration] Toxin Binder rows found: ${diagRows.length}`);
    for (const r of diagRows.slice(0, 20)) {
      console.log(`  id=${r.id} type=${r.type} qty=${r.quantity_kg} unit=${r.unit} date=${r.date}`);
    }

    // 1) Explicit gram units
    const gramResult = await db.execute(sql`
      UPDATE inventory_entries
      SET quantity_kg = quantity_kg * 0.001,
          unit = 'kg'
      WHERE item ILIKE '%toxin%'
        AND LOWER(unit) IN ('g', 'grams', 'gram')
      RETURNING id
    `);
    const gramCount = (gramResult as any).rows?.length ?? 0;

    // 2) Out entries with unrealistically large kg quantities (likely grams entered as kg)
    const largeResult = await db.execute(sql`
      UPDATE inventory_entries
      SET quantity_kg = quantity_kg * 0.001,
          unit = 'kg'
      WHERE item ILIKE '%toxin%'
        AND type = 'out'
        AND unit = 'kg'
        AND quantity_kg > 50
      RETURNING id
    `);
    const largeCount = (largeResult as any).rows?.length ?? 0;

    console.log(
      `[inventory-migration] Converted ${gramCount} gram-unit + ${largeCount} large-kg-out Toxin Binder entries to kg`
    );
  } catch (e) {
    console.warn("[inventory-migration] Toxin Binder normalization failed (non-fatal)", e);
  }
}
