export const THROTTLE = {
  SAVE: { limit: 60, ttl: 60000 },
  AUTH_LOGIN: { limit: 20, ttl: 60000 },
  AUTH_REFRESH: { limit: 60, ttl: 60000 },
  PAPER_ACTION: { limit: 10, ttl: 60000 },
  PAPER_STRUCTURE: { limit: 20, ttl: 60000 },
  PAPER_FINALIZE: { limit: 30, ttl: 60000 },
  ADMIN_HEAVY: { limit: 5, ttl: 60000 },
} as const;

export function throttleOptions(tier: { limit: number; ttl: number }) {
  return { default: tier };
}
