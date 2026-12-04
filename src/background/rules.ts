export const BLOCKING_RULE_ID_BASE = 1000;

/**
 * Normalizes and deduplicates domains, then builds Chrome MV3 declarativeNetRequest
 * redirect rules pointing blocked main_frame navigations to /blocked.html?site=<domain>.
 */
export function buildBlockingRules(domains: readonly string[]): chrome.declarativeNetRequest.Rule[] {
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const raw of domains) {
    const cleaned = raw.trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!cleaned || !cleaned.includes('.') || seen.has(cleaned)) continue;
    seen.add(cleaned);
    unique.push(cleaned);
  }

  return unique.map((domain, idx) => ({
    id: BLOCKING_RULE_ID_BASE + idx,
    priority: 1,
    action: {
      type: 'redirect' as chrome.declarativeNetRequest.RuleActionType,
      redirect: {
        extensionPath: `/blocked.html?site=${encodeURIComponent(domain)}`,
      },
    },
    condition: {
      urlFilter: `||${domain}^`,
      resourceTypes: ['main_frame' as chrome.declarativeNetRequest.ResourceType],
    },
  }));
}

/**
 * Checks whether a tab URL matches any blocked domain (root or subdomain).
 */
export function findMatchedBlockedDomain(urlStr: string, blockedDomains: readonly string[]): string | null {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    for (const raw of blockedDomains) {
      const domain = raw.trim().toLowerCase().replace(/^www\./, '');
      if (!domain) continue;
      if (host === domain || host.endsWith(`.${domain}`)) {
        return domain;
      }
    }
    return null;
  } catch {
    return null;
  }
}
