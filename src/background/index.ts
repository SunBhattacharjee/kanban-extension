import { extensionApi } from '../shared/api';
import {
  getActiveFocusStorage,
  getAuth,
  getConfig,
  setActiveFocusStorage,
} from '../shared/storage';
import type { ActiveFocus, RuntimeMessage } from '../shared/types';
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

export async function applyFocusState(active: ActiveFocus | null): Promise<void> {
  await setActiveFocusStorage(active);
  await chrome.alarms.clear(ALARM_FOCUS_END);
  await chrome.alarms.clear(ALARM_BADGE_TICK);

  if (!active) {
    await replaceDynamicRules([]);
    await updateBadge(null);
    return;
  }

  const endsAtMs = new Date(active.session.ends_at).getTime();
  if (endsAtMs <= Date.now()) {
    await setActiveFocusStorage(null);
    await replaceDynamicRules([]);
    await updateBadge(null);
    return;
  }

  await replaceDynamicRules(active.blockedDomains);
  await redirectOpenBlockedTabs(active.blockedDomains);
  await updateBadge(active);

  await chrome.alarms.create(ALARM_FOCUS_END, { when: endsAtMs });
  await chrome.alarms.create(ALARM_BADGE_TICK, { periodInMinutes: 1 });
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
    console.warn('[FocusKanban] Sync with backend failed:', error);
    return getActiveFocusStorage();
  }
}

async function ensureSyncAlarm(): Promise<void> {
  const existing = await chrome.alarms.get(ALARM_SYNC);
  if (!existing) {
    await chrome.alarms.create(ALARM_SYNC, { periodInMinutes: 1 });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureSyncAlarm();
  void syncWithBackend();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureSyncAlarm();
  void syncWithBackend();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_SYNC) {
    void syncWithBackend();
    return;
  }

  if (alarm.name === ALARM_BADGE_TICK) {
    void getActiveFocusStorage().then((active) => updateBadge(active));
    return;
  }

  if (alarm.name === ALARM_FOCUS_END) {
    void (async () => {
      const prev = await getActiveFocusStorage();
      await applyFocusState(null);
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

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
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
        case 'START_FOCUS': {
          const activeFocus = await extensionApi.startFocus(
            message.cardId,
            message.durationMinutes,
          );
          await applyFocusState(activeFocus);
          sendResponse({ ok: true, activeFocus });
          return;
        }
        case 'STOP_FOCUS': {
          await extensionApi.stopFocus(message.outcome);
          await applyFocusState(null);
          sendResponse({ ok: true });
          return;
        }
        case 'LOGOUT': {
          await extensionApi.logout();
          await applyFocusState(null);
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
