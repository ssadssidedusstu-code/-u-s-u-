import { CheckCircle2, Play, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import type { BingoState } from '../../../shared/types.ts';

interface BingoGameProps {
  game: BingoState;
  selfId: string;
  onStart: () => void;
  onCallNext: () => void;
  onToggleAuto: () => void;
  onMark: (num: number) => void;
  onClaim: () => void;
}

const HEADERS = ['B', 'I', 'N', 'G', 'O'];

function letterFor(n: number): string {
  if (n <= 15) return 'B';
  if (n <= 30) return 'I';
  if (n <= 45) return 'N';
  if (n <= 60) return 'G';
  return 'O';
}

export function BingoGame({
  game,
  selfId,
  onStart,
  onCallNext,
  onToggleAuto,
  onMark,
  onClaim,
}: BingoGameProps) {
  const calledSet = new Set(game.calledNumbers);
  const myMarkedSet = new Set(game.myCard?.marked ?? [0]);
  const isWinner = game.winnerId === selfId;

  if (game.phase === 'lobby') {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-5">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#3B82F6] to-[#6366F1] flex items-center justify-center font-display text-3xl font-bold text-white shadow-lg">
          B
        </div>
        <div className="space-y-2 max-w-md">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
            Room Bingo
          </h2>
          <p className="text-sm text-[#9AA8C7] leading-relaxed">
            Every player and bot in this voice room receives a unique 5×5 card. Daub called numbers and hit <strong className="text-[#F8FAFC]">Bingo!</strong> on any row, column, or diagonal first.
          </p>
        </div>
        <button
          type="button"
          onClick={onStart}
          className="inline-flex items-center gap-2 px-7 py-3 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#3B82F6] to-[#6366F1] hover:brightness-110 text-white text-sm font-bold transition-all cursor-pointer active:scale-[0.98]"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Start Bingo Round</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      {/* Winner Banner */}
      {game.phase === 'finished' && (
        <div className="rounded-2xl bg-gradient-to-r from-[#FFB020]/20 to-[#FF5A6E]/20 border border-[#FFB020]/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#FFB020] shrink-0" />
            <div>
              <p className="font-display text-base font-bold text-[#F8FAFC]">
                {game.winnerName ? `${game.winnerName} got Bingo!` : 'Round finished!'}
              </p>
              <p className="text-xs text-[#DCE4F5]">
                {isWinner ? 'You scored +50 room points.' : 'Start a fresh card to play again.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#FFB020] hover:bg-[#FFC24D] text-[#101223] text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Round</span>
          </button>
        </div>
      )}

      {/* Caller Bar */}
      <div className="rounded-3xl bg-[#191E38]/95 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FF5A6E] to-[#FF7B54] flex flex-col items-center justify-center shrink-0 shadow-md">
            <span className="text-[10px] font-bold text-white/90 leading-none">
              {game.lastNumber ? letterFor(game.lastNumber) : '—'}
            </span>
            <span className="font-display text-2xl font-bold text-white leading-none tabular-nums mt-0.5">
              {game.lastNumber ?? '--'}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#9AA8C7] flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-[#10B981]" />
              <span className="tabular-nums">{game.calledNumbers.length}/75 numbers called</span>
            </p>
            <div className="flex items-center gap-1.5 mt-1.5 overflow-x-auto chime-scroll max-w-[210px] sm:max-w-[300px]">
              {game.calledNumbers
                .slice(-6)
                .reverse()
                .map((num, idx) => (
                  <span
                    key={`${num}-${idx}`}
                    className={`px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums shrink-0 ${
                      idx === 0
                        ? 'bg-[#FFB020] text-[#101223]'
                        : 'bg-[#101223] text-[#9AA8C7] border border-white/8'
                    }`}
                  >
                    {letterFor(num)}-{num}
                  </span>
                ))}
            </div>
          </div>
        </div>

        {game.phase === 'playing' && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleAuto}
              className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                game.autoCall
                  ? 'bg-[#10B981]/20 text-[#6EE7B7] border border-[#10B981]/40'
                  : 'bg-[#101223] text-[#9AA8C7] border border-white/10'
              }`}
            >
              Auto: {game.autoCall ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onCallNext}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-[#3B82F6] hover:bg-[#4F90F8] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Call Next
            </button>
          </div>
        )}
      </div>

      {/* Main Split: Card + Room Standings */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-4 items-start">
        {game.myCard ? (
          <div className="rounded-3xl bg-[#191E38]/95 border border-white/10 p-4 sm:p-5 space-y-3">
            <div className="grid grid-cols-5 gap-2">
              {HEADERS.map((letter) => (
                <div
                  key={letter}
                  className="text-center font-display text-sm sm:text-base font-bold text-[#FFB020] py-1"
                >
                  {letter}
                </div>
              ))}
              {game.myCard.grid.flatMap((row, rIdx) =>
                row.map((num, cIdx) => {
                  const isFree = num === 0;
                  const marked = isFree || myMarkedSet.has(num);
                  const callable = !isFree && calledSet.has(num);
                  return (
                    <button
                      key={`${rIdx}-${cIdx}`}
                      type="button"
                      onClick={() => !isFree && onMark(num)}
                      disabled={isFree || game.phase !== 'playing'}
                      className={`aspect-square rounded-2xl flex items-center justify-center font-display text-sm sm:text-lg font-bold tabular-nums transition-all cursor-pointer select-none ${
                        isFree
                          ? 'bg-gradient-to-br from-[#FFB020] to-[#F97316] text-[#101223] cursor-default'
                          : marked
                            ? 'bg-[#10B981] text-[#101223] scale-[0.97]'
                            : callable
                              ? 'bg-[#3B82F6]/25 text-white border-2 border-[#3B82F6] hover:bg-[#3B82F6]/40'
                              : 'bg-[#101223] text-[#9AA8C7] border border-white/8 hover:border-white/20'
                      }`}
                    >
                      {isFree ? 'FREE' : num}
                    </button>
                  );
                }),
              )}
            </div>

            {game.phase === 'playing' && (
              <button
                type="button"
                onClick={onClaim}
                className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#FF5A6E] to-[#FF7B54] hover:brightness-110 text-white font-display text-base font-bold tracking-wide transition-all cursor-pointer active:scale-[0.98] flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>Claim BINGO!</span>
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-3xl bg-[#191E38] border border-white/10 p-8 text-center space-y-3">
            <p className="text-sm text-[#9AA8C7]">You joined mid-round. Start a new round to get a card!</p>
            <button
              type="button"
              onClick={onStart}
              className="px-5 py-2.5 rounded-xl bg-[#3B82F6] text-white text-xs font-bold cursor-pointer"
            >
              Start Fresh Round
            </button>
          </div>
        )}

        {/* Mini Standings */}
        <div className="rounded-3xl bg-[#191E38]/95 border border-white/10 p-4 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
            Cards ({game.playerCount})
          </h3>
          <div className="space-y-2">
            {game.leaderboard.map((row) => (
              <div
                key={row.userId}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className={`truncate ${row.userId === selfId ? 'text-[#FFB020] font-bold' : 'text-[#DCE4F5]'}`}>
                  {row.name}
                </span>
                <span className="tabular-nums text-[#9AA8C7] shrink-0">
                  {row.markedCount}/25
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
