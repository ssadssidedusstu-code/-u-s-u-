import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  DoorOpen,
  MessageCircle,
  Search,
  Send,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AvatarId,
  DirectMessage,
  FriendSummary,
  RoomSummary,
  SocialSnapshot,
  UserProfile,
} from '../../shared/types.ts';
import { isVipActive } from '../lib/media.ts';
import { Avatar } from './Avatar.tsx';
import { VipBadgeCrest } from './VipBadgeCrest.tsx';

export type ChatSubTab = 'chats' | 'friends' | 'add';

export interface PeerTarget {
  userId: string;
  name: string;
  avatar: AvatarId;
}

interface ChatFriendsViewProps {
  selfProfile: UserProfile;
  social: SocialSnapshot;
  rooms: RoomSummary[];
  activeRoomId?: string | null;
  initialSubTab?: ChatSubTab;
  initialPeer?: PeerTarget | null;
  inModal?: boolean;
  onSendDm: (targetUserId: string, text: string, roomInvite?: { roomId: string }) => void;
  onMarkRead: (friendId: string) => void;
  onAddFriend: (targetUserId: string) => void;
  onRespondRequest: (requestId: string, accept: boolean) => void;
  onRemoveFriend: (targetUserId: string) => void;
  onJoinRoom: (roomId: string) => void;
  onToast: (message: string) => void;
  onClose?: () => void;
}

const QUICK_EMOJIS = ['👋', '😄', '🔥', '❤️', '🎉', '🙏', '🎮', '🎤'];

function formatTime(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function ChatFriendsView({
  selfProfile,
  social,
  rooms,
  activeRoomId,
  initialSubTab = 'chats',
  initialPeer = null,
  inModal = false,
  onSendDm,
  onMarkRead,
  onAddFriend,
  onRespondRequest,
  onRemoveFriend,
  onJoinRoom,
  onToast,
  onClose,
}: ChatFriendsViewProps) {
  const [subTab, setSubTab] = useState<ChatSubTab>(initialPeer ? 'chats' : initialSubTab);
  const [selectedPeer, setSelectedPeer] = useState<PeerTarget | null>(initialPeer);
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [directIdInput, setDirectIdInput] = useState('');
  const msgEndRef = useRef<HTMLDivElement | null>(null);

  const friendMap = useMemo(
    () => new Map(social.friends.map((f) => [f.userId, f])),
    [social.friends],
  );
  const outgoingIds = useMemo(
    () => new Set(social.outgoingRequests.map((r) => r.toUserId)),
    [social.outgoingRequests],
  );
  const incomingByFromId = useMemo(
    () => new Map(social.incomingRequests.map((r) => [r.fromUserId, r])),
    [social.incomingRequests],
  );

  // Sync if parent explicitly opens a new peer
  useEffect(() => {
    if (initialPeer) {
      setSelectedPeer(initialPeer);
      setSubTab('chats');
    }
  }, [initialPeer]);

  // Mark thread read whenever viewing it or new message arrives in it
  const activeMessages: DirectMessage[] = selectedPeer
    ? social.conversations[selectedPeer.userId] ?? []
    : [];

  useEffect(() => {
    if (selectedPeer && social.unreadByFriend[selectedPeer.userId]) {
      onMarkRead(selectedPeer.userId);
    }
  }, [selectedPeer, activeMessages.length, social.unreadByFriend, onMarkRead]);

  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, selectedPeer?.userId]);

  const fetchUsers = useCallback(
    async (q: string) => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/users/search?q=${encodeURIComponent(q.trim())}&selfId=${encodeURIComponent(selfProfile.id)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as { users?: FriendSummary[] };
          setSearchResults(Array.isArray(data.users) ? data.users : []);
        }
      } catch {
        // Ignore transient network errors
      } finally {
        setSearching(false);
      }
    },
    [selfProfile.id],
  );

  useEffect(() => {
    if (subTab !== 'add') return;
    const timer = window.setTimeout(() => {
      void fetchUsers(searchQuery);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [subTab, searchQuery, fetchUsers]);

  // Build sorted conversation list (union of existing threads + selected peer + online friends)
  const conversationList = useMemo(() => {
    const peerIds = new Set<string>(Object.keys(social.conversations));
    if (selectedPeer) peerIds.add(selectedPeer.userId);
    for (const f of social.friends) peerIds.add(f.userId);

    const items = Array.from(peerIds).map((peerId) => {
      const friend = friendMap.get(peerId) ?? null;
      const msgs = social.conversations[peerId] ?? [];
      const lastMsg = msgs[msgs.length - 1] ?? null;
      const lastIncoming = [...msgs].reverse().find((m) => m.fromUserId === peerId);
      const name =
        friend?.name ??
        (selectedPeer?.userId === peerId ? selectedPeer.name : undefined) ??
        lastIncoming?.fromName ??
        peerId;
      const avatar: AvatarId =
        friend?.avatar ??
        (selectedPeer?.userId === peerId ? selectedPeer.avatar : undefined) ??
        lastIncoming?.fromAvatar ??
        'mono_indigo';
      return {
        peerId,
        name,
        avatar,
        online: friend?.online ?? false,
        vipExpiresAt: friend?.vipExpiresAt ?? null,
        vipLevel: friend?.vipLevel ?? 0,
        currentRoomCode: friend?.currentRoomCode ?? null,
        currentRoomTitle: friend?.currentRoomTitle ?? null,
        lastMsg,
        unread: social.unreadByFriend[peerId] ?? 0,
        lastTime: lastMsg?.timestamp ?? 0,
      };
    });

    return items.sort((a, b) => {
      if (b.unread !== a.unread) return b.unread - a.unread;
      if (b.lastTime !== a.lastTime) return b.lastTime - a.lastTime;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [social.conversations, social.friends, social.unreadByFriend, friendMap, selectedPeer]);

  const totalUnread = Object.values(social.unreadByFriend).reduce((sum, n) => sum + (n || 0), 0);

  const openChatWith = (user: { userId: string; name: string; avatar: AvatarId }) => {
    setSelectedPeer(user);
    setSubTab('chats');
    onMarkRead(user.userId);
  };

  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeer) return;
    const text = draft.trim();
    if (!text) return;
    onSendDm(selectedPeer.userId, text);
    setDraft('');
  };

  const handleInviteToRoom = () => {
    if (!selectedPeer) return;
    const inviteRoomId = activeRoomId ?? rooms[0]?.id;
    if (!inviteRoomId) {
      onToast('No live room available to invite right now.');
      return;
    }
    const targetRoom = rooms.find((r) => r.id === inviteRoomId);
    onSendDm(
      selectedPeer.userId,
      targetRoom ? `Come join me in ${targetRoom.title} (#${targetRoom.roomCode})!` : 'Join my room!',
      { roomId: inviteRoomId },
    );
    onToast(`Room invite sent to ${selectedPeer.name}.`);
  };

  const handleCopyMyId = async () => {
    try {
      await navigator.clipboard.writeText(selfProfile.id);
      onToast(`Copied your Player ID: ${selfProfile.id}`);
    } catch {
      onToast(`Your Player ID: ${selfProfile.id}`);
    }
  };

  const handleDirectAddById = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = directIdInput.trim();
    if (!cleaned) return;
    onAddFriend(cleaned);
    setDirectIdInput('');
  };

  // Theme tokens: bright WePlay style on main tab, sleek dark glass in room modal
  const shellClass = inModal
    ? 'bg-[#141122] text-[#F8FAFC]'
    : 'min-h-[calc(100vh-4rem)] bg-gradient-to-b from-[#FFFFFF] via-[#F7FAFE] to-[#EEF4FB] text-[#1E293B]';
  const cardClass = inModal
    ? 'bg-white/6 border border-white/10'
    : 'bg-white border border-slate-200/90 shadow-sm';
  const subtleText = inModal ? 'text-white/60' : 'text-[#64748B]';
  const tabBarClass = inModal ? 'bg-white/6 border-white/10' : 'bg-white border-slate-200 shadow-sm';
  const inputClass = inModal
    ? 'bg-black/35 border-white/12 text-white placeholder:text-white/45 focus:border-[#38BDF8]'
    : 'bg-[#F8FAFC] border-slate-200 text-[#1E293B] placeholder:text-slate-400 focus:border-[#0EA5E9]';

  const selectedFriendInfo = selectedPeer ? friendMap.get(selectedPeer.userId) ?? null : null;
  const isSelectedFriend = Boolean(selectedFriendInfo);
  const selectedOutgoing = selectedPeer ? outgoingIds.has(selectedPeer.userId) : false;
  const selectedIncoming = selectedPeer ? incomingByFromId.get(selectedPeer.userId) ?? null : null;

  return (
    <div className={shellClass}>
      <div
        className={
          inModal
            ? 'flex flex-col h-[82vh] max-h-[680px]'
            : 'max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-24 md:pb-12 space-y-5'
        }
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 ${
            inModal ? 'px-5 py-3.5 border-b border-white/10 shrink-0' : ''
          }`}
        >
          <div className="min-w-0">
            <h1
              className={`font-display font-extrabold tracking-tight flex items-center gap-2 ${
                inModal ? 'text-base text-white' : 'text-2xl sm:text-3xl text-[#1E293B]'
              }`}
            >
              <MessageCircle className="w-6 h-6 text-[#0EA5E9]" />
              <span>Chat &amp; Friends</span>
            </h1>
            {!inModal && (
              <p className={`text-sm mt-0.5 ${subtleText}`}>
                Add friends by Player ID or name, see who is online, and chat live anytime.
              </p>
            )}
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat and friends"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                inModal ? 'bg-white/10 hover:bg-white/18 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sub-tab Switcher */}
        <div className={inModal ? 'px-4 pt-3 shrink-0' : ''}>
          <div className={`grid grid-cols-3 gap-1 p-1 rounded-2xl border ${tabBarClass}`}>
            {(
              [
                { id: 'chats', label: 'Chats', icon: MessageCircle, badge: totalUnread },
                {
                  id: 'friends',
                  label: `Friends (${social.friends.length})`,
                  icon: Users,
                  badge: social.incomingRequests.length,
                },
                { id: 'add', label: 'Add Friend', icon: UserPlus, badge: 0 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`relative inline-flex items-center justify-center gap-1.5 py-2 px-2 min-h-[40px] rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0EA5E9] text-white shadow-sm'
                      : inModal
                        ? 'text-white/70 hover:text-white'
                        : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                  {t.badge > 0 && (
                    <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold tabular-nums">
                      {t.badge > 99 ? '99+' : t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content Area */}
        <div className={inModal ? 'flex-1 min-h-0 overflow-hidden px-4 pb-4 pt-3' : ''}>
          {/* === CHATS TAB === */}
          {subTab === 'chats' && (
            <div
              className={`grid grid-cols-1 md:grid-cols-[290px_1fr] gap-3 ${
                inModal ? 'h-full min-h-0' : 'min-h-[480px]'
              }`}
            >
              {/* Conversation List */}
              <div
                className={`rounded-3xl overflow-hidden flex flex-col ${cardClass} ${
                  selectedPeer ? 'hidden md:flex' : 'flex'
                } ${inModal ? 'min-h-0' : 'max-h-[560px]'}`}
              >
                <div
                  className={`px-4 py-3 border-b text-xs font-bold ${
                    inModal ? 'border-white/10 text-white/75' : 'border-slate-100 text-[#64748B]'
                  }`}
                >
                  Messages
                </div>
                <div className="flex-1 overflow-y-auto chime-scroll divide-y divide-slate-100/10">
                  {conversationList.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <MessageCircle
                        className={`w-8 h-8 mx-auto ${inModal ? 'text-white/30' : 'text-slate-300'}`}
                      />
                      <p className={`text-sm font-semibold ${subtleText}`}>No conversations yet</p>
                      <button
                        type="button"
                        onClick={() => setSubTab('add')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0EA5E9] text-white text-xs font-bold cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Find Friends</span>
                      </button>
                    </div>
                  ) : (
                    conversationList.map((conv) => {
                      const active = selectedPeer?.userId === conv.peerId;
                      return (
                        <button
                          key={conv.peerId}
                          type="button"
                          onClick={() =>
                            openChatWith({
                              userId: conv.peerId,
                              name: conv.name,
                              avatar: conv.avatar,
                            })
                          }
                          className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                            active
                              ? inModal
                                ? 'bg-[#0EA5E9]/20'
                                : 'bg-[#E0F2FE]/70'
                              : inModal
                                ? 'hover:bg-white/6'
                                : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="relative shrink-0">
                            <Avatar
                              avatar={conv.avatar}
                              name={conv.name}
                              size="sm"
                              vip={isVipActive(conv.vipExpiresAt)}
                            />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${
                                inModal ? 'border-[#141122]' : 'border-white'
                              } ${conv.online ? 'bg-[#10B981]' : 'bg-slate-400'}`}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold truncate flex items-center gap-1">
                                {isVipActive(conv.vipExpiresAt) && (
                                  <VipBadgeCrest level={conv.vipLevel ?? 1} size="xs" />
                                )}
                                <span className="truncate">{conv.name}</span>
                              </p>
                              {conv.lastTime > 0 && (
                                <span className={`text-[10px] tabular-nums shrink-0 ${subtleText}`}>
                                  {formatTime(conv.lastTime)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <p className={`text-[11px] truncate ${subtleText}`}>
                                {conv.lastMsg
                                  ? conv.lastMsg.text
                                  : conv.currentRoomCode
                                    ? `In Room #${conv.currentRoomCode}`
                                    : conv.online
                                      ? 'Online now'
                                      : 'Tap to say hi'}
                              </p>
                              {conv.unread > 0 && (
                                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold tabular-nums shrink-0">
                                  {conv.unread}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Active Chat Thread */}
              <div
                className={`rounded-3xl overflow-hidden flex flex-col ${cardClass} ${
                  selectedPeer ? 'flex' : 'hidden md:flex'
                } ${inModal ? 'min-h-0' : 'h-[540px]'}`}
              >
                {!selectedPeer ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                    <MessageCircle
                      className={`w-10 h-10 ${inModal ? 'text-white/25' : 'text-slate-300'}`}
                    />
                    <p className="font-display text-base font-bold">Select a chat</p>
                    <p className={`text-xs max-w-xs ${subtleText}`}>
                      Pick a friend from the left or head to Add Friend to start a live message.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Thread Header */}
                    <div
                      className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${
                        inModal ? 'border-white/10' : 'border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedPeer(null)}
                          aria-label="Back to chats"
                          className={`md:hidden w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                            inModal ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                          }`}
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="relative shrink-0">
                          <Avatar
                            avatar={selectedFriendInfo?.avatar ?? selectedPeer.avatar}
                            name={selectedFriendInfo?.name ?? selectedPeer.name}
                            size="sm"
                            vip={isVipActive(selectedFriendInfo?.vipExpiresAt)}
                          />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                              inModal ? 'border-[#141122]' : 'border-white'
                            } ${selectedFriendInfo?.online ? 'bg-[#10B981]' : 'bg-slate-400'}`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate flex items-center gap-1">
                            {isVipActive(selectedFriendInfo?.vipExpiresAt) && (
                              <VipBadgeCrest level={selectedFriendInfo?.vipLevel ?? 1} size="xs" />
                            )}
                            <span className="truncate">
                              {selectedFriendInfo?.name ?? selectedPeer.name}
                            </span>
                          </p>
                          <p className={`text-[11px] truncate ${subtleText}`}>
                            {selectedFriendInfo?.currentRoomCode
                              ? `In Room #${selectedFriendInfo.currentRoomCode}`
                              : selectedFriendInfo?.online
                                ? 'Online'
                                : `ID: ${selectedPeer.userId}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {selectedIncoming ? (
                          <button
                            type="button"
                            onClick={() => onRespondRequest(selectedIncoming.id, true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#10B981] text-white text-[11px] font-bold cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Accept</span>
                          </button>
                        ) : !isSelectedFriend ? (
                          <button
                            type="button"
                            disabled={selectedOutgoing}
                            onClick={() => onAddFriend(selectedPeer.userId)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer ${
                              selectedOutgoing
                                ? inModal
                                  ? 'bg-white/10 text-white/60'
                                  : 'bg-slate-100 text-slate-500'
                                : 'bg-[#0EA5E9] hover:bg-[#0284C7] text-white'
                            }`}
                          >
                            {selectedOutgoing ? (
                              <UserCheck className="w-3 h-3" />
                            ) : (
                              <UserPlus className="w-3 h-3" />
                            )}
                            <span>{selectedOutgoing ? 'Sent' : 'Add Friend'}</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={handleInviteToRoom}
                          title="Send voice room invite"
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer ${
                            inModal
                              ? 'bg-[#F59E0B]/20 text-[#FDE68A] hover:bg-[#F59E0B]/30'
                              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          }`}
                        >
                          <DoorOpen className="w-3 h-3" />
                          <span className="hidden sm:inline">Invite</span>
                        </button>
                      </div>
                    </div>

                    {/* Messages Stream */}
                    <div className="flex-1 overflow-y-auto chime-scroll p-4 space-y-2.5 min-h-0">
                      {activeMessages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-1.5">
                          <p className={`text-sm font-semibold ${subtleText}`}>
                            Say hi to {selectedFriendInfo?.name ?? selectedPeer.name}!
                          </p>
                          <p className={`text-xs ${subtleText}`}>
                            Messages sync in real time across phones and browser tabs.
                          </p>
                        </div>
                      ) : (
                        activeMessages.map((msg) => {
                          const isMine = msg.fromUserId === selfProfile.id;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-snug break-words ${
                                  isMine
                                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white rounded-br-md'
                                    : inModal
                                      ? 'bg-white/10 text-white rounded-bl-md'
                                      : 'bg-[#F1F5F9] text-[#1E293B] rounded-bl-md'
                                }`}
                              >
                                <p>{msg.text}</p>
                                {msg.roomInvite && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onJoinRoom(msg.roomInvite!.roomId);
                                      onClose?.();
                                    }}
                                    className={`mt-2 w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                                      isMine
                                        ? 'bg-white/20 hover:bg-white/30 text-white'
                                        : 'bg-[#0EA5E9] hover:bg-[#0284C7] text-white'
                                    }`}
                                  >
                                    <span className="truncate">
                                      {msg.roomInvite.title} (#{msg.roomInvite.roomCode})
                                    </span>
                                    <span className="shrink-0">Join</span>
                                  </button>
                                )}
                              </div>
                              <span className={`text-[10px] mt-1 px-1 tabular-nums ${subtleText}`}>
                                {formatTime(msg.timestamp)}
                              </span>
                            </div>
                          );
                        })
                      )}
                      <div ref={msgEndRef} />
                    </div>

                    {/* Quick Emojis */}
                    <div
                      className={`px-3 py-1.5 border-t flex items-center justify-between gap-1 shrink-0 ${
                        inModal ? 'border-white/10' : 'border-slate-100'
                      }`}
                    >
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => onSendDm(selectedPeer.userId, emoji)}
                          className="flex-1 h-8 rounded-lg hover:bg-slate-500/15 text-base cursor-pointer active:scale-90 transition-transform"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>

                    {/* Composer */}
                    <form
                      onSubmit={handleSendSubmit}
                      className={`p-3 border-t flex items-center gap-2 shrink-0 ${
                        inModal ? 'border-white/10' : 'border-slate-100'
                      }`}
                    >
                      <input
                        type="text"
                        maxLength={400}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`Message ${selectedFriendInfo?.name ?? selectedPeer.name}...`}
                        aria-label="Direct message"
                        className={`flex-1 h-10 px-4 rounded-full border text-sm min-w-0 focus:outline-none ${inputClass}`}
                      />
                      <button
                        type="submit"
                        aria-label="Send direct message"
                        className="w-10 h-10 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          )}

          {/* === FRIENDS TAB === */}
          {subTab === 'friends' && (
            <div className={`space-y-4 ${inModal ? 'h-full overflow-y-auto chime-scroll' : ''}`}>
              {/* Incoming Friend Requests */}
              {social.incomingRequests.length > 0 && (
                <section className={`rounded-3xl p-4 space-y-2.5 ${cardClass}`}>
                  <h2 className="text-xs font-extrabold text-[#EC4899] uppercase tracking-wider">
                    Friend Requests ({social.incomingRequests.length})
                  </h2>
                  <div className="space-y-2">
                    {social.incomingRequests.map((req) => (
                      <div
                        key={req.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-2xl ${
                          inModal ? 'bg-white/6' : 'bg-[#FFF1F5]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            avatar={req.fromUser.avatar}
                            name={req.fromUser.name}
                            size="sm"
                            vip={isVipActive(req.fromUser.vipExpiresAt)}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate flex items-center gap-1">
                              {isVipActive(req.fromUser.vipExpiresAt) && (
                                <VipBadgeCrest level={req.fromUser.vipLevel ?? 1} size="xs" />
                              )}
                              <span className="truncate">{req.fromUser.name}</span>
                            </p>
                            <p className={`text-[11px] font-mono truncate ${subtleText}`}>
                              ID: {req.fromUserId}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onRespondRequest(req.id, true)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondRequest(req.id, false)}
                            aria-label="Decline request"
                            className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
                              inModal ? 'bg-white/10 text-white/70' : 'bg-white text-slate-500 border border-slate-200'
                            }`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Friends List */}
              <section className={`rounded-3xl overflow-hidden ${cardClass}`}>
                <div
                  className={`px-5 py-3 border-b flex items-center justify-between ${
                    inModal ? 'border-white/10' : 'border-slate-100'
                  }`}
                >
                  <span className="text-xs font-bold">
                    My Friends ({social.friends.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('add')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0EA5E9] hover:underline cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add More</span>
                  </button>
                </div>

                {social.friends.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <Users
                      className={`w-9 h-9 mx-auto ${inModal ? 'text-white/30' : 'text-slate-300'}`}
                    />
                    <p className="font-display text-base font-bold">No friends added yet</p>
                    <p className={`text-xs max-w-sm mx-auto ${subtleText}`}>
                      Share your Player ID or search live players to add friends and chat together.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubTab('add')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0EA5E9] text-white text-xs font-bold cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add Friends</span>
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100/15">
                    {social.friends.map((friend) => (
                      <div
                        key={friend.userId}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <Avatar
                              avatar={friend.avatar}
                              name={friend.name}
                              size="sm"
                              vip={isVipActive(friend.vipExpiresAt)}
                            />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${
                                inModal ? 'border-[#141122]' : 'border-white'
                              } ${friend.online ? 'bg-[#10B981]' : 'bg-slate-400'}`}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate flex items-center gap-1">
                              {isVipActive(friend.vipExpiresAt) && (
                                <VipBadgeCrest level={friend.vipLevel ?? 1} size="xs" />
                              )}
                              <span className="truncate">{friend.name}</span>
                            </p>
                            <p className={`text-[11px] truncate ${subtleText}`}>
                              {friend.currentRoomCode
                                ? `In Room #${friend.currentRoomCode} · ${friend.currentRoomTitle}`
                                : friend.online
                                  ? 'Online now'
                                  : `ID: ${friend.userId}`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {friend.currentRoomId && friend.currentRoomId !== activeRoomId && (
                            <button
                              type="button"
                              onClick={() => {
                                onJoinRoom(friend.currentRoomId!);
                                onClose?.();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F59E0B] text-[#101223] text-xs font-bold cursor-pointer"
                            >
                              <DoorOpen className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Join</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              openChatWith({
                                userId: friend.userId,
                                name: friend.name,
                                avatar: friend.avatar,
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-bold cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFriend(friend.userId)}
                            title="Remove friend"
                            aria-label={`Remove ${friend.name}`}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
                              inModal
                                ? 'bg-white/8 hover:bg-[#EF4444]/20 text-white/60 hover:text-[#FCA5A5]'
                                : 'bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600'
                            }`}
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Outgoing Sent Requests */}
              {social.outgoingRequests.length > 0 && (
                <section className={`rounded-3xl p-4 space-y-2 ${cardClass}`}>
                  <h2 className={`text-xs font-bold ${subtleText}`}>
                    Sent Requests ({social.outgoingRequests.length})
                  </h2>
                  <div className="space-y-1.5">
                    {social.outgoingRequests.map((req) => (
                      <div key={req.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold truncate">{req.toUser.name}</span>
                        <span className={`font-medium ${subtleText}`}>Pending</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* === ADD FRIEND TAB === */}
          {subTab === 'add' && (
            <div className={`space-y-4 ${inModal ? 'h-full overflow-y-auto chime-scroll' : ''}`}>
              {/* My Player ID Share Card */}
              <div className={`rounded-3xl p-4 flex items-center justify-between gap-3 ${cardClass}`}>
                <div className="min-w-0">
                  <p className={`text-[11px] font-bold uppercase tracking-wider ${subtleText}`}>
                    My Player ID
                  </p>
                  <p className="font-mono text-sm sm:text-base font-extrabold truncate mt-0.5">
                    {selfProfile.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyMyId()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy ID</span>
                </button>
              </div>

              {/* Direct Add by Player ID */}
              <form
                onSubmit={handleDirectAddById}
                className={`rounded-3xl p-4 flex flex-col sm:flex-row gap-2 ${cardClass}`}
              >
                <input
                  type="text"
                  value={directIdInput}
                  onChange={(e) => setDirectIdInput(e.target.value)}
                  placeholder="Paste friend's Player ID (e.g. u_abc123...)"
                  aria-label="Add friend by Player ID"
                  className={`flex-1 h-10 px-3.5 rounded-xl border text-sm font-mono focus:outline-none ${inputClass}`}
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Send Request</span>
                </button>
              </form>

              {/* Search Active Players */}
              <section className={`rounded-3xl overflow-hidden ${cardClass}`}>
                <div
                  className={`p-3 border-b ${inModal ? 'border-white/10' : 'border-slate-100'}`}
                >
                  <div className="relative">
                    <Search
                      className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subtleText}`}
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search players by name or Player ID..."
                      aria-label="Search players"
                      className={`w-full h-10 pl-10 pr-4 rounded-xl border text-sm focus:outline-none ${inputClass}`}
                    />
                  </div>
                </div>

                {searching && searchResults.length === 0 ? (
                  <p className={`p-6 text-center text-xs ${subtleText}`}>Searching players...</p>
                ) : searchResults.length === 0 ? (
                  <div className="p-8 text-center space-y-1.5">
                    <p className="font-display text-sm font-bold">No other players found yet</p>
                    <p className={`text-xs max-w-sm mx-auto ${subtleText}`}>
                      Open Baithak on another phone or browser tab to see players appear here in real time.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100/15">
                    {searchResults.map((user) => {
                      const alreadyFriend = friendMap.has(user.userId);
                      const isPendingOut = outgoingIds.has(user.userId);
                      const incomingReq = incomingByFromId.get(user.userId);
                      return (
                        <div
                          key={user.userId}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative shrink-0">
                              <Avatar
                                avatar={user.avatar}
                                name={user.name}
                                size="sm"
                                vip={isVipActive(user.vipExpiresAt)}
                              />
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                                  inModal ? 'border-[#141122]' : 'border-white'
                                } ${user.online ? 'bg-[#10B981]' : 'bg-slate-400'}`}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate flex items-center gap-1">
                                {isVipActive(user.vipExpiresAt) && (
                                  <VipBadgeCrest level={user.vipLevel ?? 1} size="xs" />
                                )}
                                <span className="truncate">{user.name}</span>
                              </p>
                              <p className={`text-[11px] font-mono truncate ${subtleText}`}>
                                {user.currentRoomCode
                                  ? `Room #${user.currentRoomCode}`
                                  : user.online
                                    ? 'Online'
                                    : user.userId}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                openChatWith({
                                  userId: user.userId,
                                  name: user.name,
                                  avatar: user.avatar,
                                })
                              }
                              aria-label={`Chat with ${user.name}`}
                              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                                inModal
                                  ? 'bg-white/10 hover:bg-white/18 text-[#38BDF8]'
                                  : 'bg-sky-50 hover:bg-sky-100 text-[#0284C7]'
                              }`}
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>

                            {incomingReq ? (
                              <button
                                type="button"
                                onClick={() => onRespondRequest(incomingReq.id, true)}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#10B981] text-white text-xs font-bold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Accept</span>
                              </button>
                            ) : alreadyFriend ? (
                              <span
                                className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold ${
                                  inModal
                                    ? 'bg-[#10B981]/20 text-[#6EE7B7]'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Friends</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isPendingOut}
                                onClick={() => onAddFriend(user.userId)}
                                className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                                  isPendingOut
                                    ? inModal
                                      ? 'bg-white/10 text-white/55'
                                      : 'bg-slate-100 text-slate-500'
                                    : 'bg-[#0EA5E9] hover:bg-[#0284C7] text-white'
                                }`}
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>{isPendingOut ? 'Pending' : 'Add'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
