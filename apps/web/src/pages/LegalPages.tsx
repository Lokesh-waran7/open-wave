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
      body="Guest listeners can browse and stream without creating an account. Playback queue, volume, and theme preferences are stored locally in your browser."
    />
  );
}

export function TakedownPage() {
  return (
    <LegalNotice
      title="Copyright &amp; Takedown Policy"
      body="If you believe a track or artwork infringes your copyright or misstates its license, please submit a takedown request with the track ID, your contact details, and proof of rights. Moderation and removal tools will be completed in Phase 6."
    />
  );
}
