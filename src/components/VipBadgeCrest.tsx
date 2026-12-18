import { useState } from 'react';
import { VIP_LEVELS, type VipLevelTier } from '../../shared/types.ts';

interface VipBadgeCrestProps {
  level: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const CREST_PALETTES: Record<
  VipLevelTier['family'],
  {
    shieldTop: string;
    shieldMid: string;
    shieldBot: string;
    wingOuter: string;
    wingInner: string;
    trimTop: string;
    trimBot: string;
    gem: string;
    glow: string;
  }
> = {
  // V1 - V2: Sapphire / Steel Blue
  sapphire: {
    shieldTop: '#60A5FA',
    shieldMid: '#2563EB',
    shieldBot: '#1E3A8A',
    wingOuter: '#E2E8F0',
    wingInner: '#94A3B8',
    trimTop: '#F1F5F9',
    trimBot: '#64748B',
    gem: '#BAE6FD',
    glow: 'rgba(96, 165, 250, 0.35)',
  },
  // V3 - V4: Ice Cyan / Aqua Crystal
  crystal: {
    shieldTop: '#67E8F9',
    shieldMid: '#06B6D4',
    shieldBot: '#0E7490',
    wingOuter: '#A5F3FC',
    wingInner: '#22D3EE',
    trimTop: '#ECFEFF',
    trimBot: '#0284C7',
    gem: '#FFFFFF',
    glow: 'rgba(34, 211, 238, 0.45)',
  },
  // V5 - V6: Radiant Gold / Amber
  gold: {
    shieldTop: '#FEF08A',
    shieldMid: '#F59E0B',
    shieldBot: '#B45309',
    wingOuter: '#FDE68A',
    wingInner: '#D97706',
    trimTop: '#FFFBEB',
    trimBot: '#92400E',
    gem: '#FFF7ED',
    glow: 'rgba(245, 158, 11, 0.45)',
  },
  // V7 - V8: Amethyst Purple / Magenta & Gold
  amethyst: {
    shieldTop: '#E879F9',
    shieldMid: '#9333EA',
    shieldBot: '#581C87',
    wingOuter: '#FDE047',
    wingInner: '#D946EF',
    trimTop: '#FEF08A',
    trimBot: '#A855F7',
    gem: '#FDF4FF',
    glow: 'rgba(217, 70, 239, 0.45)',
  },
  // V9 - V10: Crimson Ruby & Blazing Gold
  crimson: {
    shieldTop: '#FB7185',
    shieldMid: '#DC2626',
    shieldBot: '#7F1D1D',
    wingOuter: '#FDE047',
    wingInner: '#F97316',
    trimTop: '#FEF9C3',
    trimBot: '#B91C1C',
    gem: '#FEF08A',
    glow: 'rgba(239, 68, 68, 0.5)',
  },
};

function getFamily(level: number): VipLevelTier['family'] {
  if (level <= 2) return 'sapphire';
  if (level <= 4) return 'crystal';
  if (level <= 6) return 'gold';
  if (level <= 8) return 'amethyst';
  return 'crimson';
}

export function VipBadgeCrest({ level, size = 'sm', className = '' }: VipBadgeCrestProps) {
  const safeLevel = Math.max(1, Math.min(10, Math.round(level || 1)));
  const family = getFamily(safeLevel);
  const p = CREST_PALETTES[family];
  const uid = `vip_${safeLevel}_${size}`;

  const dim =
    size === 'lg'
      ? 'w-20 h-14'
      : size === 'md'
        ? 'w-14 h-10'
        : size === 'sm'
          ? 'w-9 h-6'
          : 'w-7 h-5';

  const isHigher = safeLevel % 2 === 0;
  const isOrnate = safeLevel >= 5;
  const isRoyal = safeLevel >= 7;
  const isSupreme = safeLevel >= 9;

  return (
    <svg
      viewBox="0 0 96 64"
      className={`${dim} shrink-0 ${className}`}
      style={{ filter: `drop-shadow(0 2px 8px ${p.glow})` }}
      aria-label={`VIP ${safeLevel}`}
      role="img"
    >
      <defs>
        <linearGradient id={`${uid}_shield`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.shieldTop} />
          <stop offset="52%" stopColor={p.shieldMid} />
          <stop offset="100%" stopColor={p.shieldBot} />
        </linearGradient>
        <linearGradient id={`${uid}_wing`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.wingOuter} />
          <stop offset="100%" stopColor={p.wingInner} />
        </linearGradient>
        <linearGradient id={`${uid}_trim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.trimTop} />
          <stop offset="100%" stopColor={p.trimBot} />
        </linearGradient>
      </defs>

      {/* Left Wing */}
      <path
        d={
          isSupreme
            ? 'M48 34 L12 10 L18 28 L6 24 L20 42 L14 48 L36 48 Z'
            : isRoyal
              ? 'M48 34 L14 14 L18 30 L8 28 L24 44 L36 48 Z'
              : isOrnate
                ? 'M48 34 L16 18 L20 34 L12 34 L28 46 L40 48 Z'
                : 'M48 34 L18 22 L22 36 L16 38 L32 46 Z'
        }
        fill={`url(#${uid}_wing)`}
        stroke={p.trimBot}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Right Wing */}
      <path
        d={
          isSupreme
            ? 'M48 34 L84 10 L78 28 L90 24 L76 42 L82 48 L60 48 Z'
            : isRoyal
              ? 'M48 34 L82 14 L78 30 L88 28 L72 44 L60 48 Z'
              : isOrnate
                ? 'M48 34 L80 18 L76 34 L84 34 L68 46 L56 48 Z'
                : 'M48 34 L78 22 L74 36 L80 38 L64 46 Z'
        }
        fill={`url(#${uid}_wing)`}
        stroke={p.trimBot}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Top Crown / Spike accent */}
      <path
        d={
          isRoyal || isHigher
            ? 'M36 16 L43 8 L48 13 L53 8 L60 16 Z'
            : 'M41 15 L48 7 L55 15 Z'
        }
        fill={`url(#${uid}_trim)`}
        stroke={p.trimBot}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Main Crest Shield */}
      <path
        d="M48 13 L71 21 L67 45 L48 56 L29 45 L25 21 Z"
        fill={`url(#${uid}_shield)`}
        stroke={`url(#${uid}_trim)`}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Inner beveled sheen */}
      <path
        d="M48 17 L66 23.5 L62.5 42.5 L48 51 L33.5 42.5 L30 23.5 Z"
        fill="none"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.2"
      />

      {/* Top diamond jewel */}
      <polygon points="48,10 52,15 48,20 44,15" fill={p.gem} stroke={p.trimBot} strokeWidth="1" />

      {/* Center Bold V{n} Label */}
      <text
        x="48"
        y="40.5"
        textAnchor="middle"
        fill="#FFFFFF"
        stroke="rgba(15,23,42,0.72)"
        strokeWidth="2.8"
        paintOrder="stroke"
        fontSize={safeLevel === 10 ? '17.5' : '20'}
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="-0.5"
      >
        V{safeLevel}
      </text>
    </svg>
  );
}

function GoldLotusCoin() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#F59E0B" stroke="#FDE047" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="7.5" fill="#D97706" />
      <path
        d="M12 6.5 C13.5 9 13.5 11.5 12 14 C10.5 11.5 10.5 9 12 6.5 Z M8 11 C10 11 11.5 12.2 12 14 C9.8 14 8.5 13 8 11 Z M16 11 C14 11 12.5 12.2 12 14 C14.2 14 15.5 13 16 11 Z"
        fill="#FEF08A"
      />
      <rect x="8.5" y="15" width="7" height="1.6" rx="0.8" fill="#FEF08A" />
    </svg>
  );
}

interface VipLevelsStripProps {
  currentLevel?: number;
  selectedLevel?: number;
  onSelectLevel?: (level: number) => void;
}

export function VipLevelsStrip({
  currentLevel = 0,
  selectedLevel,
  onSelectLevel,
}: VipLevelsStripProps) {
  const [internalSelected, setInternalSelected] = useState<number>(
    currentLevel > 0 ? currentLevel : 1,
  );
  const activeSelected = selectedLevel ?? internalSelected;

  const handleSelect = (lvl: number) => {
    setInternalSelected(lvl);
    onSelectLevel?.(lvl);
  };

  return (
    <section className="rounded-3xl bg-[#100F17] border border-white/10 p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h3 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight">
          VIP levels
        </h3>
        {currentLevel > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FDE68A]">
            <span>Active:</span>
            <VipBadgeCrest level={currentLevel} size="xs" />
          </span>
        )}
      </div>

      <div className="flex items-stretch gap-3 overflow-x-auto chime-scroll pb-1.5 snap-x">
        {VIP_LEVELS.map((tier) => {
          const isSelected = activeSelected === tier.level;
          const isCurrent = currentLevel === tier.level;
          return (
            <button
              key={tier.level}
              type="button"
              onClick={() => handleSelect(tier.level)}
              className={`snap-start shrink-0 w-[132px] sm:w-[144px] rounded-2xl p-4 flex flex-col items-center text-center gap-2 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#1D1B28] border-2 border-[#F5D77F] shadow-[0_0_22px_rgba(245,215,127,0.2)]'
                  : 'bg-[#1A1822] border border-white/8 hover:border-white/25'
              }`}
            >
              <div className="relative py-1">
                <VipBadgeCrest level={tier.level} size="lg" />
                {isCurrent && (
                  <span className="absolute -top-1 -right-2 px-1.5 py-0.5 rounded-full bg-[#10B981] text-[#052E16] text-[9px] font-black leading-none">
                    NOW
                  </span>
                )}
              </div>
              <p className="font-display text-base font-extrabold text-white leading-tight">
                {tier.label}
              </p>
              <p className="text-xs font-medium text-[#94A3B8] tabular-nums leading-none">
                {tier.points.toLocaleString('en-IN')} pts
              </p>
              <div className="inline-flex items-center gap-1.5 pt-1 text-xs font-extrabold text-[#FDE047] tabular-nums">
                <GoldLotusCoin />
                <span>{tier.dailyCoins.toLocaleString('en-IN')}/day</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
