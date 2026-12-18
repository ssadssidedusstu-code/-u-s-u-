import React from 'react';

export type BannerArtId =
  | 'draw'
  | 'emoji_quiz'
  | 'bingo'
  | 'jackaroo'
  | 'ludo'
  | 'dice'
  | 'voice'
  | 'coins';

export function GameBannerArt({ id, className = '' }: { id: BannerArtId; className?: string }) {
  switch (id) {
    case 'draw':
      return (
        <svg viewBox="0 0 140 110" className={className} aria-hidden="true">
          <circle cx="96" cy="56" r="40" fill="rgba(255,255,255,0.16)" />
          {/* Palette */}
          <ellipse cx="78" cy="64" rx="34" ry="26" fill="#FDE68A" stroke="#92400E" strokeWidth="3" />
          <circle cx="62" cy="54" r="6" fill="#EF4444" />
          <circle cx="78" cy="48" r="6" fill="#3B82F6" />
          <circle cx="94" cy="54" r="6" fill="#10B981" />
          <circle cx="66" cy="70" r="6" fill="#A855F7" />
          <circle cx="88" cy="73" r="6" fill="#F59E0B" />
          {/* Brush */}
          <path d="M98 18 L122 30 L84 68 L74 58 Z" fill="#FFFFFF" stroke="#92400E" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M98 18 L122 30 L114 38 L92 26 Z" fill="#EC4899" />
          <path d="M68 62 C62 66 56 76 62 82 C68 86 78 78 80 70 Z" fill="#38BDF8" stroke="#0369A1" strokeWidth="2" />
          {/* Spark stars */}
          <circle cx="38" cy="30" r="4" fill="#FEF08A" />
          <circle cx="118" cy="78" r="5" fill="#FDE047" />
        </svg>
      );

    case 'emoji_quiz':
      return (
        <svg viewBox="0 0 140 110" className={className} aria-hidden="true">
          <circle cx="92" cy="54" r="38" fill="rgba(255,255,255,0.18)" />
          {/* Spy / Detective hat & coat */}
          <ellipse cx="90" cy="40" rx="28" ry="6" fill="#1E293B" />
          <path d="M70 40 L74 18 C74 14 106 14 106 18 L110 40 Z" fill="#0F172A" />
          <rect x="72" y="33" width="36" height="5" rx="2" fill="#38BDF8" />
          <circle cx="90" cy="56" r="17" fill="#FED7AA" />
          {/* Sunglasses */}
          <rect x="76" y="50" width="12" height="8" rx="3" fill="#0F172A" />
          <rect x="92" y="50" width="12" height="8" rx="3" fill="#0F172A" />
          <line x1="88" y1="54" x2="92" y2="54" stroke="#0F172A" strokeWidth="2.5" />
          {/* Trench coat */}
          <path d="M62 104 C62 80 74 70 90 70 C106 70 118 80 118 104 Z" fill="#1E293B" />
          <path d="M84 72 L90 88 L96 72" fill="#F8FAFC" />
          {/* Magnifier */}
          <circle cx="48" cy="64" r="14" fill="rgba(255,255,255,0.45)" stroke="#FFFFFF" strokeWidth="4" />
          <line x1="38" y1="74" x2="26" y2="88" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );

    case 'bingo':
      return (
        <svg viewBox="0 0 110 90" className={className} aria-hidden="true">
          <circle cx="70" cy="48" r="30" fill="#FFFFFF" stroke="#D97706" strokeWidth="3" />
          <circle cx="70" cy="48" r="20" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2.5" />
          <text x="70" y="55" textAnchor="middle" fill="#B45309" fontWeight="800" fontSize="20" fontFamily="Plus Jakarta Sans, sans-serif">7</text>
          <circle cx="34" cy="28" r="14" fill="#EC4899" stroke="#FFFFFF" strokeWidth="2.5" />
          <text x="34" y="33" textAnchor="middle" fill="#FFFFFF" fontWeight="800" fontSize="12" fontFamily="Plus Jakarta Sans, sans-serif">B</text>
          <circle cx="42" cy="66" r="12" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="2.5" />
          <text x="42" y="70" textAnchor="middle" fill="#FFFFFF" fontWeight="800" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif">5</text>
        </svg>
      );

    case 'jackaroo':
      return (
        <svg viewBox="0 0 110 90" className={className} aria-hidden="true">
          {/* Card 1 */}
          <g transform="rotate(-14 55 48)">
            <rect x="36" y="16" width="38" height="52" rx="7" fill="#FFFFFF" stroke="#78350F" strokeWidth="2.5" />
            <text x="55" y="48" textAnchor="middle" fill="#DC2626" fontWeight="800" fontSize="20" fontFamily="Plus Jakarta Sans, sans-serif">A</text>
          </g>
          {/* Card 2 */}
          <g transform="rotate(10 68 48)">
            <rect x="52" y="18" width="38" height="52" rx="7" fill="#FEF9C3" stroke="#92400E" strokeWidth="2.5" />
            <text x="71" y="50" textAnchor="middle" fill="#0F172A" fontWeight="800" fontSize="18" fontFamily="Plus Jakarta Sans, sans-serif">K♠</text>
          </g>
          {/* Marbles */}
          <circle cx="32" cy="68" r="10" fill="#EF4444" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="29" cy="64" r="3" fill="rgba(255,255,255,0.75)" />
          <circle cx="88" cy="70" r="9" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="85" cy="66" r="2.5" fill="rgba(255,255,255,0.75)" />
        </svg>
      );

    case 'ludo':
      return (
        <svg viewBox="0 0 110 90" className={className} aria-hidden="true">
          {/* Board corner */}
          <rect x="26" y="20" width="60" height="54" rx="12" fill="#FFFFFF" stroke="#0F766E" strokeWidth="2.5" />
          <rect x="32" y="26" width="22" height="19" rx="4" fill="#EF4444" />
          <rect x="58" y="26" width="22" height="19" rx="4" fill="#10B981" />
          <rect x="32" y="49" width="22" height="19" rx="4" fill="#3B82F6" />
          <rect x="58" y="49" width="22" height="19" rx="4" fill="#F59E0B" />
          {/* Crown pawn */}
          <circle cx="82" cy="30" r="12" fill="#FDE047" stroke="#B45309" strokeWidth="2" />
          <text x="82" y="35" textAnchor="middle" fill="#92400E" fontWeight="900" fontSize="13">6</text>
        </svg>
      );

    case 'dice':
      return (
        <svg viewBox="0 0 110 90" className={className} aria-hidden="true">
          <g transform="rotate(-12 42 44)">
            <rect x="22" y="24" width="40" height="40" rx="10" fill="#FFFFFF" stroke="#5B21B6" strokeWidth="2.5" />
            <circle cx="34" cy="36" r="3.5" fill="#6D28D9" />
            <circle cx="50" cy="52" r="3.5" fill="#6D28D9" />
            <circle cx="42" cy="44" r="3.5" fill="#EC4899" />
          </g>
          <g transform="rotate(14 74 52)">
            <rect x="56" y="32" width="36" height="36" rx="9" fill="#FEF3C7" stroke="#B45309" strokeWidth="2.5" />
            <circle cx="67" cy="43" r="3" fill="#B45309" />
            <circle cx="81" cy="43" r="3" fill="#B45309" />
            <circle cx="67" cy="57" r="3" fill="#B45309" />
            <circle cx="81" cy="57" r="3" fill="#B45309" />
          </g>
        </svg>
      );

    case 'voice':
      return (
        <svg viewBox="0 0 110 90" className={className} aria-hidden="true">
          <circle cx="62" cy="46" r="30" fill="rgba(255,255,255,0.18)" />
          <rect x="50" y="18" width="24" height="36" rx="12" fill="#FFFFFF" stroke="#047857" strokeWidth="2.5" />
          <line x1="56" y1="30" x2="68" y2="30" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="56" y1="38" x2="68" y2="38" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M42 42 C42 58 82 58 82 42" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <line x1="62" y1="58" x2="62" y2="74" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <line x1="50" y1="74" x2="74" y2="74" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'coins':
      return (
        <svg viewBox="0 0 110 90" className={className} aria-hidden="true">
          {/* Gift box with gold bow */}
          <rect x="42" y="34" width="48" height="40" rx="8" fill="#FDE68A" stroke="#B45309" strokeWidth="2.5" />
          <rect x="38" y="26" width="56" height="12" rx="4" fill="#FBBF24" stroke="#B45309" strokeWidth="2.5" />
          <rect x="61" y="26" width="10" height="48" fill="#EF4444" />
          <path d="M66 26 C52 10 42 22 66 26 C90 22 80 10 66 26 Z" fill="#EF4444" stroke="#991B1B" strokeWidth="1.5" />
          {/* Floating coins */}
          <circle cx="28" cy="54" r="12" fill="#FBBF24" stroke="#B45309" strokeWidth="2.5" />
          <text x="28" y="59" textAnchor="middle" fill="#78350F" fontWeight="900" fontSize="13">₹</text>
          <circle cx="92" cy="18" r="7" fill="#FEF08A" stroke="#D97706" strokeWidth="2" />
        </svg>
      );
  }
}
