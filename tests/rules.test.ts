import { describe, expect, it } from 'vitest';
import {
  BLOCKING_RULE_ID_BASE,
  buildBlockingRules,
  findMatchedBlockedDomain,
} from '../src/background/rules';
import {
  IDLE_SYNC_INTERVAL_MINUTES,
  activeFocusSchema,
  formatCountdown,
} from '../src/shared/types';

describe('buildBlockingRules', () => {
  it('builds deterministic MV3 redirect rules and deduplicates normalized domains', () => {
    const rules = buildBlockingRules(['YouTube.com', 'www.youtube.com', 'x.com', 'invalid', '']);
    expect(rules).toHaveLength(2);
    expect(rules[0]).toEqual({
      id: BLOCKING_RULE_ID_BASE,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { extensionPath: '/blocked.html?site=youtube.com' },
      },
      condition: {
        urlFilter: '||youtube.com^',
        resourceTypes: ['main_frame'],
      },
    });
    expect(rules[1]?.id).toBe(BLOCKING_RULE_ID_BASE + 1);
    expect(rules[1]?.condition.urlFilter).toBe('||x.com^');
  });
});

describe('findMatchedBlockedDomain', () => {
  it('matches root domains and subdomains while ignoring non-http protocols and unrelated hosts', () => {
    const blocked = ['youtube.com', 'x.com'];
    expect(findMatchedBlockedDomain('https://www.youtube.com/watch?v=1', blocked)).toBe(
      'youtube.com',
    );
    expect(findMatchedBlockedDomain('https://m.youtube.com/', blocked)).toBe('youtube.com');
    expect(findMatchedBlockedDomain('https://x.com/home', blocked)).toBe('x.com');
    expect(findMatchedBlockedDomain('https://notyoutube.com/', blocked)).toBeNull();
    expect(findMatchedBlockedDomain('chrome://extensions', blocked)).toBeNull();
  });
});

describe('formatCountdown', () => {
  it('formats remaining seconds cleanly', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(125)).toBe('02:05');
    expect(formatCountdown(3665)).toBe('1:01:05');
  });
});

describe('sync configuration and direct handoff schema', () => {
  it('uses a gentle 10-minute idle sync interval', () => {
    expect(IDLE_SYNC_INTERVAL_MINUTES).toBe(10);
  });

  it('validates direct null and active focus handoff payloads while preserving extra web fields', () => {
    expect(activeFocusSchema.nullable().safeParse(null).success).toBe(true);
    expect(activeFocusSchema.nullable().safeParse({ broken: true }).success).toBe(false);

    const fullPayload = {
      session: {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        board_id: '33333333-3333-4333-8333-333333333333',
        card_id: '44444444-4444-4444-8444-444444444444',
        status: 'active',
        duration_minutes: 25,
        started_at: '2026-01-01T00:00:00.000Z',
        ends_at: '2026-01-01T00:25:00.000Z',
        ended_at: null,
        source: 'extension',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      card: {
        id: '44444444-4444-4444-8444-444444444444',
        board_id: '33333333-3333-4333-8333-333333333333',
        user_id: '22222222-2222-4222-8222-222222222222',
        title: 'Deep work',
        description: '',
        status: 'in_progress',
        position: 1000,
        due_date: null,
        tags: ['#work'],
        duration_minutes: 25,
        total_focused_seconds: 0,
        archived: false,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      remainingSeconds: 1500,
      blockedDomains: ['youtube.com'],
    };

    const parsed = activeFocusSchema.safeParse(fullPayload);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect((parsed.data.card as Record<string, unknown>).user_id).toBe(
        '22222222-2222-4222-8222-222222222222',
      );
      expect((parsed.data.session as Record<string, unknown>).board_id).toBe(
        '33333333-3333-4333-8333-333333333333',
      );
    }
  });
});
