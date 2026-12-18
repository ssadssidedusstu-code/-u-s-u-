import { useEffect, useRef, useState } from 'react';
import { Eraser, Palette, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { DrawGameState, DrawStroke, DrawStrokePoint } from '../../../shared/types.ts';
import { DRAW_COLORS } from '../../lib/assets.ts';

interface DrawAndGuessGameProps {
  game: DrawGameState;
  selfId: string;
  onStart: (practiceMode: boolean) => void;
  onPickWord: (word: string) => void;
  onStroke: (stroke: DrawStroke) => void;
  onUndo: () => void;
  onClear: () => void;
  onNext: () => void;
}

const BRUSH_SIZES = [3, 6, 12];

export function DrawAndGuessGame({
  game,
  selfId,
  onStart,
  onPickWord,
  onStroke,
  onUndo,
  onClear,
  onNext,
}: DrawAndGuessGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<DrawStroke | null>(null);
  const [color, setColor] = useState(DRAW_COLORS[0]);
  const [size, setSize] = useState(6);
  const [eraser, setEraser] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  const canDraw =
    game.phase === 'drawing' && (game.drawerId === selfId || game.practiceMode);

  useEffect(() => {
    if (!game.roundEndsAt) {
      setTimeLeft(null);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((game.roundEndsAt! - Date.now()) / 1000));
      setTimeLeft(remaining);
    };
    update();
    const id = window.setInterval(update, 400);
    return () => window.clearInterval(id);
  }, [game.roundEndsAt]);

  const drawSingleStroke = (
    ctx: CanvasRenderingContext2D,
    stroke: DrawStroke,
    w: number,
    h: number,
  ) => {
    if (stroke.points.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = (stroke.size / 600) * w;
    ctx.strokeStyle = stroke.eraser ? '#16141D' : stroke.color;
    ctx.beginPath();
    const first = stroke.points[0];
    ctx.moveTo(first.x * w, first.y * h);
    if (stroke.points.length === 1) {
      ctx.lineTo(first.x * w + 0.5, first.y * h + 0.5);
    } else {
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x * w, stroke.points[i].y * h);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  // Repaint full canvas whenever strokes change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#16141D';
    ctx.fillRect(0, 0, w, h);

    for (const stroke of game.strokes) {
      drawSingleStroke(ctx, stroke, w, h);
    }
    if (activeStrokeRef.current) {
      drawSingleStroke(ctx, activeStrokeRef.current, w, h);
    }
  }, [game.strokes]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): DrawStrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    const stroke: DrawStroke = {
      id: `s_${crypto.randomUUID().slice(0, 10)}`,
      color,
      size,
      eraser,
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      drawSingleStroke(ctx, stroke, canvas.width, canvas.height);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    activeStrokeRef.current.points.push(pt);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      drawSingleStroke(ctx, activeStrokeRef.current, canvas.width, canvas.height);
    }
  };

  const finishStroke = () => {
    const stroke = activeStrokeRef.current;
    if (!stroke) return;
    activeStrokeRef.current = null;
    onStroke(stroke);
  };

  const scoreEntries = Object.values(game.scores).sort((a, b) => b.points - a.points);

  if (game.phase === 'lobby') {
    return (
      <div className="flex flex-col items-center justify-center text-center h-full p-6 sm:p-10 space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#F25C69]/18 text-[#F25C69] flex items-center justify-center">
          <Palette className="w-7 h-7" />
        </div>
        <div className="space-y-2 max-w-md">
          <h2 className="font-display text-2xl font-bold text-[#F7F5F2]">Draw &amp; Guess</h2>
          <p className="text-sm text-[#A6A1B0] leading-relaxed">
            Sketch a secret word on the shared canvas while everyone else guesses it in the room chat. Practice solo or play live with friends.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onStart(false)}
            className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#F25C69] hover:bg-[#FF6E7B] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Start Round
          </button>
          <button
            type="button"
            onClick={() => onStart(true)}
            className="px-5 py-3 min-h-[44px] rounded-xl bg-[#24212D] hover:bg-[#2E2A3A] text-[#F7F5F2] border border-white/10 text-sm font-semibold transition-colors cursor-pointer"
          >
            Free Sketch Practice
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full p-4 sm:p-5 gap-3 min-h-0">
      {/* Compact Game HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#1C1A23]/95 border border-white/8 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold text-[#F5A623] whitespace-nowrap">
            Round {game.roundNumber}
          </span>
          <span aria-hidden="true" className="text-white/20">·</span>
          {game.phase === 'picking' ? (
            <span className="text-[#F7F5F2] truncate">
              {game.drawerId === selfId
                ? 'Choose a word to draw'
                : `${game.drawerName ?? 'Drawer'} is choosing a word...`}
            </span>
          ) : game.phase === 'round_end' ? (
            <span className="text-[#2ECC8F] font-semibold">
              Word: {game.revealedWord}
            </span>
          ) : (
            <span className="text-[#F7F5F2] font-mono tracking-widest">
              {canDraw && game.revealedWord ? game.revealedWord : game.wordHint || 'Free draw'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {timeLeft !== null && game.phase === 'drawing' && (
            <span className="font-mono font-semibold tabular-nums text-[#F5A623]">
              {timeLeft}s
            </span>
          )}
          {game.phase === 'round_end' && (
            <button
              type="button"
              onClick={onNext}
              className="px-3 py-1.5 rounded-lg bg-[#F25C69] hover:bg-[#FF6E7B] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              Next Round
            </button>
          )}
        </div>
      </div>

      {/* Canvas Container */}
      <div className="relative flex-1 min-h-[260px] rounded-2xl overflow-hidden border border-white/10 bg-[#16141D]">
        <canvas
          ref={canvasRef}
          width={960}
          height={540}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerLeave={finishStroke}
          onPointerCancel={finishStroke}
          className={`w-full h-full object-contain touch-none ${canDraw ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {/* Word Picker Overlay for Drawer */}
        {game.phase === 'picking' && game.drawerId === selfId && game.wordChoices.length > 0 && (
          <div className="absolute inset-0 bg-[#131218]/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 gap-4">
            <p className="font-display text-lg font-bold text-[#F7F5F2]">Pick a word to sketch</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {game.wordChoices.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onPickWord(w)}
                  className="px-5 py-3 min-h-[44px] rounded-xl bg-[#24212D] hover:bg-[#F5A623] text-[#F7F5F2] hover:text-[#131218] border border-white/12 text-sm font-semibold capitalize transition-colors cursor-pointer"
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Drawing Toolbar */}
      {canDraw && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#1C1A23]/95 border border-white/8 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {DRAW_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                onClick={() => {
                  setColor(hex);
                  setEraser(false);
                }}
                className={`w-7 h-7 rounded-full border transition-transform cursor-pointer ${
                  !eraser && color === hex ? 'border-[#F5A623] scale-110' : 'border-white/20'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {BRUSH_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSize(s);
                  setEraser(false);
                }}
                aria-label={`Brush size ${s}`}
                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                  !eraser && size === s ? 'bg-white/16 text-[#F7F5F2]' : 'text-[#A6A1B0] hover:bg-white/8'
                }`}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: `${Math.max(5, s)}px`, height: `${Math.max(5, s)}px` }}
                />
              </button>
            ))}

            <span aria-hidden="true" className="w-px h-5 bg-white/10 mx-1" />

            <button
              type="button"
              onClick={() => setEraser((v) => !v)}
              aria-label="Toggle eraser"
              className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                eraser ? 'bg-[#F5A623] text-[#131218]' : 'text-[#A6A1B0] hover:bg-white/8'
              }`}
            >
              <Eraser className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onUndo}
              aria-label="Undo last stroke"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#A6A1B0] hover:text-[#F7F5F2] hover:bg-white/8 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear canvas"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#A6A1B0] hover:text-[#FF858F] hover:bg-white/8 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Score Strip */}
      {scoreEntries.length > 0 && (
        <div className="flex items-center gap-4 overflow-x-auto chime-scroll px-1 text-xs text-[#A6A1B0] shrink-0">
          {scoreEntries.slice(0, 5).map((entry) => (
            <span key={entry.name} className="whitespace-nowrap tabular-nums">
              <span className="text-[#F7F5F2] font-medium">{entry.name}</span> {entry.points} pts
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
