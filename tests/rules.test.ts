import { describe, expect, it } from 'vitest';
import {
  BLOCKING_RULE_ID_BASE,
  buildBlockingRules,
  findMatchedBlockedDomain,
} from '../src/background/rules';
import { formatCountdown } from '../src/shared/types';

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
