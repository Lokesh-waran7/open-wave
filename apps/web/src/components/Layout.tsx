import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Home, Library, LogIn, LogOut, Moon, Radio, Search, Settings, Sun } from 'lucide-react';
import { FullPlayer, MiniPlayer } from '@music/ui';
import { useAuthStore } from '@music/api-client';
import { useJamStore, usePlayerStore } from '@music/player';
import type { PlayerStateSyncDto } from '@music/utils';
import { apiClient } from '../api';
import { SPOTIFY_BETA_ENABLED } from '../config/spotify';
import type { ThemeMode } from '../theme';

const SpotifyPlayerBar = SPOTIFY_BETA_ENABLED
  ? lazy(() => import('../spotify/SpotifyPlayerBar').then((m) => ({ default: m.SpotifyPlayerBar })))
  : null;

interface LayoutProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  resumePrompt: PlayerStateSyncDto | null;
  onAcceptResume: () => void;
  onDismissResume: () => void;
  children: ReactNode;
}

export function Layout({
  theme,
  onToggleTheme,
  resumePrompt,
  onAcceptResume,
  onDismissResume,
  children,
}: LayoutProps) {
  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playerMode = usePlayerStore((s) => s.mode);
  const playerStatus = usePlayerStore((s) => s.status);
  const jamState = useJamStore((s) => s.jamState);
  const connectionStatus = useJamStore((s) => s.connectionStatus);
  const syncQuality = useJamStore((s) => s.syncQuality);
  const lastNotice = useJamStore((s) => s.lastNotice);
  const setTrackInJam = useJamStore((s) => s.setTrack);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();

  const playingLocally = Boolean(
    jamState &&
      currentTrack &&
      (playerStatus === 'playing' || playerStatus === 'loading') &&
      (playerMode === 'solo' || jamState.currentTrack?.id !== currentTrack.id),
  );

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
    }`;

  const handleLogout = async () => {
    await apiClient.logout();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:flex-row">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 md:flex">
        <div>
          <Link to="/" className="flex items-center gap-2.5 px-2 py-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white">
              <Radio className="h-5 w-5" />
            </span>
            <div>
              <span className="block text-base font-bold leading-tight">OpenWave</span>
              <span className="block text-[11px] text-slate-500">
                {user ? user.displayName : 'Ad-Free · Guest Mode'}
              </span>
            </div>
          </Link>

          <nav className="mt-6 space-y-1" aria-label="Main navigation">
            <NavLink to="/" end className={navLinkClass}>
              <Home className="h-4 w-4" />
              <span>Home</span>
            </NavLink>
            <NavLink to="/search" className={navLinkClass}>
              <Search className="h-4 w-4" />
              <span>Search</span>
            </NavLink>
            <NavLink to="/library" className={navLinkClass}>
              <Library className="h-4 w-4" />
              <span>Library</span>
            </NavLink>
            <NavLink to="/jam" className={navLinkClass}>
              <Radio className="h-4 w-4" />
              <span>Jam</span>
            </NavLink>
            <NavLink to="/settings" className={navLinkClass}>
              <Settings className="h-4 w-4" />
              <span>Settings</span>
            </NavLink>
          </nav>

          <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
            {user ? (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" />
                <span>Log out</span>
              </button>
            ) : (
              <Link
                to="/login"
                className="flex items-center gap-2.5 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <LogIn className="h-4 w-4" />
                <span>Log in / Register</span>
              </Link>
            )}
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <span>{theme === 'dark' ? 'Dark Theme' : 'Light Theme'}</span>
            {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <div className="flex flex-wrap gap-x-3 gap-y-1 px-2">
            <Link to="/legal/terms" className="hover:underline">Terms</Link>
            <Link to="/legal/privacy" className="hover:underline">Privacy</Link>
            <Link to="/legal/takedown" className="hover:underline">Takedown</Link>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header — logo + persistent Jam chip when active */}
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950 md:hidden">
        <Link to="/" className="flex items-center gap-2 font-bold">
          <Radio className="h-5 w-5 text-emerald-500" />
          <span>OpenWave</span>
        </Link>
        {jamState && (
          <Link
            to="/jam"
            aria-label={`Active Jam ${jamState.code}`}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              connectionStatus === 'connected'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connectionStatus === 'connected' ? 'bg-emerald-500' : 'animate-pulse bg-amber-500'
              }`}
              aria-hidden="true"
            />
            {connectionStatus === 'connected' ? (
              <>
                <span className="tracking-wider">{jamState.code}</span>
                <span aria-hidden="true">·</span>
                <span>{jamState.participants.length}</span>
                <span aria-hidden="true">·</span>
                <span className="uppercase">{syncQuality}</span>
              </>
            ) : (
              <span>Reconnecting...</span>
            )}
          </Link>
        )}
      </header>

      {/* Main Content — generous bottom padding so the fixed MiniPlayer and mobile tab bar never hide the last item */}
      <main className={`min-w-0 flex-1 overflow-x-hidden px-4 py-5 sm:px-6 lg:px-8 ${currentTrack ? 'pb-40 md:pb-32' : 'pb-24 md:pb-16'}`}>
        <div className="mx-auto max-w-6xl">
          {jamState && (
            <Link
              to="/jam"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <span>
                {connectionStatus === 'connected' ? (
                  <>
                    In Jam · {jamState.participants.length} {jamState.participants.length === 1 ? 'person' : 'people'} ·{' '}
                    <span className="uppercase">{syncQuality}</span>
                  </>
                ) : (
                  'Reconnecting to Jam...'
                )}
              </span>
              <span className="tracking-wider">{jamState.code}</span>
            </Link>
          )}
          {playingLocally && currentTrack && (
            <div
              role="status"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-200"
            >
              <span className="font-medium">Playing locally, not in the Jam</span>
              <button
                type="button"
                onClick={() => setTrackInJam(currentTrack.id)}
                className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600"
              >
                Play in Jam
              </button>
            </div>
          )}
          {jamState && lastNotice && (
            <p role="status" className="mb-3 rounded-xl bg-slate-100 px-3 py-1.5 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              {lastNotice}
            </p>
          )}
          {resumePrompt && (
            <div
              role="status"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm"
            >
              <span>
                Resume where you left off? ({resumePrompt.queue.length} saved tracks)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onAcceptResume}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={onDismissResume}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
                >
                  Keep current
                </button>
              </div>
            </div>
          )}
          {children}
        </div>
        <footer className="mx-auto mt-12 flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 dark:border-slate-800 md:hidden">
          <span>OpenWave · Open-licensed music</span>
          <div className="flex gap-4">
            <Link to="/legal/terms" className="hover:underline">Terms</Link>
            <Link to="/legal/privacy" className="hover:underline">Privacy</Link>
            <Link to="/legal/takedown" className="hover:underline">Takedown</Link>
          </div>
        </footer>
      </main>

      <MiniPlayer onExpand={() => setFullPlayerOpen(true)} />
      {SpotifyPlayerBar && (
        <Suspense fallback={null}>
          <SpotifyPlayerBar />
        </Suspense>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 md:hidden"
      >
        {[
          { to: '/', label: 'Home', icon: Home, end: true },
          { to: '/search', label: 'Search', icon: Search, end: false },
          { to: '/library', label: 'Library', icon: Library, end: false },
          { to: '/jam', label: 'Jam', icon: Radio, end: false },
          { to: '/settings', label: 'Settings', icon: Settings, end: false },
        ].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <FullPlayer
        open={fullPlayerOpen}
        onClose={() => setFullPlayerOpen(false)}
        onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
      />
    </div>
  );
}
