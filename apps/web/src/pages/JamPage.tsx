import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowDown, ArrowUp, AudioLines, Check, Copy, Crown, GripVertical, ListMusic, LogOut, MoreVertical, Music, Pause, Play, Plus, Power, Radio, Search, SkipBack, SkipForward, Trash2, UserX, Users, X } from 'lucide-react';
import { LicenseBadge } from '@music/ui';
import { ApiClientError, useAuthStore, useSearchQuery } from '@music/api-client';
import { useJamStore, usePlayerStore } from '@music/player';
import { apiClient, wsUrl } from '../api';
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
  const clearQueue = useJamStore((s) => s.clearQueue);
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
  const [confirmClear, setConfirmClear] = useState(false);
  const [openMenuItemId, setOpenMenuItemId] = useState<string | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);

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
      connectSession(session, token, wsUrl);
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
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (jamState) {
    const shareUrl = `${window.location.origin}/jam/${jamState.code}`;
    const isHost = participantId === jamState.hostId;
    const canControl = isHost || jamState.controlMode === 'EVERYONE';
    const suggestions = jamState.suggestions ?? [];
    return (
      <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-hidden">
        <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
              Jam Session · {connectionStatus === 'connected' ? `connected · Sync: ${syncQuality}` : 'Reconnecting...'}
            </span>
            <h1 className="mt-1 text-2xl font-bold tracking-wider sm:text-3xl">{jamState.code}</h1>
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

        <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
          {/* Now Playing in Jam */}
          <section className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 p-4 dark:border-slate-800 sm:p-5 md:col-span-2">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <span>Now Playing</span>
                  <span data-testid="jam-queue-version" className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] dark:bg-slate-800">
                    v{jamState.version}
                  </span>
                  <span>· {jamState.controlMode}</span>
                </div>
                {jamState.currentTrack ? (
                  <div className="mt-2 flex min-w-0 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900">
                      {jamState.currentTrack.coverUrl ? (
                        <img
                          src={jamState.currentTrack.coverUrl}
                          alt={jamState.currentTrack.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Music className="h-5 w-5 text-slate-400" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="line-clamp-2 break-words text-base font-bold leading-snug sm:text-xl">
                        {jamState.currentTrack.title}
                      </h2>
                      <p className="truncate text-sm text-slate-500">{jamState.currentTrack.artistName}</p>
                      <div className="mt-1.5 flex flex-wrap">
                        <LicenseBadge
                          source={jamState.currentTrack.source}
                          licenseType={jamState.currentTrack.licenseType}
                          licenseUrl={jamState.currentTrack.licenseUrl}
                          compact
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">No track selected yet.</p>
                )}
              </div>
              {jamState.currentTrack && (
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canControl}
                      onClick={() => usePlayerStore.getState().previous()}
                      aria-label="Previous track"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 p-2.5 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!canControl}
                      onClick={() => usePlayerStore.getState().togglePlay()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {jamState.status === 'PLAYING' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      <span>{jamState.status === 'PLAYING' ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canControl}
                      onClick={() => usePlayerStore.getState().next(false)}
                      aria-label="Next track"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 p-2.5 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                  </div>
                  {!canControl && (
                    <span className="text-[11px] text-slate-500">
                      {jamState.controlMode === 'HOST_ONLY'
                        ? 'Host Only mode: host controls playback'
                        : 'Suggest mode: suggest tracks below'}
                    </span>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Shared Queue */}
          <section className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 p-4 dark:border-slate-800 sm:p-5 md:col-span-2">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <ListMusic className="h-5 w-5 shrink-0 text-emerald-500" />
                <h2 className="truncate text-base font-semibold">Shared Queue ({jamState.queue.length})</h2>
              </div>
              {isHost && jamState.queue.length > 0 && (
                <div className="flex shrink-0 items-center gap-2">
                  {confirmClear ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          clearQueue();
                          setConfirmClear(false);
                        }}
                        className="min-h-[36px] rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-600"
                      >
                        Confirm clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="min-h-[36px] rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
                    >
                      Clear queue
                    </button>
                  )}
                </div>
              )}
            </div>

            {jamState.queue.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Queue is empty. Add tracks from Home or Search.</p>
            ) : (
              <div className="mt-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Up next</p>
                {jamState.queue.map((item, idx) => {
                  const track = item?.track;
                  if (!track) return null;
                  const isCurrent = jamState.currentTrack?.id === track.id;
                  const menuOpen = openMenuItemId === item.queueItemId;
                  const move = (delta: -1 | 1) => {
                    const target = idx + delta;
                    if (target < 0 || target >= jamState.queue.length) return;
                    const nextOrder = [...jamState.queue];
                    const [moved] = nextOrder.splice(idx, 1);
                    if (!moved) return;
                    nextOrder.splice(target, 0, moved);
                    reorderQueue(nextOrder.map((q) => q.queueItemId));
                    setOpenMenuItemId(null);
                  };
                  return (
                    <div
                      key={item.queueItemId}
                      data-testid="jam-queue-item"
                      draggable={canControl}
                      onDragStart={() => setDraggedItemId(item.queueItemId)}
                      onDragOver={(e) => {
                        if (canControl && draggedItemId && draggedItemId !== item.queueItemId) {
                          e.preventDefault();
                        }
                      }}
                      onDrop={() => {
                        if (!canControl || !draggedItemId || draggedItemId === item.queueItemId) return;
                        const fromIdx = jamState.queue.findIndex((q) => q.queueItemId === draggedItemId);
                        if (fromIdx < 0) return;
                        const nextOrder = [...jamState.queue];
                        const [moved] = nextOrder.splice(fromIdx, 1);
                        if (!moved) return;
                        nextOrder.splice(idx, 0, moved);
                        setDraggedItemId(null);
                        reorderQueue(nextOrder.map((q) => q.queueItemId));
                      }}
                      className={`rounded-xl px-2.5 py-2 text-sm ${
                        isCurrent
                          ? 'bg-emerald-500/15 ring-1 ring-emerald-500/30'
                          : 'bg-slate-100/70 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        {canControl && (
                          <span
                            aria-label={`Drag ${track.title}`}
                            className="hidden shrink-0 cursor-grab text-slate-400 sm:inline-flex"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={!canControl}
                          onClick={() => setTrack(track.id)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-default"
                        >
                          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900">
                            {track.coverUrl ? (
                              <img src={track.coverUrl} alt={track.title} className="h-full w-full object-cover" />
                            ) : (
                              <Music className="h-4 w-4 text-slate-400" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {isCurrent && (
                                <AudioLines
                                  className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                                  aria-label="Currently playing"
                                />
                              )}
                              <p className={`truncate font-medium ${isCurrent ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
                                {track.title}
                              </p>
                            </div>
                            <p className="truncate text-xs text-slate-500">
                              {track.artistName} · added by {item.addedByName}
                            </p>
                          </div>
                        </button>
                        {canControl && (
                          <div className="flex shrink-0 items-center">
                            <button
                              type="button"
                              onClick={() => setOpenMenuItemId(menuOpen ? null : item.queueItemId)}
                              aria-label={`Reorder options for ${track.title}`}
                              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromQueue(item.queueItemId)}
                              aria-label={`Remove ${track.title} from Jam queue`}
                              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                      {canControl && menuOpen && (
                        <div className="mt-2 flex items-center justify-end gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => move(-1)}
                            aria-label={`Move ${track.title} up`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-200 disabled:opacity-30 dark:border-slate-700 dark:hover:bg-slate-700"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                            <span>Move up</span>
                          </button>
                          <button
                            type="button"
                            disabled={idx === jamState.queue.length - 1}
                            onClick={() => move(1)}
                            aria-label={`Move ${track.title} down`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-200 disabled:opacity-30 dark:border-slate-700 dark:hover:bg-slate-700"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                            <span>Move down</span>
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
          <section className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 p-4 dark:border-slate-800 sm:p-5">
            <h2 className="text-base font-semibold">Invite Friends</h2>
            <p className="mt-1 text-xs text-slate-500">
              Share this code or link so others can listen in sync.
            </p>
            <div className="mt-4 flex min-w-0 items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Jam share link"
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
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
