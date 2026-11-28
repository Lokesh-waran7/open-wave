import { usePlayerStore } from '@music/player';
import type { ThemeMode } from '../theme';

interface SettingsPageProps {
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
}

export function SettingsPage({ theme, onSetTheme }: SettingsPageProps) {
  const queueLength = usePlayerStore((s) => s.queue.length);
  const clearQueue = usePlayerStore((s) => s.clearQueue);

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <h2 className="text-base font-semibold">Appearance</h2>
        <p className="mt-1 text-sm text-slate-500">Choose your preferred color theme.</p>
        <div className="mt-4 flex gap-3">
          {(['dark', 'light'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onSetTheme(option)}
              className={`rounded-xl px-4 py-2 text-sm font-medium capitalize ${
                theme === option
                  ? 'bg-emerald-500 text-white'
                  : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <h2 className="text-base font-semibold">Guest Mode &amp; Local Queue</h2>
        <p className="mt-1 text-sm text-slate-500">
          Your playback queue, position, and volume are saved locally in your browser without an account.
        </p>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-slate-600 dark:text-slate-300">
            Tracks in queue: <strong>{queueLength}</strong>
          </span>
          <button
            type="button"
            onClick={clearQueue}
            disabled={queueLength === 0}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Clear Queue
          </button>
        </div>
      </section>
    </div>
  );
}
