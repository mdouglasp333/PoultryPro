import { createContext, useContext, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetActiveFlock, useGetFlocks, useSetActiveFlock } from "@workspace/api-client-react";
import type { ActiveFlock, FlockSummary } from "@workspace/api-client-react";
import { useAuth } from "./auth";

interface FlockContextValue {
  activeFlock: ActiveFlock | null;
  flocks: FlockSummary[];
  isLoading: boolean;
  switchFlock: (flockId: number) => void;
  isSwitching: boolean;
}

const FlockContext = createContext<FlockContextValue | null>(null);

export function FlockProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const hasFarm = !!user?.farmId;
  const queryClient = useQueryClient();

  const { data: activeFlock, isLoading: isLoadingActive } = useGetActiveFlock({
    query: { enabled: hasFarm },
  });

  const { data: flocks = [], isLoading: isLoadingFlocks } = useGetFlocks({
    query: { enabled: hasFarm },
  });

  const switchMutation = useSetActiveFlock({
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  const switchFlock = (flockId: number) => {
    switchMutation.mutate(flockId);
  };

  return (
    <FlockContext.Provider value={{
      activeFlock: activeFlock ?? null,
      flocks,
      isLoading: isLoadingActive || isLoadingFlocks,
      switchFlock,
      isSwitching: switchMutation.isPending,
    }}>
      {children}
    </FlockContext.Provider>
  );
}

const FLOCK_FALLBACK: FlockContextValue = {
  activeFlock: null,
  flocks: [],
  isLoading: true,
  switchFlock: () => {},
  isSwitching: false,
};

export function useFlock(): FlockContextValue {
  return useContext(FlockContext) ?? FLOCK_FALLBACK;
}
