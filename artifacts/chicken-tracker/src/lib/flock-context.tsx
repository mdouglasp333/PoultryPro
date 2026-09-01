import { createContext, useContext, useState, type ReactNode } from "react";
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
  const [isSwitching, setIsSwitching] = useState(false);

  const { data: activeFlock, isLoading: isLoadingActive } = useGetActiveFlock({
    query: { enabled: hasFarm },
  });

  const { data: flocks = [], isLoading: isLoadingFlocks } = useGetFlocks({
    query: { enabled: hasFarm },
  });

  const switchMutation = useSetActiveFlock({
    onMutate: async () => {
      setIsSwitching(true);
      // The API scopes most resources by the server's active flock.  Keeping
      // those responses in cache would briefly show the previous flock.
      await queryClient.cancelQueries({
        predicate: query => !isFlockAdministrationQuery(query.queryKey),
      });
      queryClient.removeQueries({
        predicate: query => !isFlockAdministrationQuery(query.queryKey),
      });
    },
    onSuccess: async () => {
      // Refresh the server-owned active-flock value before allowing scoped
      // queries to run again, then refresh every operational resource.
      await queryClient.invalidateQueries({ queryKey: ["/api/active-flock"] });
      await queryClient.refetchQueries({ queryKey: ["/api/active-flock"] });
      await queryClient.invalidateQueries({
        predicate: query => !isFlockAdministrationQuery(query.queryKey),
      });
    },
    onSettled: () => {
      setIsSwitching(false);
    },
  });

  const switchFlock = (flockId: number) => {
    switchMutation.mutate(flockId);
  };

  return (
    <FlockContext.Provider value={{
      activeFlock: isSwitching ? null : activeFlock ?? null,
      flocks,
      isLoading: isSwitching || isLoadingActive || isLoadingFlocks,
      switchFlock,
      isSwitching: isSwitching || switchMutation.isPending,
    }}>
      {children}
    </FlockContext.Provider>
  );
}

/** Queries which are intentionally farm/account administration data. */
function isFlockAdministrationQuery(queryKey: readonly unknown[]) {
  const key = String(queryKey[0] ?? "");
  return key.includes("/api/active-flock")
    || key.includes("/api/flocks")
    || key.includes("/api/farms")
    || key.includes("/api/auth");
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
