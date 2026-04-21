import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatFlockAge(totalDays: number): string {
  const days = Math.round(totalDays);
  const weeks = Math.floor(days / 7);
  const rem   = days % 7;
  if (weeks === 0) return `Day ${rem}`;
  return `${weeks} week${weeks !== 1 ? "s" : ""}, ${rem} day${rem !== 1 ? "s" : ""}`;
}

export function getFlockWeeks(totalDays: number): number {
  return Math.floor(Math.round(totalDays) / 7);
}
