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
      ADD COLUMN IF NOT EXISTS amount_paid_ugx REAL NOT NULL DEFAULT 0
  `);
  await db.execute(sql`
    UPDATE bird_sales SET amount_paid_ugx = total_ugx WHERE payment_status = 'paid' AND amount_paid_ugx = 0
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
      ADD COLUMN IF NOT EXISTS amount_paid_ugx REAL NOT NULL DEFAULT 0
  `);
  await db.execute(sql`
    UPDATE egg_sales SET amount_paid_ugx = total_ugx WHERE payment_status = 'paid' AND amount_paid_ugx = 0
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
    CREATE TABLE IF NOT EXISTS balances (
      id SERIAL PRIMARY KEY,
      farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      fund_source TEXT NOT NULL,
      balance_ugx REAL NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (farm_id, fund_source)
    )
  `);
  await seedTransactionBalances();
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
 * Seeds balance rows for farm 1 (cash_at_hand + donation_fund).
 * Uses a SELECT from farms so the insert is a safe no-op when farm 1 does not
 * exist yet — no FK violation on a fresh database.
 * Must be called again after ensureAdminExists() on first boot so the rows
 * are actually created once the farm record is in place.
 */
export async function seedTransactionBalances(): Promise<void> {
  await db.execute(sql`
    INSERT INTO balances (farm_id, fund_source, balance_ugx)
    SELECT id, 'cash_at_hand', 0 FROM farms WHERE id = 1
    ON CONFLICT (farm_id, fund_source) DO NOTHING
  `);
  await db.execute(sql`
    INSERT INTO balances (farm_id, fund_source, balance_ugx)
    SELECT id, 'donation_fund', 0 FROM farms WHERE id = 1
    ON CONFLICT (farm_id, fund_source) DO NOTHING
  `);
}

/**
 * One-time backfill: attributes all existing expenses that have no linked
 * transaction record to the donation_fund.  Idempotent — skips any expense
 * that already has a matching transaction (reference_type='expense',
 * reference_id=expense.id).  Adjusts the donation_fund balance by the total
 * amount inserted.
 */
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
 * Corrects the donation_fund balance by removing expense transactions that
 * were incorrectly backfilled (reference_type = 'expense') and recomputing
 * the balance from actual Donation credits and explicitly-entered Expense
 * debits only (reference_type IS NULL means user-entered via the app form).
 * Safe to run on every startup — exits immediately when no backfill rows exist.
 */
export async function fixDonationFundBalance(): Promise<void> {
  const checkResult = await db.execute(sql`
    SELECT COUNT(*) AS cnt
    FROM transactions
    WHERE farm_id = 1
      AND source_or_destination = 'donation_fund'
      AND reference_type = 'expense'
  `);
  const rows = checkResult.rows ?? (checkResult as any);
  const cnt = Number(Array.isArray(rows) ? rows[0]?.cnt : 0);
  if (cnt === 0) {
    console.log("[fix-donation-fund] No backfilled expense rows found — skipping.");
    return;
  }

  console.log(`[fix-donation-fund] Removing ${cnt} incorrectly backfilled expense transaction(s) from donation_fund.`);

  await db.execute(sql`
    DELETE FROM transactions
    WHERE farm_id = 1
      AND source_or_destination = 'donation_fund'
      AND reference_type = 'expense'
  `);

  await db.execute(sql`
    UPDATE balances
    SET balance_ugx = (
      SELECT COALESCE(SUM(CASE WHEN type = 'Donation' THEN amount_ugx ELSE -amount_ugx END), 0)
      FROM transactions
      WHERE farm_id = 1
        AND source_or_destination = 'donation_fund'
    ),
    updated_at = NOW()
    WHERE farm_id = 1
      AND fund_source = 'donation_fund'
  `);

  console.log("[fix-donation-fund] Donation fund balance recomputed from actual transactions.");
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
