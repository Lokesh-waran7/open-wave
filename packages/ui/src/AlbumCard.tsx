import { Music } from 'lucide-react';
import type { AlbumSummary } from '@music/utils';

export interface AlbumCardProps {
  album: AlbumSummary;
  onSelect: (albumId: string) => void;
}

export function AlbumCard({ album, onSelect }: AlbumCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(album.id)}
      className="group flex w-full flex-col rounded-xl bg-slate-100/80 p-2.5 text-left transition-colors hover:bg-slate-200/80 dark:bg-slate-800/60 dark:hover:bg-slate-800 sm:p-3"
    >
      <div className="aspect-square w-full overflow-hidden rounded-lg bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900">
        {album.coverUrl ? (
          <img
            src={album.coverUrl}
            alt={album.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Music className="h-10 w-10 text-slate-400" aria-hidden="true" />
          </div>
        )}
      </div>
      <span className="mt-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
        {album.title}
      </span>
      <span className="truncate text-xs text-slate-600 dark:text-slate-400">
        {album.artistName}
      </span>
    </button>
  );
}
