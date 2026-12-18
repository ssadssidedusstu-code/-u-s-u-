import { Dices, Play, RotateCcw, Star, Trophy } from 'lucide-react';
import type { BoardColor, LudoState } from '../../../shared/types.ts';

interface LudoGameProps {
  game: LudoState;
  selfId: string;
  onStart: (fillBots: boolean) => void;
  onRoll: () => void;
  onMove: (tokenIndex: number) => void;
}

const COLOR_HEX: Record<BoardColor, string> = {
  red: '#FF5A6E',
  blue: '#3B82F6',
  green: '#10B981',
  yellow: '#FFB020',
};

const TRACK_LEN = 24;
const SAFE_ABS = new Set([0, 3, 6, 9, 12, 15, 18, 21]);

// Crisp classic square perimeter coordinates for 24-cell Ludo loop (viewBox 0 0 360 360)
const LOOP_POINTS: Array<{ x: number; y: number }> = [
  // Red side (top-left -> top-right)
  { x: 96, y: 46 }, { x: 138, y: 46 }, { x: 180, y: 46 }, { x: 222, y: 46 }, { x: 264, y: 46 }, { x: 306, y: 46 },
  // Blue side (right top -> right bottom)
  { x: 314, y: 96 }, { x: 314, y: 138 }, { x: 314, y: 180 }, { x: 314, y: 222 }, { x: 314, y: 264 }, { x: 314, y: 306 },
  // Green side (bottom-right -> bottom-left)
  { x: 264, y: 314 }, { x: 222, y: 314 }, { x: 180, y: 314 }, { x: 138, y: 314 }, { x: 96, y: 314 }, { x: 54, y: 314 },
  // Yellow side (left bottom -> left top)
  { x: 46, y: 264 }, { x: 46, y: 222 }, { x: 46, y: 180 }, { x: 46, y: 138 }, { x: 46, y: 96 }, { x: 46, y: 54 },
];

function homeLanePoint(slot: number, step: number): { x: number; y: number } {
  // step 24 -> outer lane, 25 -> inner lane, 26 -> center
  const d = step === 24 ? 104 : step === 25 ? 64 : 20;
  if (slot === 0) return { x: 180, y: 180 - d };
  if (slot === 1) return { x: 180 + d, y: 180 };
  if (slot === 2) return { x: 180, y: 180 + d };
  return { x: 180 - d, y: 180 };
}

function yardPoint(slot: number, tokenIdx: number): { x: number; y: number } {
  const offset = tokenIdx === 0 ? -12 : 12;
  if (slot === 0) return { x: 112 + offset, y: 112 };
  if (slot === 1) return { x: 248 + offset, y: 112 };
  if (slot === 2) return { x: 248 + offset, y: 248 };
  return { x: 112 + offset, y: 248 };
}

export function LudoGame({ game, selfId, onStart, onRoll, onMove }: LudoGameProps) {
  const activePlayer = game.players[game.turnIndex] ?? null;
  const isMyTurn = game.phase === 'playing' && activePlayer?.id === selfId;

  if (game.phase === 'lobby') {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-5">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#10B981] to-[#0D9488] flex items-center justify-center text-white shadow-lg">
          <Dices className="w-8 h-8" />
        </div>
        <div className="space-y-2 max-w-md">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
            Ludo Party
          </h2>
          <p className="text-sm text-[#9AA8C7] leading-relaxed">
            Roll a <strong className="text-[#F8FAFC]">6</strong> to launch a token out of your yard and earn a bonus roll. Capture opponents on non-star squares to send them back and race both tokens home!
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onStart(false)}
            className="inline-flex items-center gap-2 px-6 py-3 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#10B981] to-[#0D9488] hover:brightness-110 text-white text-sm font-bold cursor-pointer active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Ludo</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-5 max-w-3xl mx-auto space-y-4">
      {/* Turn Header */}
      <div className="rounded-2xl bg-[#191E38]/95 border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {game.phase === 'finished' ? (
            <p className="font-display text-base font-bold text-[#FFB020] flex items-center gap-2">
              <Trophy className="w-4 h-4" />
              {game.winnerName} won Ludo!
            </p>
          ) : (
            <p className="font-display text-sm sm:text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: activePlayer ? COLOR_HEX[activePlayer.color] : '#9AA8C7' }}
              />
              <span>
                {isMyTurn
                  ? game.mustMove
                    ? `You rolled ${game.diceValue} — tap a glowing token!`
                    : 'Your turn — roll the dice!'
                  : `${activePlayer?.name ?? 'Player'}'s turn`}
              </span>
            </p>
          )}
          {game.lastNote && (
            <p className="text-xs text-[#9AA8C7] truncate mt-0.5">{game.lastNote}</p>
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

      {/* Board & Dice Panel */}
      <div className="grid grid-cols-1 md:grid-cols-[360px_1fr] gap-4 items-center">
        <div className="mx-auto w-full max-w-[360px] rounded-3xl bg-[#141830] border border-white/10 p-2">
          <svg viewBox="0 0 360 360" className="w-full h-auto">
            {/* Corner Yards */}
            <rect x="78" y="78" width="68" height="68" rx="18" fill="#FF5A6E26" stroke="#FF5A6E" strokeWidth="2" />
            <rect x="214" y="78" width="68" height="68" rx="18" fill="#3B82F626" stroke="#3B82F6" strokeWidth="2" />
            <rect x="214" y="214" width="68" height="68" rx="18" fill="#10B98126" stroke="#10B981" strokeWidth="2" />
            <rect x="78" y="214" width="68" height="68" rx="18" fill="#FFB02026" stroke="#FFB020" strokeWidth="2" />

            {/* Center Home Goal */}
            <polygon points="150,150 210,150 180,180" fill="#FF5A6E88" />
            <polygon points="210,150 210,210 180,180" fill="#3B82F688" />
            <polygon points="210,210 150,210 180,180" fill="#10B98188" />
            <polygon points="150,210 150,150 180,180" fill="#FFB02088" />
            <circle cx="180" cy="180" r="14" fill="#141830" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />

            {/* Track Cells */}
            {LOOP_POINTS.map((pt, idx) => {
              const safe = SAFE_ABS.has(idx);
              const isStart = idx % 6 === 0;
              const fill = isStart
                ? `${COLOR_HEX[(['red', 'blue', 'green', 'yellow'] as BoardColor[])[idx / 6]]}44`
                : '#1E2444';
              return (
                <g key={idx}>
                  <rect
                    x={pt.x - 16}
                    y={pt.y - 16}
                    width="32"
                    height="32"
                    rx="8"
                    fill={fill}
                    stroke={safe ? '#FFB020' : 'rgba(255,255,255,0.16)'}
                    strokeWidth={safe ? 1.8 : 1}
                  />
                  {safe && !isStart && (
                    <circle cx={pt.x} cy={pt.y} r="3" fill="#FFB020" opacity="0.7" />
                  )}
                </g>
              );
            })}

            {/* Tokens */}
            {game.players.map((player) =>
              player.tokens.map((pos, tIdx) => {
                let pt = yardPoint(player.slot, tIdx);
                if (pos >= 0 && pos < TRACK_LEN) {
                  const absIdx = (player.slot * 6 + pos) % TRACK_LEN;
                  pt = {
                    x: LOOP_POINTS[absIdx].x + (tIdx === 0 ? -4 : 4),
                    y: LOOP_POINTS[absIdx].y,
                  };
                } else if (pos >= 24) {
                  pt = homeLanePoint(player.slot, pos);
                }
                const selectable =
                  isMyTurn &&
                  game.mustMove &&
                  player.id === selfId &&
                  game.validTokenIndices.includes(tIdx);
                return (
                  <g
                    key={`${player.id}-${tIdx}`}
                    onClick={() => selectable && onMove(tIdx)}
                    className={selectable ? 'cursor-pointer' : ''}
                  >
                    {selectable && (
                      <circle cx={pt.x} cy={pt.y} r="14" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="4 2" />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="10"
                      fill={COLOR_HEX[player.color]}
                      stroke="#101223"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pt.x}
                      y={pt.y + 3.5}
                      textAnchor="middle"
                      fill="#101223"
                      fontSize="9"
                      fontWeight="800"
                    >
                      {tIdx + 1}
                    </text>
                  </g>
                );
              }),
            )}
          </svg>
        </div>

        {/* Dice & Players Controls */}
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#191E38]/95 border border-white/10 p-5 text-center space-y-4">
            <div className="mx-auto w-20 h-20 rounded-3xl bg-white text-[#101223] font-display text-4xl font-bold flex items-center justify-center shadow-lg">
              {game.diceValue ?? '—'}
            </div>

            {isMyTurn && !game.mustMove && (
              <button
                type="button"
                onClick={onRoll}
                className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#FFB020] to-[#F97316] hover:brightness-110 text-[#101223] font-display text-base font-bold cursor-pointer active:scale-[0.98] flex items-center justify-center gap-2"
              >
                <Dices className="w-5 h-5" />
                <span>Roll Dice</span>
              </button>
            )}

            {isMyTurn && game.mustMove && (
              <div className="grid grid-cols-2 gap-2">
                {game.validTokenIndices.map((tIdx) => (
                  <button
                    key={tIdx}
                    type="button"
                    onClick={() => onMove(tIdx)}
                    className="py-2.5 px-3 rounded-xl bg-[#10B981] hover:bg-[#22C992] text-[#101223] text-xs font-bold cursor-pointer"
                  >
                    Move Token {tIdx + 1}
                  </button>
                ))}
              </div>
            )}

            <p className="text-[11px] text-[#9AA8C7] flex items-center justify-center gap-1">
              <Star className="w-3 h-3 text-[#FFB020]" />
              <span>Gold-bordered squares are safe from captures.</span>
            </p>
          </div>

          <div className="rounded-3xl bg-[#191E38]/95 border border-white/10 p-4 space-y-2">
            {game.players.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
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
                  {p.tokens.filter((t) => t === 26).length}/2 home
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
