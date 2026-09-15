export const LAYER_BREEDS = {
  isa_brown: "ISA Brown",
  lohmann_sandy: "LOHMANN Sandy",
} as const;

export type LayerBreed = keyof typeof LAYER_BREEDS;

const ISA_BROWN_PRODUCTION_PCT: Record<number, number> = {
  18: 3, 19: 11, 20: 31.1, 21: 49.2, 22: 66.8, 23: 82.2, 24: 90.3,
  25: 93, 26: 94, 27: 94.8, 28: 95.4, 29: 95.7, 30: 96, 31: 96, 32: 96,
  33: 95.9, 34: 95.8, 35: 95.6, 36: 95.5, 37: 95.2, 38: 95, 39: 94.8,
  40: 94.6, 41: 94.5, 42: 94.3, 43: 94, 44: 93.8, 45: 93.6, 46: 93.3,
  47: 93, 48: 92.5, 49: 92.2, 50: 91.9, 51: 91.6, 52: 91.3, 53: 91,
  54: 90.7, 55: 90.4, 56: 90, 57: 89.6, 58: 89.2, 59: 88.8, 60: 88,
  61: 87.6, 62: 87.1, 63: 86.7, 64: 86.2, 65: 85.8, 66: 85.3, 67: 84.8,
  68: 84.4, 69: 83.9, 70: 83.4, 71: 82.9, 72: 82.4, 73: 81.9, 74: 81.5,
  75: 81, 76: 80.5, 77: 80, 78: 79.5, 79: 79.1, 80: 78.6,
};

// LOHMANN Sandy Management Guide, Cage Housing, Table 18 (weeks 19–100).
// These are the exact "Rate of Lay % — per H.H." values requested by the farm.
const LOHMANN_SANDY_PRODUCTION_PCT: Record<number, number> = {
  19: 9.8, 20: 37.2, 21: 55.2, 22: 72.5, 23: 82.9, 24: 88.4, 25: 91.6,
  26: 93.4, 27: 94.4, 28: 94.9, 29: 95.2, 30: 95.3, 31: 95.4, 32: 95.5,
  33: 95.6, 34: 95.6, 35: 95.6, 36: 95.5, 37: 95.3, 38: 95.2, 39: 95,
  40: 94.9, 41: 94.7, 42: 94.5, 43: 94.3, 44: 94, 45: 93.8, 46: 93.5,
  47: 93.2, 48: 92.9, 49: 92.6, 50: 92.3, 51: 92, 52: 91.7, 53: 91.3,
  54: 91, 55: 90.6, 56: 90.2, 57: 89.9, 58: 89.5, 59: 89.1, 60: 88.7,
  61: 88.3, 62: 87.9, 63: 87.5, 64: 87, 65: 86.6, 66: 86.1, 67: 85.7,
  68: 85.2, 69: 84.7, 70: 84.1, 71: 83.6, 72: 83, 73: 82.4, 74: 81.9,
  75: 81.2, 76: 80.6, 77: 80, 78: 79.4, 79: 78.8, 80: 78.2, 81: 77.6,
  82: 77, 83: 76.4, 84: 75.8, 85: 75.2, 86: 74.5, 87: 73.9, 88: 73.2,
  89: 72.5, 90: 71.7, 91: 71.1, 92: 70.4, 93: 69.7, 94: 68.9, 95: 68.2,
  96: 67.4, 97: 66.6, 98: 65.8, 99: 65, 100: 64.2,
};

// LOHMANN Sandy Management Guide, Cage Housing, body-weight tables (weeks 1–100).
const LOHMANN_SANDY_BODY_WEIGHT_G: Record<number, number> = {
  1: 75, 2: 127, 3: 190, 4: 269, 5: 362, 6: 461, 7: 561, 8: 660, 9: 755,
  10: 846, 11: 932, 12: 1013, 13: 1088, 14: 1157, 15: 1223, 16: 1287,
  17: 1350, 18: 1414, 19: 1478, 20: 1540, 21: 1598, 22: 1650, 23: 1695,
  24: 1734, 25: 1767, 26: 1793, 27: 1812, 28: 1825, 29: 1833, 30: 1838,
  31: 1841, 32: 1844, 33: 1846, 34: 1848, 35: 1851, 36: 1853, 37: 1855,
  38: 1858, 39: 1860, 40: 1862, 41: 1865, 42: 1867, 43: 1869, 44: 1871,
  45: 1874, 46: 1876, 47: 1878, 48: 1880, 49: 1882, 50: 1884, 51: 1887,
  52: 1889, 53: 1891, 54: 1893, 55: 1895, 56: 1897, 57: 1899, 58: 1901,
  59: 1903, 60: 1905, 61: 1907, 62: 1909, 63: 1911, 64: 1912, 65: 1914,
  66: 1916, 67: 1918, 68: 1920, 69: 1922, 70: 1924, 71: 1925, 72: 1927,
  73: 1929, 74: 1931, 75: 1932, 76: 1934, 77: 1936, 78: 1937, 79: 1939,
  80: 1941, 81: 1942, 82: 1944, 83: 1945, 84: 1947, 85: 1949, 86: 1950,
  87: 1952, 88: 1953, 89: 1955, 90: 1956, 91: 1958, 92: 1959, 93: 1960,
  94: 1962, 95: 1963, 96: 1963, 97: 1964, 98: 1964, 99: 1965, 100: 1965,
};

export function normalizeLayerBreed(value: string | null | undefined): LayerBreed {
  return value === "lohmann_sandy" ? "lohmann_sandy" : "isa_brown";
}

export function getLayerProductionPct(breed: string | null | undefined, week: number): number {
  const table = normalizeLayerBreed(breed) === "lohmann_sandy"
    ? LOHMANN_SANDY_PRODUCTION_PCT
    : ISA_BROWN_PRODUCTION_PCT;
  return table[week] ?? 0;
}

export function getLayerBodyWeightG(
  breed: string | null | undefined,
  week: number,
): number | null {
  if (normalizeLayerBreed(breed) !== "lohmann_sandy") return null;
  return LOHMANN_SANDY_BODY_WEIGHT_G[week] ?? null;
}

export type FeedRequirementRangeG = {
  min: number;
  max: number;
  basis: "pdf-range" | "planning-estimate";
};

export function getLohmannSandyFeedRequirementG(
  week: number,
): FeedRequirementRangeG | null {
  // The guide says pullets should be fed ad libitum and gives no numeric
  // week-by-week intake before production.
  if (week < 18) return null;
  // Nutrition guidance: around 90–100 g/day during the first 5–6 weeks of
  // production, then Tables 10–12 use 105–120 g/day consumption levels.
  if (week < 26) return { min: 90, max: 100, basis: "pdf-range" };
  return { min: 105, max: 120, basis: "pdf-range" };
}