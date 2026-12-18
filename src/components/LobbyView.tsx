import { useMemo, useRef, useState } from 'react';
import {
  ClipboardCheck,
  Coins,
  Copy,
  Crown,
  DoorOpen,
  Heart,
  Headphones,
  Link2,
  Mic,
  MoreVertical,
  Play,
  Plus,
  Search,
  Smartphone,
  Star,
  Users,
} from 'lucide-react';
import type { MiniGameType, RoomCategory, RoomSummary, UserProfile } from '../../shared/types.ts';
import { formatCharmCompact, formatCoinsCompact, getCharmTier, getRoomLevelInfo, getVipLabel, isUnlimitedCoins } from '../../shared/types.ts';
import { BACKDROP_ASSETS } from '../lib/assets.ts';
import { isCustomBackgroundDataUrl, isVipActive } from '../lib/media.ts';
import { Avatar } from './Avatar.tsx';
import { GameBannerArt, type BannerArtId } from './GameBannerArt.tsx';
import { PhoneInviteModal } from './PhoneInviteModal.tsx';
import { VipBadgeCrest } from './VipBadgeCrest.tsx';

interface LobbyViewProps {
  rooms: RoomSummary[];
  mode: 'rooms' | 'games';
  profile: UserProfile;
  onJoinRoom: (roomId: string, initialGame?: MiniGameType) => void;
  onCreateRoom: () => void;
  onOpenProfile: () => void;
  onOpenLeaderboard: () => void;
  onOpenVip: () => void;
  onOpenCoins: () => void;
  onToast: (message: string) => void;
}

type RoomSortMode = 'active' | 'open_seats' | 'newest' | 'room_id';
type RoomStatusFilter = 'all' | 'games' | 'open_seats' | 'favorites';
const FAV_ROOMS_KEY = 'baithak_fav_rooms_v1';
const RECENT_GAME_KEY = 'baithak_recent_game_v1';

function loadFavoriteRooms(): string[] {
  try {
    const raw = window.localStorage.getItem(FAV_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function loadRecentGame(): string | null {
  try {
    return window.localStorage.getItem(RECENT_GAME_KEY);
  } catch {
    return null;
  }
}

const FILTER_CATEGORIES: Array<'All' | RoomCategory> = [
  'All',
  'Hangout',
  'Karaoke',
  'Party Games',
  'Late Night',
  'Study & Chill',
];

interface GameBannerConfig {
  id: BannerArtId;
  launchGame: MiniGameType | 'voice' | 'coins';
  title: string;
  subtitle: string;
  gradient: string;
  borderColor: string;
  innerBorder: string;
  badge?: string;
}

const WIDE_BANNERS: GameBannerConfig[] = [
  {
    id: 'draw',
    launchGame: 'draw',
    title: 'Draw & Guess',
    subtitle: 'Sketch live & guess fast on voice',
    gradient: 'linear-gradient(135deg, #BA5A44 0%, #D97E62 60%, #E79B7D 100%)',
    borderColor: '#E8B86D',
    innerBorder: 'rgba(255, 240, 200, 0.55)',
    badge: 'New',
  },
  {
    id: 'emoji_quiz',
    launchGame: 'emoji_quiz',
    title: "Who's the Spy Quiz",
    subtitle: 'Decode movie & music clues together',
    gradient: 'linear-gradient(135deg, #279AF1 0%, #4FB8F6 60%, #74C7F8 100%)',
    borderColor: '#F3C86A',
    innerBorder: 'rgba(255, 255, 255, 0.55)',
  },
];

const GRID_BANNERS: GameBannerConfig[] = [
  {
    id: 'bingo',
    launchGame: 'bingo',
    title: 'Bingo Live',
    subtitle: '5×5 auto-daub',
    gradient: 'linear-gradient(135deg, #E8961E 0%, #F5B841 100%)',
    borderColor: '#F4CE74',
    innerBorder: 'rgba(255, 248, 220, 0.55)',
  },
  {
    id: 'jackaroo',
    launchGame: 'jackaroo',
    title: 'Jackaroo',
    subtitle: 'Card marble race',
    gradient: 'linear-gradient(135deg, #F09819 0%, #F9C332 100%)',
    borderColor: '#FCE08B',
    innerBorder: 'rgba(255, 255, 255, 0.55)',
    badge: 'New',
  },
  {
    id: 'ludo',
    launchGame: 'ludo',
    title: 'Ludo Party',
    subtitle: '4-player board',
    gradient: 'linear-gradient(135deg, #8F3424 0%, #B8523A 100%)',
    borderColor: '#E8B86D',
    innerBorder: 'rgba(255, 234, 190, 0.5)',
  },
  {
    id: 'dice',
    launchGame: 'dice',
    title: 'Lucky Dice',
    subtitle: 'Truth & dare',
    gradient: 'linear-gradient(135deg, #139FA3 0%, #37C7C9 100%)',
    borderColor: '#F2D078',
    innerBorder: 'rgba(255, 255, 255, 0.55)',
  },
  {
    id: 'voice',
    launchGame: 'voice',
    title: 'Voice Party',
    subtitle: '9 mic seats live',
    gradient: 'linear-gradient(135deg, #6E62E5 0%, #988FF5 100%)',
    borderColor: '#EBC878',
    innerBorder: 'rgba(255, 255, 255, 0.5)',
  },
  {
    id: 'coins',
    launchGame: 'coins',
    title: 'Coin Pack',
    subtitle: '1M ₹99 · 5M ₹199',
    gradient: 'linear-gradient(135deg, #74B936 0%, #9FD849 100%)',
    borderColor: '#F7DC7E',
    innerBorder: 'rgba(255, 255, 255, 0.55)',
    badge: 'Gift Pack',
  },
];

function gameLabel(game: MiniGameType): string | null {
  if (game === 'bingo') return 'Bingo';
  if (game === 'jackaroo') return 'Jackaroo';
  if (game === 'ludo') return 'Ludo';
  if (game === 'draw') return 'Draw & Guess';
  if (game === 'emoji_quiz') return 'Emoji Quiz';
  if (game === 'dice') return 'Lucky Dice';
  return null;
}

function AudioWaveBars() {
  return (
    <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
      <span className="w-[2.5px] h-full rounded-full bg-[#10B981] eq-bar" style={{ animationDelay: '0ms' }} />
      <span className="w-[2.5px] h-full rounded-full bg-[#10B981] eq-bar" style={{ animationDelay: '220ms' }} />
      <span className="w-[2.5px] h-full rounded-full bg-[#10B981] eq-bar" style={{ animationDelay: '410ms' }} />
    </span>
  );
}

export function LobbyView({
  rooms,
  mode,
  profile,
  onJoinRoom,
  onCreateRoom,
  onOpenProfile,
  onOpenLeaderboard,
  onOpenVip,
  onOpenCoins,
  onToast,
}: LobbyViewProps) {
  const [filter, setFilter] = useState<'All' | RoomCategory>('All');
  const [statusFilter, setStatusFilter] = useState<RoomStatusFilter>('all');
  const [sortMode, setSortMode] = useState<RoomSortMode>('active');
  const [favoriteRoomIds, setFavoriteRoomIds] = useState<string[]>(() => loadFavoriteRooms());
  const [recentGame, setRecentGame] = useState<string | null>(() => loadRecentGame());
  const [menuRoomId, setMenuRoomId] = useState<string | null>(null);
  const [inviteRoom, setInviteRoom] = useState<RoomSummary | null>(null);
  const [query, setQuery] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);

  const roomsSectionRef = useRef<HTMLElement | null>(null);
  const vipActive = isVipActive(profile.vipExpiresAt);
  const charmPoints = profile.charm ?? 0;
  const charmTier = getCharmTier(charmPoints);

  const toggleFavoriteRoom = (room: RoomSummary) => {
    setFavoriteRoomIds((prev) => {
      const exists = prev.includes(room.id);
      const next = exists ? prev.filter((id) => id !== room.id) : [room.id, ...prev];
      try {
        window.localStorage.setItem(FAV_ROOMS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      onToast(exists ? `Removed ${room.title} from saved rooms.` : `Saved ${room.title} to your top rooms.`);
      return next;
    });
  };

  const copyRoomId = async (room: RoomSummary) => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      onToast(`Room ID ${room.roomCode} copied.`);
    } catch {
      onToast(`Room ID: ${room.roomCode}`);
    }
  };

  const copyRoomLink = async (room: RoomSummary) => {
    const shareUrl = `${window.location.origin}/?room=${encodeURIComponent(room.roomCode)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast(`Share link copied for Room #${room.roomCode}.`);
    } catch {
      onToast(shareUrl);
    }
  };

  const handleLaunchBanner = (banner: GameBannerConfig) => {
    if (banner.launchGame === 'coins') {
      onOpenCoins();
      return;
    }
    try {
      window.localStorage.setItem(RECENT_GAME_KEY, banner.title);
    } catch {
      // Ignore storage errors
    }
    setRecentGame(banner.title);
    if (banner.launchGame === 'voice') {
      const hangout = rooms.find((r) => r.category === 'Hangout') ?? rooms[0];
      if (hangout) onJoinRoom(hangout.id);
      else onCreateRoom();
      return;
    }
    const target = rooms.find((r) => r.category === 'Party Games') ?? rooms[0];
    if (target) {
      onJoinRoom(target.id, banner.launchGame);
    } else {
      onCreateRoom();
    }
  };

  const filteredRooms = useMemo(() => {
    const raw = query.trim().toLowerCase();
    const q = raw.replace(/^#/, '');
    const favSet = new Set(favoriteRoomIds);
    const list = rooms.filter((room) => {
      if (filter !== 'All' && room.category !== filter) return false;
      if (statusFilter === 'games' && room.activeGame === 'none') return false;
      if (statusFilter === 'open_seats' && room.speakerCount >= 9) return false;
      if (statusFilter === 'favorites' && !favSet.has(room.id)) return false;
      if (!q) return true;
      return (
        room.roomCode.toLowerCase().includes(q) ||
        room.id.toLowerCase().includes(q) ||
        room.title.toLowerCase().includes(q) ||
        room.topic.toLowerCase().includes(q) ||
        room.category.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const aFav = favSet.has(a.id) ? 1 : 0;
      const bFav = favSet.has(b.id) ? 1 : 0;
      if (aFav !== bFav) return bFav - aFav;
      if (sortMode === 'open_seats') {
        return a.speakerCount - b.speakerCount || b.participantCount - a.participantCount;
      }
      if (sortMode === 'newest') return b.createdAt - a.createdAt;
      if (sortMode === 'room_id') return Number(a.roomCode) - Number(b.roomCode);
      return b.participantCount - a.participantCount || b.createdAt - a.createdAt;
    });
  }, [rooms, filter, statusFilter, sortMode, favoriteRoomIds, query]);

  const exactCodeMatch = useMemo(() => {
    const cleaned = query.trim().replace(/^#/, '').toLowerCase();
    if (!cleaned) return null;
    return rooms.find((r) => r.roomCode === cleaned || r.id.toLowerCase() === cleaned) ?? null;
  }, [rooms, query]);

  const handleRoomIdSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (exactCodeMatch) {
      onJoinRoom(exactCodeMatch.id);
      return;
    }
    try {
      const res = await fetch(`/api/rooms/by-code/${encodeURIComponent(cleaned)}`);
      if (res.ok) {
        const data = (await res.json()) as { room: RoomSummary };
        onJoinRoom(data.room.id);
        return;
      }
      if (filteredRooms.length === 1) {
        onJoinRoom(filteredRooms[0].id);
        return;
      }
      onToast(`No live room found with ID ${cleaned}.`);
    } catch {
      onToast('Could not search Room ID right now.');
    }
  };

  const featured = rooms[0] ?? null;
  const scrollToRooms = () => {
    roomsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-[#FFFFFF] via-[#F7FAFE] to-[#EEF4FB] text-[#1A233A]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 sm:space-y-8 pb-24 md:pb-12">
        {/* Bright WePlay-Style Top Profile & Coin Bar */}
        <section className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open profile"
              className="relative shrink-0 cursor-pointer rounded-2xl overflow-hidden ring-2 ring-[#E2E8F0] hover:ring-[#38BDF8] transition-all"
            >
              <Avatar avatar={profile.avatar} name={profile.name} size="md" vip={vipActive} />
            </button>

            <button
              type="button"
              onClick={onOpenCoins}
              className="inline-flex items-center gap-2 pl-2 pr-2.5 py-1.5 min-h-[40px] rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0]/80 border border-slate-200/80 transition-colors cursor-pointer shrink-0"
              aria-label="Buy Baithak coins"
            >
              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#FBBF24] to-[#F59E0B] text-white flex items-center justify-center shadow-sm">
                <Coins className="w-3.5 h-3.5" />
              </span>
              <span
                title={isUnlimitedCoins(profile.coins) ? 'Unlimited coins' : `${profile.coins.toLocaleString('en-IN')} coins`}
                className="font-mono text-sm font-bold text-[#1A233A] tabular-nums"
              >
                {formatCoinsCompact(profile.coins)}
              </span>
              <Plus className="w-4 h-4 text-[#F59E0B] stroke-[2.8]" />
            </button>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-full bg-[#FFF1F5] hover:bg-[#FFE4EC] border border-[#FBCFE8] text-[#DB2777] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Heart className="w-3.5 h-3.5 fill-[#EC4899] text-[#EC4899]" />
              <span className="tabular-nums" title={`${charmPoints.toLocaleString('en-IN')} charm`}>
                {formatCharmCompact(charmPoints)}
              </span>
              <span>· Lv.{charmTier.level}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenVip}
              className="inline-flex flex-col items-center justify-center px-2.5 py-1 min-h-[44px] rounded-2xl hover:bg-amber-50 transition-colors cursor-pointer"
            >
              {vipActive ? (
                <VipBadgeCrest level={profile.vipLevel ?? 1} size="sm" />
              ) : (
                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FBBF24] to-[#F97316] text-white flex items-center justify-center shadow-sm">
                  <Crown className="w-4 h-4" />
                </span>
              )}
              <span className="text-[10px] font-bold text-[#B45309] mt-0.5 leading-none">
                {vipActive ? getVipLabel(profile.vipLevel, true) : 'VIP ₹50'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex flex-col items-center justify-center px-2.5 py-1 min-h-[44px] rounded-2xl hover:bg-sky-50 transition-colors cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shadow-sm">
                <Smartphone className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-bold text-[#1E40AF] mt-0.5 leading-none">
                Phone
              </span>
            </button>
          </div>
        </section>

        {/* Quick Shortcut Medallion Circles (Ranking / Charm, Tasks, Rooms, Coins) */}
        <section
          aria-label="Quick shortcuts"
          className="grid grid-cols-4 gap-3 sm:gap-6 max-w-2xl mx-auto pt-1"
        >
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="group flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#A855F7] to-[#7C3AED] p-[3px] shadow-md group-hover:scale-105 transition-transform">
              <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-[#7C3AED]">
                <Heart className="w-6 h-6 sm:w-7 sm:h-7 fill-[#EC4899] text-[#EC4899]" />
              </span>
              <Crown className="w-5 h-5 text-[#FBBF24] fill-[#FBBF24] absolute -top-2 -left-1 -rotate-12 drop-shadow-sm" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#334155]">Charm Rank</span>
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="group flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#0EA5E9] p-[3px] shadow-md group-hover:scale-105 transition-transform">
              <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-[#0284C7]">
                <ClipboardCheck className="w-6 h-6 sm:w-7 sm:h-7" />
              </span>
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#334155]">Daily Tasks</span>
          </button>

          <button
            type="button"
            onClick={scrollToRooms}
            className="group flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#2DD4BF] to-[#10B981] p-[3px] shadow-md group-hover:scale-105 transition-transform">
              <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-[#059669]">
                <Mic className="w-6 h-6 sm:w-7 sm:h-7" />
              </span>
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#334155]">Voice Rooms</span>
          </button>

          <button
            type="button"
            onClick={onOpenCoins}
            className="group flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#FBBF24] to-[#F97316] p-[3px] shadow-md group-hover:scale-105 transition-transform">
              <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-[#D97706]">
                <Coins className="w-6 h-6 sm:w-7 sm:h-7" />
              </span>
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#334155]">Coins Shop</span>
          </button>
        </section>

        {/* Games Arcade Section (Matching WePlay Screenshot Front View) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1E293B]">
                Games
              </h1>
              {recentGame && (
                <p className="text-xs text-[#64748B] flex items-center gap-2">
                  <span>Recently played:</span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EEF2F7] text-[#1E293B] font-semibold">
                    <Play className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                    {recentGame}
                  </span>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (mode === 'games') scrollToRooms();
                else if (featured) onJoinRoom(featured.id);
                else onCreateRoom();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-full bg-white hover:bg-slate-50 border border-slate-200 shadow-sm text-sm font-bold text-[#1E293B] transition-colors cursor-pointer"
            >
              <DoorOpen className="w-4 h-4 text-[#0EA5E9]" />
              <span>Voice Room</span>
            </button>
          </div>

          {/* Wide Ornamental Hero Banners */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {WIDE_BANNERS.map((banner) => (
              <button
                key={banner.id}
                type="button"
                onClick={() => handleLaunchBanner(banner)}
                className="group relative rounded-[26px] p-[4px] text-left transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer shadow-md"
                style={{
                  background: `linear-gradient(135deg, ${banner.borderColor}, #FFF1C2, ${banner.borderColor})`,
                }}
              >
                {banner.badge && (
                  <span className="absolute -top-2 left-4 z-20 px-2.5 py-0.5 rounded-full bg-[#FF5A4E] text-white text-[11px] font-bold shadow-sm">
                    {banner.badge}
                  </span>
                )}
                <div
                  className="relative overflow-hidden rounded-[22px] h-28 sm:h-32 px-5 sm:px-6 flex items-center justify-between"
                  style={{ background: banner.gradient }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-1.5 rounded-[16px] border"
                    style={{ borderColor: banner.innerBorder }}
                  />
                  <div className="relative z-10 max-w-[60%] space-y-1">
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white drop-shadow-sm leading-tight">
                      {banner.title}
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-white/90 line-clamp-1">
                      {banner.subtitle}
                    </p>
                  </div>
                  <GameBannerArt
                    id={banner.id}
                    className="relative z-10 w-32 h-24 sm:w-36 sm:h-28 shrink-0 group-hover:scale-105 transition-transform duration-200"
                  />
                </div>
              </button>
            ))}
          </div>

          {/* 2-Column Mobile / 3-Column Desktop Ornamental Game Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {GRID_BANNERS.map((banner) => (
              <button
                key={banner.id}
                type="button"
                onClick={() => handleLaunchBanner(banner)}
                className="group relative rounded-[24px] p-[3.5px] text-left transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer shadow-md"
                style={{
                  background: `linear-gradient(135deg, ${banner.borderColor}, #FFF3C4, ${banner.borderColor})`,
                }}
              >
                {banner.badge && (
                  <span
                    className={`absolute -top-2 left-3 z-20 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-sm ${
                      banner.badge === 'Gift Pack'
                        ? 'bg-[#D97706] text-white'
                        : 'bg-[#FF5A4E] text-white'
                    }`}
                  >
                    {banner.badge}
                  </span>
                )}
                <div
                  className="relative overflow-hidden rounded-[20px] h-[104px] sm:h-[116px] px-3.5 sm:px-5 flex items-center justify-between gap-2"
                  style={{ background: banner.gradient }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-1.5 rounded-[14px] border"
                    style={{ borderColor: banner.innerBorder }}
                  />
                  <div className="relative z-10 min-w-0 space-y-0.5">
                    <h3 className="font-display text-sm sm:text-lg font-extrabold text-white drop-shadow-sm leading-tight">
                      {banner.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs font-medium text-white/90 truncate">
                      {banner.subtitle}
                    </p>
                  </div>
                  <GameBannerArt
                    id={banner.id}
                    className="relative z-10 w-16 h-16 sm:w-24 sm:h-20 shrink-0 -mr-1 group-hover:scale-105 transition-transform duration-200"
                  />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Live Voice Rooms Section (Light Theme Card Style + Full Room Options & Room ID Search) */}
        <section ref={roomsSectionRef} className="space-y-4 pt-2 scroll-mt-20">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1E293B]">
                Live Voice Rooms
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] tabular-nums">
                {rooms.length} live rooms · Search by 6-digit Room ID or pick a stage below
              </p>
            </div>

            <form
              onSubmit={(e) => void handleRoomIdSearchSubmit(e)}
              className="flex items-center gap-2 w-full lg:w-auto shrink-0"
            >
              <div className="relative flex-1 lg:w-72">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter Room ID (e.g. 3690) or title"
                  aria-label="Search by Room ID or title"
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-white border border-slate-200 shadow-sm text-sm text-[#1E293B] placeholder:text-[#94A3B8] focus:border-[#0EA5E9]"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-4 rounded-2xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-sm inline-flex items-center gap-1.5"
              >
                <DoorOpen className="w-4 h-4" />
                <span>{exactCodeMatch ? `Join #${exactCodeMatch.roomCode}` : 'Join Room'}</span>
              </button>
            </form>
          </div>

          {/* Categories + Room Options Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-white border border-slate-200/90 shadow-sm overflow-x-auto chime-scroll">
              {FILTER_CATEGORIES.map((cat) => {
                const active = filter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilter(cat)}
                    className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#0EA5E9] text-white'
                        : 'text-[#64748B] hover:text-[#1E293B]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 bg-white border border-slate-200/90 rounded-xl p-1 shadow-sm">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'open_seats', label: 'Open Seats' },
                    { id: 'games', label: 'Games' },
                    { id: 'favorites', label: `Saved (${favoriteRoomIds.length})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === opt.id
                        ? 'bg-[#FFB020] text-[#101223]'
                        : 'text-[#64748B] hover:text-[#1E293B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                id="room-sort-mode"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as RoomSortMode)}
                aria-label="Sort rooms"
                className="h-9 px-3 rounded-xl bg-white border border-slate-200/90 shadow-sm text-xs font-semibold text-[#1E293B] cursor-pointer focus:border-[#0EA5E9]"
              >
                <option value="active">Most Active</option>
                <option value="open_seats">Most Open Seats</option>
                <option value="newest">Newest</option>
                <option value="room_id">Room ID</option>
              </select>
            </div>
          </div>

          {/* Live Rooms Grid */}
          {filteredRooms.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-12 text-center space-y-3">
              <p className="font-display text-lg font-bold text-[#1E293B]">No matching rooms</p>
              <p className="text-sm text-[#64748B]">
                Try another filter or start your own live voice party room.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#FF5A6E] hover:bg-[#FF7183] text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  Start Room
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredRooms.map((room) => {
                const backdrop = BACKDROP_ASSETS[room.backdrop];
                const activeGameName = gameLabel(room.activeGame);
                const seatFillPercent = Math.round((room.speakerCount / 10) * 100);
                const isFavorite = favoriteRoomIds.includes(room.id);
                const menuOpen = menuRoomId === room.id;
                return (
                  <div
                    key={room.id}
                    className="relative group flex flex-col text-left rounded-3xl overflow-hidden bg-white border border-slate-200/90 shadow-sm hover:shadow-lg hover:border-[#38BDF8] transition-all duration-150"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMenuRoomId(null);
                        onJoinRoom(room.id);
                      }}
                      className="flex flex-col flex-1 text-left cursor-pointer"
                    >
                      <div
                        className="relative h-40 w-full overflow-hidden"
                        style={{ background: backdrop.gradient }}
                      >
                        <img
                          src={
                            isCustomBackgroundDataUrl(room.customBackdrop)
                              ? room.customBackdrop!
                              : backdrop.src
                          }
                          alt={room.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/25" />

                        <div className="absolute top-3 left-3.5 right-12 flex items-center justify-between text-xs font-semibold text-white">
                          <span className="inline-flex items-center gap-1.5 bg-black/40 backdrop-blur-sm px-2.5 py-1 rounded-full">
                            {room.speakerCount > 0 && <AudioWaveBars />}
                            <span>{room.category}</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="inline-flex items-center gap-1 tabular-nums px-2 py-1 rounded-full text-[11px] font-extrabold text-white shadow-sm"
                              style={{ background: getRoomLevelInfo(room.xp ?? 0).color }}
                            >
                              Lv.{room.level ?? getRoomLevelInfo(room.xp ?? 0).level}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums text-[#FDE047] bg-black/40 backdrop-blur-sm px-2 py-1 rounded-full">
                              <Users className="w-3.5 h-3.5" />
                              {room.participantCount}
                            </span>
                          </div>
                        </div>

                        {activeGameName && (
                          <div className="absolute bottom-2.5 left-3.5 text-xs font-bold text-white bg-[#0EA5E9] px-2.5 py-0.5 rounded-full shadow">
                            Playing {activeGameName}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col flex-1 justify-between p-4 gap-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-base sm:text-lg font-bold text-[#1E293B] line-clamp-1 flex items-center gap-1.5">
                              {isFavorite && (
                                <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
                              )}
                              <span className="truncate">{room.title}</span>
                            </h3>
                            <span className="font-mono text-[11px] font-bold text-[#B45309] bg-[#FEF3C7] px-2 py-0.5 rounded-md tabular-nums shrink-0">
                              ID: {room.roomCode}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[#64748B] line-clamp-2 leading-relaxed">
                            {room.topic}
                          </p>
                        </div>

                        <div className="space-y-2.5 pt-2.5 border-t border-slate-100">
                          <div className="flex items-center justify-between text-xs text-[#64748B]">
                            <span className="truncate max-w-[54%]">Host: {room.hostName}</span>
                            <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap shrink-0 text-[#059669] font-semibold">
                              <Mic className="w-3.5 h-3.5" />
                              {room.speakerCount}/10 seats
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#0EA5E9] transition-all duration-300"
                                style={{ width: `${Math.max(room.speakerCount > 0 ? 14 : 0, seatFillPercent)}%` }}
                              />
                            </div>
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0EA5E9] group-hover:bg-[#0284C7] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors">
                              <Headphones className="w-3 h-3" />
                              Join
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Room Options Menu Trigger */}
                    <div className="absolute top-2.5 right-2.5 z-20">
                      <button
                        type="button"
                        aria-label={`Room options for ${room.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuRoomId((prev) => (prev === room.id ? null : room.id));
                        }}
                        className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {menuOpen && (
                        <div
                          className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-white border border-slate-200 p-1.5 shadow-xl space-y-0.5 text-xs font-semibold text-[#1E293B]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setMenuRoomId(null);
                              onJoinRoom(room.id);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-slate-100 cursor-pointer"
                          >
                            <Headphones className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Join Room</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuRoomId(null);
                              void copyRoomId(room);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-slate-100 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-[#D97706]" />
                            <span>Copy Room ID</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuRoomId(null);
                              void copyRoomLink(room);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-slate-100 cursor-pointer"
                          >
                            <Link2 className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>Copy Share Link</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuRoomId(null);
                              setInviteRoom(room);
                              setInviteOpen(true);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-slate-100 cursor-pointer"
                          >
                            <Smartphone className="w-3.5 h-3.5 text-[#059669]" />
                            <span>Phone / QR Invite</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuRoomId(null);
                              toggleFavoriteRoom(room);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-slate-100 cursor-pointer"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isFavorite ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-[#64748B]'
                              }`}
                            />
                            <span>{isFavorite ? 'Unsave Room' : 'Save / Pin Room'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <PhoneInviteModal
          open={inviteOpen}
          onClose={() => {
            setInviteOpen(false);
            setInviteRoom(null);
          }}
          roomId={inviteRoom?.id ?? featured?.id}
          roomCode={inviteRoom?.roomCode ?? featured?.roomCode}
          roomTitle={inviteRoom?.title ?? featured?.title}
          onToast={onToast}
        />
      </div>
    </div>
  );
}
