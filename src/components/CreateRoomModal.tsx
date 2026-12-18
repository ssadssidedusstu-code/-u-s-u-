import { useRef, useState } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import type { RoomBackdropId, RoomCategory } from '../../shared/types.ts';
import { BACKDROP_ASSETS } from '../lib/assets.ts';
import { processRoomBackgroundFile } from '../lib/media.ts';

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    topic: string;
    category: RoomCategory;
    backdrop: RoomBackdropId;
    customBackdrop?: string | null;
  }) => Promise<void>;
}

const CATEGORIES: RoomCategory[] = [
  'Hangout',
  'Karaoke',
  'Party Games',
  'Late Night',
  'Study & Chill',
];

const BACKDROPS: RoomBackdropId[] = ['lounge', 'karaoke', 'games', 'chill'];

export function CreateRoomModal({ open, onClose, onSubmit }: CreateRoomModalProps) {
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState<RoomCategory>('Hangout');
  const [backdrop, setBackdrop] = useState<RoomBackdropId>('lounge');
  const [customBackdrop, setCustomBackdrop] = useState<string | null>(null);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleBgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadingBg(true);
    try {
      const dataUrl = await processRoomBackgroundFile(file);
      setCustomBackdrop(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process background image.');
    } finally {
      setUploadingBg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Give your voice room a title.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        title: cleanTitle,
        topic: topic.trim() || 'Open mic chat, music, and multiplayer party games.',
        category,
        backdrop,
        customBackdrop,
      });
      setTitle('');
      setTopic('');
      setCustomBackdrop(null);
      onClose();
    } catch {
      setError('Could not create the room. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#1C1A23] border border-white/10 p-6 animate-soft-up max-h-[90vh] overflow-y-auto chime-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 id="create-room-title" className="font-display text-xl font-bold text-[#F7F5F2]">
            Start a Voice Room
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#A6A1B0] hover:text-[#F7F5F2] hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="room-title" className="block text-sm font-medium text-[#F7F5F2] mb-2">
              Room title
            </label>
            <input
              id="room-title"
              type="text"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Friday Night Acoustics"
              className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-[#F7F5F2] placeholder:text-[#787384] text-sm focus:border-[#F5A623]"
            />
          </div>

          <div>
            <label htmlFor="room-topic" className="block text-sm font-medium text-[#F7F5F2] mb-2">
              Topic or welcome note
            </label>
            <textarea
              id="room-topic"
              maxLength={140}
              rows={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Pull up a seat on mic and drop a song request."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#131218] border border-white/10 text-[#F7F5F2] placeholder:text-[#787384] text-sm resize-none focus:border-[#F5A623]"
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-[#F7F5F2] mb-2">Category</span>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#F5A623] text-[#131218]'
                        : 'bg-[#131218] text-[#A6A1B0] border border-white/8 hover:text-[#F7F5F2]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="block text-sm font-medium text-[#F7F5F2]">Room background</span>
              <input
                ref={bgInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => void handleBgFile(e)}
                aria-label="Upload custom room background"
              />
              <button
                type="button"
                disabled={uploadingBg}
                onClick={() => bgInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3B82F6]/20 hover:bg-[#3B82F6]/30 text-[#93C5FD] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingBg ? 'Processing...' : customBackdrop ? 'Change Photo' : 'Custom Upload'}</span>
              </button>
            </div>

            {customBackdrop && (
              <div className="relative rounded-xl overflow-hidden h-28 mb-3 ring-2 ring-[#F5A623]">
                <img
                  src={customBackdrop}
                  alt="Custom room background preview"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                <span className="absolute bottom-2 left-3 text-xs font-semibold text-white">
                  Custom Background
                </span>
                <button
                  type="button"
                  onClick={() => setCustomBackdrop(null)}
                  className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-black/60 hover:bg-[#FF5A6E]/80 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Remove custom background"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {BACKDROPS.map((id) => {
                const asset = BACKDROP_ASSETS[id];
                const active = !customBackdrop && backdrop === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setBackdrop(id);
                      setCustomBackdrop(null);
                    }}
                    className={`relative rounded-xl overflow-hidden h-20 text-left transition-all cursor-pointer ${
                      active ? 'ring-2 ring-[#F5A623]' : 'ring-1 ring-white/10 hover:ring-white/25'
                    }`}
                    style={{ background: asset.gradient }}
                  >
                    <img
                      src={asset.src}
                      alt={asset.label}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-75"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <span className="relative z-10 flex h-full items-end p-2.5 text-xs font-medium text-[#F7F5F2]">
                      {asset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p className="text-sm text-[#FF858F]" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-[#A6A1B0] hover:text-[#F7F5F2] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? 'Opening...' : 'Open Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
