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

// ── Egg Sales ─────────────────────────────────────────────────────────────────

// ── Customers ─────────────────────────────────────────────────────────────────

export interface Customer {
  id: number;
  farmId: number;
  name: string;
  phone: string | null;
  createdAt: string;
}

export interface CustomerBalance {
  customerId: number;
  name: string;
  phone: string | null;
  credit: number;
  creditUsed: number;
  outstanding: number;
  netBalance: number;
}

export const searchCustomers = (q: string) =>
  customFetch<Customer[]>(`/api/customers/search?q=${encodeURIComponent(q)}`, { method: "GET" });

export function useSearchCustomers(q: string, options?: { query?: UseQueryOptions<Customer[], Error> }) {
  return useQuery<Customer[], Error>({
    queryKey: ["/api/customers/search", q],
    queryFn: () => searchCustomers(q),
    enabled: q.trim().length >= 1,
    staleTime: 10_000,
    ...options?.query,
  });
}

export const getCustomer = (id: number) =>
  customFetch<Customer>(`/api/customers/${id}`, { method: "GET" });

export function useGetCustomer(id: number | null) {
  return useQuery<Customer, Error>({
    queryKey: ["/api/customers", id],
    queryFn: () => getCustomer(id!),
    enabled: id != null && id > 0,
    staleTime: 30_000,
  });
}

export const getCustomerBalance = (id: number) =>
  customFetch<CustomerBalance>(`/api/customers/${id}/balance`, { method: "GET" });

export function useGetCustomerBalance(id: number | null, options?: { query?: UseQueryOptions<CustomerBalance, Error> }) {
  return useQuery<CustomerBalance, Error>({
    queryKey: ["/api/customers/balance", id],
    queryFn: () => getCustomerBalance(id!),
    enabled: id != null && id > 0,
    ...options?.query,
  });
}

export interface CustomerNetBalance {
  customerId: number;
  name: string;
  credit: number;
  creditUsed: number;
  outstanding: number;
  netBalance: number;
}

export const getCustomerBalances = () =>
  customFetch<CustomerNetBalance[]>("/api/customers/balances", { method: "GET" });

export function useGetCustomerBalances() {
  return useQuery<CustomerNetBalance[], Error>({
    queryKey: ["/api/customers/balances"],
    queryFn: getCustomerBalances,
  });
}

export const refundCustomer = (id: number, data: { amount: number; note?: string }) =>
  customFetch<{ ok: boolean; refunded: number; remaining: number }>(`/api/customers/${id}/refund`, {
    method: "POST",
    body: JSON.stringify(data),
  });

export function useRefundCustomer(options?: UseMutationOptions<{ ok: boolean; refunded: number; remaining: number }, Error, { id: number; amount: number; note?: string }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }) => refundCustomer(id, data),
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/customers/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

/** Write off (forgive) outstanding customer debt on egg + bird sales. Does not move cash. */
export const writeOffCustomerDebt = (id: number, data?: { amount?: number; note?: string }) =>
  customFetch<{ ok: boolean; writtenOff: number; remaining: number; eggSalesUpdated: number; birdSalesUpdated: number }>(
    `/api/customers/${id}/write-off`,
    {
      method: "POST",
      body: JSON.stringify(data ?? {}),
    },
  );

export function useWriteOffCustomerDebt(
  options?: UseMutationOptions<
    { ok: boolean; writtenOff: number; remaining: number; eggSalesUpdated: number; birdSalesUpdated: number },
    Error,
    { id: number; amount?: number; note?: string }
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }) => writeOffCustomerDebt(id, data),
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/customers/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/egg-sales"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bird-sales"] });
      // Do NOT invalidate cash balances/transactions — write-off never touches funds.
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}


export const reverseWriteOffCustomerDebt = (id: number) =>
  customFetch<{ ok: boolean; reversed: number; eggSalesUpdated: number; birdSalesUpdated: number }>(
    `/api/customers/${id}/reverse-write-off`,
    { method: "POST", body: JSON.stringify({}) },
  );

export function useReverseWriteOffCustomerDebt(
  options?: UseMutationOptions<
    { ok: boolean; reversed: number; eggSalesUpdated: number; birdSalesUpdated: number },
    Error,
    { id: number }
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }) => reverseWriteOffCustomerDebt(id),
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/customers/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/egg-sales"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bird-sales"] });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

export const createCustomer = (data: { name: string; phone?: string }) =>
  customFetch<Customer>("/api/customers", {
    method: "POST",
    body: JSON.stringify(data),
  });

export function useCreateCustomer(options?: UseMutationOptions<Customer, Error, { name: string; phone?: string }>) {
  const queryClient = useQueryClient();
  return useMutation<Customer, Error, { name: string; phone?: string }>({
    mutationFn: createCustomer,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: ["/api/customers/search"] });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

export const updateCustomer = (id: number, data: { name: string; phone?: string }) =>
  customFetch<Customer>(`/api/customers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });

export function useUpdateCustomer(options?: UseMutationOptions<Customer, Error, { id: number; name: string; phone?: string }>) {
  const queryClient = useQueryClient();
  return useMutation<Customer, Error, { id: number; name: string; phone?: string }>({
    mutationFn: ({ id, ...data }) => updateCustomer(id, data),
    onSuccess: (updated, ...rest) => {
      queryClient.invalidateQueries({ queryKey: ["/api/customers/search"] });
      queryClient.setQueryData(["/api/customers", updated.id], updated);
      queryClient.removeQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.refetchQueries({ queryKey: ["/api/customers/balances"] });
      options?.onSuccess?.(updated, ...rest);
    },
    ...options,
  });
}

export interface EggSale {
  id: number;
  flockId: number;
  receiptNumber: string;
  buyerName: string;
  customerId: number | null;
  date: string;
  traysSold: number | null;
  eggsSold: number;
  pricePerTrayUgx: number;
  discountUgx: number;
  totalUgx: number;
  paymentStatus: "paid" | "partial" | "credit" | "overpaid";
  amountPaidUgx: number;
  cashTenderedUgx: number | null;
  changeGivenUgx: number | null;
  creditApplied: boolean;
  creditUsedUgx: number | null;
  notes: string | null;
  isBrokenEggsSale: boolean;
  createdAt: string;
}

export interface CreateEggSaleInput {
  buyerName: string;
  customerId?: number;
  date: string;
  eggsSold: number;
  traysSold?: number;
  pricePerTrayUgx: number;
  discountUgx?: number;
  paymentStatus?: "paid" | "partial" | "credit" | "overpaid";
  amountPaidUgx?: number;
  cashTenderedUgx?: number;
  changeGivenUgx?: number;
  creditApplied?: boolean;
  notes?: string;
  isBrokenEggsSale?: boolean;
}

export interface FlockStockBreakdown {
  flockId: number;
  flockName: string;
  collected: number;
  broken: number;
  regularSold: number;
  brokenSold: number;
  regularAvailable: number;
  brokenAvailable: number;
}

export interface EggStockData {
  totalEggsCollected: number;
  totalEggsBroken: number;
  totalRegularEggsSold: number;
  totalBrokenEggsSold: number;
  regularAvailable: number;
  brokenAvailable: number;
  perFlock: FlockStockBreakdown[];
}

export interface UpdatePaymentInput {
  id: number;
  paymentStatus: "paid" | "partial" | "credit" | "overpaid";
  amountPaidUgx?: number;
  cashTenderedUgx?: number;
  changeGivenUgx?: number;
}

export const getEggSalesQueryKey = () => ["/api/egg-sales"] as const;

export const getEggSales = () =>
  customFetch<EggSale[]>("/api/egg-sales", { method: "GET" });

export function useGetEggSales(options?: { query?: UseQueryOptions<EggSale[], Error> }) {
  return useQuery<EggSale[], Error>({
    queryKey: getEggSalesQueryKey(),
    queryFn: getEggSales,
    ...options?.query,
  });
}

export const createEggSale = (data: CreateEggSaleInput) =>
  customFetch<EggSale>("/api/egg-sales", {
    method: "POST",
    body: JSON.stringify(data),
  });

export function useCreateEggSale(options?: UseMutationOptions<EggSale, Error, CreateEggSaleInput>) {
  const queryClient = useQueryClient();
  return useMutation<EggSale, Error, CreateEggSaleInput>({
    mutationFn: createEggSale,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getEggSalesQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.removeQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.refetchQueries({ queryKey: ["/api/customers/balances"] });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

export const deleteEggSale = (id: number) =>
  customFetch<{ ok: boolean }>(`/api/egg-sales/${id}`, { method: "DELETE" });

export function useDeleteEggSale(options?: UseMutationOptions<{ ok: boolean }, Error, number>) {
  const queryClient = useQueryClient();
  return useMutation<{ ok: boolean }, Error, number>({
    mutationFn: deleteEggSale,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getEggSalesQueryKey() });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

export const updateEggSalePayment = ({ id, paymentStatus, amountPaidUgx, cashTenderedUgx, changeGivenUgx }: UpdatePaymentInput) =>
  customFetch<EggSale>(`/api/egg-sales/${id}/payment`, {
    method: "PATCH",
    body: JSON.stringify({ paymentStatus, amountPaidUgx, cashTenderedUgx, changeGivenUgx }),
  });

export function useUpdateEggSalePayment(options?: UseMutationOptions<EggSale, Error, UpdatePaymentInput>) {
  const queryClient = useQueryClient();
  return useMutation<EggSale, Error, UpdatePaymentInput>({
    mutationFn: updateEggSalePayment,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getEggSalesQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.removeQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.refetchQueries({ queryKey: ["/api/customers/balances"] });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

export const getEggStockQueryKey = () => ["/api/egg-stock"] as const;

export const getEggStock = () =>
  customFetch<EggStockData>("/api/egg-stock", { method: "GET" });

export function useGetEggStock(options?: { query?: UseQueryOptions<EggStockData, Error> }) {
  return useQuery<EggStockData, Error>({
    queryKey: getEggStockQueryKey(),
    queryFn: getEggStock,
    ...options?.query,
  });
}

// ── Bird Sales ─────────────────────────────────────────────────────────────────

export interface BirdSale {
  id: number;
  flockId: number;
  receiptNumber: string;
  buyerName: string;
  customerId: number | null;
  date: string;
  birdsSold: number;
  pricePerBirdUgx: number;
  discountUgx: number;
  totalUgx: number;
  paymentStatus: "paid" | "partial" | "credit" | "overpaid";
  amountPaidUgx: number;
  cashTenderedUgx: number | null;
  changeGivenUgx: number | null;
  creditApplied: boolean;
  creditUsedUgx: number | null;
  notes: string | null;
  createdAt: string;
}

export interface CreateBirdSaleInput {
  buyerName: string;
  customerId?: number;
  date: string;
  birdsSold: number;
  pricePerBirdUgx: number;
  discountUgx?: number;
  paymentStatus?: "paid" | "partial" | "credit" | "overpaid";
  amountPaidUgx?: number;
  cashTenderedUgx?: number;
  changeGivenUgx?: number;
  creditApplied?: boolean;
  notes?: string;
}

export const getBirdSalesQueryKey = () => ["/api/bird-sales"] as const;

export const getBirdSales = () =>
  customFetch<BirdSale[]>("/api/bird-sales", { method: "GET" });

export function useGetBirdSales(options?: { query?: UseQueryOptions<BirdSale[], Error> }) {
  return useQuery<BirdSale[], Error>({
    queryKey: getBirdSalesQueryKey(),
    queryFn: getBirdSales,
    ...options?.query,
  });
}

export const createBirdSale = (data: CreateBirdSaleInput) =>
  customFetch<BirdSale>("/api/bird-sales", {
    method: "POST",
    body: JSON.stringify(data),
  });

export function useCreateBirdSale(options?: UseMutationOptions<BirdSale, Error, CreateBirdSaleInput>) {
  const queryClient = useQueryClient();
  return useMutation<BirdSale, Error, CreateBirdSaleInput>({
    mutationFn: createBirdSale,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getBirdSalesQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.removeQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.refetchQueries({ queryKey: ["/api/customers/balances"] });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

export const deleteBirdSale = (id: number) =>
  customFetch<{ ok: boolean }>(`/api/bird-sales/${id}`, { method: "DELETE" });

export function useDeleteBirdSale(options?: UseMutationOptions<{ ok: boolean }, Error, number>) {
  const queryClient = useQueryClient();
  return useMutation<{ ok: boolean }, Error, number>({
    mutationFn: deleteBirdSale,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getBirdSalesQueryKey() });
      options?.onSuccess?.(...args);
    },
    ...options,
  });
}

export const updateBirdSalePayment = ({ id, paymentStatus, amountPaidUgx, cashTenderedUgx, changeGivenUgx }: UpdatePaymentInput) =>
  customFetch<BirdSale>(`/api/bird-sales/${id}/payment`, {
    method: "PATCH",
    body: JSON.stringify({ paymentStatus, amountPaidUgx, cashTenderedUgx, changeGivenUgx }),
  });

export function useUpdateBirdSalePayment(options?: UseMutationOptions<BirdSale, Error, UpdatePaymentInput>) {
  const queryClient = useQueryClient();
  return useMutation<BirdSale, Error, UpdatePaymentInput>({
    mutationFn: updateBirdSalePayment,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: getBirdSalesQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.removeQueries({ queryKey: ["/api/customers/balance"] });
      queryClient.refetchQueries({ queryKey: ["/api/customers/balances"] });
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
