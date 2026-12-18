import { useState } from 'react';
import { Play, RotateCcw, SkipForward, Trophy } from 'lucide-react';
import type { BoardColor, JackarooCard, JackarooPlayer, JackarooState } from '../../../shared/types.ts';

interface JackarooGameProps {
  game: JackarooState;
  selfId: string;
  onStart: (fillBots: boolean) => void;
  onPlayCard: (
    cardId: string,
    marbleIndex: number,
    swapTarget?: { playerId: string; marbleIndex: number },
  ) => void;
  onPass: () => void;
}

const COLOR_HEX: Record<BoardColor, string> = {
  red: '#FF5A6E',
  blue: '#3B82F6',
  green: '#10B981',
  yellow: '#FFB020',
};

const TRACK_LEN = 24;

function polarPoint(index: number, radius: number, cx = 180, cy = 180) {
  const angle = (index / TRACK_LEN) * Math.PI * 2 - Math.PI / 2;
  return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
}

function cardHint(card: JackarooCard): string {
  if (card.rank === 'A') return 'Out / +1';
  if (card.rank === 'K') return 'Out / +13';
  if (card.rank === '4') return 'Back 4';
  if (card.rank === 'J') return 'Swap / +11';
  if (card.rank === 'Q') return '+12';
  return `+${card.rank}`;
}

function isMarbleEligible(card: JackarooCard | null, relPos: number): boolean {
  if (!card || relPos === 25) return false;
  if (relPos === -1) return card.rank === 'A' || card.rank === 'K';
  if (card.rank === '4') return relPos > 0 && relPos < TRACK_LEN;
  if (card.rank === 'A') return relPos + 1 <= 25;
  if (card.rank === 'K') return relPos + 13 <= 25;
  if (card.rank === 'Q') return relPos + 12 <= 25;
  if (card.rank === 'J') return relPos + 11 <= 25;
  return relPos + Number(card.rank) <= 25;
}

export function JackarooGame({
  game,
  selfId,
  onStart,
  onPlayCard,
  onPass,
}: JackarooGameProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const activePlayer = game.players[game.turnIndex] ?? null;
  const isMyTurn = game.phase === 'playing' && activePlayer?.id === selfId;
  const selectedCard = game.myHand.find((c) => c.id === selectedCardId) ?? null;

  if (game.phase === 'lobby') {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-5">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#FF5A6E] to-[#E03A59] flex items-center justify-center font-display text-3xl font-bold text-white shadow-lg">
          J
        </div>
        <div className="space-y-2 max-w-md">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
            Jackaroo
          </h2>
          <p className="text-sm text-[#9AA8C7] leading-relaxed">
            Play cards to race both of your marbles around the circular track. <strong className="text-[#F8FAFC]">A / K</strong> brings a marble out, <strong className="text-[#F8FAFC]">4</strong> steps backward, and <strong className="text-[#F8FAFC]">J</strong> swaps or moves +11.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onStart(false)}
            className="inline-flex items-center gap-2 px-6 py-3 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#FF5A6E] to-[#FF7B54] hover:brightness-110 text-white text-sm font-bold cursor-pointer active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Jackaroo</span>
          </button>
        </div>
      </div>
    );
  }

  const trackCells = Array.from({ length: TRACK_LEN }, (_, idx) => {
    const pt = polarPoint(idx, 134);
    const isStartSlot = idx % 6 === 0;
    const ownerColor = isStartSlot ? COLOR_HEX[(['red', 'blue', 'green', 'yellow'] as BoardColor[])[idx / 6]] : null;
    return { idx, pt, ownerColor };
  });

  const handleMarbleClick = (player: JackarooPlayer, marbleIdx: number) => {
    if (!isMyTurn || !selectedCard) return;
    if (player.id !== selfId) return;
    onPlayCard(selectedCard.id, marbleIdx);
    setSelectedCardId(null);
  };

  return (
    <div className="p-4 sm:p-5 max-w-3xl mx-auto space-y-4">
      {/* Turn & Winner Header */}
      <div className="rounded-2xl bg-[#191E38]/95 border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {game.phase === 'finished' ? (
            <p className="font-display text-base font-bold text-[#FFB020] flex items-center gap-2">
              <Trophy className="w-4 h-4" />
              {game.winnerName} won Jackaroo!
            </p>
          ) : (
            <p className="font-display text-sm sm:text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: activePlayer ? COLOR_HEX[activePlayer.color] : '#9AA8C7' }}
              />
              <span>
                {isMyTurn ? 'Your turn — pick a card & marble' : `${activePlayer?.name ?? 'Player'}'s turn`}
              </span>
            </p>
          )}
          {game.lastCard && (
            <p className="text-xs text-[#9AA8C7] truncate mt-0.5">
              {game.lastCard.playerName} played {game.lastCard.card.rank}{game.lastCard.card.suit} · {game.lastCard.note}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onStart(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/16 text-[#F8FAFC] text-xs font-semibold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restart</span>
        </button>
      </div>

      {/* Board + Players */}
      <div className="grid grid-cols-1 md:grid-cols-[360px_1fr] gap-4 items-center">
        <div className="mx-auto w-full max-w-[360px] rounded-3xl bg-[#141830] border border-white/10 p-2">
          <svg viewBox="0 0 360 360" className="w-full h-auto">
            {/* Outer ring line */}
            <circle cx="180" cy="180" r="134" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="20" />
            <circle cx="180" cy="180" r="62" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
            <text
              x="180"
              y="176"
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="14"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              JACKAROO
            </text>
            <text
              x="180"
              y="194"
              textAnchor="middle"
              fill="#9AA8C7"
              fontSize="10"
            >
              Deck: {game.deckRemaining}
            </text>

            {/* 24 Track Slots */}
            {trackCells.map(({ idx, pt, ownerColor }) => (
              <g key={idx}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={ownerColor ? 13 : 10}
                  fill={ownerColor ? `${ownerColor}30` : '#1E2444'}
                  stroke={ownerColor ?? 'rgba(255,255,255,0.22)'}
                  strokeWidth={ownerColor ? 2.5 : 1.5}
                />
              </g>
            ))}

            {/* Player Marbles */}
            {game.players.map((player) =>
              player.marbles.map((relPos, mIdx) => {
                let cx = 180;
                let cy = 180;
                if (relPos === -1) {
                  const basePt = polarPoint(player.slot * 6, 166);
                  cx = basePt.x + (mIdx === 0 ? -9 : 9);
                  cy = basePt.y + (mIdx === 0 ? -5 : 5);
                } else if (relPos < TRACK_LEN) {
                  const absIdx = (player.slot * 6 + relPos) % TRACK_LEN;
                  const trackPt = polarPoint(absIdx, 134);
                  cx = trackPt.x + (mIdx === 0 ? -3 : 3);
                  cy = trackPt.y;
                } else if (relPos === 24) {
                  const homePt = polarPoint(player.slot * 6, 94);
                  cx = homePt.x;
                  cy = homePt.y;
                } else {
                  const goalPt = polarPoint(player.slot * 6, 46);
                  cx = goalPt.x + (mIdx === 0 ? -6 : 6);
                  cy = goalPt.y;
                }
                const selectable = isMyTurn && player.id === selfId && isMarbleEligible(selectedCard, relPos);
                return (
                  <g
                    key={`${player.id}-${mIdx}`}
                    onClick={() => handleMarbleClick(player, mIdx)}
                    className={selectable ? 'cursor-pointer' : ''}
                  >
                    {selectable && (
                      <circle cx={cx} cy={cy} r="13" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="4 2" />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r="9"
                      fill={COLOR_HEX[player.color]}
                      stroke="#101223"
                      strokeWidth="2"
                    />
                    <text
                      x={cx}
                      y={cy + 3.5}
                      textAnchor="middle"
                      fill="#101223"
                      fontSize="9"
                      fontWeight="800"
                    >
                      {mIdx + 1}
                    </text>
                  </g>
                );
              }),
            )}
          </svg>
        </div>

        {/* Right Side: Players & Your Marble Controls */}
        <div className="space-y-3">
          <div className="rounded-3xl bg-[#191E38]/95 border border-white/10 p-4 space-y-2.5">
            <h3 className="font-display text-xs font-bold text-[#9AA8C7] uppercase tracking-wider">
              Players
            </h3>
            {game.players.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                  idx === game.turnIndex && game.phase === 'playing'
                    ? 'bg-white/10 border-white/25'
                    : 'bg-[#101223]/60 border-white/6'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: COLOR_HEX[p.color] }} />
                  <span className="font-semibold text-[#F8FAFC] truncate">{p.name}</span>
                </div>
                <span className="text-[#9AA8C7] tabular-nums shrink-0">
                  {p.marbles.filter((m) => m === 25).length}/2 home
                </span>
              </div>
            ))}
          </div>

          {/* Direct Marble Quick-Move Buttons when a card is selected */}
          {isMyTurn && selectedCard && (
            <div className="rounded-2xl bg-[#3B82F6]/15 border border-[#3B82F6]/40 p-3 space-y-2">
              <p className="text-xs font-semibold text-white">
                Move marble with {selectedCard.rank}{selectedCard.suit}:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {game.players
                  .find((p) => p.id === selfId)
                  ?.marbles.map((pos, mIdx) => {
                    const ok = isMarbleEligible(selectedCard, pos);
                    return (
                      <button
                        key={mIdx}
                        type="button"
                        disabled={!ok}
                        onClick={() => {
                          onPlayCard(selectedCard.id, mIdx);
                          setSelectedCardId(null);
                        }}
                        className="py-2 px-3 rounded-xl bg-[#3B82F6] hover:bg-[#4F90F8] disabled:bg-white/10 disabled:text-[#6F7FA3] text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                      >
                        Marble {mIdx + 1} ({pos === -1 ? 'Base' : pos === 25 ? 'Done' : pos === 24 ? 'Home' : `#${pos + 1}`})
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Hand of Cards */}
      {game.myHand.length > 0 && game.phase === 'playing' && (
        <div className="rounded-3xl bg-[#191E38]/95 border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#9AA8C7]">Your Cards</span>
            {isMyTurn && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCardId(null);
                  onPass();
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-[#9AA8C7] hover:text-white text-xs font-semibold cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Pass & Redraw</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2.5">
            {game.myHand.map((card) => {
              const isRed = card.suit === '♥' || card.suit === '♦';
              const selected = selectedCardId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={!isMyTurn}
                  onClick={() => setSelectedCardId(selected ? null : card.id)}
                  className={`rounded-2xl p-3 bg-white text-center transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    selected
                      ? 'ring-4 ring-[#FFB020] -translate-y-1 shadow-xl'
                      : 'hover:-translate-y-0.5'
                  }`}
                >
                  <p className={`font-display text-lg sm:text-xl font-bold leading-none ${isRed ? 'text-[#E11D48]' : 'text-[#0F172A]'}`}>
                    {card.rank}{card.suit}
                  </p>
                  <p className="text-[10px] font-bold text-[#475569] mt-1.5 whitespace-nowrap">
                    {cardHint(card)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
