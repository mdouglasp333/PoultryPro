export type LayerBreed = "isa_brown" | "lohmann_sandy";

export type LightingSchedule = {
  targetHours: number;
  artificialHours: number;
  morningPeriod: string | null;
  eveningPeriod: string | null;
  instruction: string;
};

const SUNRISE_HOUR = 7;
const SUNSET_HOUR = 19;
const NATURAL_DAYLIGHT_HOURS = SUNSET_HOUR - SUNRISE_HOUR;

function targetLightHours(breed: LayerBreed, ageDays: number): number {
  const week = Math.floor(Math.max(0, ageDays) / 7);

  if (breed === "lohmann_sandy") {
    if (ageDays <= 1) return 24;
    if (ageDays <= 6) return 18;
    if (week === 1) return 18;
    if (week === 2) return 16;
    if (week === 3) return 14;
    if (week <= 19) return 12;
    if (week === 20) return 13;
    return 14;
  }

  if (ageDays <= 2) return 23;
  if (ageDays <= 6) return 22;
  if (week === 1 || week === 2) return 22;
  if (week === 3) return 21;
  if (week === 4) return 20;
  if (week === 5) return 19;
  if (week === 6) return 18;
  if (week === 7) return 17;
  if (week === 8) return 16;
  if (week === 9) return 15;
  if (week === 10) return 14;
  if (week === 11) return 13;
  if (week <= 17) return 12;
  if (week === 18) return 13;
  if (week === 19) return 14;
  if (week === 20) return 15;
  return 16;
}

function formatTime(hour: number): string {
  const wrappedMinutes = ((Math.round(hour * 60) % 1440) + 1440) % 1440;
  const hours = Math.floor(wrappedMinutes / 60);
  const minutes = wrappedMinutes % 60;
  const period = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutes.toString().padStart(2, "0")} ${period}`;
}

export function getLayerLightingSchedule(
  breed: string | null | undefined,
  ageDays: number,
): LightingSchedule {
  const normalizedBreed: LayerBreed =
    breed === "lohmann_sandy" ? "lohmann_sandy" : "isa_brown";
  const targetHours = targetLightHours(normalizedBreed, ageDays);
  const artificialHours = Math.max(0, targetHours - NATURAL_DAYLIGHT_HOURS);

  if (artificialHours === 0) {
    return {
      targetHours,
      artificialHours,
      morningPeriod: null,
      eveningPeriod: null,
      instruction: "No artificial light needed (7:00 AM–7:00 PM daylight)",
    };
  }

  const extensionPerSide = artificialHours / 2;
  const morningStart = SUNRISE_HOUR - extensionPerSide;
  const eveningEnd = SUNSET_HOUR + extensionPerSide;
  const morningPeriod = `${formatTime(morningStart)}–${formatTime(SUNRISE_HOUR)}`;
  const eveningPeriod = `${formatTime(SUNSET_HOUR)}–${formatTime(eveningEnd)}`;

  return {
    targetHours,
    artificialHours,
    morningPeriod,
    eveningPeriod,
    instruction: `Lights ON ${formatTime(morningStart)}, OFF ${formatTime(SUNRISE_HOUR)}; ON ${formatTime(SUNSET_HOUR)}, OFF ${formatTime(eveningEnd)}`,
  };
}