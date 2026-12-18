import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientWsMessage,
  DrawStroke,
  GiftDefinition,
  GiftEvent,
  LeaderboardEntry,
  ReactionEvent,
  RoomDetail,
  RoomSummary,
  ServerWsMessage,
  SocialSnapshot,
  UserProfile,
} from '../../shared/types.ts';
import { CLIENT_GIFTS } from '../lib/assets.ts';

interface UseChimeSocketOptions {
  profile: UserProfile;
  onReaction?: (reaction: ReactionEvent) => void;
  onGift?: (event: GiftEvent) => void;
  onWalletUpdate?: (coins: number, reason?: string) => void;
  onCharmUpdate?: (charm: number, reason?: string) => void;
  onVipUpdate?: (vipExpiresAt: number | null, vipLevel?: number, reason?: string) => void;
  onError?: (message: string) => void;
  onRoomClosed?: (roomId: string, reason: string) => void;
  onRtcOffer?: (fromUserId: string, sdp: RTCSessionDescriptionInit) => void;
  onRtcAnswer?: (fromUserId: string, sdp: RTCSessionDescriptionInit) => void;
  onRtcIce?: (fromUserId: string, candidate: RTCIceCandidateInit) => void;
  onRemoteStroke?: (stroke: DrawStroke) => void;
  onRemoteUndo?: (strokes: DrawStroke[]) => void;
  onRemoteClear?: () => void;
  onSocialNotice?: (message: string) => void;
}

const EMPTY_SOCIAL: SocialSnapshot = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  conversations: {},
  unreadByFriend: {},
};

export function useChimeSocket(options: UseChimeSocketOptions) {
  const [connected, setConnected] = useState(false);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [gifts, setGifts] = useState<GiftDefinition[]>(CLIENT_GIFTS);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomDetail | null>(null);
  const [social, setSocial] = useState<SocialSnapshot>(EMPTY_SOCIAL);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const send = useCallback((msg: ClientWsMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) {
          ws.close();
          return;
        }
        setConnected(true);
        const p = optionsRef.current.profile;
        ws.send(
          JSON.stringify({
            type: 'user:update',
            profile: { id: p.id, name: p.name, avatar: p.avatar, bio: p.bio },
          } satisfies ClientWsMessage),
        );
        ws.send(JSON.stringify({ type: 'lobby:subscribe' } satisfies ClientWsMessage));
        ws.send(JSON.stringify({ type: 'social:sync' } satisfies ClientWsMessage));

        if (activeRoomIdRef.current) {
          ws.send(
            JSON.stringify({
              type: 'room:join',
              roomId: activeRoomIdRef.current,
              profile: { id: p.id, name: p.name, avatar: p.avatar, bio: p.bio },
            } satisfies ClientWsMessage),
          );
        }
      };

      ws.onmessage = (event) => {
        let data: ServerWsMessage;
        try {
          data = JSON.parse(event.data as string) as ServerWsMessage;
        } catch {
          return;
        }

        switch (data.type) {
          case 'lobby:rooms':
            setRooms(data.rooms);
            setLeaderboard(data.leaderboard);
            break;
          case 'room:state':
            if (!activeRoomIdRef.current || data.room.id === activeRoomIdRef.current) {
              setActiveRoom(data.room);
            }
            break;
          case 'room:closed':
            if (activeRoomIdRef.current === data.roomId) {
              activeRoomIdRef.current = null;
              setActiveRoom(null);
            }
            optionsRef.current.onRoomClosed?.(data.roomId, data.reason);
            break;
          case 'room:error':
            optionsRef.current.onError?.(data.message);
            break;
          case 'chat:message':
            setActiveRoom((prev) => {
              if (!prev || prev.id !== data.roomId) return prev;
              if (prev.messages.some((m) => m.id === data.message.id)) return prev;
              return { ...prev, messages: [...prev.messages, data.message].slice(-120) };
            });
            break;
          case 'reaction:broadcast':
            if (activeRoomIdRef.current === data.roomId) {
              optionsRef.current.onReaction?.(data.reaction);
            }
            break;
          case 'gift:broadcast':
            if (activeRoomIdRef.current === data.roomId) {
              setActiveRoom((prev) => {
                if (!prev || prev.id !== data.roomId) return prev;
                if (prev.recentGifts.some((g) => g.id === data.event.id)) return prev;
                return { ...prev, recentGifts: [...prev.recentGifts, data.event].slice(-20) };
              });
              optionsRef.current.onGift?.(data.event);
            }
            break;
          case 'mic:update':
            setActiveRoom((prev) => {
              if (!prev || prev.id !== data.roomId) return prev;
              return {
                ...prev,
                participants: prev.participants.map((p) =>
                  p.id === data.userId
                    ? { ...p, audioLevel: data.level, isSpeaking: data.speaking }
                    : p,
                ),
              };
            });
            break;
          case 'game:state':
            setActiveRoom((prev) => {
              if (!prev || prev.id !== data.roomId) return prev;
              return { ...prev, game: data.game };
            });
            break;
          case 'music:state':
            setActiveRoom((prev) => {
              if (!prev || prev.id !== data.roomId) return prev;
              return { ...prev, music: data.music };
            });
            break;
          case 'draw:stroke':
            optionsRef.current.onRemoteStroke?.(data.stroke);
            setActiveRoom((prev) => {
              if (!prev || prev.id !== data.roomId) return prev;
              if (prev.game.draw.strokes.some((s) => s.id === data.stroke.id)) return prev;
              return {
                ...prev,
                game: {
                  ...prev.game,
                  draw: {
                    ...prev.game.draw,
                    strokes: [...prev.game.draw.strokes, data.stroke],
                  },
                },
              };
            });
            break;
          case 'draw:undo':
            optionsRef.current.onRemoteUndo?.(data.strokes);
            setActiveRoom((prev) => {
              if (!prev || prev.id !== data.roomId) return prev;
              return {
                ...prev,
                game: { ...prev.game, draw: { ...prev.game.draw, strokes: data.strokes } },
              };
            });
            break;
          case 'draw:clear':
            optionsRef.current.onRemoteClear?.();
            setActiveRoom((prev) => {
              if (!prev || prev.id !== data.roomId) return prev;
              return {
                ...prev,
                game: { ...prev.game, draw: { ...prev.game.draw, strokes: [] } },
              };
            });
            break;
          case 'rtc:offer':
            optionsRef.current.onRtcOffer?.(data.fromUserId, data.sdp);
            break;
          case 'rtc:answer':
            optionsRef.current.onRtcAnswer?.(data.fromUserId, data.sdp);
            break;
          case 'rtc:ice':
            optionsRef.current.onRtcIce?.(data.fromUserId, data.candidate);
            break;
          case 'gifts:updated':
            setGifts(data.gifts);
            break;
          case 'wallet:update':
            optionsRef.current.onWalletUpdate?.(data.coins, data.reason);
            break;
          case 'charm:update':
            optionsRef.current.onCharmUpdate?.(data.charm, data.reason);
            break;
          case 'vip:update':
            optionsRef.current.onVipUpdate?.(data.vipExpiresAt, data.vipLevel, data.reason);
            break;
          case 'social:state':
            setSocial(data.snapshot);
            break;
          case 'social:request':
            setSocial((prev) => {
              if (prev.incomingRequests.some((r) => r.id === data.request.id)) return prev;
              return {
                ...prev,
                incomingRequests: [data.request, ...prev.incomingRequests],
              };
            });
            break;
          case 'social:notice':
            optionsRef.current.onSocialNotice?.(data.message);
            break;
          case 'dm:message':
            setSocial((prev) => {
              const list = prev.conversations[data.peerId] ?? [];
              if (list.some((m) => m.id === data.message.id)) return prev;
              const nextConv = {
                ...prev.conversations,
                [data.peerId]: [...list, data.message].slice(-100),
              };
              const isIncoming = data.message.fromUserId !== optionsRef.current.profile.id;
              const nextUnread = isIncoming
                ? {
                    ...prev.unreadByFriend,
                    [data.peerId]: (prev.unreadByFriend[data.peerId] ?? 0) + 1,
                  }
                : prev.unreadByFriend;
              return { ...prev, conversations: nextConv, unreadByFriend: nextUnread };
            });
            if (data.message.fromUserId !== optionsRef.current.profile.id) {
              optionsRef.current.onSocialNotice?.(`New message from ${data.message.fromName}`);
            }
            break;
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!unmounted) {
          reconnectTimer.current = window.setTimeout(connect, 1800);
        }
      };

      ws.onerror = () => {
        // Error handler triggers close & reconnect
      };
    };

    connect();

    // Hydrate lobby immediately over HTTP while WS connects
    fetch('/api/rooms')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || unmounted) return;
        setRooms((prev) => (prev.length > 0 ? prev : data.rooms ?? []));
        setLeaderboard((prev) => (prev.length > 0 ? prev : data.leaderboard ?? []));
      })
      .catch(() => {});

    fetch('/api/gifts')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || unmounted || !Array.isArray(data.gifts)) return;
        setGifts(data.gifts);
      })
      .catch(() => {});

    return () => {
      unmounted = true;
      if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  // Push profile updates when changed
  useEffect(() => {
    if (!connected) return;
    send({
      type: 'user:update',
      profile: {
        id: options.profile.id,
        name: options.profile.name,
        avatar: options.profile.avatar,
        bio: options.profile.bio,
      },
    });
  }, [connected, options.profile.id, options.profile.name, options.profile.avatar, options.profile.bio, send]);

  const joinRoom = useCallback(
    (roomId: string) => {
      activeRoomIdRef.current = roomId;
      const p = optionsRef.current.profile;
      send({
        type: 'room:join',
        roomId,
        profile: { id: p.id, name: p.name, avatar: p.avatar, bio: p.bio },
      });
    },
    [send],
  );

  const leaveRoom = useCallback(() => {
    if (activeRoomIdRef.current) {
      send({ type: 'room:leave', roomId: activeRoomIdRef.current });
    }
    activeRoomIdRef.current = null;
    setActiveRoom(null);
  }, [send]);

  const requestFriend = useCallback(
    (targetUserId: string) => {
      send({ type: 'friend:request', targetUserId });
    },
    [send],
  );

  const respondFriendRequest = useCallback(
    (requestId: string, accept: boolean) => {
      send({ type: 'friend:respond', requestId, accept });
    },
    [send],
  );

  const removeFriend = useCallback(
    (targetUserId: string) => {
      send({ type: 'friend:remove', targetUserId });
    },
    [send],
  );

  const sendDirectMessage = useCallback(
    (targetUserId: string, text: string, roomInvite?: { roomId: string }) => {
      send({ type: 'dm:send', targetUserId, text, roomInvite });
    },
    [send],
  );

  const markConversationRead = useCallback(
    (friendId: string) => {
      setSocial((prev) => {
        if (!prev.unreadByFriend[friendId]) return prev;
        const nextUnread = { ...prev.unreadByFriend };
        delete nextUnread[friendId];
        return { ...prev, unreadByFriend: nextUnread };
      });
      send({ type: 'dm:read', friendId });
    },
    [send],
  );

  const unreadDmCount = Object.values(social.unreadByFriend).reduce((sum, n) => sum + (n || 0), 0);
  const socialBadgeCount = unreadDmCount + social.incomingRequests.length;

  return {
    connected,
    rooms,
    gifts,
    leaderboard,
    activeRoom,
    social,
    unreadDmCount,
    socialBadgeCount,
    send,
    joinRoom,
    leaveRoom,
    setActiveRoom,
    requestFriend,
    respondFriendRequest,
    removeFriend,
    sendDirectMessage,
    markConversationRead,
  };
}
