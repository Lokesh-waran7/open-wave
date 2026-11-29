import { ExternalLink } from 'lucide-react';
import { formatSourceLabel, inferLicenseLabel, type TrackSource } from '@music/utils';

export interface LicenseBadgeProps {
  source: TrackSource;
  licenseType: string;
  licenseUrl: string;
  compact?: boolean;
}

export function LicenseBadge({ source, licenseType, licenseUrl, compact = false }: LicenseBadgeProps) {
  const safeUrl = (licenseUrl ?? '').trim();
  const hasValidUrl = safeUrl.startsWith('https://') || safeUrl.startsWith('http://');
  const displayLicense = inferLicenseLabel(safeUrl, licenseType);
  const showBadge = hasValidUrl && displayLicense.length > 0 && displayLicense !== 'License';

  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] leading-none text-slate-600 dark:text-slate-400 sm:text-xs">
      {!compact && (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {formatSourceLabel(source)}
        </span>
      )}
      {!compact && showBadge && <span aria-hidden="true">·</span>}
      {showBadge && (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-emerald-500/10 px-1 py-0.5 font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 sm:gap-1 sm:px-1.5"
          title={`License: ${displayLicense} (${formatSourceLabel(source)})`}
        >
          <span>{displayLicense}</span>
          <ExternalLink className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" aria-hidden="true" />
        </a>
      )}
    </span>
  );
}
