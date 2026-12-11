import type { ReactNode } from "react";

import { Button } from "@/shared/components/ui/button";
import { getApiErrorMessage } from "@/shared/api/error";

interface MasterPageStateProps {
  isLoading: boolean;
  /** Pass `isError && !data` so a failed background refetch doesn't hide cached data. */
  isError: boolean;
  error?: unknown;
  loadingMessage: string;
  errorMessage: string;
  onRetry: () => void;
  isRetrying?: boolean;
  children: ReactNode;
}

export function MasterPageState({
  isLoading,
  isError,
  error,
  loadingMessage,
  errorMessage,
  onRetry,
  isRetrying = false,
  children,
}: MasterPageStateProps) {
  if (isLoading) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        {loadingMessage}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-3 p-6 text-center">
        <p className="text-destructive">
          {getApiErrorMessage(error, errorMessage)}
        </p>

        <Button variant="outline" onClick={onRetry} disabled={isRetrying}>
          Retry
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
