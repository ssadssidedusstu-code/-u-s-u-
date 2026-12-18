import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Bell,
  Coins,
  Copy,
  Crown,
  Dices,
  Gamepad2,
  Gift,
  Grid3x3,
  Hand,
  ImagePlus,
  LayoutGrid,
  Link2,
  Lock,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  MoreHorizontal,
  Music2,
  Palette,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Smartphone,
  Spade,
  Trash2,
  Unlock,
  User,
  UserMinus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AvatarId,
  ClientWsMessage,
  GiftDefinition,
  MiniGameType,
  RoomBackdropId,
  RoomDetail,
  RoomSummary,
} from '../../shared/types.ts';
import { getRoomLevelInfo, isUnlimitedCoins } from '../../shared/types.ts';
import { BACKDROP_ASSETS, QUICK_REACTIONS } from '../lib/assets.ts';
import { chimeAudio } from '../lib/audio.ts';
import { isCustomBackgroundDataUrl, processRoomBackgroundFile } from '../lib/media.ts';
import { VoiceStage } from './VoiceStage.tsx';
import { RoomChat } from './RoomChat.tsx';
import { GiftModal } from './GiftModal.tsx';
import { PhoneInviteModal } from './PhoneInviteModal.tsx';
import { YouTubeMusicPlayer } from './YouTubeMusicPlayer.tsx';
import { DrawAndGuessGame } from './games/DrawAndGuessGame.tsx';
import { EmojiQuizGame } from './games/EmojiQuizGame.tsx';
import { DiceTruthDareGame } from './games/DiceTruthDareGame.tsx';
import { BingoGame } from './games/BingoGame.tsx';
import { JackarooGame } from './games/JackarooGame.tsx';
import { LudoGame } from './games/LudoGame.tsx';

interface VoiceRoomViewProps {
  room: RoomDetail;
  allRooms: RoomSummary[];
  gifts: GiftDefinition[];
  selfId: string;
  coins: number;
  micActive: boolean;
  micMuted: boolean;
  audioFxMuted: boolean;
  onToggleAudioFx: () => void;
  onToggleMic: () => void;
  onLeaveRoom: () => void;
  onSwitchRoom: (roomId: string) => void;
  onSend: (msg: ClientWsMessage) => void;
  onSendGift: (recipientId: string, gift: GiftDefinition, combo?: number) => void;
  onOpenVip: () => void;
  onOpenCoins: () => void;
  onOpenProfile: () => void;
  friendIds?: Set<string>;
  pendingOutgoingIds?: Set<string>;
  chatBadgeCount?: number;
  onAddFriend?: (targetUserId: string) => void;
  onOpenDirectChat?: (target?: { userId: string; name: string; avatar: AvatarId }) => void;
  onToast: (message: string) => void;
  initialGameTab?: MiniGameType;
}

const GAME_TABS: Array<{ id: MiniGameType; label: string; icon: typeof Users }> = [
  { id: 'none', label: 'Stage', icon: Users },
  { id: 'bingo', label: 'Bingo', icon: Grid3x3 },
  { id: 'jackaroo', label: 'Jackaroo', icon: Spade },
  { id: 'ludo', label: 'Ludo', icon: Dices },
  { id: 'draw', label: 'Draw', icon: Palette },
  { id: 'emoji_quiz', label: 'Quiz', icon: Smile },
  { id: 'dice', label: 'Dice', icon: Dices },
];

export function VoiceRoomView({
  room,
  allRooms,
  gifts,
  selfId,
  coins,
  micActive,
  micMuted,
  audioFxMuted,
  onToggleAudioFx,
  onToggleMic,
  onLeaveRoom,
  onSwitchRoom,
  onSend,
  onSendGift,
  onOpenVip,
  onOpenCoins,
  onOpenProfile,
  friendIds,
  pendingOutgoingIds,
  chatBadgeCount = 0,
  onAddFriend,
  onOpenDirectChat,
  onToast,
  initialGameTab,
}: VoiceRoomViewProps) {
  const [giftOpen, setGiftOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [lastComboGift, setLastComboGift] = useState<{
    recipientId: string;
    recipientName: string;
    gift: GiftDefinition;
    combo: number;
    streak: number;
  } | null>(null);
  const comboTimerRef = useRef<number | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [switchRoomOpen, setSwitchRoomOpen] = useState(false);
  const [gamesDrawerOpen, setGamesDrawerOpen] = useState(false);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [giftRecipientId, setGiftRecipientId] = useState<string | null>(null);
  const [roomAdminOpen, setRoomAdminOpen] = useState(false);
  const [adminTitle, setAdminTitle] = useState(room.title);
  const [adminTopic, setAdminTopic] = useState(room.topic);
  const [adminBackdrop, setAdminBackdrop] = useState<RoomBackdropId>(room.backdrop);
  const [uploadingBg, setUploadingBg] = useState(false);

  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const otherRooms = allRooms.filter((r) => r.id !== room.id);

  const isHost = room.hostId === selfId;
  const isRoomAdmin = (room.adminIds ?? []).includes(selfId);
  const canModerate = isHost || isRoomAdmin;
  const selfParticipant = room.participants.find((p) => p.id === selfId) ?? null;
  const isSeated = selfParticipant?.seatIndex !== null && selfParticipant?.seatIndex !== undefined;
  const backdrop = BACKDROP_ASSETS[room.backdrop];
  const hasCustomBg = isCustomBackgroundDataUrl(room.customBackdrop);
  const activeBgSrc = hasCustomBg ? room.customBackdrop! : backdrop.src;
  const activeTab = room.game.type;
  const humans = room.participants.filter((p) => !p.isBot && p.id !== room.hostId);
  const roomLevelInfo = getRoomLevelInfo(room.xp ?? 0);
  const roomMusic = room.music ?? {
    videoId: null,
    title: '',
    url: '',
    isPlaying: false,
    startedAt: null,
    elapsedSec: 0,
    updatedBy: null,
    queue: [],
  };

  useEffect(() => {
    if (roomAdminOpen) {
      setAdminTitle(room.title);
      setAdminTopic(room.topic);
      setAdminBackdrop(room.backdrop);
    }
  }, [roomAdminOpen, room.title, room.topic, room.backdrop]);

  useEffect(() => {
    if (initialGameTab && initialGameTab !== 'none') {
      onSend({ type: 'game:select', roomId: room.id, game: initialGameTab });
    }
  }, [initialGameTab, room.id, onSend]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.messages.length]);

  const openGiftFor = (recipientId?: string) => {
    setGiftRecipientId(recipientId ?? null);
    setGiftOpen(true);
  };

  const handleQuickChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatDraft.trim();
    if (!text) return;
    onSend({ type: 'chat:send', roomId: room.id, text });
    setChatDraft('');
  };

  const handleCopyRoomId = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      onToast(`Room ID ${room.roomCode} copied.`);
    } catch {
      onToast(`Room ID: ${room.roomCode}`);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#160D24] overflow-hidden text-white">
      {/* Full-Bleed Immersive Voice Room Background */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, #4A235A 0%, #241033 48%, #0E0817 100%)',
        }}
      >
        <img
          src={activeBgSrc}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover ${hasCustomBg ? 'opacity-65' : 'opacity-35'}`}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#170C26]/70 via-[#170C26]/38 to-[#0B0613]/90" />
      </div>

      {/* Transparent Floating Top Bar (WePlay Voice Room Style) */}
      <header className="relative z-20 px-3 sm:px-5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Leave room"
            className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/45 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors backdrop-blur-sm"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-gradient-to-br from-[#38BDF8] to-[#7C3AED] text-[10px] font-black text-white shadow shrink-0">
                ♦
              </span>
              <h1 className="font-display text-sm sm:text-base font-bold text-white truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                {room.title}
              </h1>
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-extrabold text-white shadow shrink-0 tabular-nums"
                style={{ background: roomLevelInfo.color }}
                title={`Room Level ${roomLevelInfo.level} · ${roomLevelInfo.title} (${(room.xp ?? 0).toLocaleString('en-IN')} XP)`}
              >
                Lv.{roomLevelInfo.level}
              </span>
              {canModerate && (
                <button
                  type="button"
                  onClick={() => setRoomAdminOpen(true)}
                  aria-label="Room admin settings"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-white text-[10px] font-bold shadow cursor-pointer shrink-0"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span className="hidden sm:inline">Admin</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-white/80 tabular-nums mt-0.5">
              <button
                type="button"
                onClick={() => void handleCopyRoomId()}
                title="Copy Room ID"
                className="inline-flex items-center gap-1 font-mono font-semibold text-[#FDE68A] hover:text-white cursor-pointer drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
              >
                <span>{room.category} · ID: {room.roomCode}</span>
                <Copy className="w-2.5 h-2.5" />
              </button>
              {roomMusic.videoId && (
                <button
                  type="button"
                  onClick={() => setMusicOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EF4444]/85 text-white text-[10px] font-bold max-w-[160px] cursor-pointer"
                >
                  <Music2 className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{roomMusic.title}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMusicOpen(true)}
            aria-label="Open YouTube Music Player"
            className={`relative inline-flex items-center justify-center w-8 h-8 rounded-full border cursor-pointer backdrop-blur-sm transition-colors ${
              roomMusic.isPlaying
                ? 'bg-[#EF4444] border-[#FCA5A5] text-white animate-pulse'
                : 'bg-black/35 hover:bg-black/50 border-white/15 text-[#FDA4AF]'
            }`}
          >
            <Music2 className="w-4 h-4" />
          </button>
          {onOpenDirectChat && (
            <button
              type="button"
              onClick={() => onOpenDirectChat()}
              aria-label="Open chat and friends"
              className="relative inline-flex items-center justify-center w-8 h-8 rounded-full bg-black/35 hover:bg-black/50 border border-white/15 text-white cursor-pointer backdrop-blur-sm"
            >
              <MessageCircle className="w-4 h-4 text-[#7DD3FC]" />
              {chatBadgeCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                  {chatBadgeCount > 9 ? '9+' : chatBadgeCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open my profile"
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-black/35 hover:bg-black/50 border border-white/15 text-white text-[11px] font-bold cursor-pointer backdrop-blur-sm"
          >
            <User className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>My</span>
          </button>

          <button
            type="button"
            onClick={() => setSwitchRoomOpen(true)}
            title="People in room"
            className="h-8 min-w-[32px] px-2 rounded-full bg-black/35 hover:bg-black/50 border border-white/12 text-white text-xs font-bold tabular-nums flex items-center justify-center cursor-pointer backdrop-blur-sm"
          >
            {room.participants.length}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setRoomMenuOpen((prev) => !prev)}
              aria-label="Room options"
              className="w-8 h-8 rounded-full bg-black/35 hover:bg-black/50 border border-white/12 text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {roomMenuOpen && (
              <div
                className="fixed inset-0 z-40"
                onClick={() => setRoomMenuOpen(false)}
                aria-hidden="true"
              />
            )}
            {roomMenuOpen && (
              <div className="absolute right-0 mt-2 z-50 w-52 rounded-2xl bg-[#1A1228]/95 backdrop-blur-md border border-[#E8C680]/25 p-1.5 shadow-2xl space-y-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    onOpenProfile();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-white hover:bg-white/10 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>My Profile</span>
                </button>
                {onOpenDirectChat && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoomMenuOpen(false);
                      onOpenDirectChat();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-white hover:bg-white/10 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <MessageCircle className="w-3.5 h-3.5 text-[#7DD3FC]" />
                      <span>Chat &amp; Friends</span>
                    </span>
                    {chatBadgeCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold tabular-nums">
                        {chatBadgeCount}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    void handleCopyRoomId();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-white hover:bg-white/10 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>Copy Room ID ({room.roomCode})</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setRoomMenuOpen(false);
                    const url = `${window.location.origin}/?room=${encodeURIComponent(room.roomCode)}`;
                    try {
                      await navigator.clipboard.writeText(url);
                      onToast('Invite link copied.');
                    } catch {
                      onToast(url);
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-white hover:bg-white/10 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                  <span>Copy Share Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    setInviteOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-white hover:bg-white/10 cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>Phone / QR Invite</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    setSwitchRoomOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-white hover:bg-white/10 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-[#C084FC]" />
                  <span>Switch Room ({otherRooms.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    onOpenCoins();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[#FDE68A] hover:bg-white/10 cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>Coins ({isUnlimitedCoins(coins) ? '∞' : coins.toLocaleString('en-IN')})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    onOpenVip();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[#FDE68A] hover:bg-white/10 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>VIP Membership</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    onToggleAudioFx();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-white hover:bg-white/10 cursor-pointer"
                >
                  {audioFxMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-white/60" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />
                  )}
                  <span>{audioFxMuted ? 'Unmute Effects' : 'Mute Effects'}</span>
                </button>
                {canModerate && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoomMenuOpen(false);
                      setRoomAdminOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[#FBBF24] hover:bg-white/10 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Room Admin Settings</span>
                  </button>
                )}
                <div className="my-1 border-t border-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    onLeaveRoom();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[#FF909E] hover:bg-[#FF5A6E]/15 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Room</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Split Body (Full-bleed stage + translucent chat on mobile, sidebar chat on desktop) */}
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-[1fr_360px] min-h-0 overflow-hidden">
        {/* Left: Stage / Games + Floating Mobile Chat Feed */}
        <div className="flex flex-col min-h-0 overflow-hidden">
          {activeTab === 'none' ? (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Stage Seats (2 + 4 + 4 Gold Rings) */}
              <div className="shrink-0">
                <VoiceStage
                  room={room}
                  selfId={selfId}
                  friendIds={friendIds}
                  pendingOutgoingIds={pendingOutgoingIds}
                  onClaimSeat={(seatIndex) => {
                    chimeAudio.playSeatPop();
                    onSend({ type: 'seat:claim', roomId: room.id, seatIndex });
                  }}
                  onToggleLock={(seatIndex) =>
                    onSend({ type: 'seat:toggle_lock', roomId: room.id, seatIndex })
                  }
                  onKickFromSeat={(seatIndex) =>
                    onSend({ type: 'seat:kick', roomId: room.id, seatIndex })
                  }
                  onForceMute={(userId, muted) =>
                    onSend({ type: 'seat:force_mute', roomId: room.id, targetUserId: userId, muted })
                  }
                  onTransferHost={(userId) =>
                    onSend({ type: 'host:transfer', roomId: room.id, targetUserId: userId })
                  }
                  onToggleAdmin={(userId) =>
                    onSend({ type: 'room:toggle_admin', roomId: room.id, targetUserId: userId })
                  }
                  onApproveHand={(userId) =>
                    onSend({ type: 'hand:approve', roomId: room.id, targetUserId: userId })
                  }
                  onOpenGift={openGiftFor}
                  onOpenProfile={onOpenProfile}
                  onAddFriend={onAddFriend}
                  onOpenDirectChat={onOpenDirectChat ? (target) => onOpenDirectChat(target) : undefined}
                />
              </div>

              {/* Translucent Floating Chat Stream (Mobile/Tablet, matches screenshot!) */}
              <div className="lg:hidden flex-1 min-h-0 overflow-y-auto chime-scroll px-3.5 pt-2 pb-2 space-y-2">
                {room.topic && (
                  <div className="inline-block max-w-[92%] rounded-2xl bg-black/32 backdrop-blur-[3px] border border-white/10 px-3 py-2 text-xs text-white/95 leading-relaxed shadow-sm">
                    <span className="font-bold text-[#FDE68A] mr-1.5">★</span>
                    {room.topic}
                  </div>
                )}

                {room.messages.slice(-28).map((msg) => {
                  if (msg.type === 'system') {
                    return (
                      <div
                        key={msg.id}
                        className="rounded-xl bg-black/32 backdrop-blur-[2px] px-3 py-2 text-xs leading-relaxed text-white/90 max-w-[95%]"
                      >
                        <Bell className="w-3 h-3 inline mr-1.5 text-[#FBBF24] fill-[#FBBF24] -mt-0.5" />
                        <span className="font-bold text-[#FBBF24] mr-1">system:</span>
                        <span>{msg.text}</span>
                      </div>
                    );
                  }
                  if (msg.type === 'gift' && msg.gift) {
                    return (
                      <div
                        key={msg.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F59E0B]/30 to-[#EC4899]/25 backdrop-blur-sm border border-[#FBBF24]/30 px-3 py-1 text-xs text-[#FEF3C7]"
                      >
                        <span>{msg.gift.giftEmoji}</span>
                        <span className="font-bold text-white">{msg.userName}</span>
                        <span>sent {msg.gift.giftName}</span>
                        {(msg.gift.combo ?? 1) > 1 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#EC4899] text-[10px] font-black text-white tabular-nums">
                            ×{msg.gift.combo}
                          </span>
                        )}
                        <span>to</span>
                        <span className="font-bold text-[#FDE68A]">{msg.gift.recipientName}</span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={msg.id}
                      className="rounded-2xl bg-black/28 backdrop-blur-[2px] px-3 py-1.5 text-xs text-white/95 max-w-[90%] w-fit leading-snug"
                    >
                      <span className="font-bold text-[#FDE68A] mr-1.5">{msg.userName}:</span>
                      <span>{msg.text}</span>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden px-3 sm:px-5 pb-2">
              <div className="flex items-center justify-between gap-2 pb-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSend({ type: 'game:select', roomId: room.id, game: 'none' })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/45 hover:bg-black/60 border border-[#E8C680]/30 text-xs font-bold text-[#FDE68A] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Stage</span>
                </button>
                <div className="flex items-center gap-1 overflow-x-auto chime-scroll">
                  {GAME_TABS.filter((t) => t.id !== 'none').map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => onSend({ type: 'game:select', roomId: room.id, game: tab.id })}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#F59E0B] text-[#101223]'
                            : 'bg-black/35 text-white/75 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto chime-scroll min-h-0">
                {activeTab === 'bingo' && (
                  <BingoGame
                    game={room.game.bingo}
                    selfId={selfId}
                    onStart={() => onSend({ type: 'bingo:start', roomId: room.id })}
                    onCallNext={() => onSend({ type: 'bingo:call', roomId: room.id })}
                    onToggleAuto={() => onSend({ type: 'bingo:toggle_auto', roomId: room.id })}
                    onMark={(num) => onSend({ type: 'bingo:mark', roomId: room.id, num })}
                    onClaim={() => onSend({ type: 'bingo:claim', roomId: room.id })}
                  />
                )}
                {activeTab === 'jackaroo' && (
                  <JackarooGame
                    game={room.game.jackaroo}
                    selfId={selfId}
                    onStart={(fillBots) =>
                      onSend({ type: 'jackaroo:start', roomId: room.id, fillBots })
                    }
                    onPlayCard={(cardId, marbleIndex, swapTarget) =>
                      onSend({
                        type: 'jackaroo:play',
                        roomId: room.id,
                        cardId,
                        marbleIndex,
                        swapTarget,
                      })
                    }
                    onPass={() => onSend({ type: 'jackaroo:pass', roomId: room.id })}
                  />
                )}
                {activeTab === 'ludo' && (
                  <LudoGame
                    game={room.game.ludo}
                    selfId={selfId}
                    onStart={(fillBots) => onSend({ type: 'ludo:start', roomId: room.id, fillBots })}
                    onRoll={() => {
                      chimeAudio.playDiceRoll();
                      onSend({ type: 'ludo:roll', roomId: room.id });
                    }}
                    onMove={(tokenIndex) =>
                      onSend({ type: 'ludo:move', roomId: room.id, tokenIndex })
                    }
                  />
                )}
                {activeTab === 'draw' && (
                  <DrawAndGuessGame
                    game={room.game.draw}
                    selfId={selfId}
                    onStart={(practiceMode) =>
                      onSend({ type: 'draw:start', roomId: room.id, practiceMode })
                    }
                    onPickWord={(word) => onSend({ type: 'draw:pick_word', roomId: room.id, word })}
                    onStroke={(stroke) => onSend({ type: 'draw:stroke', roomId: room.id, stroke })}
                    onUndo={() => onSend({ type: 'draw:undo', roomId: room.id })}
                    onClear={() => onSend({ type: 'draw:clear', roomId: room.id })}
                    onNext={() => onSend({ type: 'draw:next', roomId: room.id })}
                  />
                )}
                {activeTab === 'emoji_quiz' && (
                  <EmojiQuizGame
                    game={room.game.emojiQuiz}
                    onStart={() => onSend({ type: 'quiz:start', roomId: room.id })}
                    onRevealHint={() => onSend({ type: 'quiz:hint', roomId: room.id })}
                    onGuess={(guess) => onSend({ type: 'quiz:guess', roomId: room.id, guess })}
                    onNext={() => onSend({ type: 'quiz:next', roomId: room.id })}
                  />
                )}
                {activeTab === 'dice' && (
                  <DiceTruthDareGame
                    game={room.game.dice}
                    onRoll={(mode) => {
                      chimeAudio.playDiceRoll();
                      onSend({ type: 'dice:roll', roomId: room.id, mode });
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Right Sidebar Chat & People */}
        <div className="hidden lg:block min-h-0 overflow-hidden bg-black/25 backdrop-blur-md border-l border-white/10">
          <RoomChat
            room={room}
            selfId={selfId}
            friendIds={friendIds}
            pendingOutgoingIds={pendingOutgoingIds}
            onSendChat={(text) => onSend({ type: 'chat:send', roomId: room.id, text })}
            onSendReaction={(emoji) => onSend({ type: 'reaction:send', roomId: room.id, emoji })}
            onOpenGift={openGiftFor}
            onApproveHand={(userId) =>
              onSend({ type: 'hand:approve', roomId: room.id, targetUserId: userId })
            }
            onToggleAdmin={(userId) =>
              onSend({ type: 'room:toggle_admin', roomId: room.id, targetUserId: userId })
            }
            onAddFriend={onAddFriend}
            onOpenDirectChat={onOpenDirectChat ? (target) => onOpenDirectChat(target) : undefined}
          />
        </div>
      </div>

      {/* Quick Emoji Reaction Popup */}
      {reactionPickerOpen && (
        <div className="fixed bottom-[72px] right-4 z-40 flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#1C122C]/95 backdrop-blur-md border border-[#E8C680]/30 shadow-2xl animate-soft-up">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSend({ type: 'reaction:send', roomId: room.id, emoji });
                setReactionPickerOpen(false);
              }}
              className="w-9 h-9 rounded-full hover:bg-white/10 text-xl flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Sleek Bottom Floating Action Bar (WePlay Voice Room Style) */}
      <footer className="relative z-20 px-3 sm:px-5 pb-3 pt-2 flex items-center gap-2 shrink-0 bg-gradient-to-t from-[#090510]/95 via-[#0D0816]/80 to-transparent">
        {/* Speaker FX Mute */}
        <button
          type="button"
          onClick={onToggleAudioFx}
          aria-label={audioFxMuted ? 'Unmute effects' : 'Mute effects'}
          className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer backdrop-blur-sm border border-white/10"
        >
          {audioFxMuted ? <VolumeX className="w-4 h-4 text-white/70" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Mic or Raise Hand */}
        {isSeated ? (
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micMuted || !micActive ? 'Unmute mic' : 'Mute mic'}
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors border ${
              micMuted || !micActive
                ? 'bg-white/12 hover:bg-white/20 text-[#FF909E] border-white/10'
                : 'bg-[#10B981] text-[#0B1120] border-[#6EE7B7]'
            }`}
          >
            {micMuted || !micActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSend({ type: 'hand:toggle', roomId: room.id })}
            aria-label="Raise hand"
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors border ${
              selfParticipant?.handRaised
                ? 'bg-[#F59E0B] text-[#101223] border-[#FDE68A]'
                : 'bg-white/12 hover:bg-white/20 text-white border-white/10'
            }`}
          >
            <Hand className="w-4 h-4" />
          </button>
        )}

        {/* Inline Pill Chat Input ("Type...") */}
        <form onSubmit={handleQuickChatSubmit} className="flex-1 min-w-0 relative">
          <input
            type="text"
            maxLength={240}
            value={chatDraft}
            onChange={(e) => setChatDraft(e.target.value)}
            placeholder="Type..."
            aria-label="Send room chat message"
            className="w-full h-10 pl-4 pr-10 rounded-full bg-white/12 hover:bg-white/16 focus:bg-white/20 border border-white/15 text-sm text-white placeholder:text-white/55 backdrop-blur-sm focus:outline-none focus:border-[#E8C680]/60"
          />
          {chatDraft.trim().length > 0 && (
            <button
              type="submit"
              aria-label="Send message"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#F59E0B] text-[#101223] flex items-center justify-center cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {/* Emoji Reactions */}
        <button
          type="button"
          onClick={() => setReactionPickerOpen((prev) => !prev)}
          aria-label="Send reaction"
          className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer border border-white/10"
        >
          <Smile className="w-5 h-5" />
        </button>

        {/* Gift Box */}
        <button
          type="button"
          onClick={() => openGiftFor()}
          aria-label="Send gift"
          className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FBBF24] via-[#F97316] to-[#EC4899] hover:brightness-110 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-lg active:scale-95 transition-transform"
        >
          <Gift className="w-5 h-5" />
        </button>

        {/* YouTube Music Player */}
        <button
          type="button"
          onClick={() => setMusicOpen(true)}
          aria-label="Open YouTube Music"
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer border transition-colors ${
            roomMusic.isPlaying
              ? 'bg-[#EF4444] text-white border-[#FCA5A5]'
              : 'bg-white/12 hover:bg-white/20 text-[#FDA4AF] border-white/10'
          }`}
        >
          <Music2 className="w-4 h-4" />
        </button>

        {/* Games Drawer */}
        <button
          type="button"
          onClick={() => setGamesDrawerOpen(true)}
          aria-label="Open party games"
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer border transition-colors ${
            activeTab !== 'none'
              ? 'bg-[#38BDF8] text-[#0B1120] border-[#BAE6FD]'
              : 'bg-white/12 hover:bg-white/20 text-white border-white/10'
          }`}
        >
          <Gamepad2 className="w-5 h-5" />
        </button>

        {/* More / Switch / Room Options */}
        <button
          type="button"
          onClick={() => setRoomMenuOpen(true)}
          aria-label="More room options"
          className="hidden sm:flex w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 text-white items-center justify-center shrink-0 cursor-pointer border border-white/10"
        >
          <LayoutGrid className="w-5 h-5" />
        </button>
      </footer>

      {/* Games Picker Drawer */}
      {gamesDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Party Games"
          onClick={() => setGamesDrawerOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1228] border border-[#E8C680]/25 p-5 space-y-4 animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-[#FBBF24]" />
                <span>Voice Room Games</span>
              </h2>
              <button
                type="button"
                onClick={() => setGamesDrawerOpen(false)}
                aria-label="Close games"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {GAME_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onSend({ type: 'game:select', roomId: room.id, game: tab.id });
                      setGamesDrawerOpen(false);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-2xl border text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#F59E0B] text-[#101223] border-[#FDE68A]'
                        : 'bg-white/8 hover:bg-white/14 text-white border-white/10'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <GiftModal
        open={giftOpen}
        gifts={gifts}
        participants={room.participants}
        selfId={selfId}
        initialRecipientId={giftRecipientId}
        coins={coins}
        onClose={() => setGiftOpen(false)}
        onSendGift={(recipientId, gift, combo) => {
          onSendGift(recipientId, gift, combo);
          const recipient = room.participants.find((p) => p.id === recipientId);
          setLastComboGift({
            recipientId,
            recipientName: recipient?.name ?? 'User',
            gift,
            combo,
            streak: combo,
          });
          if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
          comboTimerRef.current = window.setTimeout(() => setLastComboGift(null), 6500);
        }}
        onOpenCoins={onOpenCoins}
      />

      {/* Quick-Tap Combo Repeat Button */}
      {lastComboGift && (
        <button
          type="button"
          onClick={() => {
            onSendGift(lastComboGift.recipientId, lastComboGift.gift, lastComboGift.combo);
            setLastComboGift((prev) =>
              prev ? { ...prev, streak: prev.streak + prev.combo } : null,
            );
            if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
            comboTimerRef.current = window.setTimeout(() => setLastComboGift(null), 6500);
          }}
          className="fixed right-4 bottom-20 z-30 flex items-center gap-2 pl-2.5 pr-4 py-2 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#EC4899] to-[#8B5CF6] border-2 border-[#FEF08A] text-white shadow-2xl cursor-pointer active:scale-95 transition-transform animate-soft-up"
        >
          <span className="text-2xl leading-none" aria-hidden="true">
            {lastComboGift.gift.emoji}
          </span>
          <span className="flex flex-col items-start leading-tight">
            <span className="text-[11px] font-black uppercase tracking-wide">
              Combo +{lastComboGift.combo}
            </span>
            <span className="text-[10px] font-bold text-[#FEF08A] tabular-nums">
              Total ×{lastComboGift.streak}
            </span>
          </span>
        </button>
      )}

      <PhoneInviteModal
        open={inviteOpen}
        roomId={room.id}
        roomCode={room.roomCode}
        roomTitle={room.title}
        onClose={() => setInviteOpen(false)}
        onToast={onToast}
      />

      {/* Quick Switch Room Modal */}
      {switchRoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setSwitchRoomOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1228] border border-white/12 p-5 space-y-4 max-h-[80vh] overflow-y-auto chime-scroll animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-[#A78BFA]" />
                <span>Switch Room</span>
              </h2>
              <button
                type="button"
                onClick={() => setSwitchRoomOpen(false)}
                aria-label="Close switch room"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {otherRooms.length === 0 ? (
              <p className="text-sm text-white/65 py-4">No other live rooms right now.</p>
            ) : (
              <div className="space-y-2">
                {otherRooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSwitchRoomOpen(false);
                      onSwitchRoom(r.id);
                    }}
                    className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/6 hover:bg-white/12 border border-white/10 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{r.title}</span>
                        <span
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold text-white shrink-0 tabular-nums"
                          style={{ background: getRoomLevelInfo(r.xp ?? 0).color }}
                        >
                          Lv.{r.level ?? getRoomLevelInfo(r.xp ?? 0).level}
                        </span>
                      </p>
                      <p className="text-xs text-white/65 mt-0.5 tabular-nums">
                        <span className="font-mono text-[#FDE68A]">ID: {r.roomCode}</span> ·{' '}
                        {r.category} · {r.speakerCount}/10 seats
                      </p>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-[#3B82F6] text-white text-xs font-bold shrink-0">
                      Join
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* In-Room Host & Voice Room Admin Drawer */}
      {roomAdminOpen && canModerate && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setRoomAdminOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#1A1228] border border-white/12 p-6 space-y-5 max-h-[90vh] overflow-y-auto chime-scroll animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  {isHost ? (
                    <Crown className="w-5 h-5 text-[#FFB020]" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-[#3B82F6]" />
                  )}
                  <span>{isHost ? 'Host & Room Admin' : 'Room Admin Controls'}</span>
                </h2>
                <p className="text-xs text-white/65">
                  Manage seats, room admins, and stage details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoomAdminOpen(false)}
                aria-label="Close room admin"
                className="w-9 h-9 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Room Info */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSend({
                  type: 'room:update_info',
                  roomId: room.id,
                  title: adminTitle.trim() || room.title,
                  topic: adminTopic.trim(),
                  backdrop: adminBackdrop,
                });
                onToast('Room details updated.');
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">Room title</label>
                <input
                  type="text"
                  maxLength={60}
                  value={adminTitle}
                  onChange={(e) => setAdminTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/12 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">Topic / Rules</label>
                <input
                  type="text"
                  maxLength={140}
                  value={adminTopic}
                  onChange={(e) => setAdminTopic(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/12 text-sm text-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={adminBackdrop}
                  onChange={(e) => setAdminBackdrop(e.target.value as RoomBackdropId)}
                  aria-label="Backdrop"
                  className="flex-1 h-10 px-3 rounded-xl bg-black/40 border border-white/12 text-xs text-white"
                >
                  <option value="lounge">Twilight Rooftop</option>
                  <option value="karaoke">Vinyl Studio</option>
                  <option value="games">Game Lounge</option>
                  <option value="chill">Rainy Window</option>
                </select>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-xl bg-[#FFB020] hover:bg-[#FFC24D] text-[#101223] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Save Info
                </button>
              </div>
            </form>

            {/* Custom Voice Room Background */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <input
                ref={bgInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Upload custom voice room background"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setUploadingBg(true);
                  try {
                    const dataUrl = await processRoomBackgroundFile(file);
                    onSend({
                      type: 'room:update_info',
                      roomId: room.id,
                      customBackdrop: dataUrl,
                    });
                    onToast('Custom room background updated live!');
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Could not upload background.');
                  } finally {
                    setUploadingBg(false);
                  }
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4 text-[#FFB020]" />
                  <span>Custom Room Background</span>
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={uploadingBg}
                    onClick={() => bgInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#3B82F6]/20 hover:bg-[#3B82F6]/30 text-[#93C5FD] text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{uploadingBg ? 'Uploading...' : hasCustomBg ? 'Change Image' : 'Upload Image'}</span>
                  </button>
                  {hasCustomBg && (
                    <button
                      type="button"
                      onClick={() => {
                        onSend({
                          type: 'room:update_info',
                          roomId: room.id,
                          customBackdrop: null,
                        });
                        onToast('Reverted to preset backdrop.');
                      }}
                      aria-label="Remove custom background"
                      className="w-8 h-8 rounded-lg bg-[#FF5A6E]/20 hover:bg-[#FF5A6E]/30 text-[#FF909E] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="relative h-24 rounded-xl overflow-hidden border border-white/10">
                <img
                  src={activeBgSrc}
                  alt="Current room background"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <span className="absolute bottom-2 left-3 text-[11px] font-semibold text-white">
                  {hasCustomBg ? 'Custom Photo Active' : `Preset: ${backdrop.label}`}
                </span>
              </div>
            </div>

            {/* Room Admin Promotion */}
            {isHost && humans.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#3B82F6]" />
                  <span>Promote Room Admins</span>
                </p>
                <div className="space-y-1.5">
                  {humans.map((u) => {
                    const promoted = (room.adminIds ?? []).includes(u.id);
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs"
                      >
                        <span className="font-semibold text-white truncate">{u.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onSend({ type: 'room:toggle_admin', roomId: room.id, targetUserId: u.id })
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                            promoted ? 'bg-[#3B82F6] text-white' : 'bg-white/10 hover:bg-white/16 text-white/80'
                          }`}
                        >
                          {promoted ? 'Remove Admin' : 'Make Admin'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Stage Seats (1–10) */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <p className="text-xs font-bold text-white">Stage seats (1–10)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {room.seats.map((seat) => {
                  const occ = seat.userId ? room.participants.find((p) => p.id === seat.userId) : null;
                  return (
                    <div
                      key={seat.index}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs"
                    >
                      <p className="font-semibold text-white truncate">
                        Seat {seat.index + 1} · {occ ? occ.name : seat.locked ? 'Locked' : 'Open'}
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        {occ && occ.id !== selfId && (
                          <>
                            <button
                              type="button"
                              title={occ.isForceMuted ? 'Unmute' : 'Force mute'}
                              onClick={() =>
                                onSend({
                                  type: 'seat:force_mute',
                                  roomId: room.id,
                                  targetUserId: occ.id,
                                  muted: !occ.isForceMuted,
                                })
                              }
                              className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/14 text-[#FFB020] flex items-center justify-center cursor-pointer"
                            >
                              <MicOff className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Remove from seat"
                              onClick={() =>
                                onSend({ type: 'seat:kick', roomId: room.id, seatIndex: seat.index })
                              }
                              className="w-7 h-7 rounded-lg bg-white/8 hover:bg-[#FF5A6E]/25 text-[#FF909E] flex items-center justify-center cursor-pointer"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          title={seat.locked ? 'Unlock seat' : 'Lock seat'}
                          onClick={() =>
                            onSend({ type: 'seat:toggle_lock', roomId: room.id, seatIndex: seat.index })
                          }
                          className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/14 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                        >
                          {seat.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <YouTubeMusicPlayer
        open={musicOpen}
        roomId={room.id}
        music={roomMusic}
        onClose={() => setMusicOpen(false)}
        onSend={onSend}
        onToast={onToast}
      />
    </div>
  );
}
