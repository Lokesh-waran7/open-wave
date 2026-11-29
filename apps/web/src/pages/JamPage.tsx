import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowDown, ArrowUp, Check, Copy, Crown, ListMusic, LogOut, Pause, Play, Plus, Power, Radio, Search, SkipBack, SkipForward, Trash2, UserX, Users, X } from 'lucide-react';
import { LicenseBadge } from '@music/ui';
import { ApiClientError, useAuthStore, useSearchQuery } from '@music/api-client';
import { useJamStore, usePlayerStore } from '@music/player';
import { apiClient } from '../api';
import { JamDebugPanel } from '../components/JamDebugPanel';

export function JamPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);

  const jamState = useJamStore((s) => s.jamState);
  const connectionStatus = useJamStore((s) => s.connectionStatus);
  const syncQuality = useJamStore((s) => s.syncQuality);
  const participantId = useJamStore((s) => s.participantId);
  const guestToken = useJamStore((s) => s.guestToken);
  const lastNotice = useJamStore((s) => s.lastNotice);
  const connectSession = useJamStore((s) => s.connectSession);
  const disconnect = useJamStore((s) => s.disconnect);
  const setTrack = useJamStore((s) => s.setTrack);
  const removeFromQueue = useJamStore((s) => s.removeFromQueue);
  const reorderQueue = useJamStore((s) => s.reorderQueue);
  const setControlMode = useJamStore((s) => s.setControlMode);
  const suggestTrack = useJamStore((s) => s.suggestTrack);
  const approveSuggestion = useJamStore((s) => s.approveSuggestion);
  const rejectSuggestion = useJamStore((s) => s.rejectSuggestion);
  const removeParticipant = useJamStore((s) => s.removeParticipant);
  const endJam = useJamStore((s) => s.endJam);

  const [displayName, setDisplayName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [suggestQuery, setSuggestQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const suggestSearch = useSearchQuery(suggestQuery.trim(), 0, 5, apiClient);

  const handleStartJam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const session = await apiClient.createJam({
        displayName: user ? undefined : displayName.trim(),
        initialTrackId: currentTrack?.id,
        queueTrackIds: queue.map((t) => t.id),
      });
      const token = session.guestToken ?? accessToken ?? '';
      connectSession(session, token);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not start Jam');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!jamState) return;
    const code = jamState.code;
    const token = guestToken ?? undefined;
    disconnect();
    await apiClient.leaveJam(code, token).catch(() => undefined);
  };

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (jamState) {
    const shareUrl = `${window.location.origin}/jam/${jamState.code}`;
    const isHost = participantId === jamState.hostId;
    const canControl = isHost || jamState.controlMode === 'EVERYONE';
    const suggestions = jamState.suggestions ?? [];
    return (
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
              Jam Session · {connectionStatus} · Sync: {syncQuality}
            </span>
            <h1 className="mt-1 text-3xl font-bold tracking-wider">{jamState.code}</h1>
            {lastNotice && <p className="mt-1 text-xs text-slate-500">{lastNotice}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isHost && (
              <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 p-1 text-xs dark:border-slate-700 dark:bg-slate-900">
                {(['HOST_ONLY', 'SUGGEST', 'EVERYONE'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setControlMode(mode)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                      jamState.controlMode === mode
                        ? 'bg-emerald-500 text-white'
                        : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {mode === 'HOST_ONLY' ? 'Host Only' : mode === 'SUGGEST' ? 'Suggest' : 'Everyone'}
                  </button>
                ))}
              </div>
            )}
            {isHost && (
              <button
                type="button"
                onClick={() => endJam()}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-500 bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-600"
              >
                <Power className="h-4 w-4" />
                <span>End Jam</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleLeave()}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-500 hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
              <span>Leave Jam</span>
            </button>
          </div>
        </header>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Now Playing in Jam */}
          <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Now Playing (v{jamState.version} · {jamState.controlMode})
                </span>
                {jamState.currentTrack ? (
                  <>
                    <h2 className="mt-1 text-xl font-bold">{jamState.currentTrack.title}</h2>
                    <p className="text-sm text-slate-500">{jamState.currentTrack.artistName}</p>
                    <div className="mt-1.5">
                      <LicenseBadge
                        source={jamState.currentTrack.source}
                        licenseType={jamState.currentTrack.licenseType}
                        licenseUrl={jamState.currentTrack.licenseUrl}
                      />
                    </div>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">No track selected yet.</p>
                )}
              </div>
              {jamState.currentTrack && canControl && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => usePlayerStore.getState().previous()}
                    aria-label="Previous track"
                    className="rounded-xl border border-slate-300 p-2.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => usePlayerStore.getState().togglePlay()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600"
                  >
                    {jamState.status === 'PLAYING' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    <span>{jamState.status === 'PLAYING' ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => usePlayerStore.getState().next(false)}
                    aria-label="Next track"
                    className="rounded-xl border border-slate-300 p-2.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Shared Queue */}
          <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800 md:col-span-2">
            <div className="flex items-center gap-2">
              <ListMusic className="h-5 w-5 text-emerald-500" />
              <h2 className="text-base font-semibold">Shared Queue ({jamState.queue.length})</h2>
            </div>
            {jamState.queue.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Queue is empty. Add tracks from Home or Search.</p>
            ) : (
              <div className="mt-3 space-y-1.5">
                {jamState.queue.map((track, idx) => {
                  const isCurrent = jamState.currentTrack?.id === track.id;
                  const move = (delta: -1 | 1) => {
                    const target = idx + delta;
                    if (target < 0 || target >= jamState.queue.length) return;
                    const nextOrder = [...jamState.queue];
                    const [moved] = nextOrder.splice(idx, 1);
                    if (!moved) return;
                    nextOrder.splice(target, 0, moved);
                    reorderQueue(nextOrder.map((t) => t.id));
                  };
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ${
                        isCurrent
                          ? 'bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100/70 dark:bg-slate-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!canControl}
                        onClick={() => setTrack(track.id)}
                        className="min-w-0 flex-1 text-left disabled:cursor-default"
                      >
                        <p className="truncate">{track.title}</p>
                        <p className="truncate text-xs text-slate-500">{track.artistName}</p>
                      </button>
                      {canControl && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => move(-1)}
                            aria-label={`Move ${track.title} up`}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-700"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === jamState.queue.length - 1}
                            onClick={() => move(1)}
                            aria-label={`Move ${track.title} down`}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-700"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromQueue(track.id)}
                            aria-label={`Remove ${track.title} from Jam queue`}
                            className="rounded p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Share & QR */}
          <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <h2 className="text-base font-semibold">Invite Friends</h2>
            <p className="mt-1 text-xs text-slate-500">
              Share this code or link so others can listen in sync.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Jam share link"
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => void handleCopy(shareUrl)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="mt-5 flex justify-center rounded-xl bg-white p-4">
              <QRCodeSVG value={shareUrl} size={156} />
            </div>
          </section>

          {/* Pending Suggestions (SUGGEST mode) */}
          {(jamState.controlMode === 'SUGGEST' || suggestions.length > 0) && (
            <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800 md:col-span-2">
              <h2 className="text-base font-semibold">
                Track Suggestions ({suggestions.length})
              </h2>
              {!isHost && jamState.controlMode === 'SUGGEST' && (
                <div className="mt-3 space-y-2">
                  <div className="relative max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={suggestQuery}
                      onChange={(e) => setSuggestQuery(e.target.value)}
                      placeholder="Search tracks to suggest..."
                      aria-label="Search tracks to suggest"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  {suggestQuery.trim().length > 0 && suggestSearch.data && (
                    <div className="space-y-1">
                      {suggestSearch.data.tracks.items.map((t) => (
                        <div
                          key={`suggest-res-${t.id}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/70 px-3 py-2 text-sm dark:bg-slate-800/50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{t.title}</p>
                            <p className="truncate text-xs text-slate-500">{t.artistName}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              suggestTrack(t.id);
                              setSuggestQuery('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-600"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Suggest</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {suggestions.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">
                  Listeners can suggest tracks for the host to approve.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {suggestions.map((s) => (
                    <div
                      key={s.suggestionId}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-100/70 px-3 py-2 text-sm dark:bg-slate-800/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{s.track.title}</p>
                        <p className="truncate text-xs text-slate-500">
                          {s.track.artistName} · Suggested by {s.suggestedByName}
                        </p>
                      </div>
                      {isHost && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => approveSuggestion(s.suggestionId)}
                            aria-label={`Approve ${s.track.title}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-600"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectSuggestion(s.suggestionId)}
                            aria-label={`Reject ${s.track.title}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Participants */}
          <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-500" />
              <h2 className="text-base font-semibold">
                Participants ({jamState.participants.length}/20)
              </h2>
            </div>
            <ul className="mt-4 space-y-2">
              {jamState.participants.map((p) => (
                <li
                  key={p.participantId}
                  className="flex items-center justify-between rounded-xl bg-slate-100/80 px-3 py-2 text-sm dark:bg-slate-800/60"
                >
                  <span className="font-medium">
                    {p.displayName}
                    {p.participantId === participantId && (
                      <span className="ml-1.5 text-xs text-slate-500">(You)</span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    {p.isHost && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
                        <Crown className="h-3 w-3" />
                        Host
                      </span>
                    )}
                    {isHost && !p.isHost && (
                      <button
                        type="button"
                        onClick={() => removeParticipant(p.participantId)}
                        aria-label={`Remove ${p.displayName}`}
                        title="Remove participant"
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <UserX className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {import.meta.env.DEV && <JamDebugPanel />}
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Jam — Listen Together</h1>
        <p className="mt-1 text-sm text-slate-500">
          Start a shared session or join with a 6-character code.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-rose-500/10 px-4 py-2.5 text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <form onSubmit={handleStartJam} className="space-y-4 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Radio className="h-5 w-5 text-emerald-500" />
            <h2 className="text-base font-semibold">Start a Jam</h2>
          </div>
          {!user && (
            <div>
              <label htmlFor="jam-host-name" className="block text-xs font-medium text-slate-500">
                Your display name
              </label>
              <input
                id="jam-host-name"
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Alex"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={busy || (!user && displayName.trim().length < 2)}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {busy ? 'Starting...' : 'Start Jam'}
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = joinCode.trim().toUpperCase();
            if (clean.length === 6) navigate(`/jam/${clean}`);
          }}
          className="space-y-4 rounded-2xl border border-slate-200 p-5 dark:border-slate-800"
        >
          <h2 className="text-base font-semibold">Join with Code</h2>
          <div>
            <label htmlFor="jam-join-code" className="block text-xs font-medium text-slate-500">
              6-character code
            </label>
            <input
              id="jam-join-code"
              type="text"
              required
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="K7P2QX"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm uppercase tracking-widest dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={joinCode.trim().length !== 6}
            className="w-full rounded-xl border border-slate-300 py-2.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Preview &amp; Join
          </button>
        </form>
      </div>
    </div>
  );
}
