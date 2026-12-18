import { useState } from 'react';
import { Dices, Flame, Heart, Sparkles } from 'lucide-react';
import type { DiceState } from '../../../shared/types.ts';

interface DiceTruthDareGameProps {
  game: DiceState;
  onRoll: (mode: 'truth' | 'dare' | 'wildcard') => void;
}

const PIP_MAP: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DieFace({ value, rolling }: { value: number; rolling: boolean }) {
  const pips = PIP_MAP[value] ?? PIP_MAP[1];
  return (
    <div
      className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#F7F5F2] text-[#131218] grid grid-cols-3 grid-rows-3 p-3 gap-1.5 shadow-xl ${
        rolling ? 'animate-dice-tumble' : ''
      }`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-center justify-center">
          {pips.includes(i) && <span className="w-3 h-3 rounded-full bg-[#131218]" />}
        </div>
      ))}
    </div>
  );
}

export function DiceTruthDareGame({ game, onRoll }: DiceTruthDareGameProps) {
  const [rolling, setRolling] = useState(false);

  const handleRoll = (mode: 'truth' | 'dare' | 'wildcard') => {
    setRolling(true);
    onRoll(mode);
    window.setTimeout(() => setRolling(false), 450);
  };

  return (
    <div className="flex flex-col justify-between h-full p-5 sm:p-8 gap-6 max-w-2xl mx-auto w-full">
      <div className="text-center space-y-1">
        <h2 className="font-display text-2xl font-bold text-[#F7F5F2] flex items-center justify-center gap-2">
          <Dices className="w-6 h-6 text-[#2ECC8F]" />
          Lucky Dice &amp; Prompts
        </h2>
        <p className="text-xs text-[#A6A1B0]">
          Everyone in the room sees the roll and prompt live.
        </p>
      </div>

      {/* Dice & Prompt Card */}
      <div className="flex flex-col items-center gap-6 py-6 px-5 rounded-3xl bg-[#1C1A23]/90 border border-white/10">
        <div className="flex items-center justify-center gap-5">
          <DieFace value={game.diceValues[0]} rolling={rolling} />
          <DieFace value={game.diceValues[1]} rolling={rolling} />
        </div>

        <div className="text-center max-w-md space-y-2 min-h-[72px]">
          {game.promptText ? (
            <>
              <p className="text-xs font-semibold text-[#F5A623] capitalize">
                {game.lastRollerName} rolled {game.diceValues[0] + game.diceValues[1]} · {game.promptType}
              </p>
              <p className="font-display text-base sm:text-lg font-semibold text-[#F7F5F2] leading-snug">
                {game.promptText}
              </p>
            </>
          ) : (
            <p className="text-sm text-[#A6A1B0]">
              Choose Truth, Dare, or Wildcard below to roll for the stage.
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 w-full max-w-md">
          <button
            type="button"
            onClick={() => handleRoll('truth')}
            className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#24212D] hover:bg-[#312D3E] border border-white/10 text-[#F7F5F2] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Heart className="w-4 h-4 text-[#F25C69]" />
            Truth
          </button>
          <button
            type="button"
            onClick={() => handleRoll('dare')}
            className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#24212D] hover:bg-[#312D3E] border border-white/10 text-[#F7F5F2] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Flame className="w-4 h-4 text-[#F5A623]" />
            Dare
          </button>
          <button
            type="button"
            onClick={() => handleRoll('wildcard')}
            className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#2ECC8F] hover:bg-[#3EE0A0] text-[#131218] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Wildcard
          </button>
        </div>
      </div>

      {/* Recent Rolls */}
      {game.history.length > 0 && (
        <div className="space-y-2 max-h-32 overflow-y-auto chime-scroll">
          {game.history.slice(0, 4).map((h) => (
            <div
              key={h.id}
              className="flex items-start justify-between gap-3 text-xs text-[#A6A1B0] py-1.5 border-b border-white/6 last:border-0"
            >
              <span className="truncate">
                <span className="text-[#F7F5F2] font-medium">{h.rollerName}</span> ({h.promptType}): {h.promptText}
              </span>
              <span className="font-mono tabular-nums text-[#F5A623] shrink-0">
                {h.values[0]}+{h.values[1]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
