const BRIDGE_CHANNEL = 'KANBAN_FOCUS_BRIDGE';

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as {
    channel?: string;
    type?: string;
    reason?: 'focus_start' | 'focus_stop' | 'blocklist_updated';
    activeFocus?: unknown;
  } | null;
  if (!data || data.channel !== BRIDGE_CHANNEL) return;

  if (data.type === 'KANBAN_EXTENSION_PING') {
    window.postMessage(
      {
        channel: BRIDGE_CHANNEL,
        type: 'KANBAN_EXTENSION_PONG',
        version: chrome.runtime.getManifest().version,
      },
      window.location.origin,
    );
    return;
  }

  if (data.type === 'KANBAN_FOCUS_SYNC') {
    // Direct state handoff avoids a redundant GET /api/v1/focus/active request
    if (
      (data.reason === 'focus_start' || data.reason === 'focus_stop') &&
      'activeFocus' in data
    ) {
      chrome.runtime
        .sendMessage({
          type: 'APPLY_FOCUS_STATE',
          activeFocus: data.activeFocus ?? null,
        })
        .catch(() => undefined);
      return;
    }

    chrome.runtime.sendMessage({ type: 'SYNC_NOW' }).catch(() => undefined);
  }
});

// Relay focus state changes originated in the extension popup/timer back to open web tabs
chrome.runtime.onMessage.addListener((message: { type?: string; activeFocus?: unknown }) => {
  if (message?.type === 'BROADCAST_STATE_CHANGED') {
    window.postMessage(
      {
        channel: BRIDGE_CHANNEL,
        type: 'KANBAN_EXTENSION_STATE_CHANGED',
        activeFocus: message.activeFocus ?? null,
      },
      window.location.origin,
    );
  }
});
