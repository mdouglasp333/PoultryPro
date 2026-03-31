import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions, UseQueryOptions } from "@tanstack/react-query";
import { customFetch } from "./custom-fetch";
import type { ActiveFlock, FlockSummary, CreateFlockInput } from "./generated/api.schemas";

// ── Apply feed formula preset ────────────────────────────────────────────────

export interface ApplyPresetResult {
  preset: string;
  label: string;
  ingredients: unknown[];
}

export const applyFeedFormulaPreset = (preset: string) =>
  customFetch<ApplyPresetResult>("/api/feed-formulation/preset", {
    method: "PUT",
    body: JSON.stringify({ preset }),
  });

export function useApplyFeedFormulaPreset(
  options?: UseMutationOptions<ApplyPresetResult, Error, string>
) {
  const queryClient = useQueryClient();
  return useMutation<ApplyPresetResult, Error, string>({
    mutationFn: applyFeedFormulaPreset,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: ["/api/feed-formulation"] });
      queryClient.invalidateQueries({ queryKey: ["/api/flock"] });
      queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

// ── Active flock ──────────────────────────────────────────────────────────────

export const getActiveFlockQueryKey = () => ["/api/active-flock"] as const;

export const getActiveFlock = () =>
  customFetch<ActiveFlock>("/api/active-flock", { method: "GET" });

export function useGetActiveFlock(options?: { query?: UseQueryOptions<ActiveFlock, Error> }) {
  return useQuery<ActiveFlock, Error>({
    queryKey: getActiveFlockQueryKey(),
    queryFn: getActiveFlock,
    ...options?.query,
  });
}

export const setActiveFlock = (flockId: number) =>
  customFetch<ActiveFlock>("/api/active-flock", {
    method: "POST",
    body: JSON.stringify({ flockId }),
  });

export function useSetActiveFlock(options?: UseMutationOptions<ActiveFlock, Error, number>) {
  const queryClient = useQueryClient();
  return useMutation<ActiveFlock, Error, number>({
    mutationFn: setActiveFlock,
    onSuccess: (...args) => {
      // Invalidate all data queries so they reload with the new active flock
      queryClient.invalidateQueries();
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

// ── Flocks list ───────────────────────────────────────────────────────────────

export const getFlocksQueryKey = () => ["/api/flocks"] as const;

export const getFlocks = () =>
  customFetch<FlockSummary[]>("/api/flocks", { method: "GET" });

export function useGetFlocks(options?: { query?: UseQueryOptions<FlockSummary[], Error> }) {
  return useQuery<FlockSummary[], Error>({
    queryKey: getFlocksQueryKey(),
    queryFn: getFlocks,
    ...options?.query,
  });
}

// ── Create flock ──────────────────────────────────────────────────────────────

export const createFlock = (data: CreateFlockInput) =>
  customFetch<FlockSummary>("/api/flocks", {
    method: "POST",
    body: JSON.stringify(data),
  });

export function useCreateFlock(options?: UseMutationOptions<FlockSummary, Error, CreateFlockInput>) {
  const queryClient = useQueryClient();
  return useMutation<FlockSummary, Error, CreateFlockInput>({
    mutationFn: createFlock,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getFlocksQueryKey() });
      queryClient.invalidateQueries({ queryKey: getActiveFlockQueryKey() });
      queryClient.invalidateQueries();
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

// ── Archive flock ─────────────────────────────────────────────────────────────

export const archiveFlock = (id: number) =>
  customFetch<void>(`/api/flocks/${id}`, { method: "DELETE" });

export function useArchiveFlock(options?: UseMutationOptions<void, Error, number>) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, number>({
    mutationFn: archiveFlock,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getFlocksQueryKey() });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}
