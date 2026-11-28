import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Home, Library, LogIn, LogOut, Moon, Radio, Search, Settings, Sun } from 'lucide-react';
import { FullPlayer, MiniPlayer } from '@music/ui';
import { useAuthStore } from '@music/api-client';
import { useJamStore, usePlayerStore } from '@music/player';
import type { PlayerStateSyncDto } from '@music/utils';
import { apiClient } from '../api';
import type { ThemeMode } from '../theme';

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
  const jamState = useJamStore((s) => s.jamState);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();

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
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:flex-row">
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

      {/* Mobile Top Header */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950 md:hidden">
        <Link to="/" className="flex items-center gap-2 font-bold">
          <Radio className="h-5 w-5 text-emerald-500" />
          <span>OpenWave</span>
        </Link>
        <div className="flex items-center gap-1.5">
          <Link to="/search" aria-label="Search" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Search className="h-5 w-5" />
          </Link>
          <Link to="/library" aria-label="Library" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Library className="h-5 w-5" />
          </Link>
          <Link to="/jam" aria-label="Jam" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Radio className="h-5 w-5" />
          </Link>
          <Link to="/settings" aria-label="Settings" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Settings className="h-5 w-5" />
          </Link>
          {user ? (
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Log out"
              className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <LogOut className="h-5 w-5" />
            </button>
          ) : (
            <Link to="/login" aria-label="Log in" className="rounded-lg p-2 text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <LogIn className="h-5 w-5" />
            </Link>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Main Content — generous bottom padding so the fixed MiniPlayer never hides the last item */}
      <main className={`flex-1 px-4 py-6 sm:px-6 lg:px-8 ${currentTrack ? 'pb-36 sm:pb-32' : 'pb-16'}`}>
        <div className="mx-auto max-w-6xl">
          {jamState && (
            <Link
              to="/jam"
              className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <span>In a Jam with {jamState.participants.length} {jamState.participants.length === 1 ? 'person' : 'people'}</span>
              <span className="tracking-wider">{jamState.code}</span>
            </Link>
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
      <FullPlayer
        open={fullPlayerOpen}
        onClose={() => setFullPlayerOpen(false)}
        onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
      />
    </div>
  );
}
