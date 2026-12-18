import type { GiftEvent, ReactionEvent } from '../../shared/types.ts';
import { Avatar } from './Avatar.tsx';

export interface FloatingReaction extends ReactionEvent {
  leftPercent: number;
  driftX: number;
}

interface GiftOverlayProps {
  reactions: FloatingReaction[];
  activeGifts: GiftEvent[];
}

export function GiftOverlay({ reactions, activeGifts }: GiftOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {/* Celebratory Gift Banners */}
      <div className="absolute top-20 left-4 sm:left-8 flex flex-col gap-2.5 max-w-xs sm:max-w-sm">
        {activeGifts.map((event) => {
          const combo = event.combo ?? 1;
          return (
            <div
              key={event.id}
              className="animate-gift-banner flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#1C1A23]/92 backdrop-blur-md border border-[#F5A623]/45 shadow-2xl"
            >
              <Avatar avatar={event.senderAvatar} name={event.senderName} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F7F5F2] truncate">
                  {event.senderName} → {event.recipientName}
                </p>
                <p className="text-[11px] text-[#F5A623] font-medium">
                  Sent {event.gift.name}
                </p>
              </div>
              <span className="text-3xl leading-none ml-1" aria-hidden="true">
                {event.gift.emoji}
              </span>
              {combo > 1 && (
                <span className="inline-flex items-baseline gap-0.5 font-display font-black italic text-transparent bg-clip-text bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#EC4899] text-2xl leading-none drop-shadow tabular-nums animate-pulse">
                  <span className="text-sm">×</span>
                  {combo}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Floating Emoji Reactions */}
      {reactions.map((item) => (
        <div
          key={item.id}
          className="animate-float-reaction absolute bottom-24 text-3xl sm:text-4xl select-none"
          style={
            {
              left: `${item.leftPercent}%`,
              '--drift-x': `${item.driftX}px`,
              '--drift-x-end': `${-item.driftX * 1.2}px`,
            } as React.CSSProperties
          }
        >
          {item.emoji}
        </div>
      ))}
    </div>
  );
}
