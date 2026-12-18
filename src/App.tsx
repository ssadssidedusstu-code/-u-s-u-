import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gamepad2, Heart, Home, MessageCircle, User } from 'lucide-react';
import type {
  AvatarId,
  GiftDefinition,
  GiftEvent,
  MiniGameType,
  ReactionEvent,
  RoomBackdropId,
  RoomCategory,
  UserProfile,
} from '../shared/types.ts';
import { isUnlimitedCoins } from '../shared/types.ts';
import { useChimeSocket } from './hooks/useChimeSocket.ts';
import { chimeAudio, createMicMonitor, type MicMonitor } from './lib/audio.ts';
import { loadProfile, saveProfile } from './lib/storage.ts';
import { VoiceMesh } from './lib/webrtc.ts';
import { Navbar, type MainTab } from './components/Navbar.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { CreateRoomModal } from './components/CreateRoomModal.tsx';
import { VoiceRoomView } from './components/VoiceRoomView.tsx';
import { GiftOverlay, type FloatingReaction } from './components/GiftOverlay.tsx';
import { AdminPanelView } from './components/AdminPanelView.tsx';
import { VipPurchaseModal } from './components/VipPurchaseModal.tsx';
import { CoinsStoreView } from './components/CoinsStoreView.tsx';
import { ChatFriendsView, type ChatSubTab, type PeerTarget } from './components/ChatFriendsView.tsx';

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [activeTab, setActiveTab] = useState<MainTab>('rooms');
  const [createOpen, setCreateOpen] = useState(false);
  const [vipOpen, setVipOpen] = useState(false);
  const [coinsOpen, setCoinsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatSubTab, setChatSubTab] = useState<ChatSubTab>('chats');
  const [chatTargetPeer, setChatTargetPeer] = useState<PeerTarget | null>(null);
  const [pendingGame, setPendingGame] = useState<MiniGameType | undefined>(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [activeGifts, setActiveGifts] = useState<GiftEvent[]>([]);
  const [audioFxMuted, setAudioFxMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micMuted, setMicMuted] = useState(true);

  const toastTimerRef = useRef<number | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const micMonitorRef = useRef<MicMonitor | null>(null);
  const voiceMeshRef = useRef<VoiceMesh | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const updateProfile = useCallback((updates: Partial<UserProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...updates };
      saveProfile(next);
      return next;
    });
  }, []);

  const handleReactionBroadcast = useCallback((reaction: ReactionEvent) => {
    chimeAudio.playReaction();
    const item: FloatingReaction = {
      ...reaction,
      leftPercent: 12 + Math.random() * 68,
      driftX: (Math.random() - 0.5) * 44,
    };
    setReactions((prev) => [...prev.slice(-18), item]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== item.id));
    }, 2600);
  }, []);

  const giftTimersRef = useRef<Map<string, number>>(new Map());
  const handleGiftBroadcast = useCallback((event: GiftEvent) => {
    chimeAudio.playGift(event.gift.tier);
    const key = `${event.senderId}__${event.recipientId}__${event.gift.id}`;
    const incomingCombo = Math.max(1, event.combo ?? 1);
    setActiveGifts((prev) => {
      const idx = prev.findIndex(
        (g) => `${g.senderId}__${g.recipientId}__${g.gift.id}` === key,
      );
      if (idx >= 0) {
        const merged: GiftEvent = {
          ...event,
          id: `${key}__${Date.now()}`,
          combo: (prev[idx].combo ?? 1) + incomingCombo,
        };
        const copy = [...prev];
        copy[idx] = merged;
        return copy;
      }
      return [...prev.slice(-3), { ...event, id: key, combo: incomingCombo }];
    });
    const prevTimer = giftTimersRef.current.get(key);
    if (prevTimer) window.clearTimeout(prevTimer);
    const timer = window.setTimeout(() => {
      setActiveGifts((prev) =>
        prev.filter((g) => `${g.senderId}__${g.recipientId}__${g.gift.id}` !== key),
      );
      giftTimersRef.current.delete(key);
    }, 4200);
    giftTimersRef.current.set(key, timer);
  }, []);

  const socket = useChimeSocket({
    profile,
    onReaction: handleReactionBroadcast,
    onGift: handleGiftBroadcast,
    onWalletUpdate: (coins, reason) => {
      updateProfile({ coins });
      if (reason) showToast(reason);
    },
    onCharmUpdate: (charm, reason) => {
      updateProfile({ charm });
      if (reason) showToast(reason);
    },
    onVipUpdate: (vipExpiresAt, vipLevel, reason) => {
      updateProfile({ vipExpiresAt, vipLevel: vipLevel ?? 0 });
      if (reason) showToast(reason);
    },
    onError: showToast,
    onSocialNotice: showToast,
    onRoomClosed: (_roomId, reason) => {
      micMonitorRef.current?.stop();
      micMonitorRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      voiceMeshRef.current?.dispose();
      voiceMeshRef.current = null;
      setMicActive(false);
      setMicMuted(true);
      setPendingGame(undefined);
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
      showToast(reason || 'This room was closed.');
    },
    onRtcOffer: (fromUserId, sdp) => {
      void voiceMeshRef.current?.handleOffer(fromUserId, sdp);
    },
    onRtcAnswer: (fromUserId, sdp) => {
      void voiceMeshRef.current?.handleAnswer(fromUserId, sdp);
    },
    onRtcIce: (fromUserId, candidate) => {
      void voiceMeshRef.current?.handleIce(fromUserId, candidate);
    },
  });

  // Track activeRoom ID ref
  useEffect(() => {
    activeRoomIdRef.current = socket.activeRoom?.id ?? null;
  }, [socket.activeRoom?.id]);

  // Manage WebRTC peer mesh while inside a room
  useEffect(() => {
    const room = socket.activeRoom;
    if (!room) {
      voiceMeshRef.current?.dispose();
      voiceMeshRef.current = null;
      return;
    }

    if (!voiceMeshRef.current) {
      voiceMeshRef.current = new VoiceMesh(profile.id, {
        sendOffer: (targetUserId, sdp) => {
          if (activeRoomIdRef.current) {
            socket.send({ type: 'rtc:offer', roomId: activeRoomIdRef.current, targetUserId, sdp });
          }
        },
        sendAnswer: (targetUserId, sdp) => {
          if (activeRoomIdRef.current) {
            socket.send({ type: 'rtc:answer', roomId: activeRoomIdRef.current, targetUserId, sdp });
          }
        },
        sendIce: (targetUserId, candidate) => {
          if (activeRoomIdRef.current) {
            socket.send({ type: 'rtc:ice', roomId: activeRoomIdRef.current, targetUserId, candidate });
          }
        },
      });
      if (localStreamRef.current) {
        voiceMeshRef.current.setLocalStream(localStreamRef.current);
      }
    }

    voiceMeshRef.current.syncPeers(room.participants.filter((p) => !p.isBot).map((p) => p.id));
  }, [socket.activeRoom, socket.send, profile.id]);

  const stopMicrophone = useCallback(() => {
    micMonitorRef.current?.stop();
    micMonitorRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    voiceMeshRef.current?.setLocalStream(null);
    setMicActive(false);
    setMicMuted(true);
  }, []);

  const handleToggleMic = useCallback(async () => {
    const roomId = activeRoomIdRef.current;
    if (!roomId) return;

    if (!localStreamRef.current) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
        voiceMeshRef.current?.setLocalStream(stream);
        micMonitorRef.current = createMicMonitor(stream, (level, speaking) => {
          if (activeRoomIdRef.current) {
            socket.send({
              type: 'mic:level',
              roomId: activeRoomIdRef.current,
              level,
              speaking,
            });
          }
        });
        setMicActive(true);
        setMicMuted(false);
        chimeAudio.playMicToggle(true);
        socket.send({ type: 'mic:mute', roomId, muted: false });
      } catch {
        showToast('Allow microphone access in your browser to speak on stage.');
      }
      return;
    }

    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    micMonitorRef.current?.setEnabled(!nextMuted);
    chimeAudio.playMicToggle(!nextMuted);
    socket.send({ type: 'mic:mute', roomId, muted: nextMuted });
  }, [micMuted, socket, showToast]);

  const handleJoinRoom = useCallback(
    (roomId: string, initialGame?: MiniGameType) => {
      chimeAudio.playJoin();
      setPendingGame(initialGame);
      socket.joinRoom(roomId);
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomId);
      window.history.replaceState({}, '', url.toString());
    },
    [socket],
  );

  const handleLeaveRoom = useCallback(() => {
    stopMicrophone();
    setPendingGame(undefined);
    socket.leaveRoom();
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  }, [socket, stopMicrophone]);

  // Deep link ?room=<id> on initial connect
  const deepLinkJoinedRef = useRef(false);
  useEffect(() => {
    if (deepLinkJoinedRef.current || !socket.connected) return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      deepLinkJoinedRef.current = true;
      socket.joinRoom(roomParam);
    }
  }, [socket.connected, socket]);

  const handleCreateRoom = async (payload: {
    title: string;
    topic: string;
    category: RoomCategory;
    backdrop: RoomBackdropId;
    customBackdrop?: string | null;
  }) => {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, hostId: profile.id }),
    });
    if (!res.ok) throw new Error('Failed to create room');
    const data = (await res.json()) as { room: { id: string } };
    handleJoinRoom(data.room.id);
  };

  const handleSendGift = useCallback(
    (recipientId: string, gift: GiftDefinition, combo = 1) => {
      if (!activeRoomIdRef.current) return;
      const safeCombo = Math.max(1, Math.min(9999, Math.round(combo || 1)));
      const totalPrice = gift.price * safeCombo;
      const unlimited = isUnlimitedCoins(profile.coins);
      if (!unlimited && profile.coins < totalPrice) {
        showToast('Not enough coins. Claim your daily bonus in Profile.');
        return;
      }
      updateProfile({
        coins: unlimited ? profile.coins : profile.coins - totalPrice,
        giftsSent: profile.giftsSent + totalPrice,
      });
      socket.send({
        type: 'gift:send',
        roomId: activeRoomIdRef.current,
        recipientId,
        giftId: gift.id,
        combo: safeCombo,
      });
    },
    [profile.coins, profile.giftsSent, socket, showToast, updateProfile],
  );

  const toggleAudioFx = useCallback(() => {
    setAudioFxMuted((prev) => {
      const next = !prev;
      chimeAudio.setMuted(next);
      return next;
    });
  }, []);

  const friendIds = useMemo(
    () => new Set(socket.social.friends.map((f) => f.userId)),
    [socket.social.friends],
  );
  const pendingOutgoingIds = useMemo(
    () => new Set(socket.social.outgoingRequests.map((r) => r.toUserId)),
    [socket.social.outgoingRequests],
  );

  const openDirectChat = useCallback(
    (target?: { userId: string; name: string; avatar: AvatarId }) => {
      setChatSubTab('chats');
      if (target) setChatTargetPeer(target);
      if (activeRoomIdRef.current) {
        setChatOpen(true);
      } else {
        setActiveTab('chat');
      }
    },
    [],
  );

  const openAddFriend = useCallback(() => {
    setChatSubTab('add');
    setChatTargetPeer(null);
    if (activeRoomIdRef.current) {
      setChatOpen(true);
    } else {
      setActiveTab('chat');
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F9FC] text-[#1E293B]">
      {!socket.activeRoom ? (
        <>
          <Navbar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onCreateRoom={() => setCreateOpen(true)}
            chatBadgeCount={socket.socialBadgeCount}
          />

          <main>
            {(activeTab === 'rooms' || activeTab === 'games') && (
              <LobbyView
                rooms={socket.rooms}
                mode={activeTab}
                profile={profile}
                onJoinRoom={handleJoinRoom}
                onCreateRoom={() => setCreateOpen(true)}
                onOpenProfile={() => setActiveTab('profile')}
                onOpenLeaderboard={() => setActiveTab('leaderboard')}
                onOpenVip={() => setVipOpen(true)}
                onOpenCoins={() => setActiveTab('coins')}
                onToast={showToast}
              />
            )}

            {activeTab === 'chat' && (
              <ChatFriendsView
                selfProfile={profile}
                social={socket.social}
                rooms={socket.rooms}
                initialSubTab={chatSubTab}
                initialPeer={chatTargetPeer}
                onSendDm={socket.sendDirectMessage}
                onMarkRead={socket.markConversationRead}
                onAddFriend={socket.requestFriend}
                onRespondRequest={socket.respondFriendRequest}
                onRemoveFriend={socket.removeFriend}
                onJoinRoom={(roomId) => handleJoinRoom(roomId)}
                onToast={showToast}
              />
            )}

            {activeTab === 'coins' && (
              <div className="min-h-[calc(100vh-4rem)] bg-[#101223] text-[#F8FAFC]">
                <CoinsStoreView
                  profile={profile}
                  onCoinsSynced={(coins) => updateProfile({ coins })}
                  onOpenVip={() => setVipOpen(true)}
                  onToast={showToast}
                />
              </div>
            )}

            {activeTab === 'leaderboard' && (
              <LeaderboardView
                entries={socket.leaderboard}
                currentUserId={profile.id}
                friendIds={friendIds}
                pendingOutgoingIds={pendingOutgoingIds}
                onAddFriend={socket.requestFriend}
                onOpenDirectChat={(target) => openDirectChat(target)}
              />
            )}

            {activeTab === 'profile' && (
              <div className="min-h-[calc(100vh-4rem)] bg-white text-[#1E293B]">
                <ProfileView
                  profile={profile}
                  friends={socket.social.friends}
                  onUpdateProfile={updateProfile}
                  onClaimBonus={() => socket.send({ type: 'wallet:claim_bonus' })}
                  onOpenVip={() => setVipOpen(true)}
                  onOpenCoins={() => setActiveTab('coins')}
                  onOpenAdmin={() => setActiveTab('admin')}
                  onBack={() => setActiveTab('rooms')}
                  onOpenDirectChat={openDirectChat}
                  onOpenAddFriend={openAddFriend}
                  onToast={showToast}
                />
              </div>
            )}

            {activeTab === 'admin' && (
              <div className="min-h-[calc(100vh-4rem)] bg-[#131218] text-[#F7F5F2]">
                <AdminPanelView
                  currentUserId={profile.id}
                  onToast={showToast}
                  onEnterRoom={(roomId) => handleJoinRoom(roomId)}
                />
              </div>
            )}
          </main>

          {/* Bright WePlay-Style Mobile Bottom Navigation Bar */}
          <nav
            aria-label="Mobile navigation"
            className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-2px_16px_rgba(15,23,42,0.06)] grid grid-cols-5 items-center"
          >
            {(
              [
                { id: 'rooms', label: 'Baithak', icon: Gamepad2 },
                { id: 'games', label: 'Rooms', icon: Home },
                { id: 'chat', label: 'Chat', icon: MessageCircle },
                { id: 'leaderboard', label: 'Charm', icon: Heart },
                { id: 'profile', label: 'My', icon: User },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const showBadge = item.id === 'chat' && socket.socialBadgeCount > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-bold cursor-pointer ${
                    active ? 'text-[#0EA5E9]' : 'text-[#94A3B8]'
                  }`}
                >
                  <span className="relative">
                    <Icon
                      className={`w-5 h-5 ${
                        active && item.id === 'leaderboard' ? 'fill-[#EC4899] text-[#EC4899]' : ''
                      }`}
                    />
                    {showBadge && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                        {socket.socialBadgeCount > 9 ? '9+' : socket.socialBadgeCount}
                      </span>
                    )}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <CreateRoomModal
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            onSubmit={handleCreateRoom}
          />
        </>
      ) : (
        <VoiceRoomView
          room={socket.activeRoom}
          allRooms={socket.rooms}
          gifts={socket.gifts}
          selfId={profile.id}
          coins={profile.coins}
          micActive={micActive}
          micMuted={micMuted}
          audioFxMuted={audioFxMuted}
          onToggleAudioFx={toggleAudioFx}
          onToggleMic={() => void handleToggleMic()}
          onLeaveRoom={handleLeaveRoom}
          onSwitchRoom={(roomId) => handleJoinRoom(roomId)}
          onSend={socket.send}
          onSendGift={handleSendGift}
          onOpenVip={() => setVipOpen(true)}
          onOpenCoins={() => setCoinsOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
          friendIds={friendIds}
          pendingOutgoingIds={pendingOutgoingIds}
          chatBadgeCount={socket.socialBadgeCount}
          onAddFriend={socket.requestFriend}
          onOpenDirectChat={openDirectChat}
          onToast={showToast}
          initialGameTab={pendingGame}
        />
      )}

      <VipPurchaseModal
        open={vipOpen}
        profile={profile}
        onClose={() => setVipOpen(false)}
        onVipSynced={(vipExpiresAt, vipLevel) =>
          updateProfile({ vipExpiresAt, vipLevel: vipLevel ?? 0 })
        }
        onToast={showToast}
      />

      {coinsOpen && (
        <CoinsStoreView
          inModal
          profile={profile}
          onCoinsSynced={(coins) => updateProfile({ coins })}
          onOpenVip={() => {
            setCoinsOpen(false);
            setVipOpen(true);
          }}
          onClose={() => setCoinsOpen(false)}
          onToast={showToast}
        />
      )}

      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="My Profile"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="relative w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto chime-scroll rounded-t-3xl sm:rounded-3xl bg-white text-[#1E293B] shadow-2xl animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <ProfileView
              inModal
              profile={profile}
              friends={socket.social.friends}
              onUpdateProfile={updateProfile}
              onClaimBonus={() => socket.send({ type: 'wallet:claim_bonus' })}
              onOpenVip={() => {
                setProfileOpen(false);
                setVipOpen(true);
              }}
              onOpenCoins={() => {
                setProfileOpen(false);
                setCoinsOpen(true);
              }}
              onOpenAdmin={() => {
                setProfileOpen(false);
                handleLeaveRoom();
                setActiveTab('admin');
              }}
              onBack={() => setProfileOpen(false)}
              onOpenDirectChat={(target) => {
                setProfileOpen(false);
                openDirectChat(target);
              }}
              onOpenAddFriend={() => {
                setProfileOpen(false);
                openAddFriend();
              }}
              onToast={showToast}
            />
          </div>
        </div>
      )}

      {chatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Chat and Friends"
          onClick={() => setChatOpen(false)}
        >
          <div
            className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-3xl overflow-hidden border border-white/12 shadow-2xl animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <ChatFriendsView
              inModal
              selfProfile={profile}
              social={socket.social}
              rooms={socket.rooms}
              activeRoomId={socket.activeRoom?.id ?? null}
              initialSubTab={chatSubTab}
              initialPeer={chatTargetPeer}
              onSendDm={socket.sendDirectMessage}
              onMarkRead={socket.markConversationRead}
              onAddFriend={socket.requestFriend}
              onRespondRequest={socket.respondFriendRequest}
              onRemoveFriend={socket.removeFriend}
              onJoinRoom={(roomId) => handleJoinRoom(roomId)}
              onToast={showToast}
              onClose={() => setChatOpen(false)}
            />
          </div>
        </div>
      )}

      <GiftOverlay reactions={reactions} activeGifts={activeGifts} />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#24212D] border border-white/14 text-xs sm:text-sm font-medium text-[#F7F5F2] shadow-2xl whitespace-nowrap max-w-[92vw] truncate animate-soft-up"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
