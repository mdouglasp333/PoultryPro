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
// The app compares against the per-hen-day rate of lay column.
const LOHMANN_SANDY_PRODUCTION_PCT: Record<number, number> = {
  19: 9.8, 20: 37.3, 21: 55.3, 22: 72.7, 23: 83.1, 24: 88.7, 25: 91.9,
  26: 93.7, 27: 94.8, 28: 95.4, 29: 95.7, 30: 95.9, 31: 96, 32: 96.1,
  33: 96.3, 34: 96.4, 35: 96.4, 36: 96.3, 37: 96.3, 38: 96.2, 39: 96.1,
  40: 96, 41: 95.9, 42: 95.7, 43: 95.6, 44: 95.4, 45: 95.2, 46: 95,
  47: 94.8, 48: 94.6, 49: 94.3, 50: 94.1, 51: 93.9, 52: 93.6, 53: 93.3,
  54: 93.1, 55: 92.8, 56: 92.5, 57: 92.2, 58: 91.9, 59: 91.6, 60: 91.2,
  61: 90.9, 62: 90.6, 63: 90.3, 64: 89.9, 65: 89.6, 66: 89.2, 67: 88.8,
  68: 88.4, 69: 88, 70: 87.5, 71: 87.1, 72: 86.6, 73: 86.1, 74: 85.6,
  75: 85, 76: 84.5, 77: 84, 78: 83.4, 79: 82.9, 80: 82.4, 81: 81.9,
  82: 81.4, 83: 80.9, 84: 80.4, 85: 79.8, 86: 79.2, 87: 78.6, 88: 78,
  89: 77.4, 90: 76.8, 91: 76.1, 92: 75.5, 93: 74.8, 94: 74.2, 95: 73.5,
  96: 72.8, 97: 72, 98: 71.3, 99: 70.5, 100: 69.8,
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