import type { Request } from 'express';

export type AuthUser = {
  id: number;
  username: string;
  role: string;
};

export type AuthRequest = Request & {
  user: AuthUser;
};
