import { useEffect, useState } from 'react';
import { Coins, X } from 'lucide-react';
import type { GiftDefinition, RoomParticipant } from '../../shared/types.ts';
import { calcGiftCharm, formatCharmCompact, isUnlimitedCoins } from '../../shared/types.ts';
import { CLIENT_GIFTS } from '../lib/assets.ts';
import { Avatar } from './Avatar.tsx';

interface GiftModalProps {
  open: boolean;
  gifts: GiftDefinition[];
  participants: RoomParticipant[];
  selfId: string;
  initialRecipientId: string | null;
  coins: number;
  onClose: () => void;
  onSendGift: (recipientId: string, gift: GiftDefinition, combo: number) => void;
  onOpenCoins?: () => void;
}

const COMBO_PRESETS = [1, 9, 66, 99, 520, 1314] as const;

export function GiftModal({
  open,
  gifts,
  participants,
  selfId,
  initialRecipientId,
  coins,
  onClose,
  onSendGift,
  onOpenCoins,
}: GiftModalProps) {
  const catalog = gifts.length > 0 ? gifts : CLIENT_GIFTS;
  const candidates = participants.filter((p) => p.id !== selfId);
  const effectiveRecipients = candidates.length > 0 ? candidates : participants;

  const [selectedRecipientId, setSelectedRecipientId] = useState<string>(
    initialRecipientId || effectiveRecipients[0]?.id || selfId,
  );
  const [selectedGiftId, setSelectedGiftId] = useState<string>(catalog[0].id);
  const [tierFilter, setTierFilter] = useState<'all' | 'classic' | 'premium' | 'signature'>('all');
  const [combo, setCombo] = useState<number>(1);

  useEffect(() => {
    if (open) {
      setSelectedRecipientId(initialRecipientId || effectiveRecipients[0]?.id || selfId);
      if (!catalog.some((g) => g.id === selectedGiftId) && catalog[0]) {
        setSelectedGiftId(catalog[0].id);
      }
    }
  }, [open, initialRecipientId, selfId, catalog, selectedGiftId]);

  if (!open) return null;

  const activeRecipient =
    effectiveRecipients.find((p) => p.id === selectedRecipientId) ??
    effectiveRecipients.find((p) => p.id === initialRecipientId) ??
    effectiveRecipients[0];
  const filteredCatalog =
    tierFilter === 'all' ? catalog : catalog.filter((g) => g.tier === tierFilter);
  const selectedGift = catalog.find((g) => g.id === selectedGiftId) ?? catalog[0];
  const totalPrice = selectedGift.price * combo;
  const unlimited = isUnlimitedCoins(coins);
  const canAfford = unlimited || coins >= totalPrice;

  const formatPrice = (price: number): string => {
    if (price >= 1_000_000) return `${(price / 1_000_000).toFixed(price % 1_000_000 === 0 ? 0 : 1)}M`;
    if (price >= 1_000) return `${(price / 1_000).toFixed(price % 1_000 === 0 ? 0 : 1)}K`;
    return String(price);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gift-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#1C1A23] border border-white/10 p-6 animate-soft-up space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 id="gift-modal-title" className="font-display text-lg font-bold text-[#F7F5F2]">
              Send a Gift
            </h2>
            <div className="flex items-center gap-2.5 mt-0.5">
              <p className="text-xs text-[#F5A623] tabular-nums inline-flex items-center gap-1 font-bold">
                <Coins className="w-3.5 h-3.5" />
                {isUnlimitedCoins(coins) ? 'Unlimited (∞) coins' : `${coins.toLocaleString('en-IN')} coins`}
              </p>
              {onOpenCoins && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCoins();
                  }}
                  className="text-xs font-bold text-[#6EE7B7] hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Buy Coins
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gifts"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#A6A1B0] hover:text-[#F7F5F2] hover:bg-white/8 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recipient Row */}
        {effectiveRecipients.length > 0 && (
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#A6A1B0]">Recipient</span>
            <div className="flex items-center gap-2 overflow-x-auto chime-scroll pb-1">
              {effectiveRecipients.map((p) => {
                const active = activeRecipient?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedRecipientId(p.id)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F5A623]/15 border-[#F5A623] text-[#F7F5F2]'
                        : 'bg-[#131218] border-white/8 text-[#A6A1B0] hover:text-[#F7F5F2]'
                    }`}
                  >
                    <Avatar avatar={p.avatar} name={p.name} size="xs" />
                    <span>{p.id === selfId ? `${p.name} (you)` : p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tier Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#131218] border border-white/8">
          {(
            [
              { id: 'all', label: `All (${catalog.length})` },
              { id: 'classic', label: 'Classic' },
              { id: 'premium', label: 'Premium' },
              { id: 'signature', label: 'Royal' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTierFilter(tab.id)}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                tierFilter === tab.id
                  ? 'bg-[#F5A623] text-[#131218]'
                  : 'text-[#A6A1B0] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Gift Grid */}
        <div className="grid grid-cols-3 gap-2.5 max-h-64 overflow-y-auto chime-scroll pr-0.5">
          {filteredCatalog.map((gift) => {
            const active = selectedGiftId === gift.id;
            return (
              <button
                key={gift.id}
                type="button"
                onClick={() => setSelectedGiftId(gift.id)}
                className={`relative flex flex-col items-center justify-center gap-1 p-3 rounded-xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#2B2736] scale-[1.02]'
                    : 'bg-[#131218] border-white/8 hover:border-white/20'
                }`}
                style={active ? { borderColor: gift.accent } : undefined}
              >
                {gift.price >= 5_000 && (
                  <span
                    className="absolute top-1 right-1 px-1 py-0.2 rounded text-[8px] font-extrabold uppercase tracking-wide text-black"
                    style={{ background: gift.accent }}
                  >
                    VIP
                  </span>
                )}
                <span className="text-3xl leading-none" aria-hidden="true">
                  {gift.emoji}
                </span>
                <span className="text-[11px] font-semibold text-[#F7F5F2] truncate max-w-full">
                  {gift.name}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#F5A623] font-bold">
                  {formatPrice(gift.price)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Combo Multiplier Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#A6A1B0]">Combo Count</span>
            <span className="font-mono font-bold text-[#FDE68A] tabular-nums">
              {combo > 1 ? `×${combo} Combo` : 'Single (×1)'}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {COMBO_PRESETS.map((qty) => {
              const active = combo === qty;
              return (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setCombo(qty)}
                  className={`py-1.5 rounded-lg text-xs font-extrabold tabular-nums transition-all cursor-pointer border ${
                    active
                      ? 'bg-gradient-to-r from-[#F59E0B] to-[#EC4899] border-[#FDE68A] text-white shadow-sm scale-[1.03]'
                      : 'bg-[#131218] border-white/10 text-[#CBD5E1] hover:border-white/25'
                  }`}
                >
                  ×{qty}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] text-center text-[#F9A8D4] font-medium tabular-nums">
          Grants +{formatCharmCompact(calcGiftCharm(totalPrice, false))} Charm (1 per 5 coins · VIPs +20%)
        </p>

        {canAfford ? (
          <button
            type="button"
            disabled={!activeRecipient}
            onClick={() => {
              if (!activeRecipient) return;
              onSendGift(activeRecipient.id, selectedGift, combo);
              onClose();
            }}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#F25C69] to-[#EC4899] hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold transition-all cursor-pointer shadow-lg"
          >
            {unlimited
              ? `Send ${selectedGift.name}${combo > 1 ? ` ×${combo}` : ''} (∞ Unlimited)`
              : `Send ${selectedGift.name}${combo > 1 ? ` ×${combo}` : ''} (${totalPrice.toLocaleString('en-IN')} coins)`}
          </button>
        ) : onOpenCoins ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCoins();
            }}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#FFB020] to-[#F97316] hover:brightness-110 text-[#101223] text-sm font-bold transition-all cursor-pointer"
          >
            Not enough coins · Buy Coins (₹99)
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#F25C69] opacity-50 cursor-not-allowed text-white text-sm font-semibold"
          >
            Not enough coins
          </button>
        )}
      </div>
    </div>
  );
}
