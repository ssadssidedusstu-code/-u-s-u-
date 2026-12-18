import { useState } from 'react';
import {
  ExternalLink,
  ListMusic,
  Music2,
  Pause,
  Play,
  Plus,
  SkipForward,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { ClientWsMessage, RoomMusicState } from '../../shared/types.ts';
import { extractYouTubeVideoId } from '../../shared/types.ts';

interface YouTubeMusicPlayerProps {
  open: boolean;
  roomId: string;
  music: RoomMusicState;
  onClose: () => void;
  onSend: (msg: ClientWsMessage) => void;
  onToast: (message: string) => void;
}

const STARTER_PLAYLIST = [
  {
    title: 'Lofi Hip Hop Radio — Beats to Relax/Study',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    vibe: 'Lofi',
  },
  {
    title: 'Chill Synthwave Radio — Night Drive',
    url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    vibe: 'Synth',
  },
  {
    title: 'Bollywood Lofi Slowed & Reverb Mix',
    url: 'https://www.youtube.com/watch?v=6t-MjBZ043k',
    vibe: 'Desi Chill',
  },
  {
    title: 'Acoustic Coffee Shop Instrumental',
    url: 'https://www.youtube.com/watch?v=lTRiuFIWV54',
    vibe: 'Acoustic',
  },
];

export function YouTubeMusicPlayer({
  open,
  roomId,
  music,
  onClose,
  onSend,
  onToast,
}: YouTubeMusicPlayerProps) {
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');

  if (!open && !music.videoId) return null;

  const validVideoId = music.videoId && extractYouTubeVideoId(music.videoId);
  const startOffset =
    music.isPlaying && music.startedAt
      ? Math.max(0, Math.floor((Date.now() - music.startedAt) / 1000) + music.elapsedSec)
      : Math.max(0, music.elapsedSec);

  const embedSrc =
    validVideoId && music.isPlaying
      ? `https://www.youtube-nocookie.com/embed/${validVideoId}?autoplay=1&rel=0&modestbranding=1&start=${startOffset}`
      : validVideoId
        ? `https://www.youtube-nocookie.com/embed/${validVideoId}?autoplay=0&rel=0&modestbranding=1&start=${startOffset}`
        : null;

  const handlePlayNow = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractYouTubeVideoId(urlInput);
    if (!id) {
      onToast('Paste a valid YouTube or YouTube Music link.');
      return;
    }
    onSend({
      type: 'music:play',
      roomId,
      url: urlInput.trim(),
      title: titleInput.trim() || undefined,
    });
    setUrlInput('');
    setTitleInput('');
  };

  const handleQueueAdd = () => {
    const id = extractYouTubeVideoId(urlInput);
    if (!id) {
      onToast('Paste a valid YouTube or YouTube Music link to queue.');
      return;
    }
    onSend({
      type: 'music:queue_add',
      roomId,
      url: urlInput.trim(),
      title: titleInput.trim() || undefined,
    });
    setUrlInput('');
    setTitleInput('');
  };

  // Keep the YouTube iframe silently mounted while playing even when modal is minimized
  if (!open) {
    if (!validVideoId || !music.isPlaying || !embedSrc) return null;
    return (
      <iframe
        key={`bg-${validVideoId}-${music.isPlaying ? 'play' : 'pause'}`}
        src={embedSrc}
        title={`Playing ${music.title}`}
        allow="autoplay; encrypted-media; picture-in-picture"
        className="sr-only w-px h-px pointer-events-none"
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="YouTube Music Player"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto chime-scroll rounded-t-3xl sm:rounded-3xl bg-[#140F20] border border-white/14 p-5 space-y-4 shadow-2xl animate-soft-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#EF4444] to-[#EC4899] text-white flex items-center justify-center shadow shrink-0">
              <Music2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                YouTube Music Player
              </h2>
              <p className="text-[11px] text-white/60">
                Synced for everyone inside this voice room
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimize music player"
            className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-white/80 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Video / Audio Embed */}
        {embedSrc && validVideoId ? (
          <div className="space-y-3">
            <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/12 shadow-lg">
              <iframe
                key={`${validVideoId}-${music.isPlaying ? 'play' : 'pause'}`}
                src={embedSrc}
                title={music.title || 'YouTube music player'}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <div className="rounded-2xl bg-white/6 border border-white/10 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{music.title}</p>
                <p className="text-[11px] text-white/60 truncate">
                  {music.isPlaying ? 'Playing now' : 'Paused'}
                  {music.updatedBy ? ` · by ${music.updatedBy}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onSend({ type: 'music:toggle', roomId, isPlaying: !music.isPlaying })
                  }
                  aria-label={music.isPlaying ? 'Pause music' : 'Play music'}
                  className="w-9 h-9 rounded-xl bg-[#EF4444] hover:bg-[#F87171] text-white flex items-center justify-center cursor-pointer"
                >
                  {music.isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onSend({ type: 'music:next', roomId })}
                  aria-label="Play next track"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSend({ type: 'music:stop', roomId })}
                  aria-label="Stop music"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-[#FF5A6E]/25 text-white/85 flex items-center justify-center cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
                {music.url && (
                  <a
                    href={music.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Open on YouTube"
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-[#7DD3FC] flex items-center justify-center"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-gradient-to-br from-[#2A1530] to-[#1A1328] border border-white/10 p-5 text-center space-y-1.5">
            <Music2 className="w-7 h-7 text-[#F472B6] mx-auto" />
            <p className="text-sm font-bold text-white">Nothing playing yet</p>
            <p className="text-xs text-white/60">
              Paste a YouTube link below or pick a starter track to listen together.
            </p>
          </div>
        )}

        {/* Paste YouTube Link Form */}
        <form onSubmit={handlePlayNow} className="space-y-2.5">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste YouTube / YouTube Music URL or video ID"
            aria-label="YouTube URL or video ID"
            className="w-full h-11 px-3.5 rounded-xl bg-black/40 border border-white/14 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#EF4444]"
          />
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              maxLength={70}
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Track title (optional)"
              aria-label="Optional track title"
              className="flex-1 h-10 px-3.5 rounded-xl bg-black/40 border border-white/14 text-xs sm:text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#EF4444]"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 sm:flex-initial h-10 px-4 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Now</span>
              </button>
              <button
                type="button"
                onClick={handleQueueAdd}
                className="flex-1 sm:flex-initial h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Queue</span>
              </button>
            </div>
          </div>
        </form>

        {/* Quick Picks */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <p className="text-xs font-bold text-white/80">Quick Play Stations</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {STARTER_PLAYLIST.map((track) => (
              <button
                key={track.url}
                type="button"
                onClick={() =>
                  onSend({ type: 'music:play', roomId, url: track.url, title: track.title })
                }
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{track.title}</p>
                  <p className="text-[10px] text-[#FDA4AF] font-semibold">{track.vibe}</p>
                </div>
                <Play className="w-3.5 h-3.5 text-[#EF4444] shrink-0 fill-current" />
              </button>
            ))}
          </div>
        </div>

        {/* Queue */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <p className="text-xs font-bold text-white/80 flex items-center gap-1.5">
            <ListMusic className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Up Next ({music.queue.length})</span>
          </p>
          {music.queue.length === 0 ? (
            <p className="text-xs text-white/50">Queue is empty. Add songs with the Queue button.</p>
          ) : (
            <div className="space-y-1.5">
              {music.queue.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/8 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {idx + 1}. {item.title}
                    </p>
                    <p className="text-[10px] text-white/55 truncate">Added by {item.addedBy}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSend({ type: 'music:queue_remove', roomId, trackId: item.id })}
                    aria-label={`Remove ${item.title}`}
                    className="w-7 h-7 rounded-lg bg-white/8 hover:bg-[#FF5A6E]/25 text-white/75 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
