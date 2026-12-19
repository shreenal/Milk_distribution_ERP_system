import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { getApiErrorStatus } from "@/shared/api/error";

// Retrying a 4xx (403 forbidden, 404, 409...) cannot succeed and only delays the
// error; the 401 refresh is handled by the http interceptor. Retry network/5xx twice.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        const status = getApiErrorStatus(error);
        if (status !== undefined && status < 500) return false;
        return failureCount < 2;
      },
    },
  },
});

interface QueryProviderProps {
  children: ReactNode;
}

export function QueryProvider({ children }: QueryProviderProps) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
