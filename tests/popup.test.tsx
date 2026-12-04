import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Popup } from '../src/popup/Popup';

const mockBoard = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'My Board',
  is_default: true,
};

const mockCard = {
  id: '33333333-3333-4333-8333-333333333333',
  board_id: mockBoard.id,
  title: 'Ship Chrome Extension',
  description: 'Verify DNR blocking',
  status: 'todo' as const,
  due_date: null,
  tags: ['#work'],
  duration_minutes: 30,
  total_focused_seconds: 0,
};

describe('Popup', () => {
  const storageData: Record<string, unknown> = {};
  const sendMessageMock = vi.fn();

  beforeEach(() => {
    for (const k of Object.keys(storageData)) delete storageData[k];
    sendMessageMock.mockReset();

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: storageData[key] })),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(storageData, obj);
          }),
          remove: vi.fn(async (key: string) => {
            delete storageData[key];
          }),
        },
      },
      runtime: {
        sendMessage: sendMessageMock,
      },
      tabs: {
        create: vi.fn(),
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows sign in form when unauthenticated', async () => {
    render(<Popup />);
    expect(await screen.findByText(/Sign in to FocusKanban/i)).toBeInTheDocument();
  });

  it('lists Kanban cards and starts focus directly from the extension popup', async () => {
    const user = userEvent.setup();
    storageData.fk_auth = {
      accessToken: 'tok-1',
      refreshToken: 'ref-1',
      user: {
        id: '22222222-2222-4222-8222-222222222222',
        email: 'owner@example.com',
        full_name: 'Owner',
      },
    };

    const activeFocusPayload = {
      session: {
        id: '44444444-4444-4444-8444-444444444444',
        card_id: mockCard.id,
        status: 'active',
        duration_minutes: 30,
        started_at: new Date().toISOString(),
        ends_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        ended_at: null,
        source: 'extension',
      },
      card: { ...mockCard, status: 'in_progress' },
      remainingSeconds: 1800,
      blockedDomains: ['youtube.com', 'x.com'],
    };

    sendMessageMock.mockImplementation(async (msg: { type: string }) => {
      if (msg.type === 'SYNC_NOW') return { ok: true, activeFocus: null };
      if (msg.type === 'START_FOCUS') return { ok: true, activeFocus: activeFocusPayload };
      return { ok: true };
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/api/v1/boards')) {
        return new Response(JSON.stringify({ boards: [mockBoard] }), { status: 200 });
      }
      if (u.includes('/api/v1/cards')) {
        return new Response(JSON.stringify({ cards: [mockCard] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });

    render(<Popup />);

    expect(await screen.findByText('Ship Chrome Extension')).toBeInTheDocument();
    expect(screen.getByText('30m')).toBeInTheDocument();
    expect(screen.getByText('#work')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Focus$/i }));

    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledWith({
        type: 'START_FOCUS',
        cardId: mockCard.id,
        durationMinutes: 30,
      });
    });

    expect(await screen.findByText(/Focus Active/i)).toBeInTheDocument();
    expect(screen.getByText(/2 blocked/i)).toBeInTheDocument();
  });
});
