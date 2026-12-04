import { extensionApi } from '../shared/api';
import {
  getActiveFocusStorage,
  getAuth,
  getConfig,
  setActiveFocusStorage,
} from '../shared/storage';
import {
  IDLE_SYNC_INTERVAL_MINUTES,
  activeFocusSchema,
  type ActiveFocus,
  type RuntimeMessage,
} from '../shared/types';
import { buildBlockingRules, findMatchedBlockedDomain } from './rules';

const ALARM_FOCUS_END = 'fk_focus_end';
const ALARM_SYNC = 'fk_focus_sync';
const ALARM_BADGE_TICK = 'fk_badge_tick';

async function replaceDynamicRules(domains: readonly string[]): Promise<void> {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);
  const addRules = buildBlockingRules(domains);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules,
  });
}

async function updateBadge(active: ActiveFocus | null): Promise<void> {
  if (!active) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const remSec = Math.max(
    0,
    Math.ceil((new Date(active.session.ends_at).getTime() - Date.now()) / 1000),
  );
  const mins = Math.max(1, Math.ceil(remSec / 60));
  await chrome.action.setBadgeBackgroundColor({ color: '#4f46e5' });
  await chrome.action.setBadgeText({ text: `${mins}m` });
}

async function redirectOpenBlockedTabs(domains: readonly string[]): Promise<void> {
  if (domains.length === 0) return;
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    const matched = findMatchedBlockedDomain(tab.url, domains);
    if (matched) {
      const targetUrl = chrome.runtime.getURL(`/blocked.html?site=${encodeURIComponent(matched)}`);
      await chrome.tabs.update(tab.id, { url: targetUrl }).catch(() => undefined);
    }
  }
}

async function broadcastToWebTabs(
  active: ActiveFocus | null,
  excludeTabId?: number,
): Promise<void> {
  try {
    const config = await getConfig();
    const allowedOrigins = new Set<string>(['http://localhost:3000', 'http://127.0.0.1:3000']);
    try {
      allowedOrigins.add(new URL(config.webUrl).origin);
    } catch {
      // Ignore malformed custom webUrl
    }

    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !tab.url || tab.id === excludeTabId) continue;
      let tabOrigin: string;
      try {
        tabOrigin = new URL(tab.url).origin;
      } catch {
        continue;
      }
      if (allowedOrigins.has(tabOrigin)) {
        await chrome.tabs
          .sendMessage(tab.id, {
            type: 'BROADCAST_STATE_CHANGED',
            activeFocus: active,
          })
          .catch(() => undefined);
      }
    }
  } catch {
    // Best-effort UI notification
  }
}

export async function applyFocusState(
  active: ActiveFocus | null,
  options: { broadcastToTabs?: boolean; excludeTabId?: number } = {},
): Promise<void> {
  await setActiveFocusStorage(active);
  await chrome.alarms.clear(ALARM_FOCUS_END);
  await chrome.alarms.clear(ALARM_BADGE_TICK);

  if (!active) {
    await replaceDynamicRules([]);
    await updateBadge(null);
    if (options.broadcastToTabs) {
      await broadcastToWebTabs(null, options.excludeTabId);
    }
    return;
  }

  const endsAtMs = new Date(active.session.ends_at).getTime();
  if (endsAtMs <= Date.now()) {
    await setActiveFocusStorage(null);
    await replaceDynamicRules([]);
    await updateBadge(null);
    if (options.broadcastToTabs) {
      await broadcastToWebTabs(null, options.excludeTabId);
    }
    return;
  }

  await replaceDynamicRules(active.blockedDomains);
  await redirectOpenBlockedTabs(active.blockedDomains);
  await updateBadge(active);

  // Local-only timers: exact end alarm + 1-min local badge refresh (0 network calls)
  await chrome.alarms.create(ALARM_FOCUS_END, { when: endsAtMs });
  await chrome.alarms.create(ALARM_BADGE_TICK, { periodInMinutes: 1 });

  if (options.broadcastToTabs) {
    await broadcastToWebTabs(active, options.excludeTabId);
  }
}

export async function syncWithBackend(): Promise<ActiveFocus | null> {
  const auth = await getAuth();
  if (!auth) {
    await applyFocusState(null);
    return null;
  }

  try {
    const active = await extensionApi.getActiveFocus();
    await applyFocusState(active);
    return active;
  } catch (error) {
    console.warn('[Focus Hours] Sync with backend failed:', error);
    return getActiveFocusStorage();
  }
}

async function ensureIdleSyncAlarm(): Promise<void> {
  // Always recreate on install/startup so updated interval takes effect cleanly
  await chrome.alarms.clear(ALARM_SYNC);
  await chrome.alarms.create(ALARM_SYNC, { periodInMinutes: IDLE_SYNC_INTERVAL_MINUTES });
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureIdleSyncAlarm();
  void syncWithBackend();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureIdleSyncAlarm();
  void syncWithBackend();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_SYNC) {
    // Skip network sync when signed out or already tracking an unexpired local focus session
    void (async () => {
      const [auth, current] = await Promise.all([getAuth(), getActiveFocusStorage()]);
      if (!auth) return;
      if (current && new Date(current.session.ends_at).getTime() > Date.now()) {
        return;
      }
      const next = await syncWithBackend();
      if (next) {
        await broadcastToWebTabs(next);
      }
    })();
    return;
  }

  if (alarm.name === ALARM_BADGE_TICK) {
    void getActiveFocusStorage().then((active) => updateBadge(active));
    return;
  }

  if (alarm.name === ALARM_FOCUS_END) {
    void (async () => {
      const prev = await getActiveFocusStorage();
      await applyFocusState(null, { broadcastToTabs: true });
      try {
        await extensionApi.stopFocus('completed');
      } catch {
        // Backend auto-completes on next read if already expired
      }
      if (prev) {
        chrome.notifications.create({
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icon128.png'),
          title: 'Focus session complete!',
          message: `Great work focusing on "${prev.card.title}". Blocked sites are now unlocked.`,
        });
      }
    })();
  }
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, sendResponse) => {
  void (async () => {
    try {
      switch (message.type) {
        case 'GET_STATE': {
          const [config, auth, activeFocus] = await Promise.all([
            getConfig(),
            getAuth(),
            getActiveFocusStorage(),
          ]);
          sendResponse({ ok: true, state: { config, auth, activeFocus } });
          return;
        }
        case 'SYNC_NOW': {
          const activeFocus = await syncWithBackend();
          sendResponse({ ok: true, activeFocus });
          return;
        }
        case 'APPLY_FOCUS_STATE': {
          const auth = await getAuth();
          if (!auth) {
            await applyFocusState(null);
            sendResponse({ ok: true, activeFocus: null });
            return;
          }
          const parsed = activeFocusSchema.nullable().safeParse(message.activeFocus);
          if (!parsed.success) {
            // Fallback to authoritative sync if payload shape differs
            const activeFocus = await syncWithBackend();
            sendResponse({ ok: true, activeFocus });
            return;
          }
          await applyFocusState(parsed.data, {
            broadcastToTabs: true,
            excludeTabId: sender.tab?.id,
          });
          sendResponse({ ok: true, activeFocus: parsed.data });
          return;
        }
        case 'START_FOCUS': {
          const activeFocus = await extensionApi.startFocus(
            message.cardId,
            message.durationMinutes,
          );
          await applyFocusState(activeFocus, { broadcastToTabs: true });
          sendResponse({ ok: true, activeFocus });
          return;
        }
        case 'STOP_FOCUS': {
          await extensionApi.stopFocus(message.outcome);
          await applyFocusState(null, { broadcastToTabs: true });
          sendResponse({ ok: true });
          return;
        }
        case 'LOGOUT': {
          await extensionApi.logout();
          await applyFocusState(null, { broadcastToTabs: true });
          sendResponse({ ok: true });
          return;
        }
      }
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : 'Extension action failed',
      });
    }
  })();

  return true;
});
