import { useEffect, useRef, useState } from 'react';
import { Gift, Hand, MessageCircle, Send, ShieldCheck, UserCheck, UserPlus, Users } from 'lucide-react';
import type { AvatarId, RoomDetail } from '../../shared/types.ts';
import { QUICK_REACTIONS } from '../lib/assets.ts';
import { isVipActive } from '../lib/media.ts';
import { Avatar } from './Avatar.tsx';

interface RoomChatProps {
  room: RoomDetail;
  selfId: string;
  friendIds?: Set<string>;
  pendingOutgoingIds?: Set<string>;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onOpenGift: (recipientId: string) => void;
  onApproveHand: (userId: string) => void;
  onToggleAdmin: (userId: string) => void;
  onAddFriend?: (targetUserId: string) => void;
  onOpenDirectChat?: (target: { userId: string; name: string; avatar: AvatarId }) => void;
}

export function RoomChat({
  room,
  selfId,
  friendIds,
  pendingOutgoingIds,
  onSendChat,
  onSendReaction,
  onOpenGift,
  onApproveHand,
  onToggleAdmin,
  onAddFriend,
  onOpenDirectChat,
}: RoomChatProps) {
  const [tab, setTab] = useState<'chat' | 'people'>('chat');
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const isHost = room.hostId === selfId;
  const canModerate = isHost || (room.adminIds ?? []).includes(selfId);

  const isGuessMode =
    room.game.type === 'draw' &&
    room.game.draw.phase === 'drawing' &&
    room.game.draw.drawerId !== selfId &&
    !room.game.draw.guessedUserIds.includes(selfId);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.messages.length, tab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSendChat(text);
    setDraft('');
  };

  return (
    <aside className="flex flex-col h-full bg-[#1C1A23] border-l border-white/8 min-h-0">
      {/* Header Tabs */}
      <div className="flex items-center gap-1 p-2 border-b border-white/8 shrink-0">
        <button
          type="button"
          onClick={() => setTab('chat')}
          className={`flex-1 py-2 px-3 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'chat'
              ? 'bg-[#2B2736] text-[#F7F5F2]'
              : 'text-[#A6A1B0] hover:text-[#F7F5F2]'
          }`}
        >
          Room Chat
        </button>
        <button
          type="button"
          onClick={() => setTab('people')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'people'
              ? 'bg-[#2B2736] text-[#F7F5F2]'
              : 'text-[#A6A1B0] hover:text-[#F7F5F2]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span className="tabular-nums">People ({room.participants.length})</span>
        </button>
      </div>

      {tab === 'chat' ? (
        <>
          <div className="flex-1 overflow-y-auto chime-scroll p-4 space-y-3 min-h-0">
            {room.messages.map((msg) => {
              if (msg.type === 'system' || msg.type === 'game') {
                return (
                  <p
                    key={msg.id}
                    className={`text-xs leading-relaxed ${
                      msg.type === 'game' ? 'text-[#F5A623]' : 'text-[#9E98AA]'
                    }`}
                  >
                    {msg.text}
                  </p>
                );
              }
              if (msg.type === 'guess_correct') {
                return (
                  <div
                    key={msg.id}
                    className="px-3 py-2 rounded-xl bg-[#2ECC8F]/12 border border-[#2ECC8F]/25 text-xs font-medium text-[#7CF0BE]"
                  >
                    {msg.text}
                  </div>
                );
              }
              if (msg.type === 'gift' && msg.gift) {
                return (
                  <div
                    key={msg.id}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-xs text-[#F7F5F2]"
                  >
                    <span className="text-lg leading-none" aria-hidden="true">
                      {msg.gift.giftEmoji}
                    </span>
                    <span className="leading-snug">
                      <span className="font-semibold">{msg.userName}</span> sent{' '}
                      <span className="font-semibold text-[#F5A623]">{msg.gift.giftName}</span>
                      {(msg.gift.combo ?? 1) > 1 && (
                        <span className="ml-1 inline-flex items-center px-1.5 py-0.5 rounded bg-gradient-to-r from-[#F59E0B] to-[#EC4899] text-[10px] font-black text-white tabular-nums">
                          ×{msg.gift.combo}
                        </span>
                      )}{' '}
                      to <span className="font-semibold">{msg.gift.recipientName}</span>
                    </span>
                  </div>
                );
              }

              const isSelf = msg.userId === selfId;
              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  {msg.userAvatar && (
                    <Avatar avatar={msg.userAvatar} name={msg.userName ?? 'Guest'} size="xs" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span
                        className={`text-xs font-semibold truncate ${
                          isSelf ? 'text-[#F5A623]' : 'text-[#D6D1E0]'
                        }`}
                      >
                        {msg.userName}
                      </span>
                      <span className="text-[10px] text-[#787384] tabular-nums shrink-0">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-[#F7F5F2] leading-relaxed break-words">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          {/* Quick Reactions Row */}
          <div className="px-3 py-2 border-t border-white/6 flex items-center justify-between gap-1 shrink-0">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSendReaction(emoji)}
                aria-label={`Send ${emoji} reaction`}
                className="flex-1 h-9 rounded-lg hover:bg-white/8 active:scale-90 text-base transition-transform cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Input Form */}
          <form onSubmit={handleSubmit} className="p-3 border-t border-white/8 shrink-0">
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={240}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={isGuessMode ? 'Type your word guess...' : 'Say something to the room...'}
                aria-label={isGuessMode ? 'Guess the drawing' : 'Chat message'}
                className={`flex-1 h-11 px-3.5 rounded-xl bg-[#131218] border text-sm text-[#F7F5F2] placeholder:text-[#787384] min-w-0 ${
                  isGuessMode ? 'border-[#2ECC8F]/50 focus:border-[#2ECC8F]' : 'border-white/10 focus:border-[#F5A623]'
                }`}
              />
              <button
                type="submit"
                aria-label="Send message"
                className="w-11 h-11 rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </>
      ) : (
        <div className="flex-1 overflow-y-auto chime-scroll p-3 space-y-1.5 min-h-0">
          {room.participants.map((p) => {
            const isSelf = p.id === selfId;
            const roleLabel =
              p.id === room.hostId
                ? 'Host'
                : p.isAdmin
                  ? 'Room Admin'
                  : p.isBot
                    ? 'Bot'
                    : p.seatIndex !== null
                      ? `Seat ${p.seatIndex + 1}`
                      : 'Listener';
            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    avatar={p.avatar}
                    name={p.name}
                    size="sm"
                    speaking={p.isSpeaking && !p.isMuted}
                    audioLevel={p.audioLevel}
                    vip={isVipActive(p.vipExpiresAt)}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F8FAFC] truncate">
                      {isVipActive(p.vipExpiresAt) && (
                        <span className="text-[#FFB020] font-bold text-[11px] mr-1.5">VIP</span>
                      )}
                      {p.name}
                      {isSelf ? ' (you)' : ''}
                    </p>
                    <p className="text-xs text-[#9AA8C7] tabular-nums">
                      {roleLabel}
                      {p.sessionScore > 0 ? ` · ${p.sessionScore} pts` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {p.handRaised && p.seatIndex === null && canModerate && (
                    <button
                      type="button"
                      onClick={() => onApproveHand(p.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFB020] text-[#101223] text-xs font-semibold cursor-pointer"
                    >
                      <Hand className="w-3 h-3" />
                      Seat
                    </button>
                  )}
                  {isHost && !isSelf && !p.isBot && (
                    <button
                      type="button"
                      onClick={() => onToggleAdmin(p.id)}
                      title={p.isAdmin ? 'Remove Room Admin' : 'Make Room Admin'}
                      aria-label={p.isAdmin ? `Remove ${p.name} as Room Admin` : `Make ${p.name} Room Admin`}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
                        p.isAdmin
                          ? 'bg-[#3B82F6] text-white'
                          : 'bg-white/6 hover:bg-white/12 text-[#93C5FD]'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </button>
                  )}
                  {!isSelf && !p.isBot && onOpenDirectChat && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDirectChat({ userId: p.id, name: p.name, avatar: p.avatar })
                      }
                      aria-label={`Chat with ${p.name}`}
                      title="Direct chat"
                      className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/12 text-[#7DD3FC] flex items-center justify-center cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {!isSelf && !p.isBot && onAddFriend && (
                    <button
                      type="button"
                      disabled={friendIds?.has(p.id) || pendingOutgoingIds?.has(p.id)}
                      onClick={() => onAddFriend(p.id)}
                      aria-label={`Add ${p.name} as friend`}
                      title={
                        friendIds?.has(p.id)
                          ? 'Friends'
                          : pendingOutgoingIds?.has(p.id)
                            ? 'Request sent'
                            : 'Add friend'
                      }
                      className={`w-8 h-8 rounded-lg bg-white/6 hover:bg-white/12 flex items-center justify-center cursor-pointer disabled:opacity-65 ${
                        friendIds?.has(p.id) ? 'text-[#6EE7B7]' : 'text-[#F9A8D4]'
                      }`}
                    >
                      {friendIds?.has(p.id) ? (
                        <UserCheck className="w-3.5 h-3.5" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => onOpenGift(p.id)}
                      aria-label={`Send gift to ${p.name}`}
                      className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/12 text-[#FFB020] flex items-center justify-center cursor-pointer"
                    >
                      <Gift className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
