import type { AuthSession, User } from "@/features/auth/types/auth.types";
import { create } from "zustand";
import { authApi } from "@/features/auth/api/auth.api";
import { persist } from "zustand/middleware";

interface AuthState {
  /** Memory only. Never persisted, so it does not survive a reload. */
  accessToken: string | null;
  user: User | null;

  /**
   * Persisted hint that a session exists. On reload the access token is
   * recovered from the httpOnly refresh cookie (see AuthProvider).
   */
  isAuthenticated: boolean;

  login: (username: string, password: string) => Promise<void>;
  /** User-initiated: clears locally and asks the server to revoke + clear the cookie. */
  logout: () => void;

  setSession: (session: AuthSession) => void;
  /** Local-only reset (used when the server already rejected the session). */
  clearSession: () => void;

  setAccessToken: (token: string | null) => void;
  setUser: (user: User | null) => void;
}

type PersistedAuth = Pick<AuthState, "user" | "isAuthenticated">;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,

      isAuthenticated: false,

      login: async (username, password) => {
        const response = await authApi.login({
          username,
          password,
        });

        get().setSession(response.data);
      },

      logout: () => {
        get().clearSession();

        // Best effort: the local session is already gone.
        void authApi.logout().catch(() => undefined);
      },

      setSession: ({ accessToken, user }) =>
        set({
          accessToken,
          user,
          isAuthenticated: true,
        }),

      clearSession: () =>
        set({
          accessToken: null,
          user: null,
          isAuthenticated: false,
        }),

      setAccessToken: (token) =>
        set({
          accessToken: token,
        }),

      setUser: (user) =>
        set({
          user,
        }),
    }),
    {
      name: "auth-storage",
      version: 1,
      // Tokens never touch storage.
      partialize: (state): PersistedAuth => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
      // v0 stored accessToken and refreshToken in localStorage; drop them.
      migrate: (persisted): PersistedAuth => {
        const old = (persisted ?? {}) as Partial<PersistedAuth>;

        return {
          user: old.user ?? null,
          isAuthenticated: old.isAuthenticated ?? false,
        };
      },
    },
  ),
);
