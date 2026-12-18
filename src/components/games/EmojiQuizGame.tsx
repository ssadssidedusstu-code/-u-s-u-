import { useEffect, useState } from 'react';
import { Lightbulb, Play, Send, Smile } from 'lucide-react';
import type { EmojiQuizState } from '../../../shared/types.ts';

interface EmojiQuizGameProps {
  game: EmojiQuizState;
  onStart: () => void;
  onRevealHint: () => void;
  onGuess: (guess: string) => void;
  onNext: () => void;
}

export function EmojiQuizGame({
  game,
  onStart,
  onRevealHint,
  onGuess,
  onNext,
}: EmojiQuizGameProps) {
  const [guess, setGuess] = useState('');
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!game.roundEndsAt) {
      setTimeLeft(null);
      return;
    }
    const update = () => {
      setTimeLeft(Math.max(0, Math.ceil((game.roundEndsAt! - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 400);
    return () => window.clearInterval(id);
  }, [game.roundEndsAt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guess.trim();
    if (!trimmed) return;
    onGuess(trimmed);
    setGuess('');
  };

  const scores = Object.values(game.scores).sort((a, b) => b.points - a.points);

  if (game.phase === 'lobby') {
    return (
      <div className="flex flex-col items-center justify-center text-center h-full p-6 sm:p-10 space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#F5A623]/18 text-[#F5A623] flex items-center justify-center">
          <Smile className="w-7 h-7" />
        </div>
        <div className="space-y-2 max-w-md">
          <h2 className="font-display text-2xl font-bold text-[#F7F5F2]">Emoji Quiz</h2>
          <p className="text-sm text-[#A6A1B0] leading-relaxed">
            Six fast rounds of movie, food, travel, and music clues told entirely in emoji. First player to type the right answer wins the round.
          </p>
        </div>
        <button
          type="button"
          onClick={onStart}
          className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4" />
          Start 6-Round Quiz
        </button>
      </div>
    );
  }

  if (game.phase === 'finished') {
    return (
      <div className="flex flex-col items-center justify-center text-center h-full p-6 sm:p-10 space-y-6">
        <h2 className="font-display text-2xl font-bold text-[#F7F5F2]">Match complete</h2>
        {scores.length > 0 ? (
          <div className="w-full max-w-xs rounded-2xl bg-[#1C1A23] border border-white/10 divide-y divide-white/6">
            {scores.map((s, i) => (
              <div key={s.name} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="text-[#F7F5F2] font-medium">
                  #{i + 1} {s.name}
                </span>
                <span className="font-mono tabular-nums text-[#F5A623] font-semibold">
                  {s.points} pts
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#A6A1B0]">No points scored this round — ready for a rematch?</p>
        )}
        <button
          type="button"
          onClick={onStart}
          className="px-6 py-3 min-h-[44px] rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold cursor-pointer"
        >
          Play Again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-between h-full p-5 sm:p-8 gap-6 max-w-xl mx-auto w-full">
      <div className="flex items-center justify-between text-xs text-[#A6A1B0]">
        <span className="font-semibold text-[#F5A623] tabular-nums">
          Round {game.roundNumber} / {game.maxRounds} · {game.puzzle?.category}
        </span>
        {timeLeft !== null && game.phase === 'playing' && (
          <span className="font-mono font-semibold tabular-nums text-[#F7F5F2]">
            {timeLeft}s
          </span>
        )}
      </div>

      <div className="flex flex-col items-center justify-center text-center py-8 px-6 rounded-3xl bg-[#1C1A23]/90 border border-white/10 space-y-4">
        <div className="text-5xl sm:text-6xl tracking-widest leading-none select-none">
          {game.puzzle?.emojis}
        </div>

        {game.showHint && game.puzzle && (
          <p className="text-xs text-[#F5A623] font-medium">
            Hint: {game.puzzle.hint}
          </p>
        )}

        {game.phase === 'round_end' && (
          <div className="space-y-1 pt-2">
            <p className="text-xs uppercase tracking-wide text-[#A6A1B0]">Answer</p>
            <p className="font-display text-xl font-bold text-[#2ECC8F] capitalize">
              {game.revealedAnswer}
            </p>
            {game.winnerName && (
              <p className="text-xs text-[#F7F5F2]">Guessed first by {game.winnerName}</p>
            )}
          </div>
        )}
      </div>

      {game.phase === 'playing' ? (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              placeholder="Type your answer..."
              aria-label="Emoji quiz answer"
              className="flex-1 h-12 px-4 rounded-xl bg-[#131218] border border-white/12 text-sm text-[#F7F5F2] placeholder:text-[#787384] focus:border-[#F5A623]"
            />
            <button
              type="submit"
              className="h-12 px-5 rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Guess</span>
            </button>
          </div>
          {!game.showHint && (
            <button
              type="button"
              onClick={onRevealHint}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A6A1B0] hover:text-[#F5A623] cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              Reveal hint (worth 20 pts instead of 35)
            </button>
          )}
        </form>
      ) : (
        <button
          type="button"
          onClick={onNext}
          className="w-full min-h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#FFB84D] text-[#131218] text-sm font-semibold cursor-pointer"
        >
          {game.roundNumber >= game.maxRounds ? 'See Final Scores' : 'Next Puzzle'}
        </button>
      )}
    </div>
  );
}
