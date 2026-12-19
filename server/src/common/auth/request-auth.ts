// G2: the throttler and the auth guard share one token verification per request.
type CachedAuth = {
  token: string;
  payload: { sub?: number; username?: string; role?: string };
};

type RequestWithAuth = {
  __verifiedAuth?: CachedAuth;
};

export function getCachedAuthPayload<T>(
  req: unknown,
  token: string,
): T | undefined {
  const cached = (req as RequestWithAuth).__verifiedAuth;
  return cached && cached.token === token ? (cached.payload as T) : undefined;
}

export function setCachedAuthPayload(
  req: unknown,
  token: string,
  payload: CachedAuth['payload'],
): void {
  (req as RequestWithAuth).__verifiedAuth = { token, payload };
}
