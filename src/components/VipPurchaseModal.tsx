import { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Copy, Crown, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { UserProfile, VipOrder, VipPlanId, VipSettings } from '../../shared/types.ts';
import { VIP_PLANS } from '../../shared/types.ts';
import { formatVipRemaining, isVipActive } from '../lib/media.ts';
import { VipBadgeCrest, VipLevelsStrip } from './VipBadgeCrest.tsx';

interface VipPurchaseModalProps {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onVipSynced: (vipExpiresAt: number | null, vipLevel?: number) => void;
  onToast: (message: string) => void;
}

const VIP_PERKS = [
  'Ornate winged V1–V10 jewel crest badge in rooms, chat & rankings',
  'Daily bonus coins by tier (+500 to +2,000 coins every day)',
  'Instant bonus coins when activated (+100 on 7d · +500 on 30d)',
  '+20% extra Charm bonus on every gift received',
];

export function VipPurchaseModal({
  open,
  profile,
  onClose,
  onVipSynced,
  onToast,
}: VipPurchaseModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<VipPlanId>('vip_30d');
  const [upiRef, setUpiRef] = useState('');
  const [settings, setSettings] = useState<VipSettings>({
    upiId: '',
    paymentNote:
      'Pay the exact amount via UPI, enter your 12-digit UTR / reference number, and submit your request. An admin verifies and activates your VIP badge.',
  });
  const [orders, setOrders] = useState<VipOrder[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const loadVipData = useCallback(async () => {
    try {
      const [cfgRes, ordRes] = await Promise.all([
        fetch('/api/vip/plans'),
        fetch(`/api/vip/orders/${encodeURIComponent(profile.id)}`),
      ]);
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as { settings?: VipSettings };
        if (cfg.settings) setSettings(cfg.settings);
      }
      if (ordRes.ok) {
        const data = (await ordRes.json()) as {
          vipExpiresAt: number | null;
          vipLevel?: number;
          orders: VipOrder[];
        };
        setOrders(data.orders ?? []);
        onVipSynced(data.vipExpiresAt ?? null, data.vipLevel ?? 0);
      }
    } catch {
      // Non-fatal
    }
  }, [profile.id, onVipSynced]);

  useEffect(() => {
    if (open) {
      setError('');
      void loadVipData();
    }
  }, [open, loadVipData]);

  if (!open) return null;

  const activePlan = VIP_PLANS.find((p) => p.id === selectedPlan) ?? VIP_PLANS[1];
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
      const res = await fetch('/api/vip/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          userName: profile.name,
          planId: selectedPlan,
          upiRef: upiRef.trim(),
        }),
      });
      const data = (await res.json()) as { order?: VipOrder; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error ?? 'Could not submit VIP request.');
        return;
      }
      setOrders((prev) => [data.order!, ...prev]);
      setUpiRef('');
      onToast(`VIP request sent for ${data.order.planName} (₹${data.order.amountInr}).`);
    } catch {
      setError('Network error while submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vip-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-[#151830] border border-[#FFB020]/30 p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto chime-scroll animate-soft-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              {vipActive && (profile.vipLevel ?? 0) > 0 ? (
                <VipBadgeCrest level={profile.vipLevel!} size="md" />
              ) : (
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FFB020] to-[#F97316] text-[#101223] flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5" />
                </span>
              )}
              <h2 id="vip-modal-title" className="font-display text-xl font-bold text-[#F8FAFC]">
                VIP Membership
              </h2>
            </div>
            <p className="text-xs text-[#9AA8C7]">
              {vipActive
                ? `Active now · ${formatVipRemaining(profile.vipExpiresAt)} (new plans stack onto your remaining days)`
                : 'Stand out on stage with the golden VIP crown, avatar ring, and 2× daily coins.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close VIP store"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#9AA8C7] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* VIP 1–10 Levels Showcase */}
        <VipLevelsStrip currentLevel={vipActive ? profile.vipLevel ?? 1 : 0} />

        {/* Plan Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {VIP_PLANS.map((plan) => {
            const selected = selectedPlan === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlan(plan.id)}
                className={`relative rounded-2xl p-4 text-left border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  selected
                    ? 'bg-gradient-to-br from-[#FFB020]/20 via-[#F59E0B]/10 to-[#191E38] border-[#FFB020] ring-1 ring-[#FFB020]/60'
                    : 'bg-[#191E38] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-base font-bold text-[#F8FAFC]">{plan.name}</p>
                    <p className="text-[11px] text-[#9AA8C7] mt-0.5">{plan.tagline}</p>
                  </div>
                  {plan.badge && (
                    <span className="px-2 py-0.5 rounded-full bg-[#FFB020] text-[#101223] text-[10px] font-bold whitespace-nowrap shrink-0">
                      {plan.badge}
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-white/8">
                  <span className="font-display text-2xl font-bold text-[#FFB020] tabular-nums">
                    ₹{plan.priceInr}
                  </span>
                  <span className="text-xs font-semibold text-[#6EE7B7] tabular-nums">
                    +{plan.bonusCoins} bonus coins
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Perks */}
        <ul className="space-y-1.5 rounded-2xl bg-[#101223]/75 border border-white/8 p-4">
          {VIP_PERKS.map((perk) => (
            <li key={perk} className="flex items-center gap-2 text-xs text-[#DCE4F5]">
              <Sparkles className="w-3.5 h-3.5 text-[#FFB020] shrink-0" />
              <span>{perk}</span>
            </li>
          ))}
        </ul>

        {/* Checkout / Request Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5 rounded-2xl bg-[#191E38] border border-white/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              <span>Payment &amp; Activation</span>
            </span>
            <span className="text-xs font-bold text-[#FFB020] tabular-nums">
              Total: ₹{activePlan.priceInr}
            </span>
          </div>

          <p className="text-xs text-[#9AA8C7] leading-relaxed">{settings.paymentNote}</p>

          {settings.upiId && (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#101223] border border-[#FFB020]/30">
              <div className="min-w-0">
                <p className="text-[10px] text-[#9AA8C7] uppercase tracking-wider">UPI ID</p>
                <p className="text-xs font-mono font-semibold text-[#F8FAFC] truncate">
                  {settings.upiId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUpi()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-semibold text-[#F8FAFC] cursor-pointer shrink-0"
              >
                {copiedUpi ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          <div>
            <label htmlFor="vip-upi-ref" className="block text-xs font-medium text-[#9AA8C7] mb-1.5">
              UPI transaction / UTR reference (optional)
            </label>
            <input
              id="vip-upi-ref"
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
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FFB020] to-[#F97316] hover:brightness-110 disabled:opacity-60 text-[#101223] text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Crown className="w-4 h-4" />
            <span>
              {submitting
                ? 'Submitting...'
                : `Request ${activePlan.name} (₹${activePlan.priceInr})`}
            </span>
          </button>
        </form>

        {/* Recent Requests */}
        {orders.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#9AA8C7]">Your VIP requests</p>
            <div className="space-y-1.5">
              {orders.slice(0, 4).map((ord) => (
                <div
                  key={ord.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#101223] border border-white/8 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F8FAFC] truncate">
                      {ord.planName} · ₹{ord.amountInr}
                    </p>
                    <p className="text-[11px] text-[#9AA8C7] truncate">
                      {ord.upiRef ? `Ref: ${ord.upiRef}` : 'No reference entered'}
                      {ord.note ? ` · ${ord.note}` : ''}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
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
          </div>
        )}
      </div>
    </div>
  );
}
