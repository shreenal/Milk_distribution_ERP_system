import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { restoreSession } from "@/shared/api/http";
import { useAuthStore } from "@/features/auth/store/authStore";

type Props = {
  children: ReactNode;
};

export function AuthProvider({ children }: Props) {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  // A persisted session has no access token in memory after a reload (tokens
  // are never stored). Recover one from the httpOnly refresh cookie before
  // rendering protected pages. This also refreshes the user and their role.
  const [isRestoring, setIsRestoring] = useState(() => {
    const { isAuthenticated: hasSession, accessToken } =
      useAuthStore.getState();

    return hasSession && !accessToken;
  });

  useEffect(() => {
    if (!isRestoring) {
      return;
    }

    let active = true;

    void restoreSession().finally(() => {
      if (active) {
        setIsRestoring(false);
      }
    });

    return () => {
      active = false;
    };
  }, [isRestoring]);

  // Never show one user cached data to the next user.
  useEffect(() => {
    if (!isAuthenticated && !isRestoring) {
      queryClient.clear();
    }
  }, [isAuthenticated, isRestoring, queryClient]);

  if (isRestoring) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading...
      </div>
    );
  }

  return <>{children}</>;
}
