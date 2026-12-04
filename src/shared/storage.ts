import { DEFAULT_CONFIG, type ActiveFocus, type ExtensionConfig, type StoredAuth } from './types';

const KEYS = {
  config: 'fk_config',
  auth: 'fk_auth',
  activeFocus: 'fk_active_focus',
} as const;

export async function getConfig(): Promise<ExtensionConfig> {
  const res = await chrome.storage.local.get(KEYS.config);
  const stored = res[KEYS.config] as Partial<ExtensionConfig> | undefined;
  return {
    apiUrl: (stored?.apiUrl || DEFAULT_CONFIG.apiUrl).replace(/\/+$/, ''),
    webUrl: (stored?.webUrl || DEFAULT_CONFIG.webUrl).replace(/\/+$/, ''),
  };
}

export async function setConfig(config: ExtensionConfig): Promise<void> {
  await chrome.storage.local.set({
    [KEYS.config]: {
      apiUrl: config.apiUrl.trim().replace(/\/+$/, '') || DEFAULT_CONFIG.apiUrl,
      webUrl: config.webUrl.trim().replace(/\/+$/, '') || DEFAULT_CONFIG.webUrl,
    },
  });
}

export async function getAuth(): Promise<StoredAuth | null> {
  const res = await chrome.storage.local.get(KEYS.auth);
  return (res[KEYS.auth] as StoredAuth | null | undefined) ?? null;
}

export async function setAuth(auth: StoredAuth | null): Promise<void> {
  if (!auth) {
    await chrome.storage.local.remove(KEYS.auth);
    return;
  }
  await chrome.storage.local.set({ [KEYS.auth]: auth });
}

export async function getActiveFocusStorage(): Promise<ActiveFocus | null> {
  const res = await chrome.storage.local.get(KEYS.activeFocus);
  return (res[KEYS.activeFocus] as ActiveFocus | null | undefined) ?? null;
}

export async function setActiveFocusStorage(activeFocus: ActiveFocus | null): Promise<void> {
  if (!activeFocus) {
    await chrome.storage.local.remove(KEYS.activeFocus);
    return;
  }
  await chrome.storage.local.set({ [KEYS.activeFocus]: activeFocus });
}
