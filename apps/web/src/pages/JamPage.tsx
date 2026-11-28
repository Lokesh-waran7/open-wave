import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Crown, LogOut, Pause, Play, Radio, Users } from 'lucide-react';
import { LicenseBadge } from '@music/ui';
import { ApiClientError, useAuthStore } from '@music/api-client';
import { useJamStore, usePlayerStore } from '@music/player';
import { apiClient } from '../api';

export function JamPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);

  const jamState = useJamStore((s) => s.jamState);
  const connectionStatus = useJamStore((s) => s.connectionStatus);
  const participantId = useJamStore((s) => s.participantId);
  const lastNotice = useJamStore((s) => s.lastNotice);
  const connectSession = useJamStore((s) => s.connectSession);
  const disconnect = useJamStore((s) => s.disconnect);

  const [displayName, setDisplayName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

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
    const pid = participantId ?? undefined;
    disconnect();
    await apiClient.leaveJam(code, pid).catch(() => undefined);
  };

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (jamState) {
    const shareUrl = `${window.location.origin}/jam/${jamState.code}`;
    return (
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
              Jam Session · {connectionStatus}
            </span>
            <h1 className="mt-1 text-3xl font-bold tracking-wider">{jamState.code}</h1>
            {lastNotice && <p className="mt-1 text-xs text-slate-500">{lastNotice}</p>}
          </div>
          <button
            type="button"
            onClick={() => void handleLeave()}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-500 hover:bg-rose-500/20"
          >
            <LogOut className="h-4 w-4" />
            <span>Leave Jam</span>
          </button>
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
              {jamState.currentTrack && (
                <button
                  type="button"
                  onClick={() => usePlayerStore.getState().togglePlay()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600"
                >
                  {jamState.status === 'PLAYING' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{jamState.status === 'PLAYING' ? 'Pause' : 'Play'}</span>
                </button>
              )}
            </div>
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
                  {p.isHost && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
                      <Crown className="h-3 w-3" />
                      Host
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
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
