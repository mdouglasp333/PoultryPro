import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatFlockAge(totalDays: number): string {
  // Calendar day of placement is Day 1; totalDays is elapsed days for calculations.
  const days = Math.max(1, Math.round(totalDays) + 1);
  const weeks = Math.floor((days - 1) / 7);
  const rem   = ((days - 1) % 7) + 1;
  if (weeks === 0) return `Day ${rem}`;
  return `${weeks} week${weeks !== 1 ? "s" : ""}, ${rem} day${rem !== 1 ? "s" : ""}`;
}

export function getFlockWeeks(totalDays: number): number {
  return Math.floor(Math.round(totalDays) / 7);
}
