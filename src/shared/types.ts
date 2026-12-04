import { z } from 'zod';

export const cardStatusSchema = z.enum(['backlog', 'todo', 'in_progress', 'done']);
export type CardStatus = z.infer<typeof cardStatusSchema>;

export const userSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  full_name: z.string().nullable(),
});
export type User = z.infer<typeof userSchema>;

export const boardSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  is_default: z.boolean(),
});
export type Board = z.infer<typeof boardSchema>;

export const cardSchema = z
  .object({
    id: z.string().uuid(),
    board_id: z.string().uuid(),
    title: z.string(),
    description: z.string(),
    status: cardStatusSchema,
    due_date: z.string().nullable(),
    tags: z.array(z.string()),
    duration_minutes: z.number().int().min(1).max(480),
    total_focused_seconds: z.number().int().min(0),
  })
  .passthrough();
export type Card = z.infer<typeof cardSchema>;

export const focusSessionSchema = z
  .object({
    id: z.string().uuid(),
    card_id: z.string().uuid(),
    status: z.enum(['active', 'completed', 'cancelled']),
    duration_minutes: z.number().int(),
    started_at: z.string(),
    ends_at: z.string(),
    ended_at: z.string().nullable(),
    source: z.enum(['web', 'extension']),
  })
  .passthrough();
export type FocusSession = z.infer<typeof focusSessionSchema>;

export const activeFocusSchema = z.object({
  session: focusSessionSchema,
  card: cardSchema,
  remainingSeconds: z.number().int().min(0),
  blockedDomains: z.array(z.string()),
});
export type ActiveFocus = z.infer<typeof activeFocusSchema>;

export interface StoredAuth {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface ExtensionConfig {
  apiUrl: string;
  webUrl: string;
}

export interface ExtensionState {
  config: ExtensionConfig;
  auth: StoredAuth | null;
  activeFocus: ActiveFocus | null;
}

export const DEFAULT_CONFIG: ExtensionConfig = {
  apiUrl: 'https://focus-hours-backend.vercel.app',
  webUrl: 'https://focus-hours-frontend.vercel.app',
};

export const IDLE_SYNC_INTERVAL_MINUTES = 10;

export type RuntimeMessage =
  | { type: 'SYNC_NOW' }
  | { type: 'APPLY_FOCUS_STATE'; activeFocus: ActiveFocus | null }
  | { type: 'GET_STATE' }
  | { type: 'START_FOCUS'; cardId: string; durationMinutes?: number }
  | { type: 'STOP_FOCUS'; outcome: 'completed' | 'cancelled' }
  | { type: 'LOGOUT' };

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
