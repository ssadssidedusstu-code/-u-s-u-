import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import type {
  ActiveGameState,
  AdminAuditEntry,
  AdminBanRecord,
  AdminRoomRecord,
  AdminSnapshot,
  AdminUserRecord,
  AvatarId,
  ChatMessage,
  CoinOrder,
  CoinPackId,
  DirectMessage,
  DirectMessageRoomInvite,
  DrawStroke,
  FriendRequestRecord,
  FriendSummary,
  GiftDefinition,
  GiftEvent,
  LeaderboardEntry,
  MiniGameType,
  ReactionEvent,
  RoomBackdropId,
  RoomCategory,
  RoomDetail,
  RoomMusicState,
  RoomParticipant,
  RoomSeat,
  RoomSummary,
  ServerWsMessage,
  SocialSnapshot,
  UserProfile,
  VipOrder,
  VipPlanId,
  VipSettings,
} from '../shared/types.ts';
import {
  COIN_PACKS,
  MAX_COIN_ADJUST,
  MAX_WALLET_COINS,
  UNLIMITED_COINS_VALUE,
  VIP_PLANS,
  calcGiftCharm,
  extractYouTubeVideoId,
  getRoomLevelInfo,
  getVipDailyCoins,
  isUnlimitedCoins,
} from '../shared/types.ts';
import {
  DARE_PROMPTS,
  DRAW_WORDS,
  EMOJI_QUIZ_PUZZLES,
  GIFT_CATALOG,
  SEED_ROOMS,
  TRUTH_PROMPTS,
  WILDCARD_PROMPTS,
} from './gameData.ts';
import {
  BOARD_COLORS,
  BOT_CHAT_LINES,
  BOT_REPLY_LINES,
  BOT_ROSTER,
  SAFE_ABS_SQUARES,
  TRACK_LENGTH,
  canPlayJackarooMarble,
  createShuffledDeck,
  generateBingoGrid,
  hasBingoLine,
  jackarooCardSteps,
  toAbsolutePos,
} from './boardGames.ts';
import type { BingoState, JackarooCard, JackarooState, LudoState } from '../shared/types.ts';

interface InternalDrawState {
  phase: 'lobby' | 'picking' | 'drawing' | 'round_end';
  drawerId: string | null;
  secretWord: string | null;
  wordChoices: string[];
  roundEndsAt: number | null;
  roundNumber: number;
  maxRounds: number;
  guessedUserIds: Set<string>;
  strokes: DrawStroke[];
  scores: Record<string, { name: string; avatar: AvatarId; points: number }>;
  practiceMode: boolean;
  timer?: NodeJS.Timeout;
}

interface InternalEmojiQuizState {
  phase: 'lobby' | 'playing' | 'round_end' | 'finished';
  roundNumber: number;
  maxRounds: number;
  usedPuzzleIds: Set<string>;
  currentPuzzleId: string | null;
  showHint: boolean;
  winnerId: string | null;
  winnerName: string | null;
  roundEndsAt: number | null;
  scores: Record<string, { name: string; avatar: AvatarId; points: number }>;
  timer?: NodeJS.Timeout;
}

interface InternalDiceState {
  lastRollerId: string | null;
  lastRollerName: string | null;
  diceValues: [number, number];
  promptType: 'truth' | 'dare' | 'wildcard' | null;
  promptText: string | null;
  rolledAt: number | null;
  history: Array<{
    id: string;
    rollerName: string;
    values: [number, number];
    promptType: 'truth' | 'dare' | 'wildcard';
    promptText: string;
    timestamp: number;
  }>;
}

interface InternalBingoState {
  phase: 'lobby' | 'playing' | 'finished';
  calledNumbers: number[];
  lastNumber: number | null;
  autoCall: boolean;
  cards: Map<string, { name: string; isBot: boolean; grid: number[][]; marked: Set<number> }>;
  winnerId: string | null;
  winnerName: string | null;
  timer?: NodeJS.Timeout;
}

interface InternalJackarooPlayer {
  id: string;
  name: string;
  color: 'red' | 'blue' | 'green' | 'yellow';
  slot: number;
  isBot: boolean;
  marbles: [number, number];
  hand: JackarooCard[];
}

interface InternalJackarooState {
  phase: 'lobby' | 'playing' | 'finished';
  players: InternalJackarooPlayer[];
  turnIndex: number;
  deck: JackarooCard[];
  lastCard: { playerName: string; card: JackarooCard; note: string } | null;
  winnerId: string | null;
  winnerName: string | null;
  botTimer?: NodeJS.Timeout;
}

interface InternalLudoPlayer {
  id: string;
  name: string;
  color: 'red' | 'blue' | 'green' | 'yellow';
  slot: number;
  isBot: boolean;
  tokens: [number, number];
}

interface InternalLudoState {
  phase: 'lobby' | 'playing' | 'finished';
  players: InternalLudoPlayer[];
  turnIndex: number;
  diceValue: number | null;
  mustMove: boolean;
  lastNote: string | null;
  winnerId: string | null;
  winnerName: string | null;
  botTimer?: NodeJS.Timeout;
}

interface ManagedRoom {
  id: string;
  roomCode: string;
  title: string;
  topic: string;
  category: RoomCategory;
  backdrop: RoomBackdropId;
  customBackdrop: string | null;
  hostId: string | null;
  adminIds: Set<string>;
  xp: number;
  createdAt: number;
  isPinned?: boolean;
  seats: RoomSeat[];
  participants: Map<string, RoomParticipant>;
  connections: Map<string, WebSocket>;
  messages: ChatMessage[];
  recentGifts: GiftEvent[];
  music: RoomMusicState;
  activeGame: MiniGameType;
  draw: InternalDrawState;
  emojiQuiz: InternalEmojiQuizState;
  dice: InternalDiceState;
  bingo: InternalBingoState;
  jackaroo: InternalJackarooState;
  ludo: InternalLudoState;
}

interface SocketMeta {
  ws: WebSocket;
  userId: string | null;
  roomId: string | null;
  isLobby: boolean;
}

function clampText(input: string, maxLen: number): string {
  return String(input ?? '').trim().slice(0, maxLen);
}

function pickRandom<T>(arr: T[], count: number): T[] {
  const pool = [...arr];
  const result: T[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    result.push(pool.splice(idx, 1)[0]);
  }
  return result;
}

function maskWord(word: string): string {
  return word
    .split('')
    .map((ch) => (ch === ' ' ? '  ' : '_'))
    .join(' ');
}

function normalizeGuess(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

const PRESET_AVATAR_SET = new Set<string>([
  'preset_1',
  'preset_2',
  'mono_coral',
  'mono_amber',
  'mono_sage',
  'mono_indigo',
  'mono_plum',
  'mono_teal',
]);
const SAFE_DATA_AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_CUSTOM_AVATAR_LEN = 90_000;

function sanitizeAvatar(raw: unknown): AvatarId {
  if (typeof raw !== 'string') return 'mono_indigo';
  const trimmed = raw.trim();
  if (PRESET_AVATAR_SET.has(trimmed)) return trimmed as AvatarId;
  if (trimmed.length <= MAX_CUSTOM_AVATAR_LEN && SAFE_DATA_AVATAR_RE.test(trimmed)) {
    return trimmed as AvatarId;
  }
  return 'mono_indigo';
}

const SAFE_DATA_BG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_LOCAL_ASSET_BG_RE = /^\/assets\/aistudio\/[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i;
const MAX_CUSTOM_BG_LEN = 240_000;

function sanitizeCustomBackdrop(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length <= MAX_CUSTOM_BG_LEN && SAFE_DATA_BG_RE.test(trimmed)) {
    return trimmed;
  }
  if (!trimmed.includes('..') && SAFE_LOCAL_ASSET_BG_RE.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export class RoomManager {
  private rooms = new Map<string, ManagedRoom>();
  private sockets = new Map<WebSocket, SocketMeta>();
  private leaderboard = new Map<string, LeaderboardEntry>();
  private bans = new Map<string, AdminBanRecord>();
  private auditLog: AdminAuditEntry[] = [];
  private gifts: GiftDefinition[] = GIFT_CATALOG.map((g) => ({ ...g }));
  private wallets = new Map<string, number>();
  private charms = new Map<string, number>();
  private vipExpiries = new Map<string, number>();
  private vipLevels = new Map<string, number>();
  private vipInitialized = new Set<string>();
  private vipOrders: VipOrder[] = [];
  private coinOrders: CoinOrder[] = [];
  private vipSettings: VipSettings = {
    upiId: '',
    paymentNote:
      'Pay the exact amount via UPI, enter your 12-digit UTR / reference number, and submit your request. An admin verifies and activates your VIP badge.',
  };
  private dailyBonusClaimedDay = new Map<string, string>();
  private defaultStartingCoins = UNLIMITED_COINS_VALUE;
  private totalGiftVolume = 0;
  private nextRoomCode = 100001;
  private botTicker?: NodeJS.Timeout;
  // Social: real-time friends, requests, presence, and 1-to-1 DMs
  private knownUsers = new Map<string, { name: string; avatar: AvatarId; bio: string; lastSeen: number }>();
  private friendships = new Map<string, Set<string>>();
  private friendRequests = new Map<
    string,
    { id: string; fromUserId: string; toUserId: string; createdAt: number }
  >();
  private directMessages = new Map<string, DirectMessage[]>();
  private unreadDms = new Map<string, Map<string, number>>();

  private ensureDefaultVip(userId: string) {
    if (!userId || this.vipInitialized.has(userId)) return;
    this.vipInitialized.add(userId);
    if (!this.vipExpiries.has(userId)) {
      this.vipExpiries.set(userId, Date.now() + 365 * 24 * 60 * 60 * 1000);
    }
    if (!this.vipLevels.has(userId)) {
      this.vipLevels.set(userId, 10);
    }
  }

  public getActiveVipExpiry(userId: string): number | null {
    this.ensureDefaultVip(userId);
    const exp = this.vipExpiries.get(userId);
    if (!exp || exp <= Date.now()) return null;
    return exp;
  }

  public getActiveVipLevel(userId: string): number {
    this.ensureDefaultVip(userId);
    if (!this.getActiveVipExpiry(userId)) return 0;
    const raw = this.vipLevels.get(userId) ?? 1;
    return Math.max(1, Math.min(10, Math.round(raw)));
  }

  public isUserVip(userId: string): boolean {
    return this.getActiveVipExpiry(userId) !== null;
  }

  private pushVipUpdate(userId: string, reason?: string) {
    const vipExpiresAt = this.getActiveVipExpiry(userId);
    const vipLevel = this.getActiveVipLevel(userId);
    for (const meta of this.sockets.values()) {
      if (meta.userId === userId) {
        this.send(meta.ws, { type: 'vip:update', vipExpiresAt, vipLevel, reason });
      }
    }
    const lb = this.leaderboard.get(userId);
    if (lb) {
      lb.vipExpiresAt = vipExpiresAt;
      lb.vipLevel = vipLevel;
    }
    for (const room of this.rooms.values()) {
      const p = room.participants.get(userId);
      if (p) {
        p.vipExpiresAt = vipExpiresAt;
        p.vipLevel = vipLevel;
        this.broadcastRoomState(room);
      }
    }
    this.broadcastLobby();
  }

  public getGifts(): GiftDefinition[] {
    return this.gifts.map((g) => ({ ...g }));
  }

  private getOrInitWallet(userId: string): number {
    const existing = this.wallets.get(userId);
    if (existing !== undefined) return existing;
    this.wallets.set(userId, this.defaultStartingCoins);
    return this.defaultStartingCoins;
  }

  private pushWalletUpdate(userId: string, reason?: string) {
    const coins = this.getOrInitWallet(userId);
    for (const meta of this.sockets.values()) {
      if (meta.userId === userId) {
        this.send(meta.ws, { type: 'wallet:update', coins, reason });
      }
    }
  }

  private getCharm(userId: string): number {
    return this.charms.get(userId) ?? 0;
  }

  private addCharm(userId: string, delta: number, reason?: string) {
    const safeDelta = Math.max(0, Math.round(Number(delta) || 0));
    if (safeDelta <= 0) return;
    const next = this.getCharm(userId) + safeDelta;
    this.charms.set(userId, next);
    const lb = this.leaderboard.get(userId);
    if (lb) lb.charm = next;
    for (const meta of this.sockets.values()) {
      if (meta.userId === userId) {
        this.send(meta.ws, { type: 'charm:update', charm: next, reason });
      }
    }
    for (const room of this.rooms.values()) {
      const p = room.participants.get(userId);
      if (p) p.charm = next;
    }
  }

  private broadcastGifts() {
    const payload: ServerWsMessage = { type: 'gifts:updated', gifts: this.getGifts() };
    for (const meta of this.sockets.values()) {
      this.send(meta.ws, payload);
    }
  }

  private recordAudit(action: string, target: string, detail: string) {
    this.auditLog.unshift({
      id: randomUUID(),
      action,
      target: clampText(target, 60),
      detail: clampText(detail, 180),
      timestamp: Date.now(),
    });
    if (this.auditLog.length > 100) {
      this.auditLog = this.auditLog.slice(0, 100);
    }
  }

  constructor() {
    for (const seed of SEED_ROOMS) {
      this.createRoomInternal({
        id: seed.id,
        roomCode: seed.roomCode,
        title: seed.title,
        topic: seed.topic,
        category: seed.category,
        backdrop: seed.backdrop,
        customBackdrop: seed.customBackdrop,
        hostId: null,
        isPinned: seed.isPinned,
      });
    }
  }

  private isRoomPrivileged(room: ManagedRoom, userId: string): boolean {
    return room.hostId === userId || room.adminIds.has(userId);
  }

  private startBotTicker() {
    if (this.botTicker) clearInterval(this.botTicker);
    this.botTicker = setInterval(() => {
      for (const room of this.rooms.values()) {
        if (room.connections.size === 0) continue; // Only animate bots when a human is present
        const bots = Array.from(room.participants.values()).filter((p) => p.isBot);
        if (bots.length === 0) continue;

        const bot = bots[Math.floor(Math.random() * bots.length)];
        const roll = Math.random();
        if (roll < 0.55) {
          // Subtle real-time mic activity pulse on a seated bot
          if (bot.seatIndex !== null && !bot.isForceMuted) {
            bot.isMuted = false;
            bot.isSpeaking = true;
            bot.audioLevel = 0.25 + Math.random() * 0.45;
            this.broadcastRoom(room, {
              type: 'mic:update',
              roomId: room.id,
              userId: bot.id,
              level: bot.audioLevel,
              speaking: true,
            });
            setTimeout(() => {
              bot.isSpeaking = false;
              bot.audioLevel = 0;
              bot.isMuted = true;
              this.broadcastRoom(room, {
                type: 'mic:update',
                roomId: room.id,
                userId: bot.id,
                level: 0,
                speaking: false,
              });
            }, 1800 + Math.random() * 1400);
          }
        } else if (roll < 0.72) {
          // Friendly room chat line
          const line = BOT_CHAT_LINES[Math.floor(Math.random() * BOT_CHAT_LINES.length)];
          const msg: ChatMessage = {
            id: randomUUID(),
            type: 'chat',
            userId: bot.id,
            userName: bot.name,
            userAvatar: bot.avatar,
            text: line,
            timestamp: Date.now(),
          };
          room.messages.push(msg);
          if (room.messages.length > 150) room.messages = room.messages.slice(-120);
          this.broadcastRoom(room, { type: 'chat:message', roomId: room.id, message: msg });
        } else if (roll < 0.85) {
          // Quick reaction pop
          const emojis = ['👏', '🔥', '😂', '🎉', '❤️'];
          const emoji = emojis[Math.floor(Math.random() * emojis.length)];
          const reaction: ReactionEvent = {
            id: randomUUID(),
            userId: bot.id,
            userName: bot.name,
            emoji,
            timestamp: Date.now(),
          };
          this.broadcastRoom(room, { type: 'reaction:broadcast', roomId: room.id, reaction });
        }
      }
    }, 8500);
  }

  private addBotInternal(room: ManagedRoom): RoomParticipant | null {
    const existingBotIds = new Set(
      Array.from(room.participants.values())
        .filter((p) => p.isBot)
        .map((p) => p.id.split('__')[0]),
    );
    const available = BOT_ROSTER.filter((b) => !existingBotIds.has(b.id));
    if (available.length === 0) return null;
    const template = available[Math.floor(Math.random() * available.length)];
    const botId = `${template.id}__${room.id.slice(0, 8)}`;

    // Prefer speaker seats 1..8 so Seat 1 (index 0) remains reserved for the real Host
    const openSeat = room.seats.find((s) => s.index > 0 && s.userId === null && !s.locked) ?? null;

    const bot: RoomParticipant = {
      id: botId,
      name: template.name,
      avatar: template.avatar,
      bio: template.bio,
      seatIndex: openSeat ? openSeat.index : null,
      isMuted: true,
      isForceMuted: false,
      isSpeaking: false,
      audioLevel: 0,
      handRaised: false,
      joinedAt: Date.now(),
      sessionGiftsReceived: 0,
      sessionScore: 0,
      isBot: true,
      isAdmin: false,
    };

    if (openSeat) openSeat.userId = botId;
    room.participants.set(botId, bot);
    return bot;
  }

  private createRoomInternal(params: {
    id: string;
    roomCode?: string;
    title: string;
    topic: string;
    category: RoomCategory;
    backdrop: RoomBackdropId;
    customBackdrop?: string | null;
    hostId: string | null;
    isPinned?: boolean;
  }): ManagedRoom {
    const seats: RoomSeat[] = Array.from({ length: 10 }, (_, index) => ({
      index,
      userId: null,
      locked: false,
    }));

    const requestedCode = params.roomCode?.trim();
    const roomCodeTaken =
      requestedCode && Array.from(this.rooms.values()).some((r) => r.roomCode === requestedCode);
    const roomCode = requestedCode && !roomCodeTaken ? requestedCode : String(this.nextRoomCode++);
    const room: ManagedRoom = {
      id: params.id,
      roomCode,
      title: clampText(params.title, 60) || 'Untitled Room',
      topic: clampText(params.topic, 140) || 'Open voice room for live hangout and games.',
      category: params.category,
      backdrop: params.backdrop,
      customBackdrop: sanitizeCustomBackdrop(params.customBackdrop),
      hostId: params.hostId,
      adminIds: new Set<string>(),
      xp: 0,
      createdAt: Date.now(),
      isPinned: params.isPinned,
      seats,
      participants: new Map(),
      connections: new Map(),
      messages: [
        {
          id: randomUUID(),
          type: 'system',
          text: `Welcome to ${clampText(params.title, 60) || 'this room'}. Claim an open mic seat to speak, play YouTube music together, or share the room link to invite friends.`,
          timestamp: Date.now(),
        },
      ],
      recentGifts: [],
      music: {
        videoId: null,
        title: '',
        url: '',
        isPlaying: false,
        startedAt: null,
        elapsedSec: 0,
        updatedBy: null,
        queue: [],
      },
      activeGame: 'none',
      draw: {
        phase: 'lobby',
        drawerId: null,
        secretWord: null,
        wordChoices: [],
        roundEndsAt: null,
        roundNumber: 0,
        maxRounds: 5,
        guessedUserIds: new Set(),
        strokes: [],
        scores: {},
        practiceMode: false,
      },
      emojiQuiz: {
        phase: 'lobby',
        roundNumber: 0,
        maxRounds: 6,
        usedPuzzleIds: new Set(),
        currentPuzzleId: null,
        showHint: false,
        winnerId: null,
        winnerName: null,
        roundEndsAt: null,
        scores: {},
      },
      dice: {
        lastRollerId: null,
        lastRollerName: null,
        diceValues: [4, 6],
        promptType: null,
        promptText: null,
        rolledAt: null,
        history: [],
      },
      bingo: {
        phase: 'lobby',
        calledNumbers: [],
        lastNumber: null,
        autoCall: true,
        cards: new Map(),
        winnerId: null,
        winnerName: null,
      },
      jackaroo: {
        phase: 'lobby',
        players: [],
        turnIndex: 0,
        deck: [],
        lastCard: null,
        winnerId: null,
        winnerName: null,
      },
      ludo: {
        phase: 'lobby',
        players: [],
        turnIndex: 0,
        diceValue: null,
        mustMove: false,
        lastNote: null,
        winnerId: null,
        winnerName: null,
      },
    };

    this.rooms.set(room.id, room);
    return room;
  }

  public createRoom(input: {
    title: string;
    topic: string;
    category: RoomCategory;
    backdrop: RoomBackdropId;
    customBackdrop?: string | null;
    hostId?: string | null;
  }): RoomSummary {
    const slug = clampText(input.title, 28)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = `${slug || 'room'}-${randomUUID().slice(0, 6)}`;
    const room = this.createRoomInternal({
      id,
      title: input.title,
      topic: input.topic,
      category: input.category,
      backdrop: input.backdrop,
      customBackdrop: input.customBackdrop,
      hostId: input.hostId ?? null,
    });
    this.broadcastLobby();
    return this.toRoomSummary(room);
  }

  public getRoomSummaries(): RoomSummary[] {
    return Array.from(this.rooms.values())
      .map((r) => this.toRoomSummary(r))
      .sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        if (b.participantCount !== a.participantCount) return b.participantCount - a.participantCount;
        return b.createdAt - a.createdAt;
      });
  }

  public getLeaderboard(): LeaderboardEntry[] {
    return Array.from(this.leaderboard.values())
      .map((entry) => ({
        ...entry,
        charm: this.getCharm(entry.userId),
        vipExpiresAt: this.getActiveVipExpiry(entry.userId),
        vipLevel: this.getActiveVipLevel(entry.userId),
      }))
      .sort((a, b) => b.charm + b.gameWins * 50 - (a.charm + a.gameWins * 50))
      .slice(0, 20);
  }

  private ensureLeaderboard(userId: string, name: string, avatar: AvatarId): LeaderboardEntry {
    const existing = this.leaderboard.get(userId);
    const vipExpiresAt = this.getActiveVipExpiry(userId);
    const vipLevel = this.getActiveVipLevel(userId);
    const charm = this.getCharm(userId);
    if (existing) {
      existing.name = name;
      existing.avatar = avatar;
      existing.charm = charm;
      existing.vipExpiresAt = vipExpiresAt;
      existing.vipLevel = vipLevel;
      return existing;
    }
    const created: LeaderboardEntry = {
      userId,
      name,
      avatar,
      giftsReceived: 0,
      giftsSent: 0,
      gameWins: 0,
      charm,
      vipExpiresAt,
      vipLevel,
    };
    this.leaderboard.set(userId, created);
    return created;
  }

  public findRoomSummaryByCodeOrId(rawQuery: string): RoomSummary | null {
    const cleaned = rawQuery.trim().replace(/^#/, '').toLowerCase();
    if (!cleaned) return null;
    for (const room of this.rooms.values()) {
      if (room.roomCode === cleaned || room.id.toLowerCase() === cleaned) {
        return this.toRoomSummary(room);
      }
    }
    return null;
  }

  private toRoomSummary(room: ManagedRoom): RoomSummary {
    const host = room.hostId ? room.participants.get(room.hostId) : null;
    const speakerCount = room.seats.filter((s) => s.userId !== null).length;
    const lvl = getRoomLevelInfo(room.xp);
    return {
      id: room.id,
      roomCode: room.roomCode,
      title: room.title,
      topic: room.topic,
      category: room.category,
      backdrop: room.backdrop,
      customBackdrop: room.customBackdrop,
      hostId: room.hostId,
      hostName: host?.name ?? 'Open Stage',
      participantCount: room.participants.size,
      speakerCount,
      activeGame: room.activeGame,
      level: lvl.level,
      xp: room.xp,
      createdAt: room.createdAt,
      isPinned: room.isPinned,
    };
  }

  private serializeGameForUser(room: ManagedRoom, userId: string): ActiveGameState {
    const isDrawer = room.draw.drawerId === userId || room.draw.practiceMode;
    const showWord = isDrawer || room.draw.phase === 'round_end';
    const drawer = room.draw.drawerId ? room.participants.get(room.draw.drawerId) : null;
    const currentQuizPuzzle = room.emojiQuiz.currentPuzzleId
      ? EMOJI_QUIZ_PUZZLES.find((p) => p.id === room.emojiQuiz.currentPuzzleId) ?? null
      : null;

    return {
      type: room.activeGame,
      draw: {
        phase: room.draw.phase,
        drawerId: room.draw.drawerId,
        drawerName: drawer?.name ?? null,
        wordHint: room.draw.secretWord ? maskWord(room.draw.secretWord) : '',
        wordLength: room.draw.secretWord ? room.draw.secretWord.length : 0,
        wordChoices: room.draw.drawerId === userId && room.draw.phase === 'picking' ? room.draw.wordChoices : [],
        revealedWord: showWord ? room.draw.secretWord : null,
        roundEndsAt: room.draw.roundEndsAt,
        roundNumber: room.draw.roundNumber,
        maxRounds: room.draw.maxRounds,
        guessedUserIds: Array.from(room.draw.guessedUserIds),
        strokes: room.draw.strokes,
        scores: room.draw.scores,
        practiceMode: room.draw.practiceMode,
      },
      emojiQuiz: {
        phase: room.emojiQuiz.phase,
        roundNumber: room.emojiQuiz.roundNumber,
        maxRounds: room.emojiQuiz.maxRounds,
        puzzle: currentQuizPuzzle
          ? {
              id: currentQuizPuzzle.id,
              category: currentQuizPuzzle.category,
              emojis: currentQuizPuzzle.emojis,
              hint: currentQuizPuzzle.hint,
              answerLength: currentQuizPuzzle.answer.length,
            }
          : null,
        showHint: room.emojiQuiz.showHint,
        revealedAnswer:
          room.emojiQuiz.phase === 'round_end' || room.emojiQuiz.phase === 'finished'
            ? currentQuizPuzzle?.answer ?? null
            : null,
        winnerId: room.emojiQuiz.winnerId,
        winnerName: room.emojiQuiz.winnerName,
        roundEndsAt: room.emojiQuiz.roundEndsAt,
        scores: room.emojiQuiz.scores,
      },
      dice: {
        lastRollerId: room.dice.lastRollerId,
        lastRollerName: room.dice.lastRollerName,
        diceValues: room.dice.diceValues,
        promptType: room.dice.promptType,
        promptText: room.dice.promptText,
        rolledAt: room.dice.rolledAt,
        history: room.dice.history,
      },
      bingo: this.serializeBingoForUser(room, userId),
      jackaroo: this.serializeJackarooForUser(room, userId),
      ludo: this.serializeLudo(room),
    };
  }

  private serializeBingoForUser(room: ManagedRoom, userId: string): BingoState {
    const myEntry = room.bingo.cards.get(userId) ?? null;
    const leaderboard = Array.from(room.bingo.cards.entries())
      .map(([id, card]) => ({
        userId: id,
        name: card.name,
        isBot: card.isBot,
        markedCount: card.marked.size,
      }))
      .sort((a, b) => b.markedCount - a.markedCount);

    return {
      phase: room.bingo.phase,
      calledNumbers: room.bingo.calledNumbers,
      lastNumber: room.bingo.lastNumber,
      autoCall: room.bingo.autoCall,
      winnerId: room.bingo.winnerId,
      winnerName: room.bingo.winnerName,
      myCard: myEntry
        ? {
            userId,
            name: myEntry.name,
            isBot: myEntry.isBot,
            grid: myEntry.grid,
            marked: Array.from(myEntry.marked),
          }
        : null,
      playerCount: room.bingo.cards.size,
      leaderboard,
    };
  }

  private serializeJackarooForUser(room: ManagedRoom, userId: string): JackarooState {
    const me = room.jackaroo.players.find((p) => p.id === userId) ?? null;
    return {
      phase: room.jackaroo.phase,
      players: room.jackaroo.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        slot: p.slot,
        isBot: p.isBot,
        marbles: [...p.marbles] as [number, number],
        handCount: p.hand.length,
      })),
      turnIndex: room.jackaroo.turnIndex,
      myHand: me ? me.hand.map((c) => ({ ...c })) : [],
      lastCard: room.jackaroo.lastCard,
      winnerId: room.jackaroo.winnerId,
      winnerName: room.jackaroo.winnerName,
      deckRemaining: room.jackaroo.deck.length,
    };
  }

  private serializeLudo(room: ManagedRoom): LudoState {
    const active = room.ludo.players[room.ludo.turnIndex];
    const validTokenIndices =
      room.ludo.phase === 'playing' && room.ludo.mustMove && room.ludo.diceValue && active
        ? this.getValidLudoTokens(active, room.ludo.diceValue)
        : [];
    return {
      phase: room.ludo.phase,
      players: room.ludo.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        slot: p.slot,
        isBot: p.isBot,
        tokens: [...p.tokens] as [number, number],
      })),
      turnIndex: room.ludo.turnIndex,
      diceValue: room.ludo.diceValue,
      mustMove: room.ludo.mustMove,
      validTokenIndices,
      lastNote: room.ludo.lastNote,
      winnerId: room.ludo.winnerId,
      winnerName: room.ludo.winnerName,
    };
  }

  private toRoomDetailForUser(room: ManagedRoom, userId: string): RoomDetail {
    const lvl = getRoomLevelInfo(room.xp);
    return {
      id: room.id,
      roomCode: room.roomCode,
      title: room.title,
      topic: room.topic,
      category: room.category,
      backdrop: room.backdrop,
      customBackdrop: room.customBackdrop,
      hostId: room.hostId,
      adminIds: Array.from(room.adminIds),
      level: lvl.level,
      xp: room.xp,
      createdAt: room.createdAt,
      seats: room.seats.map((s) => ({ ...s })),
      participants: Array.from(room.participants.values()).map((p) => ({
        ...p,
        isAdmin: room.adminIds.has(p.id),
        charm: this.getCharm(p.id),
        vipExpiresAt: p.isBot ? null : this.getActiveVipExpiry(p.id),
        vipLevel: p.isBot ? 0 : this.getActiveVipLevel(p.id),
      })),
      messages: room.messages.slice(-100),
      recentGifts: room.recentGifts.slice(-15),
      music: {
        ...room.music,
        queue: room.music.queue.map((t) => ({ ...t })),
      },
      game: this.serializeGameForUser(room, userId),
    };
  }

  private send(ws: WebSocket | undefined, payload: ServerWsMessage) {
    if (!ws || ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket writes
    }
  }

  private broadcastRoom(room: ManagedRoom, payload: ServerWsMessage, excludeUserId?: string) {
    for (const [uid, ws] of room.connections.entries()) {
      if (excludeUserId && uid === excludeUserId) continue;
      this.send(ws, payload);
    }
  }

  private broadcastRoomState(room: ManagedRoom) {
    for (const [uid, ws] of room.connections.entries()) {
      this.send(ws, { type: 'room:state', room: this.toRoomDetailForUser(room, uid) });
    }
  }

  private broadcastGameState(room: ManagedRoom) {
    for (const [uid, ws] of room.connections.entries()) {
      this.send(ws, {
        type: 'game:state',
        roomId: room.id,
        game: this.serializeGameForUser(room, uid),
      });
    }
  }

  private broadcastLobby() {
    const payload: ServerWsMessage = {
      type: 'lobby:rooms',
      rooms: this.getRoomSummaries(),
      leaderboard: this.getLeaderboard(),
    };
    for (const meta of this.sockets.values()) {
      if (meta.isLobby) {
        this.send(meta.ws, payload);
      }
    }
  }

  private pushSystemMessage(room: ManagedRoom, text: string, type: ChatMessage['type'] = 'system') {
    const msg: ChatMessage = {
      id: randomUUID(),
      type,
      text,
      timestamp: Date.now(),
    };
    room.messages.push(msg);
    if (room.messages.length > 150) {
      room.messages = room.messages.slice(-120);
    }
    this.broadcastRoom(room, { type: 'chat:message', roomId: room.id, message: msg });
  }

  public registerSocket(ws: WebSocket) {
    this.sockets.set(ws, { ws, userId: null, roomId: null, isLobby: true });
    this.send(ws, {
      type: 'lobby:rooms',
      rooms: this.getRoomSummaries(),
      leaderboard: this.getLeaderboard(),
    });
    this.send(ws, {
      type: 'gifts:updated',
      gifts: this.getGifts(),
    });
  }

  public unregisterSocket(ws: WebSocket) {
    const meta = this.sockets.get(ws);
    if (!meta) return;
    const userId = meta.userId;
    if (meta.roomId && userId) {
      this.leaveRoom(ws, meta.roomId, userId);
    }
    this.sockets.delete(ws);
    if (userId) {
      this.notifyFriendsPresence(userId);
    }
  }

  public handleLobbySubscribe(ws: WebSocket) {
    const meta = this.sockets.get(ws);
    if (meta) meta.isLobby = true;
    this.send(ws, {
      type: 'lobby:rooms',
      rooms: this.getRoomSummaries(),
      leaderboard: this.getLeaderboard(),
    });
  }

  public handleUserUpdate(ws: WebSocket, profile: Pick<UserProfile, 'id' | 'name' | 'avatar' | 'bio'>) {
    const meta = this.sockets.get(ws);
    if (!meta) return;
    const cleanId = clampText(profile.id, 64);
    if (!cleanId) return;
    meta.userId = cleanId;
    const cleanName = clampText(profile.name, 28) || 'Guest';
    const cleanAvatar = sanitizeAvatar(profile.avatar);
    const cleanBio = clampText(profile.bio, 120);
    this.upsertKnownUser(cleanId, cleanName, cleanAvatar, cleanBio);
    this.ensureLeaderboard(cleanId, cleanName, cleanAvatar);
    this.send(ws, { type: 'wallet:update', coins: this.getOrInitWallet(cleanId) });
    this.send(ws, { type: 'charm:update', charm: this.getCharm(cleanId) });
    this.send(ws, {
      type: 'vip:update',
      vipExpiresAt: this.getActiveVipExpiry(cleanId),
      vipLevel: this.getActiveVipLevel(cleanId),
    });
    this.send(ws, { type: 'social:state', snapshot: this.buildSocialSnapshot(cleanId) });
    this.notifyFriendsPresence(cleanId);
    if (meta.roomId) {
      const room = this.rooms.get(meta.roomId);
      const participant = room?.participants.get(cleanId);
      if (room && participant) {
        participant.name = cleanName;
        participant.avatar = cleanAvatar;
        participant.bio = cleanBio;
        this.broadcastRoomState(room);
        this.broadcastLobby();
      }
    }
  }

  public joinRoom(
    ws: WebSocket,
    roomId: string,
    profile: Pick<UserProfile, 'id' | 'name' | 'avatar' | 'bio'>,
  ) {
    const meta = this.sockets.get(ws);
    if (!meta) return;

    const cleanedKey = String(roomId ?? '').trim().replace(/^#/, '');
    const room =
      this.rooms.get(roomId) ??
      Array.from(this.rooms.values()).find(
        (r) => r.roomCode === cleanedKey || r.id.toLowerCase() === cleanedKey.toLowerCase(),
      );
    if (!room) {
      this.send(ws, { type: 'room:error', message: 'No room found with that Room ID.' });
      return;
    }
    const resolvedRoomId = room.id;

    if (this.bans.has(profile.id)) {
      const ban = this.bans.get(profile.id)!;
      this.send(ws, {
        type: 'room:error',
        message: `You are restricted from joining rooms${ban.reason ? `: ${ban.reason}` : '.'}`,
      });
      return;
    }

    if (meta.roomId && meta.roomId !== resolvedRoomId && meta.userId) {
      this.leaveRoom(ws, meta.roomId, meta.userId);
    }

    const cleanName = clampText(profile.name, 28) || 'Guest';
    const cleanAvatar = sanitizeAvatar(profile.avatar);
    const cleanBio = clampText(profile.bio, 120);
    meta.userId = profile.id;
    meta.roomId = resolvedRoomId;
    meta.isLobby = true;

    this.upsertKnownUser(profile.id, cleanName, cleanAvatar, cleanBio);
    this.ensureLeaderboard(profile.id, cleanName, cleanAvatar);

    const existing = room.participants.get(profile.id);
    if (existing) {
      existing.name = cleanName;
      existing.avatar = cleanAvatar;
      existing.bio = clampText(profile.bio, 120);
      room.connections.set(profile.id, ws);
    } else {
      const participant: RoomParticipant = {
        id: profile.id,
        name: cleanName,
        avatar: cleanAvatar,
        bio: clampText(profile.bio, 120),
        seatIndex: null,
        isMuted: true,
        isForceMuted: false,
        isSpeaking: false,
        audioLevel: 0,
        handRaised: false,
        joinedAt: Date.now(),
        sessionGiftsReceived: 0,
        sessionScore: 0,
        charm: this.getCharm(profile.id),
        vipExpiresAt: this.getActiveVipExpiry(profile.id),
        vipLevel: this.getActiveVipLevel(profile.id),
      };
      room.participants.set(profile.id, participant);
      room.connections.set(profile.id, ws);

      // First user in an open room becomes host and gets seat 0
      if (!room.hostId || !room.participants.has(room.hostId)) {
        room.hostId = participant.id;
        if (room.seats[0].userId === null && !room.seats[0].locked) {
          room.seats[0].userId = participant.id;
          participant.seatIndex = 0;
        }
      }

      this.pushSystemMessage(room, `${participant.name} joined the room.`);
      room.xp += 5;
    }

    this.broadcastRoomState(room);
    this.broadcastLobby();
    this.notifyFriendsPresence(profile.id);
  }

  public leaveRoom(ws: WebSocket, roomId: string, explicitUserId?: string) {
    const meta = this.sockets.get(ws);
    const userId = explicitUserId ?? meta?.userId;
    if (!userId) return;

    const room = this.rooms.get(roomId);
    if (!room) return;

    const activeWs = room.connections.get(userId);
    if (activeWs && activeWs !== ws && !explicitUserId) return;

    const participant = room.participants.get(userId);
    room.connections.delete(userId);
    room.participants.delete(userId);

    for (const seat of room.seats) {
      if (seat.userId === userId) {
        seat.userId = null;
      }
    }

    room.adminIds.delete(userId);
    if (room.hostId === userId) {
      const humans = Array.from(room.participants.values()).filter((p) => !p.isBot);
      const nextHost =
        humans.find((p) => room.adminIds.has(p.id)) ??
        humans.find((p) => p.seatIndex !== null) ??
        humans[0] ??
        null;
      room.hostId = nextHost ? nextHost.id : null;
    }

    if (room.draw.drawerId === userId && room.draw.phase === 'drawing') {
      this.endDrawRound(room, 'Drawer left the room.');
    }

    if (participant) {
      this.pushSystemMessage(room, `${participant.name} left the room.`);
    }

    if (meta && meta.roomId === roomId) {
      meta.roomId = null;
    }

    this.broadcastRoomState(room);
    this.broadcastLobby();
    this.notifyFriendsPresence(userId);
  }

  public updateRoomInfo(
    ws: WebSocket,
    roomId: string,
    updates: {
      title?: string;
      topic?: string;
      backdrop?: RoomBackdropId;
      customBackdrop?: string | null;
    },
  ) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || !this.isRoomPrivileged(room, meta.userId)) return;

    if (updates.title) room.title = clampText(updates.title, 60) || room.title;
    if (updates.topic) room.topic = clampText(updates.topic, 140) || room.topic;
    if (updates.backdrop) room.backdrop = updates.backdrop;
    if (updates.customBackdrop === null) {
      room.customBackdrop = null;
    } else if (typeof updates.customBackdrop === 'string') {
      const sanitized = sanitizeCustomBackdrop(updates.customBackdrop);
      if (!sanitized) {
        this.send(ws, {
          type: 'room:error',
          message: 'Custom background image must be a valid JPG, PNG, or WebP under 240 KB.',
        });
        return;
      }
      room.customBackdrop = sanitized;
    }
    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  public claimSeat(ws: WebSocket, roomId: string, seatIndex: number) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    if (seatIndex < 0 || seatIndex >= room.seats.length) return;

    const participant = room.participants.get(meta.userId);
    const seat = room.seats[seatIndex];
    if (!participant || !seat) return;
    if (seat.locked && room.hostId !== meta.userId) {
      this.send(ws, { type: 'room:error', message: 'This seat is locked by the host.' });
      return;
    }
    if (seat.userId && seat.userId !== meta.userId) {
      this.send(ws, { type: 'room:error', message: 'That seat is already taken.' });
      return;
    }

    // Clear previous seat
    for (const s of room.seats) {
      if (s.userId === meta.userId) s.userId = null;
    }
    seat.userId = meta.userId;
    participant.seatIndex = seatIndex;
    participant.handRaised = false;
    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  public leaveSeat(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const participant = room.participants.get(meta.userId);
    if (!participant) return;

    for (const s of room.seats) {
      if (s.userId === meta.userId) s.userId = null;
    }
    participant.seatIndex = null;
    participant.isMuted = true;
    participant.isSpeaking = false;
    participant.audioLevel = 0;
    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  public toggleSeatLock(ws: WebSocket, roomId: string, seatIndex: number) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || !this.isRoomPrivileged(room, meta.userId)) return;
    const seat = room.seats[seatIndex];
    if (!seat) return;
    seat.locked = !seat.locked;
    this.broadcastRoomState(room);
  }

  public kickFromSeat(ws: WebSocket, roomId: string, seatIndex: number) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || !this.isRoomPrivileged(room, meta.userId)) return;
    const seat = room.seats[seatIndex];
    if (!seat || !seat.userId) return;
    const target = room.participants.get(seat.userId);
    seat.userId = null;
    if (target) {
      target.seatIndex = null;
      target.isMuted = true;
      target.isSpeaking = false;
      target.audioLevel = 0;
      this.pushSystemMessage(room, `${target.name} moved to the audience.`);
    }
    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  public forceMuteUser(ws: WebSocket, roomId: string, targetUserId: string, muted: boolean) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || !this.isRoomPrivileged(room, meta.userId)) return;
    const target = room.participants.get(targetUserId);
    if (!target) return;
    target.isForceMuted = muted;
    if (muted) {
      target.isMuted = true;
      target.isSpeaking = false;
      target.audioLevel = 0;
    }
    this.pushSystemMessage(
      room,
      muted ? `${target.name} was muted by a room admin.` : `${target.name} can unmute again.`,
    );
    this.broadcastRoomState(room);
  }

  public transferHost(ws: WebSocket, roomId: string, targetUserId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.hostId !== meta.userId) return;
    const target = room.participants.get(targetUserId);
    if (!target) return;
    room.hostId = target.id;
    this.pushSystemMessage(room, `${target.name} is now the room host.`);
    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  public setMicMute(ws: WebSocket, roomId: string, muted: boolean) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    if (!p) return;
    if (!muted && p.isForceMuted) {
      this.send(ws, { type: 'room:error', message: 'You are currently muted by the host.' });
      return;
    }
    p.isMuted = muted;
    if (muted) {
      p.isSpeaking = false;
      p.audioLevel = 0;
    }
    this.broadcastRoomState(room);
  }

  public setMicLevel(ws: WebSocket, roomId: string, level: number, speaking: boolean) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    if (!p || p.isMuted) return;
    const safeLevel = Math.max(0, Math.min(1, Number(level) || 0));
    p.audioLevel = safeLevel;
    p.isSpeaking = speaking && safeLevel > 0.04;
    this.broadcastRoom(
      room,
      { type: 'mic:update', roomId, userId: p.id, level: p.audioLevel, speaking: p.isSpeaking },
      p.id,
    );
  }

  public toggleHandRaise(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    if (!p || p.seatIndex !== null) return;
    p.handRaised = !p.handRaised;
    this.broadcastRoomState(room);
  }

  public approveHandRaise(ws: WebSocket, roomId: string, targetUserId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || !this.isRoomPrivileged(room, meta.userId)) return;
    const target = room.participants.get(targetUserId);
    const openSeat = room.seats.find((s) => s.userId === null && !s.locked);
    if (!target) return;
    if (!openSeat) {
      this.send(ws, { type: 'room:error', message: 'No unlocked seats available.' });
      return;
    }
    openSeat.userId = target.id;
    target.seatIndex = openSeat.index;
    target.handRaised = false;
    this.pushSystemMessage(room, `${target.name} took Seat ${openSeat.index + 1}.`);
    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  public sendChat(ws: WebSocket, roomId: string, text: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    const cleanText = clampText(text, 240);
    if (!p || !cleanText) return;

    // Check if Draw & Guess active guess matches secret word
    if (
      room.activeGame === 'draw' &&
      room.draw.phase === 'drawing' &&
      room.draw.secretWord &&
      room.draw.drawerId !== p.id &&
      !room.draw.guessedUserIds.has(p.id)
    ) {
      if (normalizeGuess(cleanText) === normalizeGuess(room.draw.secretWord)) {
        room.draw.guessedUserIds.add(p.id);
        const bonus = Math.max(10, 50 - (room.draw.guessedUserIds.size - 1) * 10);
        const entry = (room.draw.scores[p.id] ??= { name: p.name, avatar: p.avatar, points: 0 });
        entry.points += bonus;
        p.sessionScore += bonus;
        this.ensureLeaderboard(p.id, p.name, p.avatar).gameWins += 1;
        this.addCharm(p.id, 25, '+25 Charm for guessing right!');

        if (room.draw.drawerId) {
          const drawer = room.participants.get(room.draw.drawerId);
          if (drawer) {
            const dEntry = (room.draw.scores[drawer.id] ??= {
              name: drawer.name,
              avatar: drawer.avatar,
              points: 0,
            });
            dEntry.points += 15;
            drawer.sessionScore += 15;
          }
        }

        const msg: ChatMessage = {
          id: randomUUID(),
          type: 'guess_correct',
          userId: p.id,
          userName: p.name,
          userAvatar: p.avatar,
          text: `${p.name} guessed the word! (+${bonus} pts)`,
          timestamp: Date.now(),
        };
        room.messages.push(msg);
        this.broadcastRoom(room, { type: 'chat:message', roomId, message: msg });
        this.broadcastGameState(room);
        this.broadcastLobby();

        const guessersCount = Math.max(1, room.participants.size - 1);
        if (room.draw.guessedUserIds.size >= guessersCount) {
          this.endDrawRound(room, 'Everyone guessed it!');
        }
        return;
      }
    }

    const msg: ChatMessage = {
      id: randomUUID(),
      type: 'chat',
      userId: p.id,
      userName: p.name,
      userAvatar: p.avatar,
      text: cleanText,
      timestamp: Date.now(),
    };
    room.messages.push(msg);
    if (room.messages.length > 150) {
      room.messages = room.messages.slice(-120);
    }
    this.broadcastRoom(room, { type: 'chat:message', roomId, message: msg });
  }

  public sendReaction(ws: WebSocket, roomId: string, emoji: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    if (!p) return;
    const safeEmoji = clampText(emoji, 8);
    if (!safeEmoji) return;

    const reaction: ReactionEvent = {
      id: randomUUID(),
      userId: p.id,
      userName: p.name,
      emoji: safeEmoji,
      timestamp: Date.now(),
    };
    this.broadcastRoom(room, { type: 'reaction:broadcast', roomId, reaction });
  }

  public sendGift(
    ws: WebSocket,
    roomId: string,
    recipientId: string,
    giftId: string,
    rawCombo?: number,
  ) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const sender = room.participants.get(meta.userId);
    const recipient = room.participants.get(recipientId);
    const gift = this.gifts.find((g) => g.id === giftId);
    if (!sender || !recipient || !gift) {
      this.send(ws, { type: 'room:error', message: 'That gift is no longer available.' });
      return;
    }

    const combo = Math.max(1, Math.min(9999, Math.round(Number(rawCombo) || 1)));
    const totalPrice = gift.price * combo;

    const senderCoins = this.getOrInitWallet(sender.id);
    const unlimited = isUnlimitedCoins(senderCoins);
    if (!unlimited && senderCoins < totalPrice) {
      this.send(ws, { type: 'room:error', message: 'Not enough coins to send this gift combo.' });
      this.send(ws, { type: 'wallet:update', coins: senderCoins });
      return;
    }

    this.wallets.set(sender.id, unlimited ? UNLIMITED_COINS_VALUE : senderCoins - totalPrice);
    this.pushWalletUpdate(sender.id);

    recipient.sessionGiftsReceived += totalPrice;
    this.totalGiftVolume += totalPrice;
    const prevLevel = getRoomLevelInfo(room.xp).level;
    room.xp += Math.max(10, Math.floor(totalPrice / 5));
    const nextLevel = getRoomLevelInfo(room.xp).level;
    this.ensureLeaderboard(sender.id, sender.name, sender.avatar).giftsSent += totalPrice;
    this.ensureLeaderboard(recipient.id, recipient.name, recipient.avatar).giftsReceived += totalPrice;
    const recipientIsVip = !recipient.isBot && this.isUserVip(recipient.id);
    const charmGain = calcGiftCharm(totalPrice, recipientIsVip);
    const comboSuffix = combo > 1 ? ` ×${combo}` : '';
    if (charmGain > 0) {
      this.addCharm(
        recipient.id,
        charmGain,
        `+${charmGain.toLocaleString('en-IN')} Charm from ${sender.name}'s ${gift.name}${comboSuffix}!`,
      );
    }
    recipient.charm = this.getCharm(recipient.id);

    const event: GiftEvent = {
      id: randomUUID(),
      roomId,
      senderId: sender.id,
      senderName: sender.name,
      senderAvatar: sender.avatar,
      recipientId: recipient.id,
      recipientName: recipient.name,
      gift,
      combo,
      timestamp: Date.now(),
    };
    room.recentGifts.push(event);
    if (room.recentGifts.length > 30) {
      room.recentGifts = room.recentGifts.slice(-20);
    }

    const msg: ChatMessage = {
      id: randomUUID(),
      type: 'gift',
      userId: sender.id,
      userName: sender.name,
      userAvatar: sender.avatar,
      text: `sent ${gift.name}${comboSuffix} to ${recipient.name}`,
      timestamp: Date.now(),
      gift: {
        giftId: gift.id,
        giftName: gift.name,
        giftEmoji: gift.emoji,
        price: totalPrice,
        combo,
        recipientName: recipient.name,
      },
    };
    room.messages.push(msg);

    this.broadcastRoom(room, { type: 'gift:broadcast', roomId, event });
    this.broadcastRoom(room, { type: 'chat:message', roomId, message: msg });
    if (nextLevel > prevLevel) {
      const info = getRoomLevelInfo(room.xp);
      this.pushSystemMessage(room, `Room leveled up to Lv.${nextLevel} (${info.title})!`);
    }
    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  // --- Synchronized YouTube Music Player ---

  private broadcastMusicState(room: ManagedRoom) {
    this.broadcastRoom(room, {
      type: 'music:state',
      roomId: room.id,
      music: {
        ...room.music,
        queue: room.music.queue.map((t) => ({ ...t })),
      },
    });
  }

  public playYouTubeTrack(ws: WebSocket, roomId: string, rawUrl: string, rawTitle?: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    if (!p) return;
    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      this.send(ws, {
        type: 'room:error',
        message: 'Paste a valid YouTube link or 11-character video ID.',
      });
      return;
    }
    const cleanTitle = clampText(rawTitle ?? '', 70) || `YouTube Track (${videoId})`;
    const cleanUrl = `https://www.youtube.com/watch?v=${videoId}`;
    room.music = {
      ...room.music,
      videoId,
      title: cleanTitle,
      url: cleanUrl,
      isPlaying: true,
      startedAt: Date.now(),
      elapsedSec: 0,
      updatedBy: p.name,
    };
    this.pushSystemMessage(room, `${p.name} started playing "${cleanTitle}" on YouTube.`);
    this.broadcastMusicState(room);
  }

  public toggleYouTubePlayback(ws: WebSocket, roomId: string, isPlaying: boolean) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || !room.music.videoId) return;
    if (isPlaying) {
      room.music.isPlaying = true;
      room.music.startedAt = Date.now();
    } else {
      if (room.music.isPlaying && room.music.startedAt) {
        room.music.elapsedSec += Math.max(0, Math.floor((Date.now() - room.music.startedAt) / 1000));
      }
      room.music.isPlaying = false;
      room.music.startedAt = null;
    }
    this.broadcastMusicState(room);
  }

  public stopYouTubeMusic(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    room.music = {
      ...room.music,
      videoId: null,
      title: '',
      url: '',
      isPlaying: false,
      startedAt: null,
      elapsedSec: 0,
      updatedBy: p?.name ?? null,
    };
    this.broadcastMusicState(room);
  }

  public nextYouTubeTrack(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    const next = room.music.queue.shift();
    if (!next) {
      this.stopYouTubeMusic(ws, roomId);
      return;
    }
    room.music = {
      ...room.music,
      videoId: next.videoId,
      title: next.title,
      url: next.url,
      isPlaying: true,
      startedAt: Date.now(),
      elapsedSec: 0,
      updatedBy: p?.name ?? next.addedBy,
    };
    this.pushSystemMessage(room, `Now playing "${next.title}" from the queue.`);
    this.broadcastMusicState(room);
  }

  public addYouTubeToQueue(ws: WebSocket, roomId: string, rawUrl: string, rawTitle?: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    if (!p) return;
    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      this.send(ws, {
        type: 'room:error',
        message: 'Paste a valid YouTube link or 11-character video ID.',
      });
      return;
    }
    const cleanTitle = clampText(rawTitle ?? '', 70) || `YouTube Track (${videoId})`;
    const cleanUrl = `https://www.youtube.com/watch?v=${videoId}`;
    if (!room.music.videoId) {
      room.music = {
        ...room.music,
        videoId,
        title: cleanTitle,
        url: cleanUrl,
        isPlaying: true,
        startedAt: Date.now(),
        elapsedSec: 0,
        updatedBy: p.name,
      };
      this.pushSystemMessage(room, `${p.name} started playing "${cleanTitle}" on YouTube.`);
      this.broadcastMusicState(room);
      return;
    }
    if (room.music.queue.length >= 25) {
      this.send(ws, { type: 'room:error', message: 'Music queue is full (25 tracks max).' });
      return;
    }
    room.music.queue.push({
      id: randomUUID(),
      videoId,
      title: cleanTitle,
      url: cleanUrl,
      addedBy: p.name,
    });
    this.pushSystemMessage(room, `${p.name} queued "${cleanTitle}" on YouTube.`);
    this.broadcastMusicState(room);
  }

  public removeYouTubeFromQueue(ws: WebSocket, roomId: string, trackId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    room.music.queue = room.music.queue.filter((t) => t.id !== trackId);
    this.broadcastMusicState(room);
  }

  // --- Party Mini-Games ---

  public selectGame(ws: WebSocket, roomId: string, game: MiniGameType) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    room.activeGame = game;
    this.broadcastGameState(room);
    this.broadcastLobby();
  }

  // Draw & Guess
  public startDrawGame(ws: WebSocket, roomId: string, practiceMode = false) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    if (room.draw.timer) clearTimeout(room.draw.timer);

    room.activeGame = 'draw';
    const isSolo = practiceMode || room.participants.size < 2;
    room.draw.practiceMode = isSolo;
    room.draw.drawerId = meta.userId;
    room.draw.roundNumber = 1;
    room.draw.guessedUserIds.clear();
    room.draw.strokes = [];
    room.draw.wordChoices = pickRandom(DRAW_WORDS, 3);
    room.draw.secretWord = null;
    room.draw.phase = 'picking';
    room.draw.roundEndsAt = null;
    if (!room.draw.scores[meta.userId]) {
      const p = room.participants.get(meta.userId);
      if (p) {
        room.draw.scores[p.id] = { name: p.name, avatar: p.avatar, points: 0 };
      }
    }

    this.pushSystemMessage(
      room,
      isSolo
        ? 'Draw & Guess practice started — pick a word and sketch!'
        : 'Draw & Guess started! Pick a word to begin.',
      'game',
    );
    this.broadcastGameState(room);
    this.broadcastLobby();
  }

  public pickDrawWord(ws: WebSocket, roomId: string, word: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.draw.drawerId !== meta.userId) return;
    const cleanWord = clampText(word, 32).toLowerCase();
    if (!cleanWord) return;

    if (room.draw.timer) clearTimeout(room.draw.timer);
    room.draw.secretWord = cleanWord;
    room.draw.phase = 'drawing';
    room.draw.strokes = [];
    room.draw.guessedUserIds.clear();
    room.draw.roundEndsAt = Date.now() + 75_000;

    if (!room.draw.practiceMode) {
      room.draw.timer = setTimeout(() => {
        this.endDrawRound(room, 'Time is up!');
      }, 75_000);
    }

    this.broadcastGameState(room);
  }

  public addDrawStroke(ws: WebSocket, roomId: string, stroke: DrawStroke) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    if (room.draw.phase !== 'drawing' && !room.draw.practiceMode) return;
    if (room.draw.drawerId && room.draw.drawerId !== meta.userId && !room.draw.practiceMode) return;

    if (room.draw.strokes.some((s) => s.id === stroke.id)) return;
    const sanitized: DrawStroke = {
      id: clampText(stroke.id, 64),
      color: clampText(stroke.color, 20),
      size: Math.max(1, Math.min(40, Number(stroke.size) || 4)),
      eraser: Boolean(stroke.eraser),
      points: Array.isArray(stroke.points)
        ? stroke.points.slice(0, 600).map((pt) => ({
            x: Math.max(0, Math.min(1, Number(pt.x) || 0)),
            y: Math.max(0, Math.min(1, Number(pt.y) || 0)),
          }))
        : [],
    };
    if (sanitized.points.length === 0) return;

    room.draw.strokes.push(sanitized);
    if (room.draw.strokes.length > 500) {
      room.draw.strokes = room.draw.strokes.slice(-500);
    }
    this.broadcastRoom(room, { type: 'draw:stroke', roomId, stroke: sanitized }, meta.userId);
  }

  public undoDrawStroke(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    if (room.draw.drawerId && room.draw.drawerId !== meta.userId && !room.draw.practiceMode) return;
    room.draw.strokes.pop();
    this.broadcastRoom(room, { type: 'draw:undo', roomId, strokes: room.draw.strokes });
  }

  public clearDrawCanvas(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    if (room.draw.drawerId && room.draw.drawerId !== meta.userId && !room.draw.practiceMode) return;
    room.draw.strokes = [];
    this.broadcastRoom(room, { type: 'draw:clear', roomId });
  }

  private endDrawRound(room: ManagedRoom, reason: string) {
    if (room.draw.timer) {
      clearTimeout(room.draw.timer);
      room.draw.timer = undefined;
    }
    room.draw.phase = 'round_end';
    room.draw.roundEndsAt = null;
    if (room.draw.secretWord) {
      this.pushSystemMessage(room, `${reason} The word was "${room.draw.secretWord}".`, 'game');
    }
    this.broadcastGameState(room);
  }

  public nextDrawRound(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    if (room.draw.timer) clearTimeout(room.draw.timer);

    const players = Array.from(room.participants.values());
    if (players.length === 0) return;
    const currentIdx = players.findIndex((p) => p.id === room.draw.drawerId);
    const nextPlayer = players[(currentIdx + 1) % players.length];

    room.draw.drawerId = nextPlayer.id;
    room.draw.roundNumber += 1;
    room.draw.secretWord = null;
    room.draw.wordChoices = pickRandom(DRAW_WORDS, 3);
    room.draw.phase = 'picking';
    room.draw.guessedUserIds.clear();
    room.draw.strokes = [];
    room.draw.roundEndsAt = null;
    this.broadcastGameState(room);
  }

  // Emoji Quiz
  public startEmojiQuiz(ws: WebSocket, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.emojiQuiz.timer) clearTimeout(room.emojiQuiz.timer);

    room.activeGame = 'emoji_quiz';
    room.emojiQuiz.roundNumber = 0;
    room.emojiQuiz.usedPuzzleIds.clear();
    room.emojiQuiz.scores = {};
    this.advanceEmojiQuiz(room);
    this.broadcastLobby();
  }

  private advanceEmojiQuiz(room: ManagedRoom) {
    if (room.emojiQuiz.timer) clearTimeout(room.emojiQuiz.timer);
    if (room.emojiQuiz.roundNumber >= room.emojiQuiz.maxRounds) {
      room.emojiQuiz.phase = 'finished';
      room.emojiQuiz.roundEndsAt = null;
      this.broadcastGameState(room);
      return;
    }

    const available = EMOJI_QUIZ_PUZZLES.filter((p) => !room.emojiQuiz.usedPuzzleIds.has(p.id));
    const pool = available.length > 0 ? available : EMOJI_QUIZ_PUZZLES;
    const puzzle = pool[Math.floor(Math.random() * pool.length)];

    room.emojiQuiz.usedPuzzleIds.add(puzzle.id);
    room.emojiQuiz.roundNumber += 1;
    room.emojiQuiz.currentPuzzleId = puzzle.id;
    room.emojiQuiz.phase = 'playing';
    room.emojiQuiz.showHint = false;
    room.emojiQuiz.winnerId = null;
    room.emojiQuiz.winnerName = null;
    room.emojiQuiz.roundEndsAt = Date.now() + 45_000;

    room.emojiQuiz.timer = setTimeout(() => {
      room.emojiQuiz.phase = 'round_end';
      room.emojiQuiz.roundEndsAt = null;
      this.broadcastGameState(room);
    }, 45_000);

    this.broadcastGameState(room);
  }

  public revealEmojiHint(ws: WebSocket, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room || room.emojiQuiz.phase !== 'playing') return;
    room.emojiQuiz.showHint = true;
    this.broadcastGameState(room);
  }

  public guessEmojiQuiz(ws: WebSocket, roomId: string, guess: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.emojiQuiz.phase !== 'playing') return;
    const p = room.participants.get(meta.userId);
    const puzzle = EMOJI_QUIZ_PUZZLES.find((item) => item.id === room.emojiQuiz.currentPuzzleId);
    if (!p || !puzzle) return;

    const cleanGuess = normalizeGuess(guess);
    const answer = normalizeGuess(puzzle.answer);
    if (!cleanGuess) return;

    if (cleanGuess === answer || (answer.length > 5 && cleanGuess.includes(answer))) {
      if (room.emojiQuiz.timer) clearTimeout(room.emojiQuiz.timer);
      const pts = room.emojiQuiz.showHint ? 20 : 35;
      room.emojiQuiz.phase = 'round_end';
      room.emojiQuiz.winnerId = p.id;
      room.emojiQuiz.winnerName = p.name;
      room.emojiQuiz.roundEndsAt = null;

      const entry = (room.emojiQuiz.scores[p.id] ??= { name: p.name, avatar: p.avatar, points: 0 });
      entry.points += pts;
      p.sessionScore += pts;
      this.ensureLeaderboard(p.id, p.name, p.avatar).gameWins += 1;
      this.addCharm(p.id, 25, '+25 Charm for winning Emoji Quiz!');

      this.pushSystemMessage(room, `${p.name} cracked the emoji puzzle: "${puzzle.answer}" (+${pts} pts)`, 'guess_correct');
      this.broadcastGameState(room);
      this.broadcastLobby();
    } else {
      this.send(ws, { type: 'room:error', message: `"${clampText(guess, 40)}" isn't quite right — try again!` });
    }
  }

  public nextEmojiQuiz(ws: WebSocket, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    this.advanceEmojiQuiz(room);
  }

  // Lucky Dice / Truth or Dare
  public rollDice(ws: WebSocket, roomId: string, mode: 'truth' | 'dare' | 'wildcard') {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const p = room.participants.get(meta.userId);
    if (!p) return;

    room.activeGame = 'dice';
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const promptPool =
      mode === 'truth' ? TRUTH_PROMPTS : mode === 'dare' ? DARE_PROMPTS : WILDCARD_PROMPTS;
    const promptText = promptPool[Math.floor(Math.random() * promptPool.length)];

    room.dice.lastRollerId = p.id;
    room.dice.lastRollerName = p.name;
    room.dice.diceValues = [d1, d2];
    room.dice.promptType = mode;
    room.dice.promptText = promptText;
    room.dice.rolledAt = Date.now();
    room.dice.history.unshift({
      id: randomUUID(),
      rollerName: p.name,
      values: [d1, d2],
      promptType: mode,
      promptText,
      timestamp: Date.now(),
    });
    if (room.dice.history.length > 8) {
      room.dice.history = room.dice.history.slice(0, 8);
    }

    this.pushSystemMessage(room, `${p.name} rolled ${d1} + ${d2} (${mode}): ${promptText}`, 'game');
    this.broadcastGameState(room);
    this.broadcastLobby();
  }

  // WebRTC Peer Signaling Relay
  public relayRtc(
    ws: WebSocket,
    roomId: string,
    targetUserId: string,
    payload:
      | { type: 'rtc:offer'; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:answer'; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:ice'; candidate: RTCIceCandidateInit },
  ) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    const targetWs = room.connections.get(targetUserId);
    if (!targetWs) return;

    if (payload.type === 'rtc:offer') {
      this.send(targetWs, {
        type: 'rtc:offer',
        roomId,
        fromUserId: meta.userId,
        sdp: payload.sdp,
      });
    } else if (payload.type === 'rtc:answer') {
      this.send(targetWs, {
        type: 'rtc:answer',
        roomId,
        fromUserId: meta.userId,
        sdp: payload.sdp,
      });
    } else if (payload.type === 'rtc:ice') {
      this.send(targetWs, {
        type: 'rtc:ice',
        roomId,
        fromUserId: meta.userId,
        candidate: payload.candidate,
      });
    }
  }

  // --- Voice Room Admins & Bots ---

  public toggleRoomAdmin(ws: WebSocket, roomId: string, targetUserId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.hostId !== meta.userId) return;
    if (targetUserId === room.hostId) return;
    const target = room.participants.get(targetUserId);
    if (!target || target.isBot) return;

    if (room.adminIds.has(targetUserId)) {
      room.adminIds.delete(targetUserId);
      target.isAdmin = false;
      this.pushSystemMessage(room, `${target.name} is no longer a Room Admin.`);
    } else {
      room.adminIds.add(targetUserId);
      target.isAdmin = true;
      this.pushSystemMessage(room, `${target.name} was promoted to Room Admin.`);
    }
    this.broadcastRoomState(room);
  }

  public addBotWs(ws: WebSocket, _roomId: string) {
    this.send(ws, { type: 'room:error', message: 'Bots have been removed from live rooms.' });
  }

  public removeBotWs(ws: WebSocket, roomId: string, botId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || !this.isRoomPrivileged(room, meta.userId)) return;
    this.removeBotInternal(room, botId);
  }

  private removeBotInternal(room: ManagedRoom, botId: string): boolean {
    const target = room.participants.get(botId);
    if (!target || !target.isBot) return false;
    room.participants.delete(botId);
    for (const s of room.seats) {
      if (s.userId === botId) s.userId = null;
    }
    this.pushSystemMessage(room, `${target.name} left the room.`);
    this.broadcastRoomState(room);
    this.broadcastLobby();
    return true;
  }

  public adminAddBot(_roomId: string): boolean {
    return false;
  }

  public adminRemoveBot(roomId: string, botId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const ok = this.removeBotInternal(room, botId);
    if (ok) this.recordAudit('Removed bot', room.title, botId);
    return ok;
  }

  public adminToggleRoomAdmin(roomId: string, userId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const target = room.participants.get(userId);
    if (!target || target.isBot || userId === room.hostId) return false;
    if (room.adminIds.has(userId)) {
      room.adminIds.delete(userId);
      target.isAdmin = false;
      this.pushSystemMessage(room, `${target.name} was removed as Room Admin.`);
      this.recordAudit('Removed room admin', room.title, target.name);
    } else {
      room.adminIds.add(userId);
      target.isAdmin = true;
      this.pushSystemMessage(room, `${target.name} was promoted to Room Admin.`);
      this.recordAudit('Added room admin', room.title, target.name);
    }
    this.broadcastRoomState(room);
    return true;
  }

  // --- Bingo ---

  public startBingo(ws: WebSocket, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.bingo.timer) clearInterval(room.bingo.timer);

    room.activeGame = 'bingo';
    room.bingo.phase = 'playing';
    room.bingo.calledNumbers = [];
    room.bingo.lastNumber = null;
    room.bingo.winnerId = null;
    room.bingo.winnerName = null;
    room.bingo.cards.clear();

    for (const p of room.participants.values()) {
      room.bingo.cards.set(p.id, {
        name: p.name,
        isBot: Boolean(p.isBot),
        grid: generateBingoGrid(),
        marked: new Set([0]),
      });
    }

    this.pushSystemMessage(room, 'Bingo round started! Tap called numbers on your card.', 'game');
    this.callNextBingoNumber(room);
    if (room.bingo.autoCall) this.scheduleBingoTimer(room);
    this.broadcastLobby();
  }

  private scheduleBingoTimer(room: ManagedRoom) {
    if (room.bingo.timer) clearInterval(room.bingo.timer);
    room.bingo.timer = setInterval(() => {
      if (room.bingo.phase !== 'playing' || !room.bingo.autoCall || room.connections.size === 0) {
        if (room.bingo.timer) {
          clearInterval(room.bingo.timer);
          room.bingo.timer = undefined;
        }
        return;
      }
      this.callNextBingoNumber(room);
    }, 4500);
  }

  public callBingoWs(ws: WebSocket, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room || room.bingo.phase !== 'playing') return;
    this.callNextBingoNumber(room);
  }

  public toggleBingoAuto(ws: WebSocket, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.bingo.autoCall = !room.bingo.autoCall;
    if (room.bingo.autoCall && room.bingo.phase === 'playing') {
      this.scheduleBingoTimer(room);
    } else if (room.bingo.timer) {
      clearInterval(room.bingo.timer);
      room.bingo.timer = undefined;
    }
    this.broadcastGameState(room);
  }

  private callNextBingoNumber(room: ManagedRoom) {
    if (room.bingo.phase !== 'playing') return;
    const calledSet = new Set(room.bingo.calledNumbers);
    const pool: number[] = [];
    for (let n = 1; n <= 75; n++) {
      if (!calledSet.has(n)) pool.push(n);
    }
    if (pool.length === 0) {
      room.bingo.phase = 'finished';
      if (room.bingo.timer) {
        clearInterval(room.bingo.timer);
        room.bingo.timer = undefined;
      }
      this.broadcastGameState(room);
      return;
    }
    const nextNum = pool[Math.floor(Math.random() * pool.length)];
    room.bingo.calledNumbers.push(nextNum);
    room.bingo.lastNumber = nextNum;

    // Bots automatically daub called numbers and claim Bingo if they hit a line
    for (const [uid, card] of room.bingo.cards.entries()) {
      if (!card.isBot) continue;
      if (card.grid.some((row) => row.includes(nextNum))) {
        card.marked.add(nextNum);
        if (hasBingoLine(card.grid, card.marked) && room.bingo.phase === 'playing') {
          this.finishBingoWin(room, uid, card.name);
          return;
        }
      }
    }
    this.broadcastGameState(room);
  }

  public markBingoCell(ws: WebSocket, roomId: string, num: number) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.bingo.phase !== 'playing') return;
    const card = room.bingo.cards.get(meta.userId);
    if (!card) return;
    const targetNum = Math.round(Number(num));
    if (targetNum === 0) return;
    if (!room.bingo.calledNumbers.includes(targetNum)) {
      this.send(ws, { type: 'room:error', message: `${targetNum} has not been called yet.` });
      return;
    }
    if (!card.grid.some((row) => row.includes(targetNum))) return;
    if (card.marked.has(targetNum)) card.marked.delete(targetNum);
    else card.marked.add(targetNum);
    this.broadcastGameState(room);
  }

  public claimBingo(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.bingo.phase !== 'playing') return;
    const card = room.bingo.cards.get(meta.userId);
    if (!card) return;

    // Verify server-side that every marked number was actually called
    const calledSet = new Set(room.bingo.calledNumbers);
    const verifiedMarked = new Set<number>([0]);
    for (const n of card.marked) {
      if (n === 0 || calledSet.has(n)) verifiedMarked.add(n);
    }

    if (!hasBingoLine(card.grid, verifiedMarked)) {
      this.send(ws, { type: 'room:error', message: 'Not a full Bingo line yet — keep marking!' });
      return;
    }
    this.finishBingoWin(room, meta.userId, card.name);
  }

  private finishBingoWin(room: ManagedRoom, winnerId: string, winnerName: string) {
    if (room.bingo.timer) {
      clearInterval(room.bingo.timer);
      room.bingo.timer = undefined;
    }
    room.bingo.phase = 'finished';
    room.bingo.winnerId = winnerId;
    room.bingo.winnerName = winnerName;
    const p = room.participants.get(winnerId);
    if (p) {
      p.sessionScore += 50;
      if (!p.isBot) {
        this.ensureLeaderboard(p.id, p.name, p.avatar).gameWins += 1;
        this.addCharm(p.id, 25, '+25 Charm for winning Bingo!');
      }
    }
    this.pushSystemMessage(room, `BINGO! ${winnerName} completed a winning line! (+50 pts)`, 'guess_correct');
    this.broadcastGameState(room);
    this.broadcastLobby();
  }

  // --- Jackaroo ---

  public startJackaroo(ws: WebSocket, roomId: string, fillBots = true) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room) return;
    if (room.jackaroo.botTimer) clearTimeout(room.jackaroo.botTimer);

    room.activeGame = 'jackaroo';
    const humans = Array.from(room.participants.values()).filter((p) => !p.isBot);
    const bots = Array.from(room.participants.values()).filter((p) => p.isBot);
    const selected: RoomParticipant[] = [...humans.slice(0, 4)];
    if (fillBots && selected.length < 4) {
      for (const b of bots) {
        if (selected.length >= 2) break;
        selected.push(b);
      }
      if (selected.length < 2) {
        const added = this.addBotInternal(room);
        if (added) selected.push(added);
      }
    }

    const deck = createShuffledDeck();
    const players: InternalJackarooPlayer[] = selected.slice(0, 4).map((p, slot) => ({
      id: p.id,
      name: p.name,
      color: BOARD_COLORS[slot],
      slot,
      isBot: Boolean(p.isBot),
      marbles: [-1, -1],
      hand: deck.splice(0, 4),
    }));

    room.jackaroo.phase = 'playing';
    room.jackaroo.players = players;
    room.jackaroo.turnIndex = 0;
    room.jackaroo.deck = deck;
    room.jackaroo.lastCard = null;
    room.jackaroo.winnerId = null;
    room.jackaroo.winnerName = null;

    this.pushSystemMessage(room, `Jackaroo started with ${players.length} players! Race both marbles home.`, 'game');
    this.broadcastRoomState(room);
    this.broadcastLobby();
    this.maybeScheduleJackarooBot(room);
  }

  private drawJackarooCard(room: ManagedRoom, player: InternalJackarooPlayer) {
    if (room.jackaroo.deck.length === 0) {
      room.jackaroo.deck = createShuffledDeck();
    }
    const card = room.jackaroo.deck.pop();
    if (card && player.hand.length < 4) player.hand.push(card);
  }

  public playJackarooCard(
    ws: WebSocket,
    roomId: string,
    cardId: string,
    marbleIndex: number,
    swapTarget?: { playerId: string; marbleIndex: number },
  ) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.jackaroo.phase !== 'playing') return;
    const active = room.jackaroo.players[room.jackaroo.turnIndex];
    if (!active || active.id !== meta.userId) return;
    this.applyJackarooMove(room, active, cardId, marbleIndex, swapTarget, ws);
  }

  public passJackarooTurn(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.jackaroo.phase !== 'playing') return;
    const active = room.jackaroo.players[room.jackaroo.turnIndex];
    if (!active || active.id !== meta.userId) return;
    const discarded = active.hand.shift();
    if (discarded) {
      room.jackaroo.lastCard = { playerName: active.name, card: discarded, note: 'Passed & drew a new card' };
      this.drawJackarooCard(room, active);
    }
    room.jackaroo.turnIndex = (room.jackaroo.turnIndex + 1) % room.jackaroo.players.length;
    this.broadcastGameState(room);
    this.maybeScheduleJackarooBot(room);
  }

  private applyJackarooMove(
    room: ManagedRoom,
    player: InternalJackarooPlayer,
    cardId: string,
    marbleIndex: number,
    swapTarget?: { playerId: string; marbleIndex: number },
    ws?: WebSocket,
  ) {
    const cardIdx = player.hand.findIndex((c) => c.id === cardId);
    if (cardIdx === -1 || (marbleIndex !== 0 && marbleIndex !== 1)) return;
    const card = player.hand[cardIdx];
    const currentPos = player.marbles[marbleIndex];

    let note = '';
    if (card.rank === 'J' && swapTarget && currentPos >= 0 && currentPos < TRACK_LENGTH) {
      const opp = room.jackaroo.players.find((p) => p.id === swapTarget.playerId);
      const oppPos = opp && (swapTarget.marbleIndex === 0 || swapTarget.marbleIndex === 1)
        ? opp.marbles[swapTarget.marbleIndex]
        : -1;
      const myAbs = toAbsolutePos(player.slot, currentPos);
      const oppAbs = opp ? toAbsolutePos(opp.slot, oppPos) : null;
      if (opp && opp.id !== player.id && myAbs !== null && oppAbs !== null) {
        player.marbles[marbleIndex] = (oppAbs - player.slot * 6 + TRACK_LENGTH) % TRACK_LENGTH;
        opp.marbles[swapTarget.marbleIndex] = (myAbs - opp.slot * 6 + TRACK_LENGTH) % TRACK_LENGTH;
        note = `Swapped with ${opp.name}!`;
      } else {
        if (ws) this.send(ws, { type: 'room:error', message: 'Invalid swap target.' });
        return;
      }
    } else if (!canPlayJackarooMarble(card, currentPos)) {
      if (ws) this.send(ws, { type: 'room:error', message: `Cannot move that marble with ${card.rank}${card.suit}.` });
      return;
    } else if (currentPos === -1) {
      player.marbles[marbleIndex] = 0;
      note = 'Entered the track!';
    } else {
      const steps = jackarooCardSteps(card.rank);
      const nextPos = currentPos + steps;
      player.marbles[marbleIndex] = Math.max(0, Math.min(25, nextPos));
      note =
        player.marbles[marbleIndex] === 25
          ? 'Marble reached home!'
          : steps < 0
            ? `Moved back ${Math.abs(steps)}`
            : `Moved +${steps}`;
    }

    // Check capture on shared track
    const landedAbs = toAbsolutePos(player.slot, player.marbles[marbleIndex]);
    if (landedAbs !== null) {
      for (const opp of room.jackaroo.players) {
        if (opp.id === player.id) continue;
        for (let m = 0; m < 2; m++) {
          if (toAbsolutePos(opp.slot, opp.marbles[m]) === landedAbs) {
            opp.marbles[m] = -1;
            note = `Captured ${opp.name}!`;
          }
        }
      }
    }

    player.hand.splice(cardIdx, 1);
    this.drawJackarooCard(room, player);
    room.jackaroo.lastCard = { playerName: player.name, card, note };

    if (player.marbles[0] === 25 && player.marbles[1] === 25) {
      room.jackaroo.phase = 'finished';
      room.jackaroo.winnerId = player.id;
      room.jackaroo.winnerName = player.name;
      const participant = room.participants.get(player.id);
      if (participant) {
        participant.sessionScore += 60;
        if (!participant.isBot) {
          this.ensureLeaderboard(participant.id, participant.name, participant.avatar).gameWins += 1;
          this.addCharm(participant.id, 25, '+25 Charm for winning Jackaroo!');
        }
      }
      this.pushSystemMessage(room, `${player.name} won Jackaroo! (+60 pts)`, 'guess_correct');
      this.broadcastGameState(room);
      this.broadcastLobby();
      return;
    }

    room.jackaroo.turnIndex = (room.jackaroo.turnIndex + 1) % room.jackaroo.players.length;
    this.broadcastGameState(room);
    this.maybeScheduleJackarooBot(room);
  }

  private maybeScheduleJackarooBot(room: ManagedRoom) {
    if (room.jackaroo.botTimer) clearTimeout(room.jackaroo.botTimer);
    if (room.jackaroo.phase !== 'playing' || room.connections.size === 0) return;
    const active = room.jackaroo.players[room.jackaroo.turnIndex];
    if (!active || !active.isBot) return;

    room.jackaroo.botTimer = setTimeout(() => {
      if (room.jackaroo.phase !== 'playing') return;
      for (const card of active.hand) {
        for (const m of [0, 1]) {
          if (canPlayJackarooMarble(card, active.marbles[m])) {
            this.applyJackarooMove(room, active, card.id, m);
            return;
          }
        }
      }
      const discarded = active.hand.shift();
      if (discarded) {
        room.jackaroo.lastCard = { playerName: active.name, card: discarded, note: 'Passed turn' };
        this.drawJackarooCard(room, active);
      }
      room.jackaroo.turnIndex = (room.jackaroo.turnIndex + 1) % room.jackaroo.players.length;
      this.broadcastGameState(room);
      this.maybeScheduleJackarooBot(room);
    }, 950);
  }

  // --- Ludo ---

  private getValidLudoTokens(player: InternalLudoPlayer, dice: number): number[] {
    const valid: number[] = [];
    for (let i = 0; i < 2; i++) {
      const pos = player.tokens[i];
      if (pos === 26) continue;
      if (pos === -1) {
        if (dice === 6) valid.push(i);
      } else if (pos + dice <= 26) {
        valid.push(i);
      }
    }
    return valid;
  }

  public startLudo(ws: WebSocket, roomId: string, fillBots = true) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.ludo.botTimer) clearTimeout(room.ludo.botTimer);

    room.activeGame = 'ludo';
    const humans = Array.from(room.participants.values()).filter((p) => !p.isBot);
    const bots = Array.from(room.participants.values()).filter((p) => p.isBot);
    const selected: RoomParticipant[] = [...humans.slice(0, 4)];
    if (fillBots && selected.length < 4) {
      for (const b of bots) {
        if (selected.length >= 2) break;
        selected.push(b);
      }
      if (selected.length < 2) {
        const added = this.addBotInternal(room);
        if (added) selected.push(added);
      }
    }

    room.ludo.phase = 'playing';
    room.ludo.players = selected.slice(0, 4).map((p, slot) => ({
      id: p.id,
      name: p.name,
      color: BOARD_COLORS[slot],
      slot,
      isBot: Boolean(p.isBot),
      tokens: [-1, -1],
    }));
    room.ludo.turnIndex = 0;
    room.ludo.diceValue = null;
    room.ludo.mustMove = false;
    room.ludo.lastNote = 'Roll a 6 to bring a token out onto the board!';
    room.ludo.winnerId = null;
    room.ludo.winnerName = null;

    this.pushSystemMessage(room, `Ludo match started with ${room.ludo.players.length} players!`, 'game');
    this.broadcastRoomState(room);
    this.broadcastLobby();
    this.maybeScheduleLudoBot(room);
  }

  public rollLudo(ws: WebSocket, roomId: string) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.ludo.phase !== 'playing') return;
    const active = room.ludo.players[room.ludo.turnIndex];
    if (!active || active.id !== meta.userId || room.ludo.mustMove) return;
    this.performLudoRoll(room, active);
  }

  public moveLudoToken(ws: WebSocket, roomId: string, tokenIndex: number) {
    const meta = this.sockets.get(ws);
    const room = this.rooms.get(roomId);
    if (!meta?.userId || !room || room.ludo.phase !== 'playing') return;
    const active = room.ludo.players[room.ludo.turnIndex];
    if (!active || active.id !== meta.userId || !room.ludo.mustMove || !room.ludo.diceValue) return;
    this.performLudoMove(room, active, tokenIndex);
  }

  private performLudoRoll(room: ManagedRoom, player: InternalLudoPlayer) {
    const dice = Math.floor(Math.random() * 6) + 1;
    room.ludo.diceValue = dice;
    const valid = this.getValidLudoTokens(player, dice);
    if (valid.length === 0) {
      room.ludo.mustMove = false;
      room.ludo.lastNote = `${player.name} rolled ${dice} — no moves available.`;
      room.ludo.turnIndex = (room.ludo.turnIndex + 1) % room.ludo.players.length;
      this.broadcastGameState(room);
      this.maybeScheduleLudoBot(room);
      return;
    }
    room.ludo.mustMove = true;
    room.ludo.lastNote = `${player.name} rolled ${dice}! Pick a glowing token.`;
    this.broadcastGameState(room);
    if (player.isBot) {
      this.maybeScheduleLudoBot(room);
    }
  }

  private performLudoMove(room: ManagedRoom, player: InternalLudoPlayer, tokenIndex: number) {
    const dice = room.ludo.diceValue;
    if (!dice || (tokenIndex !== 0 && tokenIndex !== 1)) return;
    const valid = this.getValidLudoTokens(player, dice);
    if (!valid.includes(tokenIndex)) return;

    const current = player.tokens[tokenIndex];
    let bonusTurn = dice === 6;
    let note = '';

    if (current === -1) {
      player.tokens[tokenIndex] = 0;
      note = `${player.name} launched a token!`;
    } else {
      player.tokens[tokenIndex] = current + dice;
      if (player.tokens[tokenIndex] === 26) {
        bonusTurn = true;
        note = `${player.name} brought a token home!`;
      } else {
        note = `${player.name} moved +${dice}.`;
      }
    }

    // Check safe capture on shared loop
    const landedAbs = toAbsolutePos(player.slot, player.tokens[tokenIndex]);
    if (landedAbs !== null && !SAFE_ABS_SQUARES.has(landedAbs)) {
      for (const opp of room.ludo.players) {
        if (opp.id === player.id) continue;
        for (let t = 0; t < 2; t++) {
          if (toAbsolutePos(opp.slot, opp.tokens[t]) === landedAbs) {
            opp.tokens[t] = -1;
            bonusTurn = true;
            note = `${player.name} captured ${opp.name}! Bonus roll!`;
          }
        }
      }
    }

    room.ludo.mustMove = false;
    room.ludo.lastNote = note;

    if (player.tokens[0] === 26 && player.tokens[1] === 26) {
      room.ludo.phase = 'finished';
      room.ludo.winnerId = player.id;
      room.ludo.winnerName = player.name;
      const participant = room.participants.get(player.id);
      if (participant) {
        participant.sessionScore += 60;
        if (!participant.isBot) {
          this.ensureLeaderboard(participant.id, participant.name, participant.avatar).gameWins += 1;
          this.addCharm(participant.id, 25, '+25 Charm for winning Ludo!');
        }
      }
      this.pushSystemMessage(room, `${player.name} won Ludo! (+60 pts)`, 'guess_correct');
      this.broadcastGameState(room);
      this.broadcastLobby();
      return;
    }

    if (!bonusTurn) {
      room.ludo.turnIndex = (room.ludo.turnIndex + 1) % room.ludo.players.length;
    }
    this.broadcastGameState(room);
    this.maybeScheduleLudoBot(room);
  }

  private maybeScheduleLudoBot(room: ManagedRoom) {
    if (room.ludo.botTimer) clearTimeout(room.ludo.botTimer);
    if (room.ludo.phase !== 'playing' || room.connections.size === 0) return;
    const active = room.ludo.players[room.ludo.turnIndex];
    if (!active || !active.isBot) return;

    room.ludo.botTimer = setTimeout(() => {
      if (room.ludo.phase !== 'playing') return;
      if (!room.ludo.mustMove) {
        this.performLudoRoll(room, active);
      } else if (room.ludo.diceValue) {
        const valid = this.getValidLudoTokens(active, room.ludo.diceValue);
        if (valid.length > 0) {
          this.performLudoMove(room, active, valid[0]);
        }
      }
    }, 800);
  }

  // --- Admin Panel Operations ---

  public getAdminSnapshot(): AdminSnapshot {
    const onlineMap = new Map<
      string,
      {
        roomId: string;
        roomTitle: string;
        participant: RoomParticipant;
      }
    >();

    let activeSpeakers = 0;
    let activeGames = 0;
    let totalMessages = 0;

    const roomRecords: AdminRoomRecord[] = Array.from(this.rooms.values())
      .map((room) => {
        const host = room.hostId ? room.participants.get(room.hostId) : null;
        const speakerCount = room.seats.filter((s) => s.userId !== null).length;
        const lockedSeats = room.seats.filter((s) => s.locked).length;
        activeSpeakers += speakerCount;
        if (room.activeGame !== 'none') activeGames += 1;
        totalMessages += room.messages.length;

        const participants = Array.from(room.participants.values()).map((p) => {
          if (!p.isBot) {
            onlineMap.set(p.id, { roomId: room.id, roomTitle: room.title, participant: p });
          }
          return {
            id: p.id,
            name: p.name,
            avatar: p.avatar,
            seatIndex: p.seatIndex,
            isMuted: p.isMuted,
            isForceMuted: p.isForceMuted,
            isSpeaking: p.isSpeaking,
            isHost: p.id === room.hostId,
            isAdmin: room.adminIds.has(p.id),
            isBot: Boolean(p.isBot),
            vipExpiresAt: p.isBot ? null : this.getActiveVipExpiry(p.id),
            vipLevel: p.isBot ? 0 : this.getActiveVipLevel(p.id),
            sessionGiftsReceived: p.sessionGiftsReceived,
            sessionScore: p.sessionScore,
          };
        });
        const botCount = Array.from(room.participants.values()).filter((p) => p.isBot).length;

        return {
          id: room.id,
          roomCode: room.roomCode,
          title: room.title,
          topic: room.topic,
          category: room.category,
          backdrop: room.backdrop,
          customBackdrop: room.customBackdrop,
          hostId: room.hostId,
          hostName: host?.name ?? 'Open Stage',
          adminIds: Array.from(room.adminIds),
          botCount,
          isPinned: Boolean(room.isPinned),
          participantCount: room.participants.size,
          speakerCount,
          lockedSeats,
          messageCount: room.messages.length,
          giftCount: room.recentGifts.length,
          activeGame: room.activeGame,
          createdAt: room.createdAt,
          seats: room.seats.map((seat) => {
            const occupant = seat.userId ? room.participants.get(seat.userId) ?? null : null;
            return {
              index: seat.index,
              locked: seat.locked,
              userId: seat.userId,
              userName: occupant?.name ?? null,
              isMuted: occupant?.isMuted ?? false,
              isForceMuted: occupant?.isForceMuted ?? false,
              isBot: Boolean(occupant?.isBot),
            };
          }),
          participants,
        };
      })
      .sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        if (b.participantCount !== a.participantCount) return b.participantCount - a.participantCount;
        return b.createdAt - a.createdAt;
      });

    const userIds = new Set<string>([
      ...this.leaderboard.keys(),
      ...this.wallets.keys(),
      ...this.vipExpiries.keys(),
      ...onlineMap.keys(),
      ...this.bans.keys(),
    ]);

    let totalGameWins = 0;
    let activeVipCount = 0;
    const users: AdminUserRecord[] = Array.from(userIds)
      .map((userId) => {
        const lb = this.leaderboard.get(userId);
        const live = onlineMap.get(userId);
        const ban = this.bans.get(userId);
        const wins = lb?.gameWins ?? 0;
        const vipExpiresAt = this.getActiveVipExpiry(userId);
        if (vipExpiresAt) activeVipCount += 1;
        totalGameWins += wins;
        return {
          userId,
          name: live?.participant.name ?? lb?.name ?? ban?.name ?? 'Guest',
          avatar: live?.participant.avatar ?? lb?.avatar ?? 'mono_indigo',
          online: Boolean(live),
          currentRoomId: live?.roomId ?? null,
          currentRoomTitle: live?.roomTitle ?? null,
          seatIndex: live?.participant.seatIndex ?? null,
          isForceMuted: live?.participant.isForceMuted ?? false,
          isBanned: Boolean(ban),
          coins: this.getOrInitWallet(userId),
          vipExpiresAt,
          vipLevel: this.getActiveVipLevel(userId),
          giftsReceived: lb?.giftsReceived ?? 0,
          giftsSent: lb?.giftsSent ?? 0,
          gameWins: wins,
          charm: this.getCharm(userId),
        };
      })
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        if (Boolean(a.vipExpiresAt) !== Boolean(b.vipExpiresAt)) return a.vipExpiresAt ? -1 : 1;
        if (a.isBanned !== b.isBanned) return a.isBanned ? -1 : 1;
        return b.giftsReceived + b.giftsSent - (a.giftsReceived + a.giftsSent);
      });

    const pendingVipOrders = this.vipOrders.filter((o) => o.status === 'pending').length;
    const pendingCoinOrders = this.coinOrders.filter((o) => o.status === 'pending').length;

    return {
      stats: {
        totalRooms: this.rooms.size,
        onlineUsers: onlineMap.size,
        activeSpeakers,
        activeGames,
        totalGiftVolume: this.totalGiftVolume,
        totalGameWins,
        bannedUsers: this.bans.size,
        totalMessages,
        activeVipCount,
        pendingVipOrders,
        pendingCoinOrders,
      },
      rooms: roomRecords,
      users,
      gifts: this.getGifts(),
      vipOrders: this.vipOrders.slice(0, 100),
      coinOrders: this.coinOrders.slice(0, 100),
      vipSettings: { ...this.vipSettings },
      settings: {
        defaultStartingCoins: this.defaultStartingCoins,
      },
      bans: Array.from(this.bans.values()).sort((a, b) => b.bannedAt - a.bannedAt),
      auditLog: this.auditLog,
      generatedAt: Date.now(),
    };
  }

  public claimDailyBonus(ws: WebSocket) {
    const meta = this.sockets.get(ws);
    if (!meta?.userId) return;
    const today = new Date().toISOString().slice(0, 10);
    if (this.dailyBonusClaimedDay.get(meta.userId) === today) {
      this.send(ws, { type: 'room:error', message: 'Daily coin bonus already claimed today.' });
      return;
    }
    this.dailyBonusClaimedDay.set(meta.userId, today);
    const isVip = this.isUserVip(meta.userId);
    const vipLevel = this.getActiveVipLevel(meta.userId);
    const bonus = getVipDailyCoins(vipLevel, isVip);
    const next = this.getOrInitWallet(meta.userId) + bonus;
    this.wallets.set(meta.userId, next);
    this.pushWalletUpdate(
      meta.userId,
      isVip
        ? `Claimed +${bonus.toLocaleString('en-IN')} V${vipLevel} daily bonus coins.`
        : `Claimed +${bonus} daily bonus coins.`,
    );
  }

  // --- VIP Memberships & Orders ---

  public getVipConfig(): { plans: typeof VIP_PLANS; settings: VipSettings } {
    return {
      plans: VIP_PLANS,
      settings: { ...this.vipSettings },
    };
  }

  public getUserVipState(userId: string): { vipExpiresAt: number | null; vipLevel: number; orders: VipOrder[] } {
    return {
      vipExpiresAt: this.getActiveVipExpiry(userId),
      vipLevel: this.getActiveVipLevel(userId),
      orders: this.vipOrders.filter((o) => o.userId === userId).slice(0, 20),
    };
  }

  public createVipOrder(input: {
    userId: string;
    userName: string;
    planId: VipPlanId;
    upiRef?: string;
  }): VipOrder | null {
    const cleanUserId = clampText(input.userId, 64);
    const plan = VIP_PLANS.find((p) => p.id === input.planId);
    if (!cleanUserId || !plan) return null;

    const cleanName = clampText(input.userName, 28) || 'Guest';
    const cleanRef = clampText(input.upiRef ?? '', 64);
    const order: VipOrder = {
      id: `vip_${randomUUID().slice(0, 8)}`,
      userId: cleanUserId,
      userName: cleanName,
      planId: plan.id,
      planName: plan.name,
      durationDays: plan.durationDays,
      amountInr: plan.priceInr,
      bonusCoins: plan.bonusCoins,
      upiRef: cleanRef,
      status: 'pending',
      createdAt: Date.now(),
    };
    this.vipOrders.unshift(order);
    if (this.vipOrders.length > 200) {
      this.vipOrders = this.vipOrders.slice(0, 200);
    }
    this.recordAudit(
      'VIP request submitted',
      cleanName,
      `${plan.name} (₹${plan.priceInr})${cleanRef ? ` · Ref: ${cleanRef}` : ''}`,
    );
    return order;
  }

  public adminApproveVipOrder(orderId: string): VipOrder | null {
    const order = this.vipOrders.find((o) => o.id === orderId);
    if (!order || order.status !== 'pending') return null;

    order.status = 'approved';
    order.resolvedAt = Date.now();

    const base = Math.max(Date.now(), this.vipExpiries.get(order.userId) ?? 0);
    const nextExpiry = base + order.durationDays * 86_400_000;
    this.vipExpiries.set(order.userId, nextExpiry);

    // Bonus coins included with VIP plan
    const nextCoins = this.getOrInitWallet(order.userId) + order.bonusCoins;
    this.wallets.set(order.userId, nextCoins);

    this.pushVipUpdate(
      order.userId,
      `Your ${order.planName} (₹${order.amountInr}) is now active!`,
    );
    this.pushWalletUpdate(
      order.userId,
      `+${order.bonusCoins} bonus coins added with ${order.planName}.`,
    );
    this.recordAudit(
      'Approved VIP order',
      order.userName,
      `${order.planName} · ₹${order.amountInr} · +${order.bonusCoins} coins`,
    );
    return order;
  }

  public adminRejectVipOrder(orderId: string, note?: string): VipOrder | null {
    const order = this.vipOrders.find((o) => o.id === orderId);
    if (!order || order.status !== 'pending') return null;

    order.status = 'rejected';
    order.resolvedAt = Date.now();
    order.note = clampText(note ?? 'Payment reference could not be verified.', 120);

    for (const meta of this.sockets.values()) {
      if (meta.userId === order.userId) {
        this.send(meta.ws, {
          type: 'room:error',
          message: `Your ${order.planName} request was declined: ${order.note}`,
        });
      }
    }
    this.recordAudit('Rejected VIP order', order.userName, `${order.planName} · ${order.note}`);
    return order;
  }

  public adminGrantVip(userId: string, days: number, vipLevel?: number): { vipExpiresAt: number; vipLevel: number } | null {
    const cleanId = clampText(userId, 64);
    const safeDays = Math.round(Number(days));
    if (!cleanId || !Number.isFinite(safeDays) || safeDays < 1 || safeDays > 365) {
      return null;
    }
    const base = Math.max(Date.now(), this.vipExpiries.get(cleanId) ?? 0);
    const nextExpiry = base + safeDays * 86_400_000;
    this.vipExpiries.set(cleanId, nextExpiry);

    let nextLevel = this.vipLevels.get(cleanId) ?? 1;
    if (vipLevel !== undefined && Number.isFinite(Number(vipLevel))) {
      nextLevel = Math.max(1, Math.min(10, Math.round(Number(vipLevel))));
    }
    this.vipLevels.set(cleanId, nextLevel);

    const lb = this.leaderboard.get(cleanId);
    this.recordAudit('Granted VIP', lb?.name ?? cleanId, `V${nextLevel} · +${safeDays} days VIP`);
    this.pushVipUpdate(
      cleanId,
      `An admin granted you V${nextLevel} VIP (+${safeDays} days)!`,
    );
    return { vipExpiresAt: nextExpiry, vipLevel: nextLevel };
  }

  public adminRevokeVip(userId: string): boolean {
    const cleanId = clampText(userId, 64);
    if (!this.vipExpiries.has(cleanId) && !this.vipLevels.has(cleanId)) return false;
    this.vipExpiries.delete(cleanId);
    this.vipLevels.delete(cleanId);
    const lb = this.leaderboard.get(cleanId);
    this.recordAudit('Revoked VIP', lb?.name ?? cleanId, 'Removed active VIP status');
    this.pushVipUpdate(cleanId, 'Your VIP membership was ended by an administrator.');
    return true;
  }

  public adminUpdateVipSettings(updates: { upiId?: string; paymentNote?: string }): VipSettings {
    if (typeof updates.upiId === 'string') {
      this.vipSettings.upiId = clampText(updates.upiId, 80);
    }
    if (typeof updates.paymentNote === 'string' && updates.paymentNote.trim()) {
      this.vipSettings.paymentNote = clampText(updates.paymentNote, 240);
    }
    this.recordAudit(
      'Updated VIP settings',
      'Payment info',
      this.vipSettings.upiId ? `UPI ID: ${this.vipSettings.upiId}` : 'Updated payment note',
    );
    return { ...this.vipSettings };
  }

  // --- Coin Packs & Purchase Orders ---

  public getCoinConfig(): { packs: typeof COIN_PACKS; settings: VipSettings } {
    return {
      packs: COIN_PACKS,
      settings: { ...this.vipSettings },
    };
  }

  public getUserCoinState(userId: string): { coins: number; orders: CoinOrder[] } {
    const cleanUserId = clampText(userId, 64);
    return {
      coins: cleanUserId ? this.getOrInitWallet(cleanUserId) : this.defaultStartingCoins,
      orders: this.coinOrders.filter((o) => o.userId === cleanUserId).slice(0, 20),
    };
  }

  public createCoinOrder(input: {
    userId: string;
    userName: string;
    packId: CoinPackId;
    upiRef?: string;
  }): CoinOrder | null {
    const cleanUserId = clampText(input.userId, 64);
    const pack = COIN_PACKS.find((p) => p.id === input.packId);
    if (!cleanUserId || !pack) return null;

    const cleanName = clampText(input.userName, 28) || 'Guest';
    const cleanRef = clampText(input.upiRef ?? '', 64);
    const order: CoinOrder = {
      id: `coin_${randomUUID().slice(0, 8)}`,
      userId: cleanUserId,
      userName: cleanName,
      packId: pack.id,
      packName: pack.name,
      coins: pack.coins,
      amountInr: pack.priceInr,
      upiRef: cleanRef,
      status: 'pending',
      createdAt: Date.now(),
    };
    this.coinOrders.unshift(order);
    if (this.coinOrders.length > 200) {
      this.coinOrders = this.coinOrders.slice(0, 200);
    }
    this.recordAudit(
      'Coin purchase requested',
      cleanName,
      `${pack.name} (₹${pack.priceInr})${cleanRef ? ` · Ref: ${cleanRef}` : ''}`,
    );
    return order;
  }

  public adminApproveCoinOrder(orderId: string): CoinOrder | null {
    const order = this.coinOrders.find((o) => o.id === orderId);
    if (!order || order.status !== 'pending') return null;

    order.status = 'approved';
    order.resolvedAt = Date.now();

    const nextCoins = this.getOrInitWallet(order.userId) + order.coins;
    this.wallets.set(order.userId, nextCoins);

    this.pushWalletUpdate(
      order.userId,
      `+${order.coins.toLocaleString('en-IN')} coins credited (${order.packName} · ₹${order.amountInr})!`,
    );
    this.recordAudit(
      'Approved coin order',
      order.userName,
      `${order.packName} · ₹${order.amountInr}`,
    );
    return order;
  }

  public adminRejectCoinOrder(orderId: string, note?: string): CoinOrder | null {
    const order = this.coinOrders.find((o) => o.id === orderId);
    if (!order || order.status !== 'pending') return null;

    order.status = 'rejected';
    order.resolvedAt = Date.now();
    order.note = clampText(note ?? 'Payment reference could not be verified.', 120);

    for (const meta of this.sockets.values()) {
      if (meta.userId === order.userId) {
        this.send(meta.ws, {
          type: 'room:error',
          message: `Your ${order.packName} request was declined: ${order.note}`,
        });
      }
    }
    this.recordAudit('Rejected coin order', order.userName, `${order.packName} · ${order.note}`);
    return order;
  }

  // --- Admin Custom Gifts ---

  public adminAddGift(input: {
    name: string;
    emoji: string;
    price: number;
    accent: string;
    tier: GiftDefinition['tier'];
  }): GiftDefinition | null {
    const cleanName = clampText(input.name, 28);
    const cleanEmoji = clampText(input.emoji, 12);
    const price = Math.round(Number(input.price));
    if (!cleanName || !cleanEmoji || !Number.isFinite(price) || price < 1 || price > 1_000_000) {
      return null;
    }
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const gift: GiftDefinition = {
      id: `g_${slug || 'gift'}_${randomUUID().slice(0, 6)}`,
      name: cleanName,
      emoji: cleanEmoji,
      price,
      accent: /^#[0-9a-fA-F]{6}$/.test(input.accent) ? input.accent : '#F5A623',
      tier: input.tier === 'signature' || input.tier === 'premium' ? input.tier : 'classic',
    };
    this.gifts.push(gift);
    this.recordAudit('Added custom gift', gift.name, `${gift.emoji} · ${gift.price} coins (${gift.tier})`);
    this.broadcastGifts();
    return gift;
  }

  public adminUpdateGift(
    giftId: string,
    updates: Partial<Pick<GiftDefinition, 'name' | 'emoji' | 'price' | 'accent' | 'tier'>>,
  ): boolean {
    const gift = this.gifts.find((g) => g.id === giftId);
    if (!gift) return false;
    if (typeof updates.name === 'string' && updates.name.trim()) {
      gift.name = clampText(updates.name, 28);
    }
    if (typeof updates.emoji === 'string' && updates.emoji.trim()) {
      gift.emoji = clampText(updates.emoji, 12);
    }
    if (updates.price !== undefined) {
      const price = Math.round(Number(updates.price));
      if (!Number.isFinite(price) || price < 1 || price > 1_000_000) return false;
      gift.price = price;
    }
    if (typeof updates.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(updates.accent)) {
      gift.accent = updates.accent;
    }
    if (updates.tier === 'classic' || updates.tier === 'premium' || updates.tier === 'signature') {
      gift.tier = updates.tier;
    }
    this.recordAudit('Updated gift', gift.name, `${gift.emoji} · ${gift.price} coins (${gift.tier})`);
    this.broadcastGifts();
    return true;
  }

  public adminDeleteGift(giftId: string): boolean {
    const idx = this.gifts.findIndex((g) => g.id === giftId);
    if (idx === -1) return false;
    const [removed] = this.gifts.splice(idx, 1);
    this.recordAudit('Deleted gift', removed.name, `Removed ${removed.emoji} (${removed.price} coins)`);
    this.broadcastGifts();
    return true;
  }

  // --- Admin Custom Coins ---

  public adminAdjustCoins(
    userId: string,
    mode: 'add' | 'subtract' | 'set',
    amount: number,
    note?: string,
  ): number | null {
    const cleanId = clampText(userId, 64);
    const value = Math.round(Number(amount));
    if (!cleanId || !Number.isFinite(value) || value < 0 || value > MAX_COIN_ADJUST) {
      return null;
    }
    const current = this.getOrInitWallet(cleanId);
    let next = current;
    if (mode === 'add') next = Math.min(MAX_WALLET_COINS, current + value);
    if (mode === 'subtract') next = Math.max(0, current - value);
    if (mode === 'set') next = Math.min(MAX_WALLET_COINS, Math.max(0, value));
    this.wallets.set(cleanId, next);

    const lb = this.leaderboard.get(cleanId);
    const label = lb?.name ?? cleanId;
    const verb = mode === 'add' ? `+${value}` : mode === 'subtract' ? `-${value}` : `set to ${next}`;
    const cleanNote = clampText(note ?? '', 100);
    this.recordAudit(
      'Adjusted coins',
      label,
      `${current} → ${next} (${verb})${cleanNote ? ` · ${cleanNote}` : ''}`,
    );
    this.pushWalletUpdate(
      cleanId,
      mode === 'add'
        ? `An admin added +${value} coins to your wallet.`
        : mode === 'subtract'
          ? `An admin deducted ${value} coins from your wallet.`
          : `An admin updated your wallet to ${next} coins.`,
    );
    return next;
  }

  public adminSetDefaultCoins(amount: number): boolean {
    const value = Math.round(Number(amount));
    if (!Number.isFinite(value) || value < 0 || value > 50_000_000) return false;
    this.defaultStartingCoins = value;
    this.recordAudit('Updated starting coins', 'New users', `Set default wallet to ${value} coins`);
    return true;
  }

  // --- Admin Per-Seat Voice Room Controls ---

  public adminSetSeatLock(roomId: string, seatIndex: number, locked: boolean): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const seat = room.seats[seatIndex];
    if (!seat) return false;
    seat.locked = locked;
    this.recordAudit(locked ? 'Locked seat' : 'Unlocked seat', room.title, `Seat ${seatIndex + 1}`);
    this.broadcastRoomState(room);
    return true;
  }

  public adminLockAllSeats(roomId: string, locked: boolean): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    for (const seat of room.seats) {
      if (seat.index === 0 && !locked) {
        seat.locked = false;
      } else if (seat.userId === null || !locked) {
        seat.locked = locked;
      }
    }
    this.recordAudit(locked ? 'Locked open seats' : 'Unlocked all seats', room.title, 'Bulk seat action');
    this.broadcastRoomState(room);
    return true;
  }

  public adminKickSeat(roomId: string, seatIndex: number): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const seat = room.seats[seatIndex];
    if (!seat || !seat.userId) return false;
    const target = room.participants.get(seat.userId);
    seat.userId = null;
    if (target) {
      target.seatIndex = null;
      target.isMuted = true;
      target.isSpeaking = false;
      target.audioLevel = 0;
      this.pushSystemMessage(room, `${target.name} was moved to the audience by an administrator.`);
      this.recordAudit('Cleared seat', room.title, `Moved ${target.name} from Seat ${seatIndex + 1}`);
    }
    this.broadcastRoomState(room);
    this.broadcastLobby();
    return true;
  }

  public adminUpdateRoom(
    roomId: string,
    updates: {
      title?: string;
      topic?: string;
      category?: RoomCategory;
      backdrop?: RoomBackdropId;
      customBackdrop?: string | null;
      isPinned?: boolean;
    },
  ): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (typeof updates.title === 'string' && updates.title.trim()) {
      room.title = clampText(updates.title, 60);
    }
    if (typeof updates.topic === 'string') {
      room.topic = clampText(updates.topic, 140);
    }
    if (updates.category) room.category = updates.category;
    if (updates.backdrop) room.backdrop = updates.backdrop;
    if (updates.customBackdrop === null) {
      room.customBackdrop = null;
    } else if (typeof updates.customBackdrop === 'string') {
      const sanitized = sanitizeCustomBackdrop(updates.customBackdrop);
      if (sanitized) room.customBackdrop = sanitized;
    }
    if (typeof updates.isPinned === 'boolean') room.isPinned = updates.isPinned;

    this.recordAudit(
      typeof updates.isPinned === 'boolean' && Object.keys(updates).length === 1
        ? updates.isPinned
          ? 'Pinned room'
          : 'Unpinned room'
        : 'Updated room',
      room.title,
      updates.title ? `Renamed to "${room.title}"` : `Category: ${room.category}`,
    );
    this.broadcastRoomState(room);
    this.broadcastLobby();
    return true;
  }

  public adminClearChat(roomId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    room.messages = [
      {
        id: randomUUID(),
        type: 'system',
        text: 'Chat history was cleared by an administrator.',
        timestamp: Date.now(),
      },
    ];
    this.recordAudit('Cleared chat', room.title, 'Removed previous chat messages.');
    this.broadcastRoomState(room);
    return true;
  }

  public adminResetGame(roomId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (room.draw.timer) {
      clearTimeout(room.draw.timer);
      room.draw.timer = undefined;
    }
    if (room.emojiQuiz.timer) {
      clearTimeout(room.emojiQuiz.timer);
      room.emojiQuiz.timer = undefined;
    }
    if (room.bingo.timer) {
      clearInterval(room.bingo.timer);
      room.bingo.timer = undefined;
    }
    if (room.jackaroo.botTimer) {
      clearTimeout(room.jackaroo.botTimer);
      room.jackaroo.botTimer = undefined;
    }
    if (room.ludo.botTimer) {
      clearTimeout(room.ludo.botTimer);
      room.ludo.botTimer = undefined;
    }
    room.activeGame = 'none';
    room.draw.phase = 'lobby';
    room.draw.secretWord = null;
    room.draw.strokes = [];
    room.emojiQuiz.phase = 'lobby';
    room.emojiQuiz.currentPuzzleId = null;
    room.bingo.phase = 'lobby';
    room.jackaroo.phase = 'lobby';
    room.ludo.phase = 'lobby';
    this.pushSystemMessage(room, 'Active mini-game was reset by an administrator.');
    this.recordAudit('Reset game', room.title, 'Returned room to voice stage.');
    this.broadcastGameState(room);
    this.broadcastLobby();
    return true;
  }

  public adminAnnounce(message: string, roomId?: string): boolean {
    const clean = clampText(message, 220);
    if (!clean) return false;
    if (roomId) {
      const room = this.rooms.get(roomId);
      if (!room) return false;
      this.pushSystemMessage(room, `Announcement: ${clean}`, 'game');
      this.recordAudit('Room announcement', room.title, clean);
      return true;
    }
    for (const room of this.rooms.values()) {
      this.pushSystemMessage(room, `Announcement: ${clean}`, 'game');
    }
    this.recordAudit('Global announcement', `All rooms (${this.rooms.size})`, clean);
    return true;
  }

  public adminCloseRoom(roomId: string, reason = 'Closed by an administrator.'): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (room.draw.timer) clearTimeout(room.draw.timer);
    if (room.emojiQuiz.timer) clearTimeout(room.emojiQuiz.timer);
    if (room.bingo.timer) clearInterval(room.bingo.timer);
    if (room.jackaroo.botTimer) clearTimeout(room.jackaroo.botTimer);
    if (room.ludo.botTimer) clearTimeout(room.ludo.botTimer);

    const safeReason = clampText(reason, 120) || 'Closed by an administrator.';
    for (const [uid, ws] of room.connections.entries()) {
      this.send(ws, { type: 'room:closed', roomId, reason: safeReason });
      const meta = this.sockets.get(ws);
      if (meta && meta.roomId === roomId) {
        meta.roomId = null;
      }
      room.participants.delete(uid);
    }
    room.connections.clear();
    this.rooms.delete(roomId);
    this.recordAudit('Closed room', room.title, safeReason);
    this.broadcastLobby();
    return true;
  }

  public adminModerateUser(
    userId: string,
    action: 'mute' | 'unmute' | 'kick_seat' | 'remove',
  ): boolean {
    let found = false;
    for (const room of this.rooms.values()) {
      const participant = room.participants.get(userId);
      if (!participant) continue;
      found = true;

      if (action === 'mute' || action === 'unmute') {
        const muted = action === 'mute';
        participant.isForceMuted = muted;
        if (muted) {
          participant.isMuted = true;
          participant.isSpeaking = false;
          participant.audioLevel = 0;
        }
        this.pushSystemMessage(
          room,
          muted ? `${participant.name} was muted by an administrator.` : `${participant.name} was unmuted by an administrator.`,
        );
        this.recordAudit(muted ? 'Muted user' : 'Unmuted user', participant.name, `Room: ${room.title}`);
        this.broadcastRoomState(room);
      } else if (action === 'kick_seat') {
        for (const s of room.seats) {
          if (s.userId === userId) s.userId = null;
        }
        participant.seatIndex = null;
        participant.isMuted = true;
        participant.isSpeaking = false;
        participant.audioLevel = 0;
        this.pushSystemMessage(room, `${participant.name} was moved to the audience by an administrator.`);
        this.recordAudit('Removed from seat', participant.name, `Room: ${room.title}`);
        this.broadcastRoomState(room);
        this.broadcastLobby();
      } else if (action === 'remove') {
        const ws = room.connections.get(userId);
        if (ws) {
          this.send(ws, {
            type: 'room:closed',
            roomId: room.id,
            reason: 'You were removed from this room by an administrator.',
          });
          this.leaveRoom(ws, room.id, userId);
        }
        this.recordAudit('Removed from room', participant.name, `Room: ${room.title}`);
      }
    }
    return found;
  }

  public adminBanUser(userId: string, reason = 'Policy violation'): boolean {
    const cleanId = clampText(userId, 64);
    if (!cleanId) return false;
    const lb = this.leaderboard.get(cleanId);
    let userName = lb?.name ?? cleanId;
    for (const room of this.rooms.values()) {
      const p = room.participants.get(cleanId);
      if (p) userName = p.name;
    }

    const record: AdminBanRecord = {
      userId: cleanId,
      name: userName,
      reason: clampText(reason, 140) || 'Restricted by administrator',
      bannedAt: Date.now(),
    };
    this.bans.set(cleanId, record);

    // Kick from any active room immediately
    for (const room of this.rooms.values()) {
      const ws = room.connections.get(cleanId);
      if (ws) {
        this.send(ws, {
          type: 'room:closed',
          roomId: room.id,
          reason: `Account restricted: ${record.reason}`,
        });
        this.leaveRoom(ws, room.id, cleanId);
      }
    }
    this.recordAudit('Banned user', userName, record.reason);
    return true;
  }

  public adminUnbanUser(userId: string): boolean {
    const record = this.bans.get(userId);
    if (!record) return false;
    this.bans.delete(userId);
    this.recordAudit('Unbanned user', record.name, 'Access restored.');
    return true;
  }

  // --- Real-Time Social: Friends, Requests, User Search & Direct Messaging ---

  private upsertKnownUser(userId: string, name: string, avatar: AvatarId, bio: string) {
    if (!userId || userId.includes('__') || userId.startsWith('bot_')) return;
    this.knownUsers.set(userId, { name, avatar, bio, lastSeen: Date.now() });
  }

  private getConversationKey(userA: string, userB: string): string {
    return userA < userB ? `${userA}__${userB}` : `${userB}__${userA}`;
  }

  private isBotUserId(userId: string): boolean {
    if (userId.startsWith('bot_') || userId.includes('__')) return true;
    for (const room of this.rooms.values()) {
      const p = room.participants.get(userId);
      if (p?.isBot) return true;
    }
    return false;
  }

  private isUserOnline(userId: string): boolean {
    for (const meta of this.sockets.values()) {
      if (meta.userId === userId && meta.ws.readyState === 1) return true;
    }
    return false;
  }

  private findUserActiveRoom(userId: string): ManagedRoom | null {
    for (const room of this.rooms.values()) {
      if (room.participants.has(userId)) return room;
    }
    return null;
  }

  private buildFriendSummary(userId: string): FriendSummary {
    const known = this.knownUsers.get(userId);
    const lb = this.leaderboard.get(userId);
    const activeRoom = this.findUserActiveRoom(userId);
    const inRoom = activeRoom?.participants.get(userId);
    return {
      userId,
      name: inRoom?.name ?? known?.name ?? lb?.name ?? userId,
      avatar: inRoom?.avatar ?? known?.avatar ?? lb?.avatar ?? 'mono_indigo',
      bio: inRoom?.bio ?? known?.bio ?? '',
      online: this.isUserOnline(userId),
      currentRoomId: activeRoom?.id ?? null,
      currentRoomTitle: activeRoom?.title ?? null,
      currentRoomCode: activeRoom?.roomCode ?? null,
      vipExpiresAt: this.getActiveVipExpiry(userId),
      vipLevel: this.getActiveVipLevel(userId),
      charm: this.getCharm(userId),
    };
  }

  private sendToUser(userId: string, payload: ServerWsMessage) {
    for (const meta of this.sockets.values()) {
      if (meta.userId === userId) {
        this.send(meta.ws, payload);
      }
    }
  }

  public buildSocialSnapshot(userId: string): SocialSnapshot {
    const friendSet = this.friendships.get(userId) ?? new Set<string>();
    const friends: FriendSummary[] = Array.from(friendSet)
      .map((fid) => this.buildFriendSummary(fid))
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    const incomingRequests: FriendRequestRecord[] = [];
    const outgoingRequests: FriendRequestRecord[] = [];
    for (const req of this.friendRequests.values()) {
      if (req.toUserId === userId) {
        incomingRequests.push({
          id: req.id,
          fromUserId: req.fromUserId,
          toUserId: req.toUserId,
          fromUser: this.buildFriendSummary(req.fromUserId),
          toUser: this.buildFriendSummary(req.toUserId),
          status: 'pending',
          createdAt: req.createdAt,
        });
      } else if (req.fromUserId === userId) {
        outgoingRequests.push({
          id: req.id,
          fromUserId: req.fromUserId,
          toUserId: req.toUserId,
          fromUser: this.buildFriendSummary(req.fromUserId),
          toUser: this.buildFriendSummary(req.toUserId),
          status: 'pending',
          createdAt: req.createdAt,
        });
      }
    }
    incomingRequests.sort((a, b) => b.createdAt - a.createdAt);
    outgoingRequests.sort((a, b) => b.createdAt - a.createdAt);

    const conversations: Record<string, DirectMessage[]> = {};
    for (const [key, messages] of this.directMessages.entries()) {
      const [u1, u2] = key.split('__');
      if (u1 !== userId && u2 !== userId) continue;
      const peerId = u1 === userId ? u2 : u1;
      conversations[peerId] = messages.slice(-100);
    }

    const unreadByFriend: Record<string, number> = {};
    const myUnread = this.unreadDms.get(userId);
    if (myUnread) {
      for (const [peerId, count] of myUnread.entries()) {
        if (count > 0) unreadByFriend[peerId] = count;
      }
    }

    return {
      friends,
      incomingRequests,
      outgoingRequests,
      conversations,
      unreadByFriend,
    };
  }

  private pushSocialState(userId: string) {
    this.sendToUser(userId, { type: 'social:state', snapshot: this.buildSocialSnapshot(userId) });
  }

  private notifyFriendsPresence(userId: string) {
    const affected = new Set<string>();
    const friends = this.friendships.get(userId);
    if (friends) {
      for (const fid of friends) affected.add(fid);
    }
    for (const req of this.friendRequests.values()) {
      if (req.fromUserId === userId) affected.add(req.toUserId);
      if (req.toUserId === userId) affected.add(req.fromUserId);
    }
    for (const uid of affected) {
      if (this.isUserOnline(uid)) {
        this.pushSocialState(uid);
      }
    }
  }

  public searchUsers(rawQuery: string, selfId?: string): FriendSummary[] {
    const query = clampText(rawQuery, 48).toLowerCase();
    const candidateIds = new Set<string>();
    for (const id of this.knownUsers.keys()) candidateIds.add(id);
    for (const id of this.leaderboard.keys()) candidateIds.add(id);
    for (const meta of this.sockets.values()) {
      if (meta.userId) candidateIds.add(meta.userId);
    }

    const results: FriendSummary[] = [];
    for (const id of candidateIds) {
      if (!id || id === selfId || this.isBotUserId(id) || this.bans.has(id)) continue;
      const summary = this.buildFriendSummary(id);
      if (!query) {
        results.push(summary);
      } else if (
        summary.userId.toLowerCase().includes(query) ||
        summary.name.toLowerCase().includes(query)
      ) {
        results.push(summary);
      }
    }

    return results
      .sort((a, b) => {
        if (query) {
          const aExact = a.userId.toLowerCase() === query || a.name.toLowerCase() === query;
          const bExact = b.userId.toLowerCase() === query || b.name.toLowerCase() === query;
          if (aExact !== bExact) return aExact ? -1 : 1;
        }
        if (a.online !== b.online) return a.online ? -1 : 1;
        return b.charm - a.charm || a.name.localeCompare(b.name);
      })
      .slice(0, 24);
  }

  public handleSocialSync(ws: WebSocket) {
    const meta = this.sockets.get(ws);
    if (!meta?.userId) return;
    this.send(ws, { type: 'social:state', snapshot: this.buildSocialSnapshot(meta.userId) });
  }

  public sendFriendRequest(ws: WebSocket, targetUserIdRaw: string) {
    const meta = this.sockets.get(ws);
    if (!meta?.userId) return;
    const fromId = meta.userId;
    const targetId = clampText(targetUserIdRaw, 64);

    if (!targetId || targetId === fromId) {
      this.send(ws, { type: 'room:error', message: 'You cannot add yourself as a friend.' });
      return;
    }
    if (this.isBotUserId(targetId)) {
      this.send(ws, { type: 'room:error', message: 'Bots cannot be added as friends.' });
      return;
    }
    if (this.bans.has(targetId)) {
      this.send(ws, { type: 'room:error', message: 'Player is unavailable.' });
      return;
    }
    if (!this.knownUsers.has(targetId) && !this.leaderboard.has(targetId) && !this.isUserOnline(targetId)) {
      this.send(ws, { type: 'room:error', message: 'No player found with that Player ID.' });
      return;
    }

    const myFriends = this.friendships.get(fromId) ?? new Set<string>();
    if (myFriends.has(targetId)) {
      this.send(ws, { type: 'social:notice', message: 'You are already friends!' });
      return;
    }

    // Check if an incoming request already exists from targetId — auto-accept!
    for (const [reqId, existing] of this.friendRequests.entries()) {
      if (existing.fromUserId === targetId && existing.toUserId === fromId) {
        this.friendRequests.delete(reqId);
        this.linkFriends(fromId, targetId);
        const fromSummary = this.buildFriendSummary(fromId);
        const targetSummary = this.buildFriendSummary(targetId);
        this.sendToUser(fromId, {
          type: 'social:notice',
          message: `You and ${targetSummary.name} are now friends!`,
        });
        this.sendToUser(targetId, {
          type: 'social:notice',
          message: `${fromSummary.name} accepted your friend request!`,
        });
        this.pushSocialState(fromId);
        this.pushSocialState(targetId);
        return;
      }
      if (existing.fromUserId === fromId && existing.toUserId === targetId) {
        this.send(ws, { type: 'social:notice', message: 'Friend request already sent.' });
        return;
      }
    }

    const id = randomUUID();
    const record = { id, fromUserId: fromId, toUserId: targetId, createdAt: Date.now() };
    this.friendRequests.set(id, record);

    const serialized: FriendRequestRecord = {
      id,
      fromUserId: fromId,
      toUserId: targetId,
      fromUser: this.buildFriendSummary(fromId),
      toUser: this.buildFriendSummary(targetId),
      status: 'pending',
      createdAt: record.createdAt,
    };

    this.sendToUser(targetId, { type: 'social:request', request: serialized });
    this.sendToUser(targetId, {
      type: 'social:notice',
      message: `${serialized.fromUser.name} sent you a friend request!`,
    });
    this.send(ws, {
      type: 'social:notice',
      message: `Friend request sent to ${serialized.toUser.name}.`,
    });
    this.pushSocialState(fromId);
    this.pushSocialState(targetId);
  }

  private linkFriends(userA: string, userB: string) {
    let setA = this.friendships.get(userA);
    if (!setA) {
      setA = new Set();
      this.friendships.set(userA, setA);
    }
    let setB = this.friendships.get(userB);
    if (!setB) {
      setB = new Set();
      this.friendships.set(userB, setB);
    }
    setA.add(userB);
    setB.add(userA);
  }

  public respondFriendRequest(ws: WebSocket, requestId: string, accept: boolean) {
    const meta = this.sockets.get(ws);
    if (!meta?.userId) return;
    const req = this.friendRequests.get(requestId);
    if (!req || req.toUserId !== meta.userId) return;

    this.friendRequests.delete(requestId);
    const fromSummary = this.buildFriendSummary(req.fromUserId);
    const toSummary = this.buildFriendSummary(req.toUserId);

    if (accept) {
      this.linkFriends(req.fromUserId, req.toUserId);
      this.sendToUser(req.toUserId, {
        type: 'social:notice',
        message: `You and ${fromSummary.name} are now friends!`,
      });
      this.sendToUser(req.fromUserId, {
        type: 'social:notice',
        message: `${toSummary.name} accepted your friend request!`,
      });
    } else {
      this.sendToUser(req.toUserId, {
        type: 'social:notice',
        message: `Declined friend request from ${fromSummary.name}.`,
      });
    }

    this.pushSocialState(req.fromUserId);
    this.pushSocialState(req.toUserId);
  }

  public removeFriend(ws: WebSocket, targetUserIdRaw: string) {
    const meta = this.sockets.get(ws);
    if (!meta?.userId) return;
    const targetId = clampText(targetUserIdRaw, 64);
    const myFriends = this.friendships.get(meta.userId);
    const theirFriends = this.friendships.get(targetId);
    const had = myFriends?.delete(targetId) ?? false;
    theirFriends?.delete(meta.userId);
    if (had) {
      this.send(ws, { type: 'social:notice', message: 'Friend removed.' });
      this.pushSocialState(meta.userId);
      this.pushSocialState(targetId);
    }
  }

  public sendDirectMessage(
    ws: WebSocket,
    targetUserIdRaw: string,
    textRaw: string,
    roomInviteRaw?: { roomId: string },
  ) {
    const meta = this.sockets.get(ws);
    if (!meta?.userId) return;
    const fromId = meta.userId;
    const targetId = clampText(targetUserIdRaw, 64);

    if (!targetId || targetId === fromId) return;
    if (this.isBotUserId(targetId)) {
      this.send(ws, { type: 'room:error', message: 'Direct chat is only available with real players.' });
      return;
    }
    if (this.bans.has(targetId) || this.bans.has(fromId)) {
      this.send(ws, { type: 'room:error', message: 'Cannot send message to this player.' });
      return;
    }

    let roomInvite: DirectMessageRoomInvite | undefined;
    if (roomInviteRaw?.roomId) {
      const targetRoom = this.rooms.get(roomInviteRaw.roomId);
      if (targetRoom) {
        roomInvite = {
          roomId: targetRoom.id,
          roomCode: targetRoom.roomCode,
          title: targetRoom.title,
        };
      }
    }

    const cleanText = clampText(textRaw, 400);
    if (!cleanText && !roomInvite) return;

    const sender = this.buildFriendSummary(fromId);
    const conversationKey = this.getConversationKey(fromId, targetId);
    const message: DirectMessage = {
      id: randomUUID(),
      conversationKey,
      fromUserId: fromId,
      fromName: sender.name,
      fromAvatar: sender.avatar,
      toUserId: targetId,
      text: cleanText || (roomInvite ? `Join me in ${roomInvite.title} (Room #${roomInvite.roomCode})!` : ''),
      timestamp: Date.now(),
      roomInvite,
    };

    const existing = this.directMessages.get(conversationKey) ?? [];
    existing.push(message);
    if (existing.length > 200) {
      this.directMessages.set(conversationKey, existing.slice(-200));
    } else {
      this.directMessages.set(conversationKey, existing);
    }

    let targetUnread = this.unreadDms.get(targetId);
    if (!targetUnread) {
      targetUnread = new Map();
      this.unreadDms.set(targetId, targetUnread);
    }
    targetUnread.set(fromId, (targetUnread.get(fromId) ?? 0) + 1);

    this.sendToUser(fromId, { type: 'dm:message', peerId: targetId, message });
    this.sendToUser(targetId, { type: 'dm:message', peerId: fromId, message });
  }

  public markDirectMessagesRead(ws: WebSocket, friendIdRaw: string) {
    const meta = this.sockets.get(ws);
    if (!meta?.userId) return;
    const friendId = clampText(friendIdRaw, 64);
    const myUnread = this.unreadDms.get(meta.userId);
    if (myUnread && myUnread.delete(friendId)) {
      this.pushSocialState(meta.userId);
    }
  }
}
