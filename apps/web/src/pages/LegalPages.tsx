import { useSearchParams } from 'react-router-dom';

function LegalNotice({ title, body }: { title: string; body: string }) {
  return (
    <article className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
        Placeholder document: Final legal text will be reviewed and published before public launch.
      </div>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{body}</p>
    </article>
  );
}

export function TermsPage() {
  return (
    <LegalNotice
      title="Terms of Service"
      body="OpenWave streams openly licensed music from Jamendo, Audius, Internet Archive, Free Music Archive, and authorized artist uploads. All audio remains subject to its respective Creative Commons or artist license."
    />
  );
}

export function PrivacyPage() {
  return (
    <LegalNotice
      title="Privacy Policy"
      body="Guest listeners can browse and stream without creating an account; queue, likes, volume, and theme preferences stay in your browser. If you create an account, we store your email, display name, BCrypt password hash, playlists, likes, follows, and synced queue. When you delete your account (DELETE /api/v1/me), all personal account data, playlists, likes, follows, refresh tokens, and saved queue are permanently deleted, and any play_history rows are anonymized by setting user_id to NULL. If you use the optional Spotify private-beta connection for search or Web Playback SDK playback, OAuth access tokens and Spotify metadata stay strictly in browser memory only and are never stored in cookies, localStorage, or OpenWave's database."
    />
  );
}

export function TakedownPage() {
  const [searchParams] = useSearchParams();
  const trackId = searchParams.get('trackId') ?? '';
  const trackTitle = searchParams.get('title') ?? '';

  return (
    <article className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">Copyright & Takedown Policy</h1>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        OpenWave only indexes and streams audio with verified Creative Commons or Public Domain
        licenses. If you are a rights holder or believe any track or artwork infringes copyright or
        carries an inaccurate license, you can request immediate removal.
      </p>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">How to Request Removal</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-300">
          <li>
            Click the <strong>Report</strong> (flag) button on the track row to capture its Track ID,
            or copy the Track ID from the track URL.
          </li>
          <li>
            Include your full name, contact email, the Track ID, the original source/URL, and a brief
            statement or proof of rights/authorization.
          </li>
          <li>
            Send the takedown notice to the site administrator or open a takedown issue in the
            project repository. Once marked <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">REMOVED</code>,
            the track is immediately excluded from all home lists, search results, playlists, play
            history, saved queues, and Jam rooms.
          </li>
        </ol>
      </section>

      {trackId && (
        <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
          <p className="font-semibold text-emerald-800 dark:text-emerald-200">
            Selected Track for Report
          </p>
          <p className="mt-1 text-slate-700 dark:text-slate-300">
            {trackTitle ? <><strong>Title:</strong> {trackTitle}<br /></> : null}
            <strong>Track ID:</strong> <code className="font-mono">{trackId}</code>
          </p>
        </section>
      )}
    </article>
  );
}
