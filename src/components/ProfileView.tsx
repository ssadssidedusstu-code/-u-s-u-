import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Diamond,
  Edit3,
  Heart,
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AvatarId,
  FriendSummary,
  ProfileGender,
  ProfileMoment,
  UserProfile,
} from '../../shared/types.ts';
import { formatCharmCompact, formatCoinsCompact, getCharmTier, getVipDailyCoins, getVipLabel } from '../../shared/types.ts';
import { AVATAR_OPTIONS } from '../lib/assets.ts';
import { createMicMonitor, type MicMonitor } from '../lib/audio.ts';
import { formatVipRemaining, isVipActive } from '../lib/media.ts';
import {
  canClaimDailyBonus,
  isCustomAvatarDataUrl,
  isCustomCoverDataUrl,
  isMomentImageDataUrl,
  markDailyBonusClaimed,
} from '../lib/storage.ts';
import { Avatar } from './Avatar.tsx';
import { VipBadgeCrest, VipLevelsStrip } from './VipBadgeCrest.tsx';

interface ProfileViewProps {
  profile: UserProfile;
  friends?: FriendSummary[];
  onUpdateProfile: (updates: Partial<UserProfile>) => void;
  onClaimBonus: () => void;
  onOpenVip: () => void;
  onOpenCoins: () => void;
  onOpenAdmin?: () => void;
  onBack?: () => void;
  onOpenDirectChat?: (target: { userId: string; name: string; avatar: AvatarId }) => void;
  onOpenAddFriend?: () => void;
  onToast: (message: string) => void;
  inModal?: boolean;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_MOMENTS = 6;

const COUNTRY_OPTIONS = [
  { name: 'India', flag: '🇮🇳' },
  { name: 'Bangladesh', flag: '🇧🇩' },
  { name: 'Pakistan', flag: '🇵🇰' },
  { name: 'Nepal', flag: '🇳🇵' },
  { name: 'UAE', flag: '🇦🇪' },
  { name: 'United States', flag: '🇺🇸' },
  { name: 'United Kingdom', flag: '🇬🇧' },
  { name: 'Saudi Arabia', flag: '🇸🇦' },
];

const ROLE_TAG_OPTIONS = [
  { label: 'Singer', emoji: '🎵', gradient: 'from-[#A5B4FC] via-[#818CF8] to-[#6366F1]' },
  { label: 'Gamer', emoji: '🎮', gradient: 'from-[#7DD3FC] via-[#38BDF8] to-[#2563EB]' },
  { label: 'Host', emoji: '👑', gradient: 'from-[#FCD34D] via-[#F59E0B] to-[#EA580C]' },
  { label: 'Chatter', emoji: '💬', gradient: 'from-[#F9A8D4] via-[#EC4899] to-[#DB2777]' },
  { label: 'DJ', emoji: '🎧', gradient: 'from-[#6EE7B7] via-[#10B981] to-[#0D9488]' },
];

async function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality: number,
  cropSquare: boolean,
  validator: (url: string) => boolean,
): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please choose a JPG, PNG, WebP, or GIF image.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image must be smaller than 5 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image file.'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    let sx = 0;
    let sy = 0;
    let sw = natW;
    let sh = natH;
    let dw = maxWidth;
    let dh = maxHeight;

    if (cropSquare) {
      const side = Math.min(natW, natH);
      sx = Math.max(0, (natW - side) / 2);
      sy = Math.max(0, (natH - side) / 2);
      sw = side;
      sh = side;
    } else {
      const scale = Math.min(1, maxWidth / natW, maxHeight / natH);
      dw = Math.max(1, Math.round(natW * scale));
      dh = Math.max(1, Math.round(natH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');

    ctx.fillStyle = '#14172B';
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (!validator(dataUrl)) {
      throw new Error('Compressed image is still too large. Try a smaller photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function HonorHexBadge({ variant, active }: { variant: 'home' | 'mic' | 'heart'; active: boolean }) {
  const palette =
    variant === 'home'
      ? { outer: '#F59E0B', rim: '#FDE68A', fill: '#D97706' }
      : variant === 'mic'
        ? { outer: '#F97316', rim: '#FED7AA', fill: '#EA580C' }
        : { outer: '#B45309', rim: '#FCD34D', fill: '#7C2D12' };

  return (
    <svg
      viewBox="0 0 36 36"
      className={`w-8 h-8 shrink-0 ${active ? 'opacity-100 drop-shadow-sm' : 'opacity-45 grayscale'}`}
      aria-hidden="true"
    >
      <polygon
        points="18,2 32,10 32,26 18,34 4,26 4,10"
        fill={palette.rim}
        stroke={palette.outer}
        strokeWidth="1.5"
      />
      <polygon points="18,5 29,11.5 29,24.5 18,31 7,24.5 7,11.5" fill={palette.fill} />
      {variant === 'home' && (
        <path
          d="M12 18.5L18 13l6 5.5V24h-4v-3.5h-4V24h-4v-5.5z"
          fill="#FFFBEB"
        />
      )}
      {variant === 'mic' && (
        <path
          d="M18 11a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-5 0v-4A2.5 2.5 0 0 1 18 11zm-5 6.5a5 5 0 0 0 10 0m-5 5v2.5m-2.5 0h5"
          fill="none"
          stroke="#FFFBEB"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
      {variant === 'heart' && (
        <path
          d="M18 24.2s-6-3.7-6-8a3.2 3.2 0 0 1 6-1.5 3.2 3.2 0 0 1 6 1.5c0 4.3-6 8-6 8z"
          fill="#FFFBEB"
        />
      )}
    </svg>
  );
}

function BlessingWreathSvg() {
  return (
    <svg viewBox="0 0 64 46" className="w-12 h-9 shrink-0" aria-hidden="true">
      <circle cx="23" cy="24" r="14" fill="none" stroke="#C4B5FD" strokeWidth="2.5" strokeDasharray="4 2" />
      <circle cx="41" cy="24" r="14" fill="none" stroke="#E9D5FF" strokeWidth="2.5" strokeDasharray="4 2" />
      <circle cx="15" cy="14" r="3" fill="#FDE68A" />
      <circle cx="49" cy="14" r="3" fill="#FDE68A" />
      <circle cx="32" cy="10" r="2.5" fill="#F9A8D4" />
      <circle cx="23" cy="37" r="2.2" fill="#A78BFA" />
      <circle cx="41" cy="37" r="2.2" fill="#C084FC" />
    </svg>
  );
}

function BffEmblem({ slot }: { slot: number }) {
  if (slot === 0) {
    return (
      <svg viewBox="0 0 72 54" className="w-14 h-11 mx-auto" aria-hidden="true">
        <ellipse cx="36" cy="28" rx="22" ry="15" fill="none" stroke="#92400E" strokeWidth="4" strokeDasharray="5 3" />
        <ellipse cx="36" cy="28" rx="22" ry="15" fill="none" stroke="#B45309" strokeWidth="1.5" strokeDasharray="2 6" />
        <path d="M36 42l-4 7h8l-4-7z" fill="#78350F" />
        <circle cx="36" cy="13" r="3" fill="#F472B6" />
      </svg>
    );
  }
  if (slot === 1) {
    return (
      <svg viewBox="0 0 72 54" className="w-14 h-11 mx-auto" aria-hidden="true">
        <path d="M12 31l48-11-6 8-42 6z" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
        <path d="M26 24l12-10 8 3-12 9z" fill="#38BDF8" />
        <path d="M16 32l-7-6 3 9 4-3z" fill="#0EA5E9" />
        <circle cx="58" cy="21" r="2.5" fill="#FDE047" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 72 54" className="w-14 h-11 mx-auto" aria-hidden="true">
      <ellipse cx="36" cy="28" rx="20" ry="14" fill="none" stroke="#9A3412" strokeWidth="4" strokeDasharray="4 3" />
      <circle cx="36" cy="14" r="3.2" fill="#FB923C" />
      <circle cx="36" cy="42" r="2.6" fill="#C2410C" />
    </svg>
  );
}

export function ProfileView({
  profile,
  friends = [],
  onUpdateProfile,
  onClaimBonus,
  onOpenVip,
  onOpenCoins,
  onOpenAdmin,
  onBack,
  onOpenDirectChat,
  onOpenAddFriend,
  onToast,
  inModal = false,
}: ProfileViewProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [giftWallOpen, setGiftWallOpen] = useState(false);
  const [activeMoment, setActiveMoment] = useState<ProfileMoment | null>(null);

  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio);
  const [avatar, setAvatar] = useState<AvatarId>(profile.avatar);
  const [gender, setGender] = useState<ProfileGender>(profile.gender ?? 'unset');
  const [country, setCountry] = useState(profile.country ?? 'India');
  const [roleTag, setRoleTag] = useState(profile.roleTag ?? 'Singer');

  const [photoUploading, setPhotoUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [momentUploading, setMomentUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [bonusAvailable, setBonusAvailable] = useState(() => canClaimDailyBonus());
  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const momentInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const monitorRef = useRef<MicMonitor | null>(null);

  useEffect(() => {
    setName(profile.name);
    setBio(profile.bio);
    setAvatar(profile.avatar);
    setGender(profile.gender ?? 'unset');
    setCountry(profile.country ?? 'India');
    setRoleTag(profile.roleTag ?? 'Singer');
  }, [profile.name, profile.bio, profile.avatar, profile.gender, profile.country, profile.roleTag]);

  useEffect(() => {
    return () => {
      monitorRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const hasCustomPhoto = isCustomAvatarDataUrl(profile.avatar);
  const hasCustomCover = isCustomCoverDataUrl(profile.coverPhoto);
  const heroBgSrc = hasCustomCover
    ? profile.coverPhoto!
    : hasCustomPhoto
      ? profile.avatar
      : null;

  const vipActive = isVipActive(profile.vipExpiresAt);
  const dailyBonusAmount = getVipDailyCoins(profile.vipLevel, vipActive);
  const charmPoints = profile.charm ?? 0;
  const charmTier = getCharmTier(charmPoints);
  const charmProgress = charmTier.nextCharm
    ? Math.min(
        100,
        Math.round(((charmPoints - charmTier.minCharm) / (charmTier.nextCharm - charmTier.minCharm)) * 100),
      )
    : 100;

  const playerLevel = Math.max(1, charmTier.level + Math.floor((profile.gameWins ?? 0) / 2) + Math.floor(charmPoints / 250));
  const blessingScore = (profile.giftsReceived ?? 0) + (profile.gameWins ?? 0) * 10 + friends.length * 15;
  const giftCount = (profile.giftsReceived ?? 0) + (profile.giftsSent ?? 0);
  const moments = profile.moments ?? [];
  const countryMeta = COUNTRY_OPTIONS.find((c) => c.name === (profile.country ?? 'India')) ?? COUNTRY_OPTIONS[0];
  const roleMeta = ROLE_TAG_OPTIONS.find((r) => r.label === (profile.roleTag ?? 'Singer')) ?? ROLE_TAG_OPTIONS[0];

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(profile.id);
      onToast(`Player ID copied: ${profile.id}`);
    } catch {
      onToast(`Player ID: ${profile.id}`);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError('');
    setPhotoUploading(true);
    try {
      const dataUrl = await compressImageFile(file, 256, 256, 0.82, true, isCustomAvatarDataUrl);
      setAvatar(dataUrl);
      onUpdateProfile({ avatar: dataUrl });
      onToast('Profile photo updated.');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCoverUploading(true);
    try {
      const dataUrl = await compressImageFile(file, 960, 640, 0.78, false, isCustomCoverDataUrl);
      onUpdateProfile({ coverPhoto: dataUrl });
      onToast('Cover photo updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not upload cover photo.');
    } finally {
      setCoverUploading(false);
    }
  };

  const handleMomentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (moments.length >= MAX_MOMENTS) {
      onToast(`You can keep up to ${MAX_MOMENTS} Moments. Delete one to add more.`);
      return;
    }

    setMomentUploading(true);
    try {
      const imageDataUrl = await compressImageFile(file, 640, 640, 0.78, true, isMomentImageDataUrl);
      const next: ProfileMoment = {
        id: `m_${crypto.randomUUID().slice(0, 10)}`,
        imageDataUrl,
        caption: '',
        createdAt: Date.now(),
      };
      onUpdateProfile({ moments: [next, ...moments].slice(0, MAX_MOMENTS) });
      onToast('Moment added!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add Moment photo.');
    } finally {
      setMomentUploading(false);
    }
  };

  const handleDeleteMoment = (momentId: string) => {
    onUpdateProfile({ moments: moments.filter((m) => m.id !== momentId) });
    setActiveMoment(null);
    onToast('Moment removed.');
  };

  const handleRemovePhoto = () => {
    const fallback: AvatarId = 'preset_1';
    setAvatar(fallback);
    onUpdateProfile({ avatar: fallback });
    setPhotoError('');
    onToast('Custom photo removed.');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 28) || 'Guest';
    onUpdateProfile({
      name: cleanName,
      bio: bio.trim().slice(0, 120),
      avatar,
      gender,
      country,
      roleTag,
    });
    setSettingsOpen(false);
    onToast('Profile saved.');
  };

  const handleClaimBonus = () => {
    if (!bonusAvailable) return;
    markDailyBonusClaimed();
    setBonusAvailable(false);
    onClaimBonus();
  };

  const stopMicTest = () => {
    monitorRef.current?.stop();
    monitorRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setTestingMic(false);
    setMicLevel(0);
  };

  const toggleMicTest = async () => {
    setMicError('');
    if (testingMic) {
      stopMicTest();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      monitorRef.current = createMicMonitor(stream, (lvl) => {
        setMicLevel(lvl);
      });
      setTestingMic(true);
    } catch {
      setMicError('Microphone access was denied or no mic was detected.');
    }
  };

  const bffCards = friends.slice(0, 3);
  const guardFriends = friends.slice(0, 5);

  const bffCardThemes = [
    { bg: 'from-[#FDE2EB] via-[#FCE7F3] to-[#FBCFE8]', pill: 'bg-[#F472B6]', label: 'BFF' },
    { bg: 'from-[#CFFAFE] via-[#E0F2FE] to-[#BAE6FD]', pill: 'bg-[#38BDF8]', label: 'Bestie' },
    { bg: 'from-[#FFEDD5] via-[#FED7AA] to-[#FDBA74]', pill: 'bg-[#FB923C]', label: 'Duo' },
  ];

  return (
    <div className={`bg-white text-[#1E293B] ${inModal ? '' : 'min-h-[calc(100vh-4rem)] pb-24 md:pb-12'}`}>
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(e) => void handlePhotoChange(e)}
        aria-label="Upload custom profile photo"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(e) => void handleCoverChange(e)}
        aria-label="Upload cover photo"
      />
      <input
        ref={momentInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(e) => void handleMomentUpload(e)}
        aria-label="Upload Moment photo"
      />

      <div className={inModal ? 'max-w-full' : 'max-w-5xl mx-auto lg:pt-5 lg:px-6'}>
        <div className={inModal ? 'overflow-hidden bg-white' : 'bg-white lg:rounded-[32px] lg:shadow-xl lg:border lg:border-slate-200/80 overflow-hidden'}>
          {/* Full-Bleed Hero Cover Photo */}
          <section className="relative h-[270px] sm:h-[320px] lg:h-[340px] bg-gradient-to-br from-[#27272A] via-[#3F3F46] to-[#18181B] overflow-hidden">
            {heroBgSrc ? (
              <img
                src={heroBgSrc}
                alt={`${profile.name} cover`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1E293B] via-[#334155] to-[#0F172A]">
                <Avatar avatar={profile.avatar} name={profile.name} size="xl" vip={vipActive} />
              </div>
            )}

            {/* Measured Scrim for legible overlay controls & Blessing badge */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/65" />

            {/* Floating Top Header Controls */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer transition-colors active:scale-95"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={coverUploading}
                  aria-label="Change cover photo"
                  title="Change cover photo"
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-full bg-black/30 hover:bg-black/45 text-white text-xs font-semibold backdrop-blur-sm cursor-pointer transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span className="hidden sm:inline">{coverUploading ? 'Saving...' : 'Cover'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Edit profile"
                  title="Edit profile"
                  className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer transition-colors active:scale-95"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Settings and tools"
                  title="Settings, Coins, VIP & Mic Check"
                  className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer transition-colors active:scale-95"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Bottom-Left Quick Avatar Swap */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoUploading}
              aria-label="Change profile photo"
              className="absolute bottom-10 left-4 z-10 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-black/40 hover:bg-black/55 text-white text-xs font-semibold backdrop-blur-sm cursor-pointer transition-colors"
            >
              <Avatar avatar={profile.avatar} name={profile.name} size="xs" vip={vipActive} />
              <Camera className="w-3.5 h-3.5" />
            </button>

            {/* Bottom-Right Ornate Blessing Widget (Matches Screenshot) */}
            <button
              type="button"
              onClick={() => setGiftWallOpen(true)}
              className="absolute bottom-9 right-3.5 z-10 inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-gradient-to-r from-[#2E1065]/80 via-[#4C1D95]/75 to-[#1E1B4B]/85 border border-[#C4B5FD]/55 backdrop-blur-md shadow-lg cursor-pointer hover:brightness-110 transition-all"
            >
              <BlessingWreathSvg />
              <div className="text-left leading-tight pr-1">
                <p className="text-[10px] font-medium text-[#E9D5FF]">Blessing</p>
                <p className="font-mono text-sm font-extrabold text-white tabular-nums">
                  {blessingScore.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-full ring-2 ring-[#BAE6FD]">
                <Avatar avatar={profile.avatar} name={profile.name} size="sm" />
              </div>
            </button>
          </section>

          {/* Overlapping Rounded-Top Pure White Identity Sheet */}
          <div className="relative z-20 -mt-7 rounded-t-[28px] bg-white px-5 pt-5 pb-8 lg:px-8 lg:pt-7">
            <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_1fr] gap-7 lg:gap-10 items-start">
              {/* LEFT COLUMN: Identity, Badges, Gift Wall, Signature */}
              <div className="space-y-5 min-w-0">
                {/* Identity Header */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] flex items-center gap-2 min-w-0">
                      <span className="truncate">{profile.name}</span>
                      {vipActive && <VipBadgeCrest level={profile.vipLevel ?? 1} size="md" />}
                    </h1>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>

                  {/* Gender · Level · Charm Diamond · Country */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      {profile.gender === 'male' && (
                        <span className="text-[#0EA5E9] text-sm font-extrabold" aria-label="Male">
                          ♂
                        </span>
                      )}
                      {profile.gender === 'female' && (
                        <span className="text-[#EC4899] text-sm font-extrabold" aria-label="Female">
                          ♀
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#FB923C] to-[#F97316] text-white text-[11px] font-extrabold tabular-nums">
                        Lv.{playerLevel}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#22D3EE] to-[#0EA5E9] text-white text-[11px] font-extrabold tabular-nums">
                        <Diamond className="w-3 h-3 fill-white/30" />
                        <span>{charmTier.level}</span>
                        <span className="font-mono" title={`${charmPoints.toLocaleString('en-IN')} charm`}>
                          {formatCharmCompact(charmPoints)}
                        </span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
                    >
                      <span className="text-base leading-none">{countryMeta.flag}</span>
                      <span>{countryMeta.name}</span>
                    </button>
                  </div>

                  {/* Copyable Player ID */}
                  <div className="flex items-center gap-2 text-xs text-[#64748B]">
                    <button
                      type="button"
                      onClick={() => void handleCopyId()}
                      className="inline-flex items-center gap-1.5 font-mono text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      <span>ID: {profile.id}</span>
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Honor Hex Badges + Role Tag */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <HonorHexBadge variant="home" active={true} />
                    <HonorHexBadge variant="mic" active={profile.gameWins > 0 || charmPoints >= 10} />
                    <HonorHexBadge variant="heart" active={charmPoints >= 50 || vipActive} />
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r ${roleMeta.gradient} text-white text-xs font-bold shadow-sm cursor-pointer whitespace-nowrap`}
                    >
                      <span>{roleMeta.emoji}</span>
                      <span>{roleMeta.label}</span>
                    </button>
                  </div>
                </div>

                {/* Compact Wallet / VIP Action Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onOpenCoins}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    <span className="font-mono tabular-nums">{formatCoinsCompact(profile.coins)}</span>
                    <span className="text-amber-600">+ Buy</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenVip}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-[#FDE68A] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>{vipActive ? `${getVipLabel(profile.vipLevel, true)} Active` : 'Buy VIP'}</span>
                  </button>
                  {bonusAvailable && (
                    <button
                      type="button"
                      onClick={handleClaimBonus}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#EA580C] hover:brightness-110 text-white text-xs font-bold cursor-pointer whitespace-nowrap transition-all"
                    >
                      <span>Claim +{dailyBonusAmount.toLocaleString('en-IN')}</span>
                    </button>
                  )}
                </div>

                {/* Gift Wall Banner Card (Exact Plum-Maroon Screenshot Style) */}
                <section className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setGiftWallOpen(true)}
                    className="w-full flex items-center justify-between text-left group cursor-pointer"
                  >
                    <h2 className="font-display text-lg font-extrabold text-[#0F172A]">Gift Wall</h2>
                    <ChevronRight className="w-5 h-5 text-[#94A3B8] group-hover:text-[#0F172A] transition-colors" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setGiftWallOpen(true)}
                    className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-r from-[#361627] via-[#54223B] to-[#2B1120] p-4 sm:p-5 text-white flex items-center justify-between gap-4 shadow-md cursor-pointer hover:brightness-105 transition-all"
                  >
                    {/* Subtle gold hanging sparkle strings */}
                    <svg
                      className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
                      viewBox="0 0 360 110"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path d="M0 18 Q90 48 180 18 T360 18" fill="none" stroke="#FDE68A" strokeWidth="1" />
                      <line x1="80" y1="0" x2="80" y2="38" stroke="#FDE68A" strokeWidth="0.8" />
                      <line x1="250" y1="0" x2="250" y2="42" stroke="#FDE68A" strokeWidth="0.8" />
                      <circle cx="80" cy="40" r="2.2" fill="#FDE68A" />
                      <circle cx="250" cy="44" r="2.2" fill="#FDE68A" />
                      <circle cx="310" cy="24" r="1.8" fill="#F9A8D4" />
                    </svg>

                    {/* Featured Gift Showcase Tile */}
                    <div className="relative z-10 w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl bg-white shadow-lg flex items-center justify-center shrink-0">
                      <span className="text-3xl" role="img" aria-label="Featured gift">
                        🏎️
                      </span>
                    </div>

                    {/* Two clean numeric stat columns */}
                    <div className="relative z-10 flex-1 grid grid-cols-2 divide-x divide-white/15 text-center">
                      <div className="px-2">
                        <p className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums">
                          {giftCount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-xs text-white/75 mt-0.5">Gift</p>
                      </div>
                      <div className="px-2">
                        <p
                          className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums"
                          title={`${charmPoints.toLocaleString('en-IN')} charm`}
                        >
                          {formatCharmCompact(charmPoints)}
                        </p>
                        <p className="text-xs text-white/75 mt-0.5">Star</p>
                      </div>
                    </div>
                  </button>
                </section>

                {/* Signature Section */}
                <section className="space-y-2 pt-2">
                  <h2 className="font-display text-lg font-extrabold text-[#0F172A]">Signature</h2>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    {profile.bio || 'Tap Edit to write your signature.'}
                  </p>
                  <div className="h-[2px] w-full rounded-full bg-gradient-to-r from-[#FDA4AF] via-[#E2E8F0] to-[#7DD3FC] opacity-75 pt-0" />
                </section>
              </div>

              {/* RIGHT COLUMN: Moments, BFF, Guard */}
              <div className="space-y-6 min-w-0">
                {/* Moments Photo Strip */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                      <span>Moments</span>
                      <span className="text-sm font-bold text-[#64748B] tabular-nums">
                        {moments.length}
                      </span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => momentInputRef.current?.click()}
                      disabled={momentUploading}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0EA5E9] hover:text-[#0284C7] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{momentUploading ? 'Adding...' : 'Add'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 overflow-x-auto chime-scroll pb-1">
                    {moments.map((moment) => (
                      <button
                        key={moment.id}
                        type="button"
                        onClick={() => setActiveMoment(moment)}
                        className="relative w-[78px] h-[78px] sm:w-[88px] sm:h-[88px] rounded-2xl overflow-hidden bg-slate-100 shrink-0 cursor-pointer ring-1 ring-slate-200 hover:ring-[#0EA5E9] transition-all"
                      >
                        <img
                          src={moment.imageDataUrl}
                          alt={moment.caption || 'Profile moment'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}

                    {moments.length < MAX_MOMENTS && (
                      <button
                        type="button"
                        onClick={() => momentInputRef.current?.click()}
                        disabled={momentUploading}
                        aria-label="Upload new moment photo"
                        className="w-[78px] h-[78px] sm:w-[88px] sm:h-[88px] rounded-2xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border-2 border-dashed border-slate-200 text-[#64748B] flex flex-col items-center justify-center gap-1 shrink-0 cursor-pointer transition-colors"
                      >
                        <Plus className="w-5 h-5" />
                        <span className="text-[10px] font-bold">Post</span>
                      </button>
                    )}

                    {moments.length === 0 && (
                      <div className="pl-2 min-w-0">
                        <p className="text-xs font-semibold text-[#475569]">Share your moments</p>
                        <p className="text-[11px] text-[#94A3B8]">Upload up to {MAX_MOMENTS} photos</p>
                      </div>
                    )}
                  </div>
                </section>

                {/* BFF Relationship Cards (Real Friends) */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-extrabold text-[#0F172A] flex items-center gap-1.5">
                      <span>BFF</span>
                      <Heart className="w-4 h-4 fill-[#FB7185] text-[#FB7185]" />
                      <span className="text-sm font-bold text-[#FB7185] tabular-nums">
                        {friends.length}
                      </span>
                    </h2>
                    {onOpenAddFriend && (
                      <button
                        type="button"
                        onClick={onOpenAddFriend}
                        className="text-xs font-bold text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>Manage</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {bffCards.length === 0 ? (
                    <div className="rounded-2xl bg-[#FFF1F5] border border-[#FECDD3] p-5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#881337]">Add your BFFs</p>
                        <p className="text-xs text-[#9F1239] mt-0.5">
                          Friends you add appear here with live level cards.
                        </p>
                      </div>
                      {onOpenAddFriend && (
                        <button
                          type="button"
                          onClick={onOpenAddFriend}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#EC4899] hover:bg-[#DB2777] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Add Friend</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      {bffCards.map((friend, idx) => {
                        const theme = bffCardThemes[idx % bffCardThemes.length];
                        const lv = Math.max(1, Math.min(4, 1 + Math.floor((friend.charm ?? 0) / 100)));
                        return (
                          <button
                            key={friend.userId}
                            type="button"
                            onClick={() =>
                              onOpenDirectChat?.({
                                userId: friend.userId,
                                name: friend.name,
                                avatar: friend.avatar,
                              })
                            }
                            className={`rounded-2xl bg-gradient-to-b ${theme.bg} p-2.5 sm:p-3 flex flex-col items-center gap-2 text-center cursor-pointer hover:brightness-95 transition-all min-w-0`}
                          >
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white ${theme.pill}`}
                            >
                              {theme.label} · LV{lv}
                            </span>
                            <BffEmblem slot={idx} />
                            <div className="flex flex-col items-center gap-1 min-w-0 w-full">
                              <div className="ring-2 ring-white rounded-full shadow-sm">
                                <Avatar
                                  avatar={friend.avatar}
                                  name={friend.name}
                                  size="sm"
                                  vip={isVipActive(friend.vipExpiresAt)}
                                />
                              </div>
                              <p className="text-[11px] font-bold text-[#1E293B] truncate w-full">
                                {friend.name}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Guard Avatar Row (Real Friends) */}
                <section className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <h2 className="font-display text-lg font-extrabold text-[#0F172A]">Guard</h2>
                  <div className="flex items-center gap-2">
                    {guardFriends.length > 0 ? (
                      <div className="flex items-center -space-x-2">
                        {guardFriends.map((f) => (
                          <button
                            key={f.userId}
                            type="button"
                            onClick={() =>
                              onOpenDirectChat?.({
                                userId: f.userId,
                                name: f.name,
                                avatar: f.avatar,
                              })
                            }
                            title={f.name}
                            className="rounded-full ring-2 ring-white hover:z-10 cursor-pointer transition-transform hover:scale-105"
                          >
                            <Avatar avatar={f.avatar} name={f.name} size="sm" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-[#94A3B8]">No guards yet</span>
                    )}
                    {onOpenAddFriend && (
                      <button
                        type="button"
                        onClick={onOpenAddFriend}
                        aria-label="Manage guards and friends"
                        className="w-8 h-8 rounded-full hover:bg-slate-100 text-[#94A3B8] flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* === Moment Lightbox Modal === */}
      {activeMoment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Moment preview"
          onClick={() => setActiveMoment(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white overflow-hidden shadow-2xl animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-[#0F172A] aspect-square">
              <img
                src={activeMoment.imageDataUrl}
                alt={activeMoment.caption || 'Moment'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setActiveMoment(null)}
                aria-label="Close moment preview"
                className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <span className="text-xs text-[#64748B] tabular-nums">
                {new Date(activeMoment.createdAt).toLocaleDateString()}
              </span>
              <button
                type="button"
                onClick={() => handleDeleteMoment(activeMoment.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === Gift Wall & VIP 1-10 Sheet === */}
      {giftWallOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Gift Wall and VIP Levels"
          onClick={() => setGiftWallOpen(false)}
        >
          <div
            className="w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto chime-scroll rounded-t-3xl sm:rounded-3xl bg-[#111322] text-white border border-white/10 p-5 sm:p-6 space-y-5 animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-white/20 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Heart className="w-5 h-5 fill-[#EC4899] text-[#EC4899]" />
                <span>Gift Wall &amp; Charm</span>
              </h2>
              <button
                type="button"
                onClick={() => setGiftWallOpen(false)}
                aria-label="Close Gift Wall"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-white/6 p-3">
                <p className="font-mono text-xl font-extrabold tabular-nums">
                  {giftCount.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-white/65">Gifts</p>
              </div>
              <div className="rounded-2xl bg-white/6 p-3">
                <p
                  className="font-mono text-xl font-extrabold text-[#F9A8D4] tabular-nums"
                  title={`${charmPoints.toLocaleString('en-IN')} charm`}
                >
                  {formatCharmCompact(charmPoints)}
                </p>
                <p className="text-[11px] text-white/65">Charm / Star</p>
              </div>
              <div className="rounded-2xl bg-white/6 p-3">
                <p className="font-mono text-xl font-extrabold text-[#FDE68A] tabular-nums">
                  {blessingScore.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-white/65">Blessing</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/6 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>
                  Charm Lv.{charmTier.level} · {charmTier.title}
                </span>
                <span className="text-white/70 tabular-nums">
                  {charmTier.nextCharm
                    ? `${formatCharmCompact(charmTier.nextCharm - charmPoints)} to Lv.${charmTier.level + 1}`
                    : 'Max level'}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-black/40 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#EC4899] to-[#FFB020]"
                  style={{ width: `${Math.max(4, charmProgress)}%` }}
                />
              </div>
            </div>

            <VipLevelsStrip currentLevel={vipActive ? profile.vipLevel ?? 1 : 0} />

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-xs text-white/70">
                {vipActive
                  ? `${getVipLabel(profile.vipLevel, true)} · ${formatVipRemaining(profile.vipExpiresAt)}`
                  : 'Upgrade to VIP for winged crests & bonus daily coins.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setGiftWallOpen(false);
                  onOpenVip();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#FFB020] hover:bg-[#FFC24D] text-[#101223] text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>{vipActive ? 'Extend VIP' : 'Buy VIP'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === Settings & Edit Profile Drawer (All Existing Tools Preserved) === */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Profile and Settings"
          onClick={() => {
            stopMicTest();
            setSettingsOpen(false);
          }}
        >
          <div
            className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto chime-scroll rounded-t-3xl sm:rounded-3xl bg-white text-[#1E293B] shadow-2xl animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-100 px-5 py-3.5">
              <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-2.5 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
                  Edit Profile &amp; Settings
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    stopMicTest();
                    setSettingsOpen(false);
                  }}
                  aria-label="Close settings"
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-[#0F172A] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              {/* Quick Shortcuts: Coins, Daily Bonus, VIP, Admin */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    stopMicTest();
                    setSettingsOpen(false);
                    onOpenCoins();
                  }}
                  className="flex flex-col items-center justify-center gap-1 p-3 min-h-[68px] rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                >
                  <Coins className="w-5 h-5 text-amber-500" />
                  <span>Buy Coins</span>
                </button>
                <button
                  type="button"
                  disabled={!bonusAvailable}
                  onClick={handleClaimBonus}
                  className={`flex flex-col items-center justify-center gap-1 p-3 min-h-[68px] rounded-2xl text-xs font-bold cursor-pointer ${
                    bonusAvailable
                      ? 'bg-orange-50 hover:bg-orange-100 text-orange-700'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-5 h-5" />
                  <span>{bonusAvailable ? `+${dailyBonusAmount} Bonus` : 'Claimed'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopMicTest();
                    setSettingsOpen(false);
                    onOpenVip();
                  }}
                  className="flex flex-col items-center justify-center gap-1 p-3 min-h-[68px] rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                >
                  <Crown className="w-5 h-5" />
                  <span>{vipActive ? 'Extend VIP' : 'VIP Store'}</span>
                </button>
                {onOpenAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      stopMicTest();
                      setSettingsOpen(false);
                      onOpenAdmin();
                    }}
                    className="flex flex-col items-center justify-center gap-1 p-3 min-h-[68px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <ShieldCheck className="w-5 h-5" />
                    <span>Admin Panel</span>
                  </button>
                )}
              </div>

              {/* Photo & Cover Upload Controls */}
              <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-slate-100">
                <Avatar avatar={avatar} name={name || profile.name} size="lg" vip={vipActive} />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={photoUploading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{photoUploading ? 'Saving...' : 'Upload Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={coverUploading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{coverUploading ? 'Saving...' : 'Cover Photo'}</span>
                  </button>
                  {isCustomAvatarDataUrl(avatar) && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                {photoError && (
                  <p className="w-full text-xs text-rose-600 font-medium" role="alert">
                    {photoError}
                  </p>
                )}
              </div>

              {/* Edit Form */}
              <form onSubmit={handleSave} className="space-y-5">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-[#475569]">Preset avatars</span>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                    {AVATAR_OPTIONS.map((opt) => {
                      const selected = !isCustomAvatarDataUrl(avatar) && avatar === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setAvatar(opt.id);
                            setPhotoError('');
                          }}
                          aria-label={`Select ${opt.label} avatar`}
                          className={`relative p-1 rounded-full cursor-pointer flex items-center justify-center ${
                            selected ? 'ring-2 ring-[#0EA5E9] bg-sky-50' : 'ring-1 ring-slate-200'
                          }`}
                        >
                          <Avatar avatar={opt.id} name={name || profile.name} size="sm" />
                          {selected && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#0EA5E9] text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-name" className="block text-xs font-bold text-[#475569] mb-1.5">
                      Display name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      maxLength={28}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#0EA5E9]"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-country" className="block text-xs font-bold text-[#475569] mb-1.5">
                      Country
                    </label>
                    <select
                      id="profile-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#0EA5E9]"
                    >
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.flag} {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-gender" className="block text-xs font-bold text-[#475569] mb-1.5">
                      Gender badge
                    </label>
                    <select
                      id="profile-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value as ProfileGender)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#0EA5E9]"
                    >
                      <option value="unset">Hidden</option>
                      <option value="male">Male (♂)</option>
                      <option value="female">Female (♀)</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="profile-role" className="block text-xs font-bold text-[#475569] mb-1.5">
                      Profile tag
                    </label>
                    <select
                      id="profile-role"
                      value={roleTag}
                      onChange={(e) => setRoleTag(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#0EA5E9]"
                    >
                      {ROLE_TAG_OPTIONS.map((r) => (
                        <option key={r.label} value={r.label}>
                          {r.emoji} {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="profile-bio" className="block text-xs font-bold text-[#475569] mb-1.5">
                    Signature
                  </label>
                  <textarea
                    id="profile-bio"
                    rows={2}
                    maxLength={120}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Write a short signature..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#0F172A] resize-none focus:outline-none focus:border-[#0EA5E9]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-6 py-2.5 min-h-[44px] rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-sm font-bold cursor-pointer transition-colors"
                  >
                    Save Profile
                  </button>
                </div>
              </form>

              {/* VIP 1-10 Strip inside Settings */}
              <div className="pt-4 border-t border-slate-100">
                <VipLevelsStrip currentLevel={vipActive ? profile.vipLevel ?? 1 : 0} />
              </div>

              {/* Live Microphone Check */}
              <section className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-[#0EA5E9]" />
                      <span>Microphone check</span>
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Test your mic input level before joining a voice stage.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleMicTest()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer ${
                      testingMic
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-white border border-slate-200 text-[#0F172A] hover:bg-slate-50'
                    }`}
                  >
                    {testingMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{testingMic ? 'Stop Test' : 'Test Mic'}</span>
                  </button>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-75"
                    style={{
                      width: `${Math.round(micLevel * 100)}%`,
                      background: micLevel > 0.65 ? '#EF4444' : '#10B981',
                    }}
                  />
                </div>
                {micError && (
                  <p className="text-xs text-rose-600 font-medium" role="alert">
                    {micError}
                  </p>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
