import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bot,
  Check,
  Coins,
  Crown,
  Eraser,
  Gift,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  MicOff,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminAuthStatus,
  AdminRoomRecord,
  AdminSnapshot,
  GiftDefinition,
  RoomBackdropId,
  RoomCategory,
} from '../../shared/types.ts';
import { MAX_COIN_ADJUST, VIP_LEVELS } from '../../shared/types.ts';
import { formatVipRemaining, isVipActive, processRoomBackgroundFile } from '../lib/media.ts';
import { Avatar } from './Avatar.tsx';
import { VipBadgeCrest } from './VipBadgeCrest.tsx';

type AdminSection = 'overview' | 'rooms' | 'vip' | 'gifts' | 'coins' | 'moderation';

interface AdminPanelViewProps {
  currentUserId?: string;
  onToast: (message: string) => void;
  onEnterRoom: (roomId: string) => void;
}

const ROOM_CATEGORIES: RoomCategory[] = [
  'Hangout',
  'Karaoke',
  'Party Games',
  'Late Night',
  'Study & Chill',
];

const BACKDROPS: Array<{ id: RoomBackdropId; label: string }> = [
  { id: 'lounge', label: 'Twilight Rooftop' },
  { id: 'karaoke', label: 'Vinyl Studio' },
  { id: 'games', label: 'Game Lounge' },
  { id: 'chill', label: 'Rainy Window' },
];

const GIFT_EMOJI_SUGGESTIONS = ['💎', '🚀', '🎂', '🏆', '💐', '🎸', '🥂', '🪄', '🦄', '🌟', '🔥', '👑'];
const GIFT_COLOR_SWATCHES = ['#F5A623', '#F25C69', '#2ECC8F', '#64A8FF', '#C287FF', '#FFD166', '#D69E72', '#FF8566'];

const NAV_SECTIONS: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'rooms', label: 'Voice Rooms', icon: Radio },
  { id: 'vip', label: 'VIP Members', icon: Crown },
  { id: 'gifts', label: 'Custom Gifts', icon: Gift },
  { id: 'coins', label: 'Coins & Users', icon: Coins },
  { id: 'moderation', label: 'Moderation', icon: ShieldCheck },
];

function gameLabel(game: AdminRoomRecord['activeGame']): string {
  if (game === 'bingo') return 'Bingo';
  if (game === 'jackaroo') return 'Jackaroo';
  if (game === 'ludo') return 'Ludo';
  if (game === 'draw') return 'Draw & Guess';
  if (game === 'emoji_quiz') return 'Emoji Quiz';
  if (game === 'dice') return 'Lucky Dice';
  return 'Voice only';
}

export function AdminPanelView({ currentUserId, onToast, onEnterRoom }: AdminPanelViewProps) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  // Session token stays strictly in React memory (never persisted in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [section, setSection] = useState<AdminSection>('overview');
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [lastError, setLastError] = useState('');

  // Search / filters
  const [roomSearch, setRoomSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'banned'>('all');

  // Overview announcements
  const [announceText, setAnnounceText] = useState('');
  const [announceTargetRoomId, setAnnounceTargetRoomId] = useState('');

  // Voice Room Inspector & Edit Modal
  const [inspectedRoomId, setInspectedRoomId] = useState<string | null>(null);
  const [editingRoom, setEditingRoom] = useState<AdminRoomRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editCategory, setEditCategory] = useState<RoomCategory>('Hangout');
  const [editBackdrop, setEditBackdrop] = useState<RoomBackdropId>('lounge');
  const [editCustomBackdrop, setEditCustomBackdrop] = useState<string | null>(null);
  const [editBgUploading, setEditBgUploading] = useState(false);
  const editBgInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmCloseRoomId, setConfirmCloseRoomId] = useState<string | null>(null);

  // VIP Settings State
  const [vipUpiInput, setVipUpiInput] = useState('');
  const [vipNoteInput, setVipNoteInput] = useState('');

  // Custom Gift Creation & Edit
  const [giftName, setGiftName] = useState('');
  const [giftEmoji, setGiftEmoji] = useState('💎');
  const [giftPrice, setGiftPrice] = useState('150');
  const [giftAccent, setGiftAccent] = useState('#F5A623');
  const [giftTier, setGiftTier] = useState<GiftDefinition['tier']>('premium');
  const [editingGift, setEditingGift] = useState<GiftDefinition | null>(null);

  // Custom Coins Management
  const [defaultCoinsInput, setDefaultCoinsInput] = useState('500');
  const [coinTarget, setCoinTarget] = useState<{ userId: string; name: string; current: number } | null>(null);
  const [coinMode, setCoinMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [coinAmount, setCoinAmount] = useState('250');
  const [coinNote, setCoinNote] = useState('');

  // Ban Modal
  const [banTarget, setBanTarget] = useState<{ userId: string; name: string } | null>(null);
  const [banReason, setBanReason] = useState('');

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      if (res.ok) {
        const data = (await res.json()) as AdminAuthStatus;
        setAuthStatus(data);
      }
    } catch {
      setLastError('Could not reach admin server.');
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const adminFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      if (!token) throw new Error('Not signed in.');
      const res = await fetch(path, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(init?.headers ?? {}),
        },
      });
      if (res.status === 401) {
        setToken(null);
        setSnapshot(null);
        setAuthError('Your admin session expired. Please sign in again.');
        throw new Error('Unauthorized');
      }
      return res;
    },
    [token],
  );

  const applySnapshot = useCallback((data: AdminSnapshot) => {
    setSnapshot(data);
    setDefaultCoinsInput(String(data.settings.defaultStartingCoins));
    setVipUpiInput((prev) => (prev === '' ? data.vipSettings.upiId : prev));
    setVipNoteInput((prev) => (prev === '' ? data.vipSettings.paymentNote : prev));
  }, []);

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoadingSnapshot(true);
      try {
        const res = await adminFetch('/api/admin/snapshot', { method: 'GET' });
        if (res.ok) {
          const data = (await res.json()) as AdminSnapshot;
          applySnapshot(data);
          setLastError('');
        }
      } catch {
        if (!silent) setLastError('Failed to load live metrics.');
      } finally {
        if (!silent) setLoadingSnapshot(false);
      }
    },
    [token, adminFetch, applySnapshot],
  );

  useEffect(() => {
    if (!token) return;
    void loadSnapshot(false);
    const id = window.setInterval(() => {
      void loadSnapshot(true);
    }, 4000);
    return () => window.clearInterval(id);
  }, [token, loadSnapshot]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!authStatus) return;

    if (authStatus.needsSetup) {
      if (passcode.trim().length < 8) {
        setAuthError('Choose a passcode with at least 8 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setAuthError('Passcodes do not match.');
        return;
      }
    } else if (!passcode.trim()) {
      setAuthError('Enter the admin passcode.');
      return;
    }

    setAuthLoading(true);
    try {
      const endpoint = authStatus.needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error ?? 'Authentication failed.');
        return;
      }
      setToken(data.token);
      setPasscode('');
      setConfirmPasscode('');
      await fetchStatus();
      onToast(authStatus.needsSetup ? 'Admin passcode created.' : 'Signed into Admin Panel.');
    } catch {
      setAuthError('Network error. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    setToken(null);
    setSnapshot(null);
    setPasscode('');
    setConfirmPasscode('');
    onToast('Signed out of Admin Panel.');
  };

  // --- Shared Admin Action Helper ---
  const runAction = async (
    path: string,
    init: RequestInit,
    successMsg: string,
    fallbackErr = 'Action failed.',
  ): Promise<boolean> => {
    try {
      const res = await adminFetch(path, init);
      const data = (await res.json()) as { snapshot?: AdminSnapshot; error?: string };
      if (!res.ok) {
        onToast(data.error ?? fallbackErr);
        return false;
      }
      if (data.snapshot) applySnapshot(data.snapshot);
      onToast(successMsg);
      return true;
    } catch {
      onToast(fallbackErr);
      return false;
    }
  };

  const handleAnnounce = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = announceText.trim();
    if (!msg) return;
    const ok = await runAction(
      '/api/admin/announce',
      {
        method: 'POST',
        body: JSON.stringify({ message: msg, roomId: announceTargetRoomId || undefined }),
      },
      announceTargetRoomId ? 'Sent announcement to room.' : 'Broadcast sent to all rooms.',
      'Could not send announcement.',
    );
    if (ok) setAnnounceText('');
  };

  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(giftPrice);
    if (!giftName.trim() || !giftEmoji.trim() || !Number.isFinite(priceNum) || priceNum < 1) {
      onToast('Enter a valid gift name, emoji, and price.');
      return;
    }
    const ok = await runAction(
      '/api/admin/gifts',
      {
        method: 'POST',
        body: JSON.stringify({
          name: giftName.trim(),
          emoji: giftEmoji.trim(),
          price: Math.round(priceNum),
          accent: giftAccent,
          tier: giftTier,
        }),
      },
      `Added custom gift "${giftName.trim()}" live to all rooms.`,
      'Could not add custom gift.',
    );
    if (ok) {
      setGiftName('');
      setGiftPrice('150');
    }
  };

  const handleSaveGiftEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGift) return;
    const ok = await runAction(
      `/api/admin/gifts/${encodeURIComponent(editingGift.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingGift.name,
          emoji: editingGift.emoji,
          price: editingGift.price,
          accent: editingGift.accent,
          tier: editingGift.tier,
        }),
      },
      `Updated gift "${editingGift.name}".`,
      'Could not update gift.',
    );
    if (ok) setEditingGift(null);
  };

  const handleSaveDefaultCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.round(Number(defaultCoinsInput));
    if (!Number.isFinite(val) || val < 0) {
      onToast('Enter a valid non-negative coin amount.');
      return;
    }
    await runAction(
      '/api/admin/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({ defaultStartingCoins: val }),
      },
      `Default starting coins set to ${val}.`,
      'Could not save starting coins.',
    );
  };

  const handleSubmitCustomCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinTarget) return;
    const amountNum = Math.round(Number(coinAmount));
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      onToast('Enter a valid non-negative amount.');
      return;
    }
    const ok = await runAction(
      `/api/admin/users/${encodeURIComponent(coinTarget.userId)}/coins`,
      {
        method: 'POST',
        body: JSON.stringify({
          mode: coinMode,
          amount: amountNum,
          note: coinNote.trim() || undefined,
        }),
      },
      `Updated coin wallet for ${coinTarget.name}.`,
      'Could not update coins.',
    );
    if (ok) {
      setCoinTarget(null);
      setCoinNote('');
    }
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    const ok = await runAction(
      `/api/admin/users/${encodeURIComponent(banTarget.userId)}/ban`,
      {
        method: 'POST',
        body: JSON.stringify({ reason: banReason.trim() || 'Restricted by administrator' }),
      },
      `${banTarget.name} has been restricted.`,
      'Could not ban user.',
    );
    if (ok) {
      setBanTarget(null);
      setBanReason('');
    }
  };

  const openEditRoom = (room: AdminRoomRecord) => {
    setEditingRoom(room);
    setEditTitle(room.title);
    setEditTopic(room.topic);
    setEditCategory(room.category);
    setEditBackdrop(room.backdrop);
    setEditCustomBackdrop(room.customBackdrop ?? null);
  };

  const handleSaveRoomEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom || !editTitle.trim()) return;
    const ok = await runAction(
      `/api/admin/rooms/${encodeURIComponent(editingRoom.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          topic: editTopic.trim(),
          category: editCategory,
          backdrop: editBackdrop,
          customBackdrop: editCustomBackdrop,
        }),
      },
      'Room details saved.',
      'Could not update room.',
    );
    if (ok) setEditingRoom(null);
  };

  const handleSaveVipSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      '/api/admin/vip/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({
          upiId: vipUpiInput.trim(),
          paymentNote: vipNoteInput.trim(),
        }),
      },
      'VIP payment settings saved.',
      'Could not save VIP settings.',
    );
  };

  const inspectedRoom = useMemo(() => {
    if (!snapshot || !inspectedRoomId) return null;
    return snapshot.rooms.find((r) => r.id === inspectedRoomId) ?? null;
  }, [snapshot, inspectedRoomId]);

  const filteredRooms = useMemo(() => {
    if (!snapshot) return [];
    const q = roomSearch.trim().replace(/^#/, '').toLowerCase();
    return snapshot.rooms.filter((r) => {
      if (!q) return true;
      return (
        r.roomCode.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.topic.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q)
      );
    });
  }, [snapshot, roomSearch]);

  const filteredUsers = useMemo(() => {
    if (!snapshot) return [];
    const q = userSearch.trim().toLowerCase();
    return snapshot.users
      .filter((u) => {
        if (userFilter === 'online' && !u.online) return false;
        if (userFilter === 'banned' && !u.isBanned) return false;
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.userId.toLowerCase().includes(q) ||
          (u.currentRoomTitle ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aSelf = currentUserId && a.userId === currentUserId ? 1 : 0;
        const bSelf = currentUserId && b.userId === currentUserId ? 1 : 0;
        return bSelf - aSelf;
      });
  }, [snapshot, userSearch, userFilter, currentUserId]);

  // --- Unauthenticated Gate ---
  if (!token) {
    const isSetup = authStatus?.needsSetup ?? false;
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20 pb-28 md:pb-20">
        <div className="rounded-2xl bg-[#1C1A23] border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-[#F5A623]/15 text-[#F5A623] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#F7F5F2]">
              {isSetup ? 'Set up admin access' : 'Admin sign in'}
            </h1>
            <p className="text-sm text-[#A6A1B0] leading-relaxed">
              {isSetup
                ? 'Create an admin passcode to unlock voice room seat controls, custom gifts, coin wallets, and moderation.'
                : 'Enter your admin passcode to manage voice rooms, custom gifts, coin balances, and moderation.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-passcode" className="block text-sm font-medium text-[#F7F5F2] mb-2">
                {isSetup ? 'New admin passcode' : 'Admin passcode'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={isSetup ? 'At least 8 characters' : 'Enter passcode'}
                className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F5A623]"
              />
            </div>

            {isSetup && (
              <div>
                <label htmlFor="admin-passcode-confirm" className="block text-sm font-medium text-[#F7F5F2] mb-2">
                  Confirm passcode
                </label>
                <input
                  id="admin-passcode-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F5A623]"
                />
              </div>
            )}

            {authError && (
              <p className="text-sm text-[#FF858F]" role="alert">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading || !authStatus}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {authLoading ? 'Verifying...' : isSetup ? 'Save & Open Console' : 'Sign In'}
            </button>
          </form>

          {isSetup && (
            <p className="text-xs text-[#787384] leading-relaxed">
              You can also set <span className="font-mono text-[#A6A1B0]">ADMIN_PASSCODE</span> in Settings &rarr; Secrets before deploying.
            </p>
          )}
        </div>
      </div>
    );
  }

  const stats = snapshot?.stats;

  // --- Authenticated Admin Console ---
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 lg:gap-8 items-start">
        {/* Console Sidebar */}
        <aside className="rounded-2xl bg-[#1C1A23] border border-white/8 p-3 lg:sticky lg:top-24 space-y-4">
          <div className="px-3 pt-2 hidden lg:block">
            <p className="font-display text-sm font-bold text-[#F7F5F2]">Admin Console</p>
            <p className="text-xs text-[#787384] mt-0.5">Rooms, gifts &amp; coins</p>
          </div>

          <nav aria-label="Admin sections" className="flex lg:flex-col gap-1 overflow-x-auto chime-scroll">
            {NAV_SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2B2736] text-[#F7F5F2]'
                      : 'text-[#A6A1B0] hover:text-[#F7F5F2] hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#F5A623]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block pt-3 border-t border-white/8 space-y-1">
            <button
              type="button"
              onClick={() => void loadSnapshot(false)}
              className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-[#A6A1B0] hover:text-[#F7F5F2] hover:bg-white/5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSnapshot ? 'animate-spin' : ''}`} />
              <span>Refresh data</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-[#FF858F] hover:bg-[#F25C69]/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        {/* Main Console Workspace */}
        <div className="min-w-0 space-y-6">
          {/* Breadcrumb & Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#A6A1B0]">
                Admin <span aria-hidden="true">/</span>{' '}
                <span className="text-[#F7F5F2]">
                  {NAV_SECTIONS.find((s) => s.id === section)?.label}
                </span>
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F7F5F2] mt-1">
                {section === 'overview' && 'Platform overview'}
                {section === 'rooms' && 'Voice room admin'}
                {section === 'vip' && 'VIP memberships & orders'}
                {section === 'gifts' && 'Custom gifts catalog'}
                {section === 'coins' && 'Coins & user wallets'}
                {section === 'moderation' && 'Restrictions & audit log'}
              </h1>
            </div>

            <div className="flex items-center gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => void loadSnapshot(false)}
                aria-label="Refresh data"
                className="w-10 h-10 rounded-xl bg-[#1C1A23] border border-white/10 text-[#F7F5F2] flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loadingSnapshot ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="px-3 h-10 rounded-xl bg-[#1C1A23] border border-white/10 text-xs font-medium text-[#FF858F] cursor-pointer whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          </div>

          {lastError && (
            <div className="rounded-xl bg-[#F25C69]/12 border border-[#F25C69]/30 px-4 py-3 text-sm text-[#FF9BA3]">
              {lastError}
            </div>
          )}

          {/* 1. OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Active rooms', value: stats?.totalRooms ?? 0, sub: `${stats?.activeGames ?? 0} running games` },
                  { label: 'Users online', value: stats?.onlineUsers ?? 0, sub: `${stats?.activeSpeakers ?? 0} on mic seats` },
                  { label: 'Active VIPs', value: stats?.activeVipCount ?? 0, sub: `${stats?.pendingVipOrders ?? 0} pending VIP · ${stats?.pendingCoinOrders ?? 0} coin req` },
                  { label: 'Custom gifts', value: snapshot?.gifts.length ?? 0, sub: `${stats?.totalGiftVolume ?? 0} coins sent` },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-2xl bg-[#1C1A23] border border-white/8 p-5 space-y-1.5"
                  >
                    <p className="text-xs font-medium text-[#A6A1B0]">{kpi.label}</p>
                    <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#F7F5F2] tabular-nums">
                      {kpi.value}
                    </p>
                    <p className="text-xs text-[#787384] tabular-nums">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              {/* Announcement Composer */}
              <form
                onSubmit={handleAnnounce}
                className="rounded-2xl bg-[#1C1A23] border border-white/8 p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#F5A623]" />
                  <h2 className="font-display text-base font-bold text-[#F7F5F2]">
                    Broadcast announcement
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-3">
                  <input
                    type="text"
                    maxLength={220}
                    value={announceText}
                    onChange={(e) => setAnnounceText(e.target.value)}
                    placeholder="Write a system notice to post in room chat..."
                    className="h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F5A623]"
                  />
                  <select
                    value={announceTargetRoomId}
                    onChange={(e) => setAnnounceTargetRoomId(e.target.value)}
                    aria-label="Target room"
                    className="h-11 px-3 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] focus:border-[#F5A623]"
                  >
                    <option value="">All active rooms</option>
                    {snapshot?.rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Send Notice
                  </button>
                </div>
              </form>

              {/* Quick Shortcuts */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setSection('rooms')}
                  className="p-5 rounded-2xl bg-[#1C1A23] border border-white/8 hover:border-white/20 text-left space-y-1.5 cursor-pointer transition-colors"
                >
                  <p className="font-display text-sm font-bold text-[#F7F5F2]">Manage room seats</p>
                  <p className="text-xs text-[#A6A1B0]">Lock, clear, mute, or edit any of the 9 stage seats live.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('gifts')}
                  className="p-5 rounded-2xl bg-[#1C1A23] border border-white/8 hover:border-white/20 text-left space-y-1.5 cursor-pointer transition-colors"
                >
                  <p className="font-display text-sm font-bold text-[#F7F5F2]">Add custom gifts</p>
                  <p className="text-xs text-[#A6A1B0]">Create new emoji gifts with custom prices pushed instantly to all rooms.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('coins')}
                  className="p-5 rounded-2xl bg-[#1C1A23] border border-white/8 hover:border-white/20 text-left space-y-1.5 cursor-pointer transition-colors"
                >
                  <p className="font-display text-sm font-bold text-[#F7F5F2]">Adjust user coins</p>
                  <p className="text-xs text-[#A6A1B0]">Grant, deduct, or set custom wallet balances and default signup coins.</p>
                </button>
              </div>
            </div>
          )}

          {/* 2. VOICE ROOM ADMIN */}
          {section === 'rooms' && (
            <div className="space-y-6">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-[#787384] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="Search by Room ID, title, or host"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#1C1A23] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F5A623]"
                />
              </div>

              <div className="rounded-2xl bg-[#1C1A23] border border-white/8 overflow-x-auto chime-scroll">
                <table className="w-full text-left text-sm min-w-[780px]">
                  <thead className="border-b border-white/8 text-xs font-medium text-[#A6A1B0]">
                    <tr>
                      <th className="px-5 py-3">Room</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3 text-right">Seats</th>
                      <th className="px-4 py-3 text-right">Msgs</th>
                      <th className="px-5 py-3 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {filteredRooms.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-[#A6A1B0]">
                          No rooms match your search.
                        </td>
                      </tr>
                    ) : (
                      filteredRooms.map((room) => (
                        <tr
                          key={room.id}
                          className={`hover:bg-white/[0.03] transition-colors ${
                            inspectedRoomId === room.id ? 'bg-[#F5A623]/[0.06]' : ''
                          }`}
                        >
                          <td className="px-5 py-3.5 max-w-[260px]">
                            <button
                              type="button"
                              onClick={() => onEnterRoom(room.id)}
                              className="font-semibold text-[#F7F5F2] hover:text-[#F5A623] text-left truncate block max-w-full cursor-pointer"
                            >
                              {room.title}
                              {room.isPinned ? ' (Pinned)' : ''}
                            </button>
                            <p className="text-xs text-[#787384] truncate">
                              <span className="font-mono text-[#F5A623]">ID: {room.roomCode}</span> · Host: {room.hostName}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#D6D1E0] whitespace-nowrap">
                            {room.category}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#A6A1B0] whitespace-nowrap">
                            {gameLabel(room.activeGame)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#F7F5F2]">
                            {room.speakerCount}/10 · {room.lockedSeats} locked
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#A6A1B0]">
                            {room.messageCount}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="Manage seats"
                                onClick={() =>
                                  setInspectedRoomId((prev) => (prev === room.id ? null : room.id))
                                }
                                className={`h-9 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                  inspectedRoomId === room.id
                                    ? 'bg-[#F5A623] text-[#131218]'
                                    : 'bg-white/6 hover:bg-white/12 text-[#F5A623]'
                                }`}
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                Seats
                              </button>
                              <button
                                type="button"
                                title={room.isPinned ? 'Unpin room' : 'Pin room'}
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/rooms/${encodeURIComponent(room.id)}`,
                                    { method: 'PATCH', body: JSON.stringify({ isPinned: !room.isPinned }) },
                                    room.isPinned ? 'Room unpinned.' : 'Room pinned to featured slot.',
                                  )
                                }
                                className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#F5A623] flex items-center justify-center cursor-pointer"
                              >
                                {room.isPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                              </button>
                              <button
                                type="button"
                                title="Edit room"
                                onClick={() => openEditRoom(room)}
                                className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#F7F5F2] flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                title="Clear chat"
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/rooms/${encodeURIComponent(room.id)}/clear-chat`,
                                    { method: 'POST' },
                                    'Room chat cleared.',
                                  )
                                }
                                className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#A6A1B0] hover:text-[#F7F5F2] flex items-center justify-center cursor-pointer"
                              >
                                <Eraser className="w-4 h-4" />
                              </button>
                              {room.activeGame !== 'none' && (
                                <button
                                  type="button"
                                  title="Reset active game"
                                  onClick={() =>
                                    void runAction(
                                      `/api/admin/rooms/${encodeURIComponent(room.id)}/reset-game`,
                                      { method: 'POST' },
                                      'Active game reset.',
                                    )
                                  }
                                  className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#F5A623] flex items-center justify-center cursor-pointer"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              )}
                              {confirmCloseRoomId === room.id ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await runAction(
                                      `/api/admin/rooms/${encodeURIComponent(room.id)}`,
                                      { method: 'DELETE', body: JSON.stringify({ reason: 'Closed by an administrator.' }) },
                                      'Room closed.',
                                    );
                                    if (ok) {
                                      setConfirmCloseRoomId(null);
                                      if (inspectedRoomId === room.id) setInspectedRoomId(null);
                                    }
                                  }}
                                  className="h-9 px-2.5 rounded-lg bg-[#F25C69] hover:bg-[#FF6E7B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Close room"
                                  onClick={() => setConfirmCloseRoomId(room.id)}
                                  className="w-9 h-9 rounded-lg bg-white/6 hover:bg-[#F25C69]/20 text-[#FF858F] flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Expanded Per-Room 9-Seat Admin Panel */}
              {inspectedRoom && (
                <section className="rounded-2xl bg-[#1C1A23] border border-[#F5A623]/30 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#F7F5F2]">
                        {inspectedRoom.title} — Seat Manager
                      </h2>
                      <p className="text-xs text-[#A6A1B0] mt-0.5 tabular-nums">
                        {inspectedRoom.speakerCount} speakers · {inspectedRoom.lockedSeats} locked · {inspectedRoom.participantCount} in room
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            `/api/admin/rooms/${encodeURIComponent(inspectedRoom.id)}/seats/bulk-lock`,
                            { method: 'POST', body: JSON.stringify({ locked: true }) },
                            'Locked all open seats.',
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-[#F7F5F2] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Lock Open Seats
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            `/api/admin/rooms/${encodeURIComponent(inspectedRoom.id)}/seats/bulk-lock`,
                            { method: 'POST', body: JSON.stringify({ locked: false }) },
                            'Unlocked all seats.',
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-[#F7F5F2] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Unlock All
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectedRoomId(null)}
                        aria-label="Close seat manager"
                        className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#A6A1B0] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {inspectedRoom.seats.map((seat) => {
                      const isRoomAdmin = seat.userId ? inspectedRoom.adminIds.includes(seat.userId) : false;
                      const isRoomHost = seat.userId === inspectedRoom.hostId;
                      return (
                      <div
                        key={seat.index}
                        className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl bg-[#131218] border border-white/8"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F7F5F2] truncate">
                            Seat {seat.index + 1}{' '}
                            {seat.index === 0 ? '(Host)' : seat.isBot ? '· Bot' : isRoomAdmin ? '· Admin' : ''}
                          </p>
                          <p className="text-[11px] text-[#A6A1B0] truncate">
                            {seat.userName
                              ? `${seat.userName}${seat.isForceMuted ? ' · Muted' : ''}`
                              : seat.locked
                                ? 'Locked'
                                : 'Open'}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {seat.userId && seat.isBot && (
                            <button
                              type="button"
                              title="Remove bot"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/rooms/${encodeURIComponent(inspectedRoom.id)}/bots/${encodeURIComponent(seat.userId!)}`,
                                  { method: 'DELETE' },
                                  `Removed bot ${seat.userName}.`,
                                )
                              }
                              className="w-8 h-8 rounded-lg bg-white/8 hover:bg-[#F25C69]/20 text-[#FF858F] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {seat.userId && !seat.isBot && (
                            <>
                              {!isRoomHost && (
                                <button
                                  type="button"
                                  title={isRoomAdmin ? 'Remove Room Admin' : 'Make Room Admin'}
                                  onClick={() =>
                                    void runAction(
                                      `/api/admin/rooms/${encodeURIComponent(inspectedRoom.id)}/admins/${encodeURIComponent(seat.userId!)}`,
                                      { method: 'POST', body: JSON.stringify({ isAdmin: !isRoomAdmin }) },
                                      isRoomAdmin
                                        ? `Removed Room Admin from ${seat.userName}.`
                                        : `Promoted ${seat.userName} to Room Admin.`,
                                    )
                                  }
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                                    isRoomAdmin
                                      ? 'bg-[#3B82F6]/25 text-[#64A8FF]'
                                      : 'bg-white/8 hover:bg-white/14 text-[#A6A1B0]'
                                  }`}
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title={seat.isForceMuted ? 'Unmute speaker' : 'Mute speaker'}
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/users/${encodeURIComponent(seat.userId!)}/moderate`,
                                    {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        action: seat.isForceMuted ? 'unmute' : 'mute',
                                      }),
                                    },
                                    seat.isForceMuted ? 'Speaker unmuted.' : 'Speaker muted.',
                                  )
                                }
                                className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/14 text-[#F5A623] flex items-center justify-center cursor-pointer"
                              >
                                <MicOff className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Kick from seat"
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/rooms/${encodeURIComponent(inspectedRoom.id)}/seats/${seat.index}/kick`,
                                    { method: 'POST' },
                                    `Cleared Seat ${seat.index + 1}.`,
                                  )
                                }
                                className="w-8 h-8 rounded-lg bg-white/8 hover:bg-[#F25C69]/20 text-[#FF858F] flex items-center justify-center cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            title={seat.locked ? 'Unlock seat' : 'Lock seat'}
                            onClick={() =>
                              void runAction(
                                `/api/admin/rooms/${encodeURIComponent(inspectedRoom.id)}/seats/${seat.index}/lock`,
                                { method: 'POST', body: JSON.stringify({ locked: !seat.locked }) },
                                seat.locked ? `Unlocked Seat ${seat.index + 1}.` : `Locked Seat ${seat.index + 1}.`,
                              )
                            }
                            className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/14 text-[#A6A1B0] hover:text-[#F7F5F2] flex items-center justify-center cursor-pointer"
                          >
                            {seat.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 2B. VIP MEMBERSHIPS & ORDERS */}
          {section === 'vip' && (
            <div className="space-y-6">
              {/* UPI / Payment Info */}
              <form
                onSubmit={handleSaveVipSettings}
                className="rounded-2xl bg-[#1C1A23] border border-white/8 p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#F7F5F2] flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#FFB020]" />
                    <span>UPI payment info (7d ₹50 · 30d ₹299)</span>
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-[260px_1fr_auto] gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">
                      UPI ID shown in VIP Store
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={vipUpiInput}
                      onChange={(e) => setVipUpiInput(e.target.value)}
                      placeholder="yourname@upi"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">
                      Instructions note
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={vipNoteInput}
                      onChange={(e) => setVipNoteInput(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Save UPI Info
                  </button>
                </div>
              </form>

              {/* VIP Requests Queue */}
              <div className="rounded-2xl bg-[#1C1A23] border border-white/8 overflow-hidden">
                <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#F7F5F2]">
                    VIP purchase requests ({snapshot?.vipOrders.length ?? 0})
                  </h2>
                  <span className="text-xs font-semibold text-[#F5A623] tabular-nums">
                    {stats?.pendingVipOrders ?? 0} pending
                  </span>
                </div>
                {!snapshot || snapshot.vipOrders.length === 0 ? (
                  <p className="p-6 text-sm text-[#A6A1B0]">
                    When players request 7 Days VIP (₹50) or 30 Days VIP (₹299), their requests appear here for approval.
                  </p>
                ) : (
                  <div className="divide-y divide-white/6">
                    {snapshot.vipOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F7F5F2]">
                            {ord.userName} · <span className="text-[#F5A623]">{ord.planName} (₹{ord.amountInr})</span>
                          </p>
                          <p className="text-xs text-[#A6A1B0] mt-0.5 tabular-nums">
                            {ord.upiRef ? `UTR/Ref: ${ord.upiRef}` : 'No ref entered'} · +{ord.bonusCoins} bonus coins ·{' '}
                            {new Date(ord.createdAt).toLocaleString()}
                          </p>
                        </div>

                        {ord.status === 'pending' ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/vip/orders/${encodeURIComponent(ord.id)}/approve`,
                                  { method: 'POST' },
                                  `Approved ${ord.planName} for ${ord.userName}!`,
                                )
                              }
                              className="h-9 px-3 rounded-lg bg-[#2ECC8F]/20 hover:bg-[#2ECC8F]/30 text-[#7CF0BE] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/vip/orders/${encodeURIComponent(ord.id)}/reject`,
                                  { method: 'POST', body: JSON.stringify({ note: 'Payment not verified.' }) },
                                  `Declined request from ${ord.userName}.`,
                                )
                              }
                              className="h-9 px-3 rounded-lg bg-[#F25C69]/20 hover:bg-[#F25C69]/30 text-[#FF858F] text-xs font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                              ord.status === 'approved'
                                ? 'bg-[#2ECC8F]/15 text-[#7CF0BE]'
                                : 'bg-[#F25C69]/15 text-[#FF858F]'
                            }`}
                          >
                            {ord.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manage User VIP Directly */}
              <div className="rounded-2xl bg-[#1C1A23] border border-white/8 overflow-hidden">
                <div className="px-5 py-4 border-b border-white/8">
                  <h2 className="font-display text-base font-bold text-[#F7F5F2]">
                    Direct VIP access ({stats?.activeVipCount ?? 0} active)
                  </h2>
                </div>
                {!snapshot || snapshot.users.length === 0 ? (
                  <p className="p-6 text-sm text-[#A6A1B0]">No users connected yet.</p>
                ) : (
                  <div className="divide-y divide-white/6">
                    {[...snapshot.users]
                      .sort((a, b) => {
                        const aSelf = currentUserId && a.userId === currentUserId ? 1 : 0;
                        const bSelf = currentUserId && b.userId === currentUserId ? 1 : 0;
                        return bSelf - aSelf;
                      })
                      .map((u) => {
                      const active = isVipActive(u.vipExpiresAt);
                      const isSelf = Boolean(currentUserId && u.userId === currentUserId);
                      return (
                        <div
                          key={u.userId}
                          className={`px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-sm ${
                            isSelf ? 'bg-[#F5A623]/[0.06]' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar avatar={u.avatar} name={u.name} size="sm" vip={active} />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#F7F5F2] truncate flex items-center gap-1.5">
                                {active && (
                                  <VipBadgeCrest level={u.vipLevel ?? 1} size="xs" />
                                )}
                                <span className="truncate">{u.name}</span>
                                {isSelf && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 shrink-0">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-[#A6A1B0]">
                                {active ? formatVipRemaining(u.vipExpiresAt) : 'Standard member'}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/users/${encodeURIComponent(u.userId)}/vip`,
                                  { method: 'POST', body: JSON.stringify({ days: 7 }) },
                                  `Granted +7 days VIP to ${u.name}.`,
                                )
                              }
                              className="h-8 px-2.5 rounded-lg bg-[#F5A623]/18 hover:bg-[#F5A623]/28 text-[#F5A623] text-xs font-semibold cursor-pointer"
                            >
                              +7d
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/users/${encodeURIComponent(u.userId)}/vip`,
                                  { method: 'POST', body: JSON.stringify({ days: 30 }) },
                                  `Granted +30 days VIP to ${u.name}.`,
                                )
                              }
                              className="h-8 px-2.5 rounded-lg bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-xs font-bold cursor-pointer"
                            >
                              +30d
                            </button>
                            <select
                              aria-label={`Set VIP level for ${u.name}`}
                              value={active ? u.vipLevel ?? 1 : ''}
                              onChange={(e) => {
                                const lvl = Number(e.target.value);
                                if (!lvl) return;
                                void runAction(
                                  `/api/admin/users/${encodeURIComponent(u.userId)}/vip`,
                                  { method: 'POST', body: JSON.stringify({ days: active ? 30 : 365, vipLevel: lvl }) },
                                  `Set ${u.name} to VIP ${lvl}!`,
                                );
                              }}
                              className="h-8 px-2 rounded-lg bg-[#131218] border border-white/14 text-xs font-bold text-[#FDE68A] cursor-pointer"
                            >
                              <option value="">Set V1–V10</option>
                              {VIP_LEVELS.map((tier) => (
                                <option key={tier.level} value={tier.level}>
                                  {tier.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/users/${encodeURIComponent(u.userId)}/vip`,
                                  { method: 'POST', body: JSON.stringify({ days: 365, vipLevel: 10 }) },
                                  `Granted V10 VIP (365 days) to ${u.name}.`,
                                )
                              }
                              className="h-8 px-2.5 rounded-lg bg-gradient-to-r from-[#DC2626] via-[#F59E0B] to-[#DC2626] hover:brightness-110 text-white text-xs font-black cursor-pointer"
                            >
                              V10 · 365d
                            </button>
                            {active && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/users/${encodeURIComponent(u.userId)}/vip`,
                                    { method: 'POST', body: JSON.stringify({ action: 'revoke' }) },
                                    `Removed VIP from ${u.name}.`,
                                  )
                                }
                                className="h-8 px-2.5 rounded-lg bg-[#F25C69]/18 hover:bg-[#F25C69]/28 text-[#FF858F] text-xs font-semibold cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. CUSTOM GIFTS */}
          {section === 'gifts' && (
            <div className="space-y-6">
              {/* Add Custom Gift Form */}
              <form
                onSubmit={handleCreateGift}
                className="rounded-2xl bg-[#1C1A23] border border-white/8 p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#F5A623]" />
                  <h2 className="font-display text-base font-bold text-[#F7F5F2]">
                    Add custom gift
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.7fr_0.8fr_0.9fr] gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Gift name</label>
                    <input
                      type="text"
                      maxLength={28}
                      value={giftName}
                      onChange={(e) => setGiftName(e.target.value)}
                      placeholder="Diamond Ring"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F5A623]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Emoji</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={giftEmoji}
                      onChange={(e) => setGiftEmoji(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-lg text-center focus:border-[#F5A623]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Coin price</label>
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      value={giftPrice}
                      onChange={(e) => setGiftPrice(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm font-mono tabular-nums text-[#F7F5F2] focus:border-[#F5A623]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Tier</label>
                    <select
                      value={giftTier}
                      onChange={(e) => setGiftTier(e.target.value as GiftDefinition['tier'])}
                      className="w-full h-11 px-3 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] focus:border-[#F5A623]"
                    >
                      <option value="classic">Classic</option>
                      <option value="premium">Premium</option>
                      <option value="signature">Signature</option>
                    </select>
                  </div>
                </div>

                {/* Quick Emoji & Accent Pickers */}
                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {GIFT_EMOJI_SUGGESTIONS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setGiftEmoji(em)}
                        className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center cursor-pointer transition-colors ${
                          giftEmoji === em ? 'bg-[#F5A623]/20 ring-1 ring-[#F5A623]' : 'bg-[#131218] hover:bg-white/10'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {GIFT_COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Color ${hex}`}
                        onClick={() => setGiftAccent(hex)}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          giftAccent === hex ? 'scale-125 ring-2 ring-white' : 'ring-1 ring-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Publish Custom Gift
                  </button>
                </div>
              </form>

              {/* Live Gift Catalog Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {snapshot?.gifts.map((gift) => (
                  <div
                    key={gift.id}
                    className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#1C1A23] border border-white/8"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                        style={{ backgroundColor: `${gift.accent}22` }}
                      >
                        {gift.emoji}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#F7F5F2] truncate">{gift.name}</p>
                        <p className="text-xs text-[#A6A1B0] tabular-nums capitalize">
                          <span className="font-mono text-[#F5A623]">{gift.price}</span> coins · {gift.tier}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Edit gift"
                        onClick={() => setEditingGift({ ...gift })}
                        className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#F7F5F2] flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Delete gift"
                        onClick={() =>
                          void runAction(
                            `/api/admin/gifts/${encodeURIComponent(gift.id)}`,
                            { method: 'DELETE' },
                            `Deleted gift "${gift.name}".`,
                          )
                        }
                        className="w-9 h-9 rounded-lg bg-white/6 hover:bg-[#F25C69]/20 text-[#FF858F] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. CUSTOM COINS & USERS */}
          {section === 'coins' && (
            <div className="space-y-6">
              {/* Coin Purchase Requests Queue */}
              <div className="rounded-2xl bg-[#1C1A23] border border-white/8 overflow-hidden">
                <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#F7F5F2] flex items-center gap-2">
                    <Coins className="w-4 h-4 text-[#FFB020]" />
                    <span>Coin purchase requests ({snapshot?.coinOrders.length ?? 0})</span>
                  </h2>
                  <span className="text-xs font-semibold text-[#F5A623] tabular-nums">
                    {stats?.pendingCoinOrders ?? 0} pending
                  </span>
                </div>
                {!snapshot || snapshot.coinOrders.length === 0 ? (
                  <p className="p-6 text-sm text-[#A6A1B0]">
                    When players request 1,000,000 Coins (₹99) or 5,000,000 Coins (₹199), their orders appear here for approval.
                  </p>
                ) : (
                  <div className="divide-y divide-white/6">
                    {snapshot.coinOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F7F5F2] tabular-nums">
                            {ord.userName} · <span className="text-[#F5A623]">{ord.packName} (₹{ord.amountInr})</span>
                          </p>
                          <p className="text-xs text-[#A6A1B0] mt-0.5 tabular-nums">
                            {ord.upiRef ? `UTR/Ref: ${ord.upiRef}` : 'No ref entered'} ·{' '}
                            {new Date(ord.createdAt).toLocaleString()}
                          </p>
                        </div>

                        {ord.status === 'pending' ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/coins/orders/${encodeURIComponent(ord.id)}/approve`,
                                  { method: 'POST' },
                                  `Approved ${ord.packName} for ${ord.userName}!`,
                                )
                              }
                              className="h-9 px-3 rounded-lg bg-[#2ECC8F]/20 hover:bg-[#2ECC8F]/30 text-[#7CF0BE] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `/api/admin/coins/orders/${encodeURIComponent(ord.id)}/reject`,
                                  { method: 'POST', body: JSON.stringify({ note: 'Payment not verified.' }) },
                                  `Declined coin request from ${ord.userName}.`,
                                )
                              }
                              className="h-9 px-3 rounded-lg bg-[#F25C69]/20 hover:bg-[#F25C69]/30 text-[#FF858F] text-xs font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                              ord.status === 'approved'
                                ? 'bg-[#2ECC8F]/15 text-[#7CF0BE]'
                                : 'bg-[#F25C69]/15 text-[#FF858F]'
                            }`}
                          >
                            {ord.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Default Starting Coins Bar */}
              <form
                onSubmit={handleSaveDefaultCoins}
                className="rounded-2xl bg-[#1C1A23] border border-white/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <h2 className="font-display text-base font-bold text-[#F7F5F2]">
                    Default starting coins
                  </h2>
                  <p className="text-xs text-[#A6A1B0]">
                    Initial wallet balance assigned to newly connected users.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={defaultCoinsInput}
                    onChange={(e) => setDefaultCoinsInput(e.target.value)}
                    aria-label="Default starting coins"
                    className="w-32 h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm font-mono tabular-nums text-[#F7F5F2] focus:border-[#F5A623]"
                  />
                  <button
                    type="submit"
                    className="h-11 px-4 rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Save Default
                  </button>
                </div>
              </form>

              {/* Filters */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#1C1A23] border border-white/8 w-fit">
                  {(['all', 'online', 'banned'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUserFilter(f)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        userFilter === f
                          ? 'bg-[#2B2736] text-[#F7F5F2]'
                          : 'text-[#A6A1B0] hover:text-[#F7F5F2]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#787384] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user name or ID"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#1C1A23] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F5A623]"
                  />
                </div>
              </div>

              {/* Users & Coin Wallets Table */}
              <div className="rounded-2xl bg-[#1C1A23] border border-white/8 overflow-x-auto chime-scroll">
                <table className="w-full text-left text-sm min-w-[820px]">
                  <thead className="border-b border-white/8 text-xs font-medium text-[#A6A1B0]">
                    <tr>
                      <th className="px-5 py-3">User</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3 text-right">Coins</th>
                      <th className="px-5 py-3 text-right">Coin &amp; User Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-10 text-center text-[#A6A1B0]">
                          No users recorded yet. Users appear automatically as soon as they connect.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const isSelf = Boolean(currentUserId && u.userId === currentUserId);
                        return (
                        <tr key={u.userId} className={`hover:bg-white/[0.03] transition-colors ${isSelf ? 'bg-[#F5A623]/[0.05]' : ''}`}>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar avatar={u.avatar} name={u.name} size="sm" vip={isVipActive(u.vipExpiresAt)} />
                              <div className="min-w-0">
                                <p className="font-medium text-[#F7F5F2] truncate flex items-center gap-1.5">
                                  <span className="truncate">{u.name}</span>
                                  {isSelf && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 shrink-0">
                                      You
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] font-mono text-[#787384] truncate">{u.userId}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                            {u.isBanned ? (
                              <span className="text-[#FF858F] font-medium">Restricted</span>
                            ) : u.online ? (
                              <span className="text-[#2ECC8F] font-medium">
                                Online{u.isForceMuted ? ' · Muted' : ''}
                              </span>
                            ) : (
                              <span className="text-[#787384]">Offline</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#A6A1B0] max-w-[160px] truncate">
                            {u.currentRoomTitle ?? 'Lobby'}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-[#F5A623]">
                            {u.coins.toLocaleString('en-IN')}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/users/${encodeURIComponent(u.userId)}/coins`,
                                    { method: 'POST', body: JSON.stringify({ mode: 'add', amount: 100, note: 'Quick grant' }) },
                                    `Added +100 coins to ${u.name}.`,
                                  )
                                }
                                className="h-9 px-2.5 rounded-lg bg-[#F5A623]/15 hover:bg-[#F5A623]/25 text-[#F5A623] font-mono text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                +100
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/users/${encodeURIComponent(u.userId)}/coins`,
                                    { method: 'POST', body: JSON.stringify({ mode: 'add', amount: 500, note: 'Quick grant' }) },
                                    `Added +500 coins to ${u.name}.`,
                                  )
                                }
                                className="h-9 px-2.5 rounded-lg bg-[#F5A623]/15 hover:bg-[#F5A623]/25 text-[#F5A623] font-mono text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                +500
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(
                                    `/api/admin/users/${encodeURIComponent(u.userId)}/coins`,
                                    { method: 'POST', body: JSON.stringify({ mode: 'set', amount: MAX_COIN_ADJUST, note: 'Max grant' }) },
                                    `Set ${u.name}'s wallet to ${MAX_COIN_ADJUST.toLocaleString('en-IN')} coins.`,
                                  )
                                }
                                className="h-9 px-2.5 rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#EC4899] hover:brightness-110 text-white font-mono text-xs font-black cursor-pointer whitespace-nowrap"
                              >
                                9.99B
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCoinTarget({ userId: u.userId, name: u.name, current: u.coins });
                                  setCoinMode('add');
                                  setCoinAmount('250');
                                  setCoinNote('');
                                }}
                                className="h-9 px-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-[#F7F5F2] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Coins className="w-3.5 h-3.5 text-[#F5A623]" />
                                Custom
                              </button>
                              {u.online && (
                                <button
                                  type="button"
                                  title={u.isForceMuted ? 'Unmute user' : 'Mute user'}
                                  onClick={() =>
                                    void runAction(
                                      `/api/admin/users/${encodeURIComponent(u.userId)}/moderate`,
                                      { method: 'POST', body: JSON.stringify({ action: u.isForceMuted ? 'unmute' : 'mute' }) },
                                      u.isForceMuted ? `Unmuted ${u.name}.` : `Muted ${u.name}.`,
                                    )
                                  }
                                  className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#A6A1B0] hover:text-[#F7F5F2] flex items-center justify-center cursor-pointer"
                                >
                                  <MicOff className="w-4 h-4" />
                                </button>
                              )}
                              {u.isBanned ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runAction(
                                      `/api/admin/bans/${encodeURIComponent(u.userId)}`,
                                      { method: 'DELETE' },
                                      `Restored access for ${u.name}.`,
                                    )
                                  }
                                  className="h-9 px-2.5 rounded-lg bg-[#2ECC8F]/15 hover:bg-[#2ECC8F]/25 text-[#7CF0BE] text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Unban
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Restrict user"
                                  onClick={() => {
                                    setBanTarget({ userId: u.userId, name: u.name });
                                    setBanReason('');
                                  }}
                                  className="w-9 h-9 rounded-lg bg-white/6 hover:bg-[#F25C69]/20 text-[#FF858F] flex items-center justify-center cursor-pointer"
                                >
                                  <Ban className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. MODERATION & AUDIT LOG */}
          {section === 'moderation' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#1C1A23] border border-white/8 overflow-hidden">
                <div className="px-5 py-4 border-b border-white/8">
                  <h2 className="font-display text-base font-bold text-[#F7F5F2]">
                    Restricted users ({snapshot?.bans.length ?? 0})
                  </h2>
                </div>
                {!snapshot || snapshot.bans.length === 0 ? (
                  <p className="p-6 text-sm text-[#A6A1B0]">No users are currently restricted.</p>
                ) : (
                  <div className="divide-y divide-white/6">
                    {snapshot.bans.map((ban) => (
                      <div
                        key={ban.userId}
                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F7F5F2]">
                            {ban.name}{' '}
                            <span className="font-mono text-xs text-[#787384] font-normal">
                              {ban.userId}
                            </span>
                          </p>
                          <p className="text-xs text-[#A6A1B0] mt-0.5">
                            {ban.reason} · {new Date(ban.bannedAt).toLocaleString()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              `/api/admin/bans/${encodeURIComponent(ban.userId)}`,
                              { method: 'DELETE' },
                              `Restored access for ${ban.name}.`,
                            )
                          }
                          className="h-9 px-3.5 rounded-lg bg-[#2ECC8F]/15 hover:bg-[#2ECC8F]/25 text-[#7CF0BE] text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Restore Access
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-[#1C1A23] border border-white/8 overflow-hidden">
                <div className="px-5 py-4 border-b border-white/8">
                  <h2 className="font-display text-base font-bold text-[#F7F5F2]">Audit log</h2>
                </div>
                {!snapshot || snapshot.auditLog.length === 0 ? (
                  <p className="p-6 text-sm text-[#A6A1B0]">
                    Audit entries appear here whenever rooms, gifts, coins, or users are modified.
                  </p>
                ) : (
                  <div className="overflow-x-auto chime-scroll">
                    <table className="w-full text-left text-sm min-w-[600px]">
                      <thead className="border-b border-white/8 text-xs font-medium text-[#A6A1B0]">
                        <tr>
                          <th className="px-5 py-3">Time</th>
                          <th className="px-4 py-3">Action</th>
                          <th className="px-4 py-3">Target</th>
                          <th className="px-5 py-3">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {snapshot.auditLog.map((entry) => (
                          <tr key={entry.id}>
                            <td className="px-5 py-3 font-mono text-xs tabular-nums text-[#787384] whitespace-nowrap">
                              {new Date(entry.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-[#F7F5F2] whitespace-nowrap">
                              {entry.action}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#D6D1E0]">{entry.target}</td>
                            <td className="px-5 py-3 text-xs text-[#A6A1B0]">{entry.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit Room Modal */}
      {editingRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingRoom(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#1C1A23] border border-white/10 p-6 space-y-5 animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F7F5F2]">Edit room</h2>
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                aria-label="Close"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#A6A1B0] hover:bg-white/8 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRoomEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Title</label>
                <input
                  type="text"
                  maxLength={60}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Topic</label>
                <textarea
                  rows={2}
                  maxLength={140}
                  value={editTopic}
                  onChange={(e) => setEditTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] resize-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as RoomCategory)}
                    className="w-full h-11 px-3 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2]"
                  >
                    {ROOM_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Backdrop</label>
                  <select
                    value={editBackdrop}
                    onChange={(e) => setEditBackdrop(e.target.value as RoomBackdropId)}
                    className="w-full h-11 px-3 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2]"
                  >
                    {BACKDROPS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A6A1B0]">Custom background image</span>
                  <input
                    ref={editBgInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setEditBgUploading(true);
                      try {
                        const dataUrl = await processRoomBackgroundFile(file);
                        setEditCustomBackdrop(dataUrl);
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Invalid image file.');
                      } finally {
                        setEditBgUploading(false);
                      }
                    }}
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={editBgUploading}
                      onClick={() => editBgInputRef.current?.click()}
                      className="h-8 px-2.5 rounded-lg bg-[#3B82F6]/20 hover:bg-[#3B82F6]/30 text-[#93C5FD] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {editBgUploading ? 'Uploading...' : editCustomBackdrop ? 'Change' : 'Upload'}
                    </button>
                    {editCustomBackdrop && (
                      <button
                        type="button"
                        onClick={() => setEditCustomBackdrop(null)}
                        className="h-8 px-2.5 rounded-lg bg-[#F25C69]/20 text-[#FF858F] text-xs font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {editCustomBackdrop && (
                  <div className="h-20 rounded-xl overflow-hidden border border-white/10">
                    <img
                      src={editCustomBackdrop}
                      alt="Custom room background preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRoom(null)}
                  className="px-4 h-10 rounded-xl text-sm text-[#A6A1B0] hover:text-[#F7F5F2] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 h-10 rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] text-white text-sm font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Gift Modal */}
      {editingGift && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingGift(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#1C1A23] border border-white/10 p-6 space-y-4 animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F7F5F2]">Edit gift</h2>
              <button
                type="button"
                onClick={() => setEditingGift(null)}
                aria-label="Close"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#A6A1B0] hover:bg-white/8 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveGiftEdit} className="space-y-4">
              <div className="grid grid-cols-[1fr_84px] gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Name</label>
                  <input
                    type="text"
                    maxLength={28}
                    value={editingGift.name}
                    onChange={(e) => setEditingGift({ ...editingGift, name: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Emoji</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={editingGift.emoji}
                    onChange={(e) => setEditingGift({ ...editingGift, emoji: e.target.value })}
                    className="w-full h-11 px-2 rounded-xl bg-[#131218] border border-white/10 text-lg text-center"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Price</label>
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    value={editingGift.price}
                    onChange={(e) =>
                      setEditingGift({ ...editingGift, price: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm font-mono tabular-nums text-[#F7F5F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Tier</label>
                  <select
                    value={editingGift.tier}
                    onChange={(e) =>
                      setEditingGift({ ...editingGift, tier: e.target.value as GiftDefinition['tier'] })
                    }
                    className="w-full h-11 px-3 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2]"
                  >
                    <option value="classic">Classic</option>
                    <option value="premium">Premium</option>
                    <option value="signature">Signature</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingGift(null)}
                  className="px-4 h-10 rounded-xl text-sm text-[#A6A1B0] hover:text-[#F7F5F2] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 h-10 rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold cursor-pointer"
                >
                  Save Gift
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Coins Modal */}
      {coinTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setCoinTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#1C1A23] border border-white/10 p-6 space-y-4 animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h2 className="font-display text-lg font-bold text-[#F7F5F2]">
                Adjust coins · {coinTarget.name}
              </h2>
              <p className="text-xs text-[#F5A623] font-mono tabular-nums mt-0.5">
                Current balance: {coinTarget.current} coins
              </p>
            </div>
            <form onSubmit={handleSubmitCustomCoins} className="space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#131218] border border-white/8">
                {(['add', 'subtract', 'set'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCoinMode(m)}
                    className={`py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      coinMode === m ? 'bg-[#F5A623] text-[#131218]' : 'text-[#A6A1B0] hover:text-[#F7F5F2]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Amount</label>
                <input
                  type="number"
                  min={0}
                  max={MAX_COIN_ADJUST}
                  value={coinAmount}
                  onChange={(e) => setCoinAmount(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm font-mono tabular-nums text-[#F7F5F2] focus:border-[#F5A623]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A6A1B0] mb-1.5">Note (optional)</label>
                <input
                  type="text"
                  maxLength={100}
                  value={coinNote}
                  onChange={(e) => setCoinNote(e.target.value)}
                  placeholder="Event prize, refund, top-up..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCoinTarget(null)}
                  className="px-4 h-10 rounded-xl text-sm text-[#A6A1B0] hover:text-[#F7F5F2] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 h-10 rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold cursor-pointer"
                >
                  Apply Coins
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ban User Modal */}
      {banTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setBanTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#1C1A23] border border-white/10 p-6 space-y-4 animate-soft-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold text-[#F7F5F2]">
              Restrict {banTarget.name}
            </h2>
            <p className="text-xs text-[#A6A1B0] leading-relaxed">
              This removes the user from any active room and prevents them from rejoining until restored.
            </p>
            <form onSubmit={handleConfirmBan} className="space-y-4">
              <input
                type="text"
                maxLength={140}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Reason (e.g. Disruptive audio)"
                className="w-full h-11 px-3.5 rounded-xl bg-[#131218] border border-white/10 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F25C69]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBanTarget(null)}
                  className="px-4 h-10 rounded-xl text-sm text-[#A6A1B0] hover:text-[#F7F5F2] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 h-10 rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] text-white text-sm font-semibold cursor-pointer"
                >
                  Confirm Restrict
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
