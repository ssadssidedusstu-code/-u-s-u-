export type RoomCategory = 'Hangout' | 'Karaoke' | 'Party Games' | 'Late Night' | 'Study & Chill';

export type RoomBackdropId = 'lounge' | 'karaoke' | 'games' | 'chill';

export type PresetAvatarId =
  | 'preset_1'
  | 'preset_2'
  | 'mono_coral'
  | 'mono_amber'
  | 'mono_sage'
  | 'mono_indigo'
  | 'mono_plum'
  | 'mono_teal';

export type AvatarId = PresetAvatarId | (string & {});

export type ProfileGender = 'male' | 'female' | 'other' | 'unset';

export interface ProfileMoment {
  id: string;
  imageDataUrl: string;
  caption: string;
  createdAt: number;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar: AvatarId;
  bio: string;
  coins: number;
  giftsSent: number;
  giftsReceived: number;
  gameWins: number;
  charm?: number;
  vipExpiresAt?: number | null;
  vipLevel?: number;
  coverPhoto?: string | null;
  gender?: ProfileGender;
  country?: string;
  roleTag?: string;
  moments?: ProfileMoment[];
}

export const MAX_COIN_ADJUST = 9_999_999_999;
export const UNLIMITED_COINS_THRESHOLD = 900_000_000_000;
export const UNLIMITED_COINS_VALUE = 999_999_999_999;
export const MAX_WALLET_COINS = UNLIMITED_COINS_VALUE;

export function isUnlimitedCoins(coins: number | undefined): boolean {
  return typeof coins === 'number' && Number.isFinite(coins) && coins >= UNLIMITED_COINS_THRESHOLD;
}

export interface VipLevelTier {
  level: number;
  label: string;
  points: number;
  dailyCoins: number;
  family: 'sapphire' | 'crystal' | 'gold' | 'amethyst' | 'crimson';
}

export const VIP_LEVELS: VipLevelTier[] = [
  { level: 1, label: 'VIP 1', points: 100, dailyCoins: 500, family: 'sapphire' },
  { level: 2, label: 'VIP 2', points: 1000, dailyCoins: 500, family: 'sapphire' },
  { level: 3, label: 'VIP 3', points: 5000, dailyCoins: 500, family: 'crystal' },
  { level: 4, label: 'VIP 4', points: 25000, dailyCoins: 1000, family: 'crystal' },
  { level: 5, label: 'VIP 5', points: 60000, dailyCoins: 1000, family: 'gold' },
  { level: 6, label: 'VIP 6', points: 140000, dailyCoins: 1000, family: 'gold' },
  { level: 7, label: 'VIP 7', points: 300000, dailyCoins: 1500, family: 'amethyst' },
  { level: 8, label: 'VIP 8', points: 600000, dailyCoins: 1500, family: 'amethyst' },
  { level: 9, label: 'VIP 9', points: 1080000, dailyCoins: 1500, family: 'crimson' },
  { level: 10, label: 'VIP 10', points: 2000000, dailyCoins: 2000, family: 'crimson' },
];

export function getVipLevelTier(vipLevel: number | undefined): VipLevelTier {
  const safe = Math.max(1, Math.min(10, Math.round(vipLevel && vipLevel > 0 ? vipLevel : 1)));
  return VIP_LEVELS[safe - 1];
}

export function getVipDailyCoins(vipLevel: number | undefined, isVip: boolean): number {
  if (!isVip) return 200;
  return getVipLevelTier(vipLevel).dailyCoins;
}

export function getVipLabel(vipLevel: number | undefined, active: boolean): string {
  if (!active) return '';
  const lvl = Math.max(1, Math.min(10, Math.round(vipLevel && vipLevel > 0 ? vipLevel : 1)));
  return `V${lvl}`;
}

export function formatCoinsCompact(coins: number): string {
  if (isUnlimitedCoins(coins)) return '∞';
  const safe = Math.max(0, Math.floor(Number.isFinite(coins) ? coins : 0));
  if (safe >= 1_000_000_000) return `${(safe / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (safe >= 10_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  return safe.toLocaleString('en-IN');
}

export interface CharmTierInfo {
  level: number;
  title: string;
  minCharm: number;
  nextCharm: number | null;
  color: string;
  bg: string;
}

export const CHARM_TIERS: CharmTierInfo[] = [
  { level: 1, title: 'Newcomer', minCharm: 0, nextCharm: 100, color: '#64748B', bg: '#F1F5F9' },
  { level: 2, title: 'Spark', minCharm: 100, nextCharm: 500, color: '#0284C7', bg: '#E0F2FE' },
  { level: 3, title: 'Star', minCharm: 500, nextCharm: 2000, color: '#059669', bg: '#D1FAE5' },
  { level: 4, title: 'Idol', minCharm: 2000, nextCharm: 10000, color: '#DB2777', bg: '#FCE7F3' },
  { level: 5, title: 'Royal', minCharm: 10000, nextCharm: 50000, color: '#D97706', bg: '#FEF3C7' },
  { level: 6, title: 'Legend', minCharm: 50000, nextCharm: null, color: '#7C3AED', bg: '#EDE9FE' },
];

export const COINS_PER_CHARM = 5;

export function calcGiftCharm(price: number, isVip = false): number {
  const base = Math.floor(Math.max(0, Number(price) || 0) / COINS_PER_CHARM);
  return isVip ? Math.round(base * 1.2) : base;
}

export function getCharmTier(charmPoints: number): CharmTierInfo {
  const safe = Math.max(0, Math.floor(Number.isFinite(charmPoints) ? charmPoints : 0));
  for (let i = CHARM_TIERS.length - 1; i >= 0; i--) {
    if (safe >= CHARM_TIERS[i].minCharm) return CHARM_TIERS[i];
  }
  return CHARM_TIERS[0];
}

export function formatCharmCompact(charmPoints: number | undefined): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(charmPoints) ? (charmPoints as number) : 0));
  if (safe >= 1_000_000_000) {
    return `${(safe / 1_000_000_000).toFixed(safe >= 10_000_000_000 ? 0 : 1).replace(/\.0$/, '')}B`;
  }
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(safe >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(safe >= 10_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  }
  return safe.toString();
}

export interface RoomLevelInfo {
  level: number;
  title: string;
  minXp: number;
  nextXp: number | null;
  color: string;
  bg: string;
}

export const ROOM_LEVELS: RoomLevelInfo[] = [
  { level: 1, title: 'Lounge', minXp: 0, nextXp: 100, color: '#64748B', bg: '#F1F5F9' },
  { level: 2, title: 'Rising', minXp: 100, nextXp: 500, color: '#0284C7', bg: '#E0F2FE' },
  { level: 3, title: 'Vibe', minXp: 500, nextXp: 2000, color: '#059669', bg: '#D1FAE5' },
  { level: 4, title: 'Party', minXp: 2000, nextXp: 8000, color: '#D97706', bg: '#FEF3C7' },
  { level: 5, title: 'Trending', minXp: 8000, nextXp: 25000, color: '#DB2777', bg: '#FCE7F3' },
  { level: 6, title: 'Elite', minXp: 25000, nextXp: 75000, color: '#7C3AED', bg: '#EDE9FE' },
  { level: 7, title: 'Royal', minXp: 75000, nextXp: 200000, color: '#DC2626', bg: '#FEE2E2' },
  { level: 8, title: 'Crown', minXp: 200000, nextXp: 500000, color: '#B45309', bg: '#FEF3C7' },
  { level: 9, title: 'Legend', minXp: 500000, nextXp: 1200000, color: '#9333EA', bg: '#F3E8FF' },
  { level: 10, title: 'Imperial', minXp: 1200000, nextXp: null, color: '#E11D48', bg: '#FFE4E6' },
];

export function getRoomLevelInfo(xp: number): RoomLevelInfo {
  const safe = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  for (let i = ROOM_LEVELS.length - 1; i >= 0; i--) {
    if (safe >= ROOM_LEVELS[i].minXp) return ROOM_LEVELS[i];
  }
  return ROOM_LEVELS[0];
}

export interface RoomMusicTrack {
  id: string;
  videoId: string;
  title: string;
  url: string;
  addedBy: string;
}

export interface RoomMusicState {
  videoId: string | null;
  title: string;
  url: string;
  isPlaying: boolean;
  startedAt: number | null;
  elapsedSec: number;
  updatedBy: string | null;
  queue: RoomMusicTrack[];
}

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeVideoId(raw: string): string | null {
  const input = String(raw ?? '').trim();
  if (!input) return null;
  if (YOUTUBE_VIDEO_ID_RE.test(input)) return input;
  try {
    const withProtocol = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_VIDEO_ID_RE.test(id) ? id : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = parsed.searchParams.get('v');
      if (v && YOUTUBE_VIDEO_ID_RE.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
      if (markerIdx >= 0 && parts[markerIdx + 1] && YOUTUBE_VIDEO_ID_RE.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export type VipPlanId = 'vip_7d' | 'vip_30d';

export interface VipPlan {
  id: VipPlanId;
  name: string;
  durationDays: number;
  priceInr: number;
  bonusCoins: number;
  tagline: string;
  badge?: string;
}

export const VIP_PLANS: VipPlan[] = [
  {
    id: 'vip_7d',
    name: '7 Days VIP',
    durationDays: 7,
    priceInr: 50,
    bonusCoins: 100,
    tagline: 'Weekly golden crown, 2× daily coins & VIP frame',
  },
  {
    id: 'vip_30d',
    name: '30 Days VIP',
    durationDays: 30,
    priceInr: 299,
    bonusCoins: 500,
    tagline: 'Full month VIP status, 2× daily coins & +500 bonus',
    badge: 'Best Value',
  },
];

export interface VipOrder {
  id: string;
  userId: string;
  userName: string;
  planId: VipPlanId;
  planName: string;
  durationDays: number;
  amountInr: number;
  bonusCoins: number;
  upiRef: string;
  status: 'pending' | 'approved' | 'rejected';
  note?: string;
  createdAt: number;
  resolvedAt?: number;
}

export interface VipSettings {
  upiId: string;
  paymentNote: string;
}

export type CoinPackId = 'coins_1m' | 'coins_5m';

export interface CoinPack {
  id: CoinPackId;
  name: string;
  coins: number;
  priceInr: number;
  tagline: string;
  badge?: string;
}

export const COIN_PACKS: CoinPack[] = [
  {
    id: 'coins_1m',
    name: '1,000,000 Coins',
    coins: 1_000_000,
    priceInr: 99,
    tagline: 'Starter mega bundle for live gifts & stage parties',
  },
  {
    id: 'coins_5m',
    name: '5,000,000 Coins',
    coins: 5_000_000,
    priceInr: 199,
    tagline: '5× more coins for just ₹100 extra — best value per coin',
    badge: 'Best Value',
  },
];

export interface CoinOrder {
  id: string;
  userId: string;
  userName: string;
  packId: CoinPackId;
  packName: string;
  coins: number;
  amountInr: number;
  upiRef: string;
  status: 'pending' | 'approved' | 'rejected';
  note?: string;
  createdAt: number;
  resolvedAt?: number;
}

export interface RoomParticipant {
  id: string;
  name: string;
  avatar: AvatarId;
  bio: string;
  seatIndex: number | null; // 0 = host seat, 1..8 = speaker seats, null = listener
  isMuted: boolean;
  isForceMuted: boolean;
  isSpeaking: boolean;
  audioLevel: number; // 0..1
  handRaised: boolean;
  joinedAt: number;
  sessionGiftsReceived: number;
  sessionScore: number;
  charm?: number;
  isBot?: boolean;
  isAdmin?: boolean;
  vipExpiresAt?: number | null;
  vipLevel?: number;
}

export interface RoomSeat {
  index: number; // 0..8
  userId: string | null;
  locked: boolean;
}

export type ChatMessageType = 'chat' | 'system' | 'gift' | 'guess_correct' | 'game';

export interface ChatMessage {
  id: string;
  type: ChatMessageType;
  userId?: string;
  userName?: string;
  userAvatar?: AvatarId;
  text: string;
  timestamp: number;
  gift?: {
    giftId: string;
    giftName: string;
    giftEmoji: string;
    price: number;
    combo?: number;
    recipientName: string;
  };
}

export interface GiftDefinition {
  id: string;
  name: string;
  emoji: string;
  price: number;
  accent: string;
  tier: 'classic' | 'premium' | 'signature';
}

export interface GiftEvent {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar: AvatarId;
  recipientId: string;
  recipientName: string;
  gift: GiftDefinition;
  combo?: number;
  timestamp: number;
}

export interface ReactionEvent {
  id: string;
  userId: string;
  userName: string;
  emoji: string;
  timestamp: number;
}

export type MiniGameType =
  | 'none'
  | 'draw'
  | 'emoji_quiz'
  | 'dice'
  | 'bingo'
  | 'jackaroo'
  | 'ludo';

export interface DrawStrokePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface DrawStroke {
  id: string;
  color: string;
  size: number;
  eraser: boolean;
  points: DrawStrokePoint[];
}

export interface DrawGameState {
  phase: 'lobby' | 'picking' | 'drawing' | 'round_end';
  drawerId: string | null;
  drawerName: string | null;
  wordHint: string; // masked e.g. "_ _ _ _ _"
  wordLength: number;
  wordChoices: string[]; // only sent to drawer
  revealedWord: string | null; // sent to drawer or on round_end
  roundEndsAt: number | null;
  roundNumber: number;
  maxRounds: number;
  guessedUserIds: string[];
  strokes: DrawStroke[];
  scores: Record<string, { name: string; avatar: AvatarId; points: number }>;
  practiceMode: boolean;
}

export interface EmojiQuizPuzzle {
  id: string;
  category: string;
  emojis: string;
  answer: string;
  hint: string;
}

export interface EmojiQuizState {
  phase: 'lobby' | 'playing' | 'round_end' | 'finished';
  roundNumber: number;
  maxRounds: number;
  puzzle: {
    id: string;
    category: string;
    emojis: string;
    hint: string;
    answerLength: number;
  } | null;
  showHint: boolean;
  revealedAnswer: string | null;
  winnerId: string | null;
  winnerName: string | null;
  roundEndsAt: number | null;
  scores: Record<string, { name: string; avatar: AvatarId; points: number }>;
}

export interface DiceState {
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

export interface BingoCardView {
  userId: string;
  name: string;
  isBot?: boolean;
  grid: number[][]; // 5x5, 0 = FREE center
  marked: number[]; // numbers marked (includes 0)
}

export interface BingoState {
  phase: 'lobby' | 'playing' | 'finished';
  calledNumbers: number[];
  lastNumber: number | null;
  autoCall: boolean;
  winnerId: string | null;
  winnerName: string | null;
  myCard: BingoCardView | null;
  playerCount: number;
  leaderboard: Array<{ userId: string; name: string; markedCount: number; isBot?: boolean }>;
}

export type BoardColor = 'red' | 'blue' | 'green' | 'yellow';

export interface JackarooCard {
  id: string;
  rank: 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
  suit: '♠' | '♥' | '♦' | '♣';
}

export interface JackarooPlayer {
  id: string;
  name: string;
  color: BoardColor;
  slot: number; // 0..3
  isBot: boolean;
  marbles: [number, number]; // -1 = base, 0..23 = relative track steps, 24 = home lane, 25 = finished
  handCount: number;
}

export interface JackarooState {
  phase: 'lobby' | 'playing' | 'finished';
  players: JackarooPlayer[];
  turnIndex: number;
  myHand: JackarooCard[];
  lastCard: { playerName: string; card: JackarooCard; note: string } | null;
  winnerId: string | null;
  winnerName: string | null;
  deckRemaining: number;
}

export interface LudoPlayer {
  id: string;
  name: string;
  color: BoardColor;
  slot: number; // 0..3
  isBot: boolean;
  tokens: [number, number]; // -1 = yard, 0..23 = relative track steps, 24..25 = home lane, 26 = finished
}

export interface LudoState {
  phase: 'lobby' | 'playing' | 'finished';
  players: LudoPlayer[];
  turnIndex: number;
  diceValue: number | null;
  mustMove: boolean;
  validTokenIndices: number[];
  lastNote: string | null;
  winnerId: string | null;
  winnerName: string | null;
}

export interface ActiveGameState {
  type: MiniGameType;
  draw: DrawGameState;
  emojiQuiz: EmojiQuizState;
  dice: DiceState;
  bingo: BingoState;
  jackaroo: JackarooState;
  ludo: LudoState;
}

export interface RoomSummary {
  id: string;
  roomCode: string;
  title: string;
  topic: string;
  category: RoomCategory;
  backdrop: RoomBackdropId;
  customBackdrop?: string | null;
  hostId: string | null;
  hostName: string;
  participantCount: number;
  speakerCount: number;
  activeGame: MiniGameType;
  level: number;
  xp: number;
  createdAt: number;
  isPinned?: boolean;
}

export interface RoomDetail {
  id: string;
  roomCode: string;
  title: string;
  topic: string;
  category: RoomCategory;
  backdrop: RoomBackdropId;
  customBackdrop?: string | null;
  hostId: string | null;
  adminIds: string[];
  level: number;
  xp: number;
  createdAt: number;
  seats: RoomSeat[];
  participants: RoomParticipant[];
  messages: ChatMessage[];
  recentGifts: GiftEvent[];
  music: RoomMusicState;
  game: ActiveGameState;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  avatar: AvatarId;
  giftsReceived: number;
  giftsSent: number;
  gameWins: number;
  charm: number;
  vipExpiresAt?: number | null;
  vipLevel?: number;
}

export interface FriendSummary {
  userId: string;
  name: string;
  avatar: AvatarId;
  bio: string;
  online: boolean;
  currentRoomId: string | null;
  currentRoomTitle: string | null;
  currentRoomCode: string | null;
  vipExpiresAt?: number | null;
  vipLevel?: number;
  charm: number;
}

export interface FriendRequestRecord {
  id: string;
  fromUserId: string;
  toUserId: string;
  fromUser: FriendSummary;
  toUser: FriendSummary;
  status: 'pending';
  createdAt: number;
}

export interface DirectMessageRoomInvite {
  roomId: string;
  roomCode: string;
  title: string;
}

export interface DirectMessage {
  id: string;
  conversationKey: string;
  fromUserId: string;
  fromName: string;
  fromAvatar: AvatarId;
  toUserId: string;
  text: string;
  timestamp: number;
  roomInvite?: DirectMessageRoomInvite;
}

export interface SocialSnapshot {
  friends: FriendSummary[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  conversations: Record<string, DirectMessage[]>;
  unreadByFriend: Record<string, number>;
}

// Client -> Server WebSocket messages
export type ClientWsMessage =
  | { type: 'lobby:subscribe' }
  | { type: 'user:update'; profile: Pick<UserProfile, 'id' | 'name' | 'avatar' | 'bio'> }
  | { type: 'social:sync' }
  | { type: 'friend:request'; targetUserId: string }
  | { type: 'friend:respond'; requestId: string; accept: boolean }
  | { type: 'friend:remove'; targetUserId: string }
  | { type: 'dm:send'; targetUserId: string; text: string; roomInvite?: { roomId: string } }
  | { type: 'dm:read'; friendId: string }
  | {
      type: 'room:join';
      roomId: string;
      profile: Pick<UserProfile, 'id' | 'name' | 'avatar' | 'bio'>;
    }
  | { type: 'room:leave'; roomId: string }
  | {
      type: 'room:update_info';
      roomId: string;
      title?: string;
      topic?: string;
      backdrop?: RoomBackdropId;
      customBackdrop?: string | null;
    }
  | { type: 'room:toggle_admin'; roomId: string; targetUserId: string }
  | { type: 'room:add_bot'; roomId: string }
  | { type: 'room:remove_bot'; roomId: string; botId: string }
  | { type: 'seat:claim'; roomId: string; seatIndex: number }
  | { type: 'seat:leave'; roomId: string }
  | { type: 'seat:toggle_lock'; roomId: string; seatIndex: number }
  | { type: 'seat:kick'; roomId: string; seatIndex: number }
  | { type: 'seat:force_mute'; roomId: string; targetUserId: string; muted: boolean }
  | { type: 'host:transfer'; roomId: string; targetUserId: string }
  | { type: 'mic:mute'; roomId: string; muted: boolean }
  | { type: 'mic:level'; roomId: string; level: number; speaking: boolean }
  | { type: 'hand:toggle'; roomId: string }
  | { type: 'hand:approve'; roomId: string; targetUserId: string }
  | { type: 'chat:send'; roomId: string; text: string }
  | { type: 'reaction:send'; roomId: string; emoji: string }
  | { type: 'gift:send'; roomId: string; recipientId: string; giftId: string; combo?: number }
  | { type: 'music:play'; roomId: string; url: string; title?: string }
  | { type: 'music:toggle'; roomId: string; isPlaying: boolean }
  | { type: 'music:stop'; roomId: string }
  | { type: 'music:next'; roomId: string }
  | { type: 'music:queue_add'; roomId: string; url: string; title?: string }
  | { type: 'music:queue_remove'; roomId: string; trackId: string }
  | { type: 'wallet:claim_bonus' }
  // Games
  | { type: 'game:select'; roomId: string; game: MiniGameType }
  | { type: 'draw:start'; roomId: string; practiceMode?: boolean }
  | { type: 'draw:pick_word'; roomId: string; word: string }
  | { type: 'draw:stroke'; roomId: string; stroke: DrawStroke }
  | { type: 'draw:undo'; roomId: string }
  | { type: 'draw:clear'; roomId: string }
  | { type: 'draw:next'; roomId: string }
  | { type: 'quiz:start'; roomId: string }
  | { type: 'quiz:hint'; roomId: string }
  | { type: 'quiz:guess'; roomId: string; guess: string }
  | { type: 'quiz:next'; roomId: string }
  | { type: 'dice:roll'; roomId: string; mode: 'truth' | 'dare' | 'wildcard' }
  | { type: 'bingo:start'; roomId: string }
  | { type: 'bingo:call'; roomId: string }
  | { type: 'bingo:toggle_auto'; roomId: string }
  | { type: 'bingo:mark'; roomId: string; num: number }
  | { type: 'bingo:claim'; roomId: string }
  | { type: 'jackaroo:start'; roomId: string; fillBots?: boolean }
  | {
      type: 'jackaroo:play';
      roomId: string;
      cardId: string;
      marbleIndex: number;
      swapTarget?: { playerId: string; marbleIndex: number };
    }
  | { type: 'jackaroo:pass'; roomId: string }
  | { type: 'ludo:start'; roomId: string; fillBots?: boolean }
  | { type: 'ludo:roll'; roomId: string }
  | { type: 'ludo:move'; roomId: string; tokenIndex: number }
  // WebRTC Signaling
  | { type: 'rtc:offer'; roomId: string; targetUserId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:answer'; roomId: string; targetUserId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:ice'; roomId: string; targetUserId: string; candidate: RTCIceCandidateInit };

// Server -> Client WebSocket messages
export type ServerWsMessage =
  | { type: 'lobby:rooms'; rooms: RoomSummary[]; leaderboard: LeaderboardEntry[] }
  | { type: 'room:state'; room: RoomDetail }
  | { type: 'room:closed'; roomId: string; reason: string }
  | { type: 'room:error'; message: string }
  | { type: 'chat:message'; roomId: string; message: ChatMessage }
  | { type: 'reaction:broadcast'; roomId: string; reaction: ReactionEvent }
  | { type: 'gift:broadcast'; roomId: string; event: GiftEvent }
  | { type: 'mic:update'; roomId: string; userId: string; level: number; speaking: boolean }
  | { type: 'game:state'; roomId: string; game: ActiveGameState }
  | { type: 'music:state'; roomId: string; music: RoomMusicState }
  | { type: 'draw:stroke'; roomId: string; stroke: DrawStroke }
  | { type: 'draw:undo'; roomId: string; strokes: DrawStroke[] }
  | { type: 'draw:clear'; roomId: string }
  | { type: 'rtc:offer'; roomId: string; fromUserId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:answer'; roomId: string; fromUserId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:ice'; roomId: string; fromUserId: string; candidate: RTCIceCandidateInit }
  | { type: 'gifts:updated'; gifts: GiftDefinition[] }
  | { type: 'wallet:update'; coins: number; reason?: string }
  | { type: 'charm:update'; charm: number; reason?: string }
  | { type: 'vip:update'; vipExpiresAt: number | null; vipLevel?: number; reason?: string }
  | { type: 'social:state'; snapshot: SocialSnapshot }
  | { type: 'social:request'; request: FriendRequestRecord }
  | { type: 'social:notice'; message: string }
  | { type: 'dm:message'; peerId: string; message: DirectMessage };

// Admin Panel types
export interface AdminOverviewStats {
  totalRooms: number;
  onlineUsers: number;
  activeSpeakers: number;
  activeGames: number;
  totalGiftVolume: number;
  totalGameWins: number;
  bannedUsers: number;
  totalMessages: number;
  activeVipCount: number;
  pendingVipOrders: number;
  pendingCoinOrders: number;
}

export interface AdminRoomParticipant {
  id: string;
  name: string;
  avatar: AvatarId;
  seatIndex: number | null;
  isMuted: boolean;
  isForceMuted: boolean;
  isSpeaking: boolean;
  isHost: boolean;
  isAdmin?: boolean;
  isBot?: boolean;
  vipExpiresAt?: number | null;
  vipLevel?: number;
  sessionGiftsReceived: number;
  sessionScore: number;
}

export interface AdminRoomSeat {
  index: number;
  locked: boolean;
  userId: string | null;
  userName: string | null;
  isMuted: boolean;
  isForceMuted: boolean;
  isBot?: boolean;
}

export interface AdminRoomRecord {
  id: string;
  roomCode: string;
  title: string;
  topic: string;
  category: RoomCategory;
  backdrop: RoomBackdropId;
  customBackdrop?: string | null;
  hostId: string | null;
  hostName: string;
  adminIds: string[];
  botCount: number;
  isPinned: boolean;
  participantCount: number;
  speakerCount: number;
  lockedSeats: number;
  messageCount: number;
  giftCount: number;
  activeGame: MiniGameType;
  createdAt: number;
  seats: AdminRoomSeat[];
  participants: AdminRoomParticipant[];
}

export interface AdminUserRecord {
  userId: string;
  name: string;
  avatar: AvatarId;
  online: boolean;
  currentRoomId: string | null;
  currentRoomTitle: string | null;
  seatIndex: number | null;
  isForceMuted: boolean;
  isBanned: boolean;
  coins: number;
  vipExpiresAt?: number | null;
  vipLevel?: number;
  giftsReceived: number;
  giftsSent: number;
  gameWins: number;
  charm: number;
}

export interface AdminBanRecord {
  userId: string;
  name: string;
  reason: string;
  bannedAt: number;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  target: string;
  detail: string;
  timestamp: number;
}

export interface AdminSnapshot {
  stats: AdminOverviewStats;
  rooms: AdminRoomRecord[];
  users: AdminUserRecord[];
  gifts: GiftDefinition[];
  vipOrders: VipOrder[];
  coinOrders: CoinOrder[];
  vipSettings: VipSettings;
  settings: {
    defaultStartingCoins: number;
  };
  bans: AdminBanRecord[];
  auditLog: AdminAuditEntry[];
  generatedAt: number;
}

export interface AdminAuthStatus {
  configured: boolean;
  needsSetup: boolean;
  source: 'env' | 'claimed' | 'none';
}

