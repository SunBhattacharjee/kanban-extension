import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  KanbanSquare,
  Loader2,
  LogOut,
  Play,
  RefreshCw,
  Settings,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { extensionApi } from '../shared/api';
import { getAuth, getConfig, setConfig } from '../shared/storage';
import {
  DEFAULT_CONFIG,
  type ActiveFocus,
  type Board,
  type Card,
  type CardStatus,
  type ExtensionConfig,
  type StoredAuth,
  formatCountdown,
} from '../shared/types';

const STATUS_LABELS: Record<CardStatus, string> = {
  backlog: 'Backlog',
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

export function Popup() {
  const [config, setConfigState] = useState<ExtensionConfig>(DEFAULT_CONFIG);
  const [showSettings, setShowSettings] = useState(false);
  const [auth, setAuthState] = useState<StoredAuth | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<string>('');
  const [cards, setCards] = useState<Card[]>([]);
  const [activeFocus, setActiveFocus] = useState<ActiveFocus | null>(null);
  const [statusFilter, setStatusFilter] = useState<'active' | CardStatus>('active');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(0);

  const loadWorkspace = useCallback(async (boardIdOverride?: string) => {
    setError(null);
    const [boardList, syncRes] = await Promise.all([
      extensionApi.listBoards(),
      chrome.runtime.sendMessage({ type: 'SYNC_NOW' }) as Promise<{
        ok: boolean;
        activeFocus: ActiveFocus | null;
      }>,
    ]);

    setBoards(boardList);
    if (syncRes?.ok) {
      setActiveFocus(syncRes.activeFocus);
    }

    const nextBoardId =
      boardIdOverride ||
      boardList.find((b) => b.is_default)?.id ||
      boardList[0]?.id ||
      '';
    setSelectedBoardId(nextBoardId);

    if (nextBoardId) {
      const cardList = await extensionApi.listCards(nextBoardId);
      setCards(cardList);
    } else {
      setCards([]);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap(): Promise<void> {
      try {
        const [cfg, storedAuth] = await Promise.all([getConfig(), getAuth()]);
        if (!mounted) return;
        setConfigState(cfg);
        setAuthState(storedAuth);
        if (storedAuth) {
          await loadWorkspace();
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to connect to kanban-backend');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [loadWorkspace]);

  // Live 1s countdown while focus is active
  useEffect(() => {
    if (!activeFocus) {
      setRemaining(0);
      return;
    }
    const tick = () => {
      const diff = Math.ceil((new Date(activeFocus.session.ends_at).getTime() - Date.now()) / 1000);
      setRemaining(Math.max(0, diff));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeFocus]);

  async function handleSaveConfig(e: FormEvent): Promise<void> {
    e.preventDefault();
    await setConfig(config);
    setShowSettings(false);
    if (auth) {
      setLoading(true);
      try {
        await loadWorkspace(selectedBoardId || undefined);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to reach API');
      } finally {
        setLoading(false);
      }
    }
  }

  async function handleLogin(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const loggedIn = await extensionApi.login(email.trim(), password);
      setAuthState(loggedIn);
      setPassword('');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout(): Promise<void> {
    await chrome.runtime.sendMessage({ type: 'LOGOUT' });
    setAuthState(null);
    setActiveFocus(null);
    setCards([]);
    setBoards([]);
  }

  async function handleBoardChange(nextBoardId: string): Promise<void> {
    setSelectedBoardId(nextBoardId);
    setError(null);
    try {
      const cardList = await extensionApi.listCards(nextBoardId);
      setCards(cardList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load board cards');
    }
  }

  async function handleStartFocus(card: Card): Promise<void> {
    setError(null);
    setBusyCardId(card.id);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'START_FOCUS',
        cardId: card.id,
        durationMinutes: card.duration_minutes,
      })) as { ok: boolean; activeFocus?: ActiveFocus; error?: string };

      if (!res.ok || !res.activeFocus) {
        throw new Error(res.error || 'Could not start focus');
      }
      setActiveFocus(res.activeFocus);
      setCards((prev) =>
        prev.map((c) => (c.id === res.activeFocus!.card.id ? res.activeFocus!.card : c)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start focus');
    } finally {
      setBusyCardId(null);
    }
  }

  async function handleStopFocus(outcome: 'completed' | 'cancelled'): Promise<void> {
    setError(null);
    setStopping(true);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'STOP_FOCUS',
        outcome,
      })) as { ok: boolean; error?: string };
      if (!res.ok) throw new Error(res.error || 'Could not stop focus');
      setActiveFocus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not stop focus');
    } finally {
      setStopping(false);
    }
  }

  const visibleCards = useMemo(() => {
    return cards.filter((c) => {
      if (statusFilter === 'active') return c.status !== 'done';
      return c.status === statusFilter;
    });
  }, [cards, statusFilter]);

  return (
    <div className="flex min-h-[480px] w-[380px] flex-col bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <KanbanSquare className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold tracking-tight">Focus Hours</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void chrome.tabs.create({ url: `${config.webUrl}/board` })}
            title="Open Kanban Board"
            aria-label="Open Kanban Board"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ExternalLink className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="Server Settings"
            aria-label="Server Settings"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </button>
          {auth && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Sign Out"
              aria-label="Sign Out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Server URL Configuration Panel */}
      {showSettings && (
        <form
          onSubmit={handleSaveConfig}
          className="space-y-2.5 border-b border-slate-800 bg-slate-900/90 px-4 py-3"
        >
          <p className="text-xs font-semibold text-slate-300">Server Connection (MacBook / Mac Mini)</p>
          <div>
            <label htmlFor="ext-api-url" className="block text-[11px] text-slate-400">
              Backend API URL
            </label>
            <input
              id="ext-api-url"
              type="url"
              required
              value={config.apiUrl}
              onChange={(e) => setConfigState((prev) => ({ ...prev, apiUrl: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="ext-web-url" className="block text-[11px] text-slate-400">
              Web App URL
            </label>
            <input
              id="ext-web-url"
              type="url"
              required
              value={config.webUrl}
              onChange={(e) => setConfigState((prev) => ({ ...prev, webUrl: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Save URLs
          </button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="mx-4 mt-3 rounded-lg border border-rose-900/70 bg-rose-950/60 px-3 py-2 text-xs text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading...
        </div>
      ) : !auth ? (
        <form onSubmit={handleLogin} className="flex flex-1 flex-col justify-center gap-3 p-5">
          <div>
            <h1 className="text-base font-bold">Sign in to Focus Hours</h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Start focus on any Kanban card and automatically block distracting sites.
            </p>
          </div>
          <div>
            <label htmlFor="ext-email" className="mb-1 block text-xs font-medium text-slate-300">
              Email
            </label>
            <input
              id="ext-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="ext-pass" className="mb-1 block text-xs font-medium text-slate-300">
              Password
            </label>
            <input
              id="ext-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="mt-1 w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Sign In
          </button>
        </form>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Active Focus Card */}
          {activeFocus && (
            <section
              aria-label="Active focus session"
              className="m-3 rounded-xl border border-indigo-500/40 bg-gradient-to-br from-indigo-600/90 to-violet-700/90 p-3.5 text-white shadow-md"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-100">
                <span className="inline-flex items-center gap-1 uppercase tracking-wider">
                  <Flame className="h-3.5 w-3.5 text-amber-300" />
                  Focus Active
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5">
                  <ShieldAlert className="h-3 w-3" />
                  {activeFocus.blockedDomains.length} blocked
                </span>
              </div>

              <p className="mt-1.5 text-sm font-bold leading-snug">{activeFocus.card.title}</p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span
                  data-testid="popup-countdown"
                  className="rounded-lg bg-black/30 px-2.5 py-1 font-mono text-base font-bold"
                >
                  {formatCountdown(remaining)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={stopping}
                    onClick={() => void handleStopFocus('completed')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Done
                  </button>
                  <button
                    type="button"
                    disabled={stopping}
                    onClick={() => void handleStopFocus('cancelled')}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/25 disabled:opacity-60"
                  >
                    <Square className="h-3 w-3" />
                    Stop
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Board Selector & Filter Bar */}
          <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2">
            {boards.length > 0 && (
              <select
                aria-label="Board"
                value={selectedBoardId}
                onChange={(e) => void handleBoardChange(e.target.value)}
                className="flex-1 truncate rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-medium outline-none focus:border-indigo-500"
              >
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'active' | CardStatus)}
              className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-medium outline-none focus:border-indigo-500"
            >
              <option value="active">Open Cards</option>
              <option value="in_progress">In Progress</option>
              <option value="todo">To Do</option>
              <option value="backlog">Backlog</option>
              <option value="done">Done</option>
            </select>

            <button
              type="button"
              onClick={() => void loadWorkspace(selectedBoardId || undefined)}
              aria-label="Refresh cards"
              className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Card List */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {visibleCards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
                No cards in this view. Create cards in Focus Hours to start focusing!
              </div>
            ) : (
              visibleCards.map((card) => {
                const isThisFocused = activeFocus?.card.id === card.id;
                const disabled = Boolean(activeFocus) || busyCardId === card.id;

                return (
                  <div
                    key={card.id}
                    className={`rounded-xl border p-3 transition ${
                      isThisFocused
                        ? 'border-indigo-500 bg-indigo-950/30'
                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-100">
                          {card.title}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-medium text-slate-300">
                            {STATUS_LABELS[card.status]}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                            <Clock className="h-2.5 w-2.5" />
                            {card.duration_minutes}m
                          </span>
                          {card.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-indigo-950/80 px-1.5 py-0.5 text-indigo-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void handleStartFocus(card)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          isThisFocused
                            ? 'bg-indigo-600 text-white'
                            : 'bg-indigo-600 text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40'
                        }`}
                      >
                        {busyCardId === card.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3 fill-current" />
                        )}
                        {isThisFocused ? 'Active' : 'Focus'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
