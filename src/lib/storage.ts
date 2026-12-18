import type { AvatarId, ProfileGender, ProfileMoment, UserProfile } from '../../shared/types.ts';
import { UNLIMITED_COINS_VALUE } from '../../shared/types.ts';

const PROFILE_KEY = 'chime_user_profile_v1';
const DAILY_BONUS_KEY = 'chime_daily_bonus_v1';

const ADJECTIVES = ['Velvet', 'Mellow', 'Amber', 'Cozy', 'Sunny', 'Quiet', 'Crisp', 'Bright'];
const NOUNS = ['Lark', 'Echo', 'Harbor', 'Cedar', 'Comet', 'Reed', 'Wren', 'Pine'];

function randomGuestName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${adj} ${noun}`;
}

function createDefaultProfile(): UserProfile {
  const avatars: AvatarId[] = ['preset_1', 'preset_2', 'mono_coral', 'mono_amber', 'mono_sage', 'mono_indigo'];
  return {
    id: `u_${crypto.randomUUID().slice(0, 12)}`,
    name: randomGuestName(),
    avatar: avatars[Math.floor(Math.random() * avatars.length)],
    bio: 'Down for good music, late-night chat, and quick party games.',
    coins: UNLIMITED_COINS_VALUE,
    giftsSent: 0,
    giftsReceived: 0,
    gameWins: 0,
    charm: 0,
    vipLevel: 10,
    vipExpiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000,
    coverPhoto: null,
    gender: 'unset',
    country: 'India',
    roleTag: 'Singer',
    moments: [],
  };
}

const SAFE_AVATAR_PRESETS = new Set([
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

export function isCustomAvatarDataUrl(avatar: string | undefined): boolean {
  return (
    typeof avatar === 'string' &&
    avatar.length <= 90_000 &&
    SAFE_DATA_AVATAR_RE.test(avatar)
  );
}

const MAX_COVER_DATA_LEN = 260_000;
const MAX_MOMENT_DATA_LEN = 220_000;
const VALID_GENDERS = new Set<ProfileGender>(['male', 'female', 'other', 'unset']);

export function isCustomCoverDataUrl(value: string | null | undefined): boolean {
  return (
    typeof value === 'string' &&
    value.length <= MAX_COVER_DATA_LEN &&
    SAFE_DATA_AVATAR_RE.test(value)
  );
}

export function isMomentImageDataUrl(value: string | null | undefined): boolean {
  return (
    typeof value === 'string' &&
    value.length <= MAX_MOMENT_DATA_LEN &&
    SAFE_DATA_AVATAR_RE.test(value)
  );
}

function sanitizeStoredMoments(raw: unknown): ProfileMoment[] {
  if (!Array.isArray(raw)) return [];
  const result: ProfileMoment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<ProfileMoment>;
    if (typeof obj.id !== 'string' || !isMomentImageDataUrl(obj.imageDataUrl)) continue;
    result.push({
      id: obj.id.slice(0, 64),
      imageDataUrl: obj.imageDataUrl!,
      caption: typeof obj.caption === 'string' ? obj.caption.slice(0, 80) : '',
      createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now(),
    });
    if (result.length >= 6) break;
  }
  return result;
}

function sanitizeStoredAvatar(raw: unknown): AvatarId {
  if (typeof raw !== 'string') return 'preset_1';
  if (SAFE_AVATAR_PRESETS.has(raw)) return raw;
  if (isCustomAvatarDataUrl(raw)) return raw;
  return 'preset_1';
}

export function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      const fresh = createDefaultProfile();
      saveProfile(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (!parsed.id || !parsed.name) {
      const fresh = createDefaultProfile();
      saveProfile(fresh);
      return fresh;
    }
    return {
      id: parsed.id,
      name: parsed.name.slice(0, 28),
      avatar: sanitizeStoredAvatar(parsed.avatar),
      bio: (parsed.bio ?? '').slice(0, 120),
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, parsed.coins) : 500,
      giftsSent: typeof parsed.giftsSent === 'number' ? parsed.giftsSent : 0,
      giftsReceived: typeof parsed.giftsReceived === 'number' ? parsed.giftsReceived : 0,
      gameWins: typeof parsed.gameWins === 'number' ? parsed.gameWins : 0,
      charm: typeof parsed.charm === 'number' && Number.isFinite(parsed.charm) ? Math.max(0, parsed.charm) : 0,
      vipExpiresAt:
        typeof parsed.vipExpiresAt === 'number' && Number.isFinite(parsed.vipExpiresAt)
          ? parsed.vipExpiresAt
          : null,
      vipLevel:
        typeof parsed.vipLevel === 'number' && Number.isFinite(parsed.vipLevel)
          ? Math.max(0, Math.min(10, Math.round(parsed.vipLevel)))
          : 0,
      coverPhoto: isCustomCoverDataUrl(parsed.coverPhoto) ? parsed.coverPhoto! : null,
      gender:
        typeof parsed.gender === 'string' && VALID_GENDERS.has(parsed.gender as ProfileGender)
          ? (parsed.gender as ProfileGender)
          : 'unset',
      country:
        typeof parsed.country === 'string' && parsed.country.trim()
          ? parsed.country.trim().slice(0, 32)
          : 'India',
      roleTag:
        typeof parsed.roleTag === 'string' && parsed.roleTag.trim()
          ? parsed.roleTag.trim().slice(0, 20)
          : 'Singer',
      moments: sanitizeStoredMoments(parsed.moments),
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function canClaimDailyBonus(): boolean {
  try {
    const last = localStorage.getItem(DAILY_BONUS_KEY);
    if (!last) return true;
    const today = new Date().toISOString().slice(0, 10);
    return last !== today;
  } catch {
    return true;
  }
}

export function markDailyBonusClaimed(): void {
  try {
    localStorage.setItem(DAILY_BONUS_KEY, new Date().toISOString().slice(0, 10));
  } catch {
    // Ignore storage errors
  }
}
