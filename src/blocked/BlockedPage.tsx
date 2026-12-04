import { ArrowLeft, Flame, ShieldBan } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getActiveFocusStorage, getConfig } from '../shared/storage';
import {
  DEFAULT_CONFIG,
  type ActiveFocus,
  type ExtensionConfig,
  formatCountdown,
} from '../shared/types';

export function BlockedPage() {
  const [activeFocus, setActiveFocus] = useState<ActiveFocus | null>(null);
  const [config, setConfig] = useState<ExtensionConfig>(DEFAULT_CONFIG);
  const [remaining, setRemaining] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);

  const blockedSite =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('site') || 'this website'
      : 'this website';

  useEffect(() => {
    async function load(): Promise<void> {
      const [cfg, focus] = await Promise.all([getConfig(), getActiveFocusStorage()]);
      setConfig(cfg);
      setActiveFocus(focus);
    }
    void load();
  }, []);

  useEffect(() => {
    if (!activeFocus) return;
    const tick = () => {
      const diff = Math.ceil((new Date(activeFocus.session.ends_at).getTime() - Date.now()) / 1000);
      setRemaining(Math.max(0, diff));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeFocus]);

  async function handleEndEarly(): Promise<void> {
    setEnding(true);
    try {
      await chrome.runtime.sendMessage({ type: 'STOP_FOCUS', outcome: 'cancelled' });
      setActiveFocus(null);
      setConfirmEnd(false);
    } finally {
      setEnding(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-indigo-950/50 to-slate-950 p-6 text-slate-100">
      <div className="w-full max-w-lg rounded-3xl border border-indigo-500/30 bg-slate-900/90 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600/20 text-indigo-400">
          <ShieldBan className="h-7 w-7" />
        </div>

        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          {blockedSite} is blocked during Focus
        </p>

        {activeFocus ? (
          <>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
              Stay locked in — Go focus on:
            </h1>

            <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-950/80 p-5">
              <div className="flex items-center justify-center gap-2 text-indigo-300">
                <Flame className="h-5 w-5 text-amber-400" />
                <span className="text-lg font-bold text-white">{activeFocus.card.title}</span>
              </div>

              {activeFocus.card.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {activeFocus.card.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-indigo-950 px-2.5 py-0.5 text-xs font-medium text-indigo-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <p className="mt-4 font-mono text-4xl font-extrabold tracking-wider text-indigo-400">
                {formatCountdown(remaining)}
              </p>
              <p className="mt-1 text-xs text-slate-400">remaining in this focus session</p>
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <a
                href={`${config.webUrl}/board`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500"
              >
                <ArrowLeft className="h-4 w-4" />
                Go back to Focus Hours
              </a>

              {!confirmEnd ? (
                <button
                  type="button"
                  onClick={() => setConfirmEnd(true)}
                  className="text-xs font-medium text-slate-500 transition hover:text-slate-300"
                >
                  Need to stop focus early?
                </button>
              ) : (
                <div className="rounded-xl border border-rose-900/60 bg-rose-950/40 p-3">
                  <p className="text-xs text-rose-200">
                    End focus session early and unblock websites?
                  </p>
                  <div className="mt-2.5 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmEnd(false)}
                      className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200"
                    >
                      Keep Focusing
                    </button>
                    <button
                      type="button"
                      disabled={ending}
                      onClick={() => void handleEndEarly()}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                    >
                      {ending ? 'Stopping...' : 'Yes, End Focus'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="mt-4">
            <h1 className="text-xl font-bold text-white">Focus session ended</h1>
            <p className="mt-2 text-sm text-slate-400">
              Websites are unblocked again. You can head back to your board or continue browsing.
            </p>
            <a
              href={`${config.webUrl}/board`}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Open Focus Hours
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
