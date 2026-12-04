const BRIDGE_CHANNEL = 'KANBAN_FOCUS_BRIDGE';

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as { channel?: string; type?: string } | null;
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
    chrome.runtime.sendMessage({ type: 'SYNC_NOW' }).catch(() => undefined);
  }
});
