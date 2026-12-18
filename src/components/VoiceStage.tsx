import { useState } from 'react';
import {
  Crown,
  Gift,
  Hand,
  Heart,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  ShieldCheck,
  Unlock,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion';
import type { AvatarId, RoomDetail, RoomParticipant, RoomSeat } from '../../shared/types.ts';
import { formatCharmCompact } from '../../shared/types.ts';
import { isVipActive } from '../lib/media.ts';
import { Avatar } from './Avatar.tsx';
import { VipBadgeCrest } from './VipBadgeCrest.tsx';

interface VoiceStageProps {
  room: RoomDetail;
  selfId: string;
  friendIds?: Set<string>;
  pendingOutgoingIds?: Set<string>;
  onClaimSeat: (seatIndex: number) => void;
  onToggleLock: (seatIndex: number) => void;
  onKickFromSeat: (seatIndex: number) => void;
  onForceMute: (userId: string, muted: boolean) => void;
  onTransferHost: (userId: string) => void;
  onToggleAdmin: (userId: string) => void;
  onApproveHand: (userId: string) => void;
  onOpenGift: (recipientId: string) => void;
  onOpenProfile?: () => void;
  onAddFriend?: (targetUserId: string) => void;
  onOpenDirectChat?: (target: { userId: string; name: string; avatar: AvatarId }) => void;
}

function HeartbeatConnector() {
  return (
    <svg
      viewBox="0 0 64 28"
      className="w-10 sm:w-14 h-6 text-white/75 shrink-0 -mt-5 drop-shadow-[0_0_8px_rgba(255,215,140,0.45)]"
      aria-hidden="true"
    >
      <path
        d="M2 14 H16 L21 6 L27 22 L33 4 L38 19 L43 14 H62"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VoiceStage({
  room,
  selfId,
  friendIds,
  pendingOutgoingIds,
  onClaimSeat,
  onToggleLock,
  onKickFromSeat,
  onForceMute,
  onTransferHost,
  onToggleAdmin,
  onApproveHand,
  onOpenGift,
  onOpenProfile,
  onAddFriend,
  onOpenDirectChat,
}: VoiceStageProps) {
  const [menuSeatIndex, setMenuSeatIndex] = useState<number | null>(null);
  const isHost = room.hostId === selfId;
  const canModerate = isHost || (room.adminIds ?? []).includes(selfId);
  const participantMap = new Map<string, RoomParticipant>(
    room.participants.map((p) => [p.id, p]),
  );

  const raisedHands = room.participants.filter((p) => p.handRaised && p.seatIndex === null);
  const topLeftSeat = room.seats[0];
  const topRightSeat = room.seats[1];
  const lowerSeats = room.seats.slice(2);

  const renderSeat = (seat: RoomSeat, spotlight = false) => {
    const occupant = seat.userId ? participantMap.get(seat.userId) ?? null : null;
    const isSelf = occupant?.id === selfId;
    const isSeatHost = occupant ? occupant.id === room.hostId : seat.index === 0;
    const menuOpen = menuSeatIndex === seat.index;

    return (
      <div
        key={seat.index}
        className={`relative flex flex-col items-center ${spotlight ? 'gap-1.5' : 'gap-1'}`}
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.91 }}
          transition={{ type: 'spring', stiffness: 460, damping: 22 }}
          onClick={() => {
            if (!occupant) {
              if (seat.locked && !isHost) return;
              onClaimSeat(seat.index);
              return;
            }
            if (isSelf) {
              if (onOpenProfile) {
                onOpenProfile();
              } else {
                setMenuSeatIndex(menuOpen ? null : seat.index);
              }
            } else if (canModerate || !occupant.isBot) {
              setMenuSeatIndex(menuOpen ? null : seat.index);
            } else {
              onOpenGift(occupant.id);
            }
          }}
          className={`group relative rounded-full flex items-center justify-center transition-colors duration-200 cursor-pointer ${
            spotlight ? 'w-[76px] h-[76px] sm:w-[88px] sm:h-[88px]' : 'w-[58px] h-[58px] sm:w-[68px] sm:h-[68px]'
          } ${
            occupant
              ? 'ring-2 ring-[#E8C680]/80 shadow-[0_0_20px_rgba(232,198,128,0.25)]'
              : seat.locked
                ? 'bg-black/35 border border-white/20 text-white/45 backdrop-blur-[2px]'
                : 'bg-black/25 border-[1.5px] border-[#E8C680]/80 text-[#F7E5B7] hover:bg-black/40 hover:border-[#FFE4A3] backdrop-blur-[2px] shadow-[0_0_16px_rgba(232,198,128,0.16)]'
          }`}
          aria-label={
            occupant
              ? `${occupant.name} on seat ${seat.index + 1}`
              : seat.locked
                ? `Seat ${seat.index + 1} locked`
                : `Claim seat ${seat.index + 1}`
          }
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {occupant ? (
              <motion.div
                key={`occ-${occupant.id}`}
                layoutId={`voice-seat-avatar-${occupant.id}`}
                initial={{ scale: 0.25, y: 18, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0.28, y: 14, opacity: 0, transition: { duration: 0.19, ease: 'easeIn' } }}
                transition={{ type: 'spring', stiffness: 460, damping: 20, mass: 0.85 }}
                className="relative w-full h-full flex items-center justify-center"
              >
                {/* Golden spring landing ripple ring when jumping onto a seat */}
                <motion.span
                  aria-hidden="true"
                  initial={{ scale: 0.8, opacity: 0.9 }}
                  animate={{ scale: 1.55, opacity: 0 }}
                  transition={{ duration: 0.58, ease: 'easeOut' }}
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#FDE68A]"
                />
                <Avatar
                  avatar={occupant.avatar}
                  name={occupant.name}
                  size={spotlight ? 'xl' : 'lg'}
                  speaking={occupant.isSpeaking && !occupant.isMuted}
                  audioLevel={occupant.audioLevel}
                  vip={isVipActive(occupant.vipExpiresAt)}
                />
                {isSeatHost && (
                  <motion.span
                    initial={{ scale: 0, rotate: -25 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 16, delay: 0.08 }}
                    aria-label="Host"
                    className="absolute -top-1 -right-1 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gradient-to-br from-[#FCD34D] to-[#F59E0B] text-[#101223] flex items-center justify-center shadow-md"
                  >
                    <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </motion.span>
                )}
                {!isSeatHost && occupant.isAdmin && (
                  <motion.span
                    initial={{ scale: 0, rotate: -20 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 16, delay: 0.08 }}
                    aria-label="Room Admin"
                    className="absolute -top-1 -right-1 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#3B82F6] text-white flex items-center justify-center shadow-md"
                  >
                    <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </motion.span>
                )}
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.05 }}
                  className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center border border-[#191026] ${
                    occupant.isMuted || occupant.isForceMuted
                      ? 'bg-[#2B1F3A] text-[#FF858F]'
                      : occupant.isSpeaking
                        ? 'bg-[#2ECC8F] text-[#131218]'
                        : 'bg-[#2B1F3A] text-[#F7F5F2]'
                  }`}
                >
                  {occupant.isMuted || occupant.isForceMuted ? (
                    <MicOff className="w-2.5 h-2.5" />
                  ) : (
                    <Mic className="w-2.5 h-2.5" />
                  )}
                </motion.span>
              </motion.div>
            ) : seat.locked ? (
              <motion.span
                key={`lock-${seat.index}`}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0, transition: { duration: 0.14 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                className="flex items-center justify-center"
              >
                <Lock className={spotlight ? 'w-5 h-5' : 'w-4 h-4'} />
              </motion.span>
            ) : (
              <motion.span
                key={`open-${seat.index}`}
                initial={{ scale: 0.45, rotate: -45, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                exit={{ scale: 0.45, rotate: 45, opacity: 0, transition: { duration: 0.14 } }}
                transition={{ type: 'spring', stiffness: 440, damping: 20 }}
                className="flex items-center justify-center"
              >
                <Plus
                  className={`${spotlight ? 'w-7 h-7' : 'w-5 h-5'} stroke-[1.7] opacity-85 group-hover:opacity-100`}
                />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        {/* Host / Admin quick-lock icon for empty seat */}
        <AnimatePresence>
          {!occupant && canModerate && (
            <motion.button
              type="button"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 480, damping: 22 }}
              onClick={() => onToggleLock(seat.index)}
              title={seat.locked ? 'Unlock seat' : 'Lock seat'}
              aria-label={seat.locked ? `Unlock seat ${seat.index + 1}` : `Lock seat ${seat.index + 1}`}
              className="absolute -top-1 right-0 sm:right-1 w-6 h-6 rounded-full bg-black/55 border border-[#E8C680]/40 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
            >
              {seat.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            </motion.button>
          )}
        </AnimatePresence>

        {/* Seat Label */}
        <div className="text-center max-w-[82px] sm:max-w-[108px] min-h-[18px]">
          <AnimatePresence mode="wait" initial={false}>
            {occupant ? (
              <motion.div
                key={`label-${occupant.id}`}
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.88, transition: { duration: 0.14 } }}
                transition={{ type: 'spring', stiffness: 440, damping: 24 }}
              >
                <p className="text-[11px] sm:text-xs font-semibold text-white flex items-center justify-center gap-0.5 max-w-full drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                  {isVipActive(occupant.vipExpiresAt) && (
                    <VipBadgeCrest level={occupant.vipLevel ?? 1} size="xs" />
                  )}
                  <span className="truncate">{occupant.name}</span>
                </p>
                {(occupant.charm ?? 0) > 0 && (
                  <p className="inline-flex items-center justify-center gap-0.5 text-[10px] font-bold text-[#FBCFE8] tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                    <Heart className="w-2.5 h-2.5 fill-[#EC4899] text-[#EC4899]" />
                    <span title={`${(occupant.charm ?? 0).toLocaleString('en-IN')} charm`}>
                      {formatCharmCompact(occupant.charm ?? 0)}
                    </span>
                  </p>
                )}
              </motion.div>
            ) : seat.locked ? (
              <motion.p
                key={`locked-label-${seat.index}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="text-[10px] font-medium text-white/50"
              >
                Locked
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Context Popover Menu */}
        <AnimatePresence>
          {menuOpen && occupant && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -4 }}
              transition={{ type: 'spring', stiffness: 480, damping: 24 }}
              style={{ transformOrigin: 'top center' }}
              className="absolute top-full mt-1 z-30 w-44 rounded-xl bg-[#20162E]/95 backdrop-blur-md border border-[#E8C680]/30 shadow-2xl p-1.5 text-left"
              onMouseLeave={() => setMenuSeatIndex(null)}
            >
            {isSelf && onOpenProfile && (
              <button
                type="button"
                onClick={() => {
                  onOpenProfile();
                  setMenuSeatIndex(null);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#F8FAFC] hover:bg-white/10 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[#38BDF8]" />
                My Profile
              </button>
            )}
            {!isSelf && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onOpenGift(occupant.id);
                    setMenuSeatIndex(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#F7F5F2] hover:bg-white/10 cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5 text-[#F5A623]" />
                  Send Gift
                </button>
                {!occupant.isBot && onOpenDirectChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDirectChat({
                        userId: occupant.id,
                        name: occupant.name,
                        avatar: occupant.avatar,
                      });
                      setMenuSeatIndex(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#7DD3FC] hover:bg-white/10 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Direct Chat
                  </button>
                )}
                {!occupant.isBot && onAddFriend && (
                  <button
                    type="button"
                    disabled={friendIds?.has(occupant.id) || pendingOutgoingIds?.has(occupant.id)}
                    onClick={() => {
                      onAddFriend(occupant.id);
                      setMenuSeatIndex(null);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium hover:bg-white/10 cursor-pointer disabled:opacity-65 ${
                      friendIds?.has(occupant.id) ? 'text-[#6EE7B7]' : 'text-[#F9A8D4]'
                    }`}
                  >
                    {friendIds?.has(occupant.id) ? (
                      <UserCheck className="w-3.5 h-3.5" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    {friendIds?.has(occupant.id)
                      ? 'Friends'
                      : pendingOutgoingIds?.has(occupant.id)
                        ? 'Request Sent'
                        : 'Add Friend'}
                  </button>
                )}
              </>
            )}
            {canModerate && !isSelf && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onForceMute(occupant.id, !occupant.isForceMuted);
                    setMenuSeatIndex(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#F8FAFC] hover:bg-white/10 cursor-pointer"
                >
                  <MicOff className="w-3.5 h-3.5 text-[#FF909E]" />
                  {occupant.isForceMuted ? 'Allow Mic' : 'Mute Speaker'}
                </button>
                {isHost && !occupant.isBot && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleAdmin(occupant.id);
                        setMenuSeatIndex(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#93C5FD] hover:bg-white/10 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {occupant.isAdmin ? 'Remove Admin' : 'Make Admin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onTransferHost(occupant.id);
                        setMenuSeatIndex(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#F8FAFC] hover:bg-white/10 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5 text-[#FFB020]" />
                      Make Host
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onKickFromSeat(seat.index);
                    setMenuSeatIndex(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#FF909E] hover:bg-white/10 cursor-pointer"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  Move to Audience
                </button>
              </>
            )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={`voice-stage-${room.id}`}>
        <div className="flex flex-col justify-start px-3 sm:px-6 pt-3 pb-2 gap-4 sm:gap-5">
          {/* Top 2 Spotlight Seats with glowing heartbeat waveform connector */}
          <div className="flex items-center justify-center gap-2 sm:gap-5 pt-1">
            {topLeftSeat && renderSeat(topLeftSeat, true)}
            <HeartbeatConnector />
            {topRightSeat && renderSeat(topRightSeat, true)}
          </div>

          {/* 8 Lower Stage Seats (2 rows of 4 gold-rimmed circles) */}
          <div className="grid grid-cols-4 gap-x-2 gap-y-3 sm:gap-x-6 sm:gap-y-5 max-w-xl w-full mx-auto">
            {lowerSeats.map((seat) => renderSeat(seat, false))}
          </div>

          {/* Raise Hand Queue (Host / Room Admin view) */}
          <AnimatePresence>
            {canModerate && raisedHands.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="max-w-lg w-full mx-auto rounded-2xl bg-black/45 backdrop-blur-md border border-[#E8C680]/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs text-[#FDE68A] font-medium">
                  <Hand className="w-4 h-4" />
                  <span>
                    {raisedHands.length} {raisedHands.length === 1 ? 'listener' : 'listeners'} requesting a seat
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {raisedHands.map((p) => (
                    <motion.button
                      key={p.id}
                      type="button"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.93 }}
                      onClick={() => onApproveHand(p.id)}
                      className="px-3 py-1 rounded-full bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      Invite {p.name}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}
