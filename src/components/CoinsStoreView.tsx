import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Copy,
  Crown,
  Gift,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { CoinOrder, CoinPackId, UserProfile, VipSettings } from '../../shared/types.ts';
import { COIN_PACKS, isUnlimitedCoins } from '../../shared/types.ts';
import { isVipActive } from '../lib/media.ts';

interface CoinsStoreViewProps {
  profile: UserProfile;
  onCoinsSynced: (coins: number) => void;
  onOpenVip: () => void;
  onToast: (message: string) => void;
  inModal?: boolean;
  onClose?: () => void;
}

const COIN_PERKS = [
  'Send classic, premium, and signature animated gifts in any live room',
  'Server-verified balances synced instantly when approved by an admin',
  '1,000,000 Coins for ₹99 · 5,000,000 Coins for ₹199 (best value)',
  'Coins never expire and work across all Baithak voice rooms',
];

export function CoinsStoreView({
  profile,
  onCoinsSynced,
  onOpenVip,
  onToast,
  inModal = false,
  onClose,
}: CoinsStoreViewProps) {
  const [selectedPack, setSelectedPack] = useState<CoinPackId>('coins_5m');
  const [upiRef, setUpiRef] = useState('');
  const [settings, setSettings] = useState<VipSettings>({
    upiId: '',
    paymentNote:
      'Pay the exact amount via UPI, enter your 12-digit UTR / reference number, and submit your request. An admin verifies and credits your coins.',
  });
  const [orders, setOrders] = useState<CoinOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const loadCoinData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, ordRes] = await Promise.all([
        fetch('/api/coins/packs'),
        fetch(`/api/coins/orders/${encodeURIComponent(profile.id)}`),
      ]);
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as { settings?: VipSettings };
        if (cfg.settings) setSettings(cfg.settings);
      }
      if (ordRes.ok) {
        const data = (await ordRes.json()) as { coins?: number; orders?: CoinOrder[] };
        setOrders(data.orders ?? []);
        if (typeof data.coins === 'number') {
          onCoinsSynced(data.coins);
        }
      }
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, [profile.id, onCoinsSynced]);

  useEffect(() => {
    void loadCoinData();
  }, [loadCoinData]);

  const activePack = COIN_PACKS.find((p) => p.id === selectedPack) ?? COIN_PACKS[1];
  const vipActive = isVipActive(profile.vipExpiresAt);

  const handleCopyUpi = async () => {
    if (!settings.upiId) return;
    try {
      await navigator.clipboard.writeText(settings.upiId);
      setCopiedUpi(true);
      onToast('UPI ID copied.');
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      onToast('Could not copy UPI ID.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/coins/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          userName: profile.name,
          packId: selectedPack,
          upiRef: upiRef.trim(),
        }),
      });
      const data = (await res.json()) as { order?: CoinOrder; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error ?? 'Could not submit coin purchase request.');
        return;
      }
      setOrders((prev) => [data.order!, ...prev]);
      setUpiRef('');
      onToast(
        `Request sent for ${data.order.packName} (₹${data.order.amountInr}).`,
      );
    } catch {
      setError('Network error while submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div
      className={
        inModal
          ? 'space-y-6'
          : 'max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 pb-24 md:pb-12'
      }
    >
      {/* Header & Balance Summary */}
      <section className="rounded-3xl bg-gradient-to-br from-[#2A2315] via-[#1B1D36] to-[#13162B] border border-[#FFB020]/30 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FFB020] to-[#F97316] text-[#101223] flex items-center justify-center shrink-0">
              <Coins className="w-6 h-6" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FAFC]">
                Buy Baithak Coins
              </h1>
              <p className="text-xs sm:text-sm text-[#A5B4D4]">
                Top up your wallet for live stage gifts and room celebrations.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="rounded-2xl bg-[#101223]/80 border border-white/10 px-4 py-2.5">
            <p className="text-[11px] text-[#9AA8C7]">Your balance</p>
            <p className="font-mono text-xl font-bold text-[#FFB020] tabular-nums">
              {isUnlimitedCoins(profile.coins) ? '∞ Unlimited' : profile.coins.toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVip}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-white/8 hover:bg-white/14 border border-[#FFB020]/35 text-[#FFD070] text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <Crown className="w-4 h-4 text-[#FFB020]" />
            <span>{vipActive ? 'VIP Active' : 'VIP ₹50'}</span>
          </button>
          {inModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close coin store"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#9AA8C7] hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </section>

      {/* Main Split: Coin Packs + Checkout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#F8FAFC]">Choose a coin pack</h2>
            <p className="text-xs text-[#9AA8C7]">
              Fixed server-verified packs · Prices in Indian Rupees (INR)
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {COIN_PACKS.map((pack) => {
              const selected = selectedPack === pack.id;
              const perMillion = Math.round(pack.priceInr / (pack.coins / 1_000_000));
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => setSelectedPack(pack.id)}
                  className={`relative rounded-3xl p-5 text-left border transition-all cursor-pointer flex flex-col justify-between gap-5 ${
                    selected
                      ? 'bg-gradient-to-br from-[#FFB020]/22 via-[#F59E0B]/10 to-[#191E38] border-[#FFB020] ring-1 ring-[#FFB020]/60'
                      : 'bg-[#191E38] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="w-11 h-11 rounded-2xl bg-[#FFB020]/15 border border-[#FFB020]/30 text-[#FFB020] flex items-center justify-center shrink-0">
                        {pack.id === 'coins_5m' ? (
                          <Gift className="w-5 h-5" />
                        ) : (
                          <Coins className="w-5 h-5" />
                        )}
                      </span>
                      {pack.badge && (
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FFB020] text-[#101223] whitespace-nowrap shrink-0">
                          {pack.badge}
                        </span>
                      )}
                    </div>

                    <div>
                      <p className="font-mono text-2xl sm:text-3xl font-bold text-[#F8FAFC] tabular-nums tracking-tight">
                        {pack.coins.toLocaleString('en-IN')}
                      </p>
                      <p className="text-xs font-semibold text-[#FFD070] mt-0.5">Baithak Coins</p>
                      <p className="text-xs text-[#9AA8C7] mt-2 leading-relaxed">{pack.tagline}</p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/10 flex items-baseline justify-between gap-2">
                    <span className="font-display text-3xl font-bold text-[#FFB020] tabular-nums">
                      ₹{pack.priceInr}
                    </span>
                    <span className="text-xs text-[#9AA8C7] tabular-nums">
                      ₹{perMillion} / 1M coins
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Perks */}
          <ul className="rounded-2xl bg-[#191E38] border border-white/8 p-5 space-y-2.5">
            {COIN_PERKS.map((perk) => (
              <li key={perk} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#DCE4F5]">
                <Sparkles className="w-4 h-4 text-[#FFB020] shrink-0 mt-0.5" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right: Payment & Request Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-3xl bg-[#191E38] border border-white/10 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              <span>UPI Checkout</span>
            </h2>
            <span className="font-mono text-sm font-bold text-[#FFB020] tabular-nums">
              ₹{activePack.priceInr}
            </span>
          </div>

          <div className="rounded-2xl bg-[#101223] border border-white/8 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-[#9AA8C7]">Selected bundle</p>
              <p className="text-sm font-bold text-[#F8FAFC] truncate tabular-nums">
                {activePack.name}
              </p>
            </div>
            <p className="text-sm font-bold text-[#6EE7B7] tabular-nums whitespace-nowrap shrink-0">
              ₹{activePack.priceInr} INR
            </p>
          </div>

          <p className="text-xs text-[#9AA8C7] leading-relaxed">{settings.paymentNote}</p>

          {settings.upiId ? (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#101223] border border-[#FFB020]/30">
              <div className="min-w-0">
                <p className="text-[10px] text-[#9AA8C7]">UPI ID</p>
                <p className="text-xs font-mono font-semibold text-[#F8FAFC] truncate">
                  {settings.upiId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUpi()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-semibold text-[#F8FAFC] cursor-pointer shrink-0"
              >
                {copiedUpi ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#9AA8C7] rounded-xl bg-[#101223]/70 border border-white/6 px-3.5 py-2.5">
              UPI ID can be configured by the admin under Admin → VIP Members.
            </p>
          )}

          <div>
            <label htmlFor="coin-upi-ref" className="block text-xs font-medium text-[#9AA8C7] mb-1.5">
              UPI transaction / UTR reference (optional)
            </label>
            <input
              id="coin-upi-ref"
              type="text"
              maxLength={64}
              value={upiRef}
              onChange={(e) => setUpiRef(e.target.value)}
              placeholder="e.g. 435219876543"
              className="w-full h-11 px-3.5 rounded-xl bg-[#101223] border border-white/10 text-sm text-[#F8FAFC] placeholder:text-[#6F7FA3] focus:border-[#FFB020]"
            />
          </div>

          {error && (
            <p className="text-xs text-[#FF909E]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#FFB020] to-[#F97316] hover:brightness-110 disabled:opacity-60 text-[#101223] text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Coins className="w-4 h-4" />
            <span>
              {submitting
                ? 'Submitting...'
                : `Buy ${activePack.coins.toLocaleString('en-IN')} Coins (₹${activePack.priceInr})`}
            </span>
          </button>
        </form>
      </div>

      {/* Purchase History */}
      <section className="rounded-3xl bg-[#191E38] border border-white/8 overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Your coin purchase requests
          </h2>
          <button
            type="button"
            onClick={() => void loadCoinData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-[#DCE4F5] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {orders.length === 0 ? (
          <p className="p-6 text-sm text-[#9AA8C7]">
            No coin requests yet. Choose a bundle above and submit your UPI reference to get started.
          </p>
        ) : (
          <div className="divide-y divide-white/6">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#F8FAFC] tabular-nums">
                    {ord.packName} · ₹{ord.amountInr}
                  </p>
                  <p className="text-xs text-[#9AA8C7] mt-0.5 tabular-nums">
                    {ord.upiRef ? `Ref: ${ord.upiRef}` : 'No reference entered'} ·{' '}
                    {new Date(ord.createdAt).toLocaleString()}
                    {ord.note ? ` · ${ord.note}` : ''}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                    ord.status === 'approved'
                      ? 'bg-[#10B981]/20 text-[#6EE7B7]'
                      : ord.status === 'rejected'
                        ? 'bg-[#FF5A6E]/20 text-[#FF909E]'
                        : 'bg-[#FFB020]/20 text-[#FFD070]'
                  }`}
                >
                  {ord.status === 'pending' && <Clock className="w-3 h-3" />}
                  {ord.status === 'approved' && <Check className="w-3 h-3" />}
                  <span className="capitalize">{ord.status}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  if (inModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Buy Baithak Coins"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-4xl rounded-t-3xl sm:rounded-3xl bg-[#101223] border border-[#FFB020]/30 p-5 sm:p-6 max-h-[92vh] overflow-y-auto chime-scroll animate-soft-up"
          onClick={(e) => e.stopPropagation()}
        >
          {content}
        </div>
      </div>
    );
  }

  return content;
}
