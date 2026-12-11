import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";

import { useAuthStore } from "@/features/auth/store/authStore";
import type { UserRole } from "@/features/auth/types/auth.types";

interface RequireRoleProps {
  roles: UserRole[];
  children: ReactNode;
}

/** Mirrors the backend RolesGuard; render inside ProtectedRoute. */
export function RequireRole({ roles, children }: RequireRoleProps) {
  const role = useAuthStore((state) => state.user?.role);

  if (!role || !roles.includes(role)) {
    return <Navigate to="/paper" replace />;
  }

  return <>{children}</>;
}
