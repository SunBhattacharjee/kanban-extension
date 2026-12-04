import { z } from 'zod';
import { getAuth, getConfig, setAuth } from './storage';
import {
  type ActiveFocus,
  type Board,
  type Card,
  type StoredAuth,
  activeFocusSchema,
  boardSchema,
  cardSchema,
  userSchema,
} from './types';

export class ExtensionApiError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ExtensionApiError';
    this.status = status;
  }
}

const errorBodySchema = z.object({
  error: z.object({
    message: z.string(),
  }),
});

async function parseError(res: Response): Promise<string> {
  const raw = await res.json().catch(() => null);
  const parsed = errorBodySchema.safeParse(raw);
  return parsed.success ? parsed.data.error.message : `Request failed (${res.status})`;
}

async function refreshStoredAuth(apiUrl: string, current: StoredAuth): Promise<StoredAuth | null> {
  const res = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: current.refreshToken }),
  });
  if (!res.ok) {
    await setAuth(null);
    return null;
  }
  const data = await res.json();
  const next: StoredAuth = {
    accessToken: data.session.accessToken,
    refreshToken: data.session.refreshToken,
    user: userSchema.parse(data.user),
  };
  await setAuth(next);
  return next;
}

async function authedRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  const config = await getConfig();
  let auth = await getAuth();
  if (!auth) {
    throw new ExtensionApiError(401, 'Please sign in first');
  }

  const doFetch = (token: string) =>
    fetch(`${config.apiUrl}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${token}`,
        ...(init.headers as Record<string, string> | undefined),
      },
    });

  let res = await doFetch(auth.accessToken);
  if (res.status === 401) {
    const refreshed = await refreshStoredAuth(config.apiUrl, auth);
    if (!refreshed) {
      throw new ExtensionApiError(401, 'Session expired. Please sign in again.');
    }
    auth = refreshed;
    res = await doFetch(auth.accessToken);
  }

  if (!res.ok) {
    throw new ExtensionApiError(res.status, await parseError(res));
  }

  const raw = await res.json();
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ExtensionApiError(500, 'Invalid response from kanban-backend');
  }
  return parsed.data;
}

export const extensionApi = {
  async login(email: string, password: string): Promise<StoredAuth> {
    const config = await getConfig();
    const res = await fetch(`${config.apiUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      throw new ExtensionApiError(res.status, await parseError(res));
    }
    const data = await res.json();
    const auth: StoredAuth = {
      accessToken: data.session.accessToken,
      refreshToken: data.session.refreshToken,
      user: userSchema.parse(data.user),
    };
    await setAuth(auth);
    return auth;
  },

  async logout(): Promise<void> {
    const config = await getConfig();
    const auth = await getAuth();
    if (auth) {
      await fetch(`${config.apiUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.accessToken}` },
      }).catch(() => undefined);
    }
    await setAuth(null);
  },

  async listBoards(): Promise<Board[]> {
    const data = await authedRequest('/api/v1/boards', z.object({ boards: z.array(boardSchema) }));
    return data.boards;
  },

  async listCards(boardId?: string): Promise<Card[]> {
    const qs = boardId ? `?boardId=${encodeURIComponent(boardId)}` : '';
    const data = await authedRequest(
      `/api/v1/cards${qs}`,
      z.object({ cards: z.array(cardSchema) }),
    );
    return data.cards;
  },

  async getActiveFocus(): Promise<ActiveFocus | null> {
    const data = await authedRequest(
      '/api/v1/focus/active',
      z.object({ active: activeFocusSchema.nullable() }),
    );
    return data.active;
  },

  async startFocus(cardId: string, durationMinutes?: number): Promise<ActiveFocus> {
    const data = await authedRequest(
      '/api/v1/focus/start',
      z.object({ active: activeFocusSchema }),
      {
        method: 'POST',
        body: JSON.stringify({
          cardId,
          ...(durationMinutes !== undefined ? { durationMinutes } : {}),
          source: 'extension',
        }),
      },
    );
    return data.active;
  },

  async stopFocus(outcome: 'completed' | 'cancelled'): Promise<void> {
    await authedRequest(
      '/api/v1/focus/stop',
      z.object({ elapsedSeconds: z.number() }),
      {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      },
    );
  },
};
