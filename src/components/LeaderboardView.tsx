import { useMemo, useState } from 'react';
import { Crown, Gift, Heart, MessageCircle, Trophy, UserCheck, UserPlus } from 'lucide-react';
import type { AvatarId, LeaderboardEntry } from '../../shared/types.ts';
import { CHARM_TIERS, formatCharmCompact, getCharmTier } from '../../shared/types.ts';
import { isVipActive } from '../lib/media.ts';
import { Avatar } from './Avatar.tsx';
import { VipBadgeCrest } from './VipBadgeCrest.tsx';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  currentUserId: string;
  friendIds?: Set<string>;
  pendingOutgoingIds?: Set<string>;
  onAddFriend?: (targetUserId: string) => void;
  onOpenDirectChat?: (target: { userId: string; name: string; avatar: AvatarId }) => void;
}

type RankTab = 'charm' | 'gifts' | 'wins';

export function LeaderboardView({
  entries,
  currentUserId,
  friendIds,
  pendingOutgoingIds,
  onAddFriend,
  onOpenDirectChat,
}: LeaderboardViewProps) {
  const [tab, setTab] = useState<RankTab>('charm');

  const sorted = useMemo(() => {
    return [...entries].sort((a, b) => {
      if (tab === 'gifts') return b.giftsReceived - a.giftsReceived || b.giftsSent - a.giftsSent;
      if (tab === 'wins') return b.gameWins - a.gameWins || (b.charm ?? 0) - (a.charm ?? 0);
      return (b.charm ?? 0) - (a.charm ?? 0) || b.giftsReceived - a.giftsReceived;
    });
  }, [entries, tab]);

  const topThree = sorted.slice(0, 3);
  const podiumOrder = [topThree[1], topThree[0], topThree[2]].filter(Boolean);

  const metricFor = (entry: LeaderboardEntry) => {
    if (tab === 'gifts') return formatCharmCompact(entry.giftsReceived ?? 0);
    if (tab === 'wins') return `${entry.gameWins ?? 0}`;
    return formatCharmCompact(entry.charm ?? 0);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-[#FFFFFF] via-[#F7FAFE] to-[#EEF4FB] text-[#1E293B]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 space-y-6 pb-24 md:pb-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E293B] flex items-center gap-2.5">
              <Heart className="w-7 h-7 fill-[#EC4899] text-[#EC4899]" />
              <span>Charm &amp; Rankings</span>
            </h1>
            <p className="text-sm text-[#64748B]">
              Earn Charm from gifts received (1 per 5 coins, VIPs +20% boost) and party game wins.
            </p>
          </div>

          {/* Segmented Tab Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-white border border-slate-200 shadow-sm w-fit">
            {(
              [
                { id: 'charm', label: 'Charm', icon: Heart },
                { id: 'gifts', label: 'Gifts', icon: Gift },
                { id: 'wins', label: 'Wins', icon: Trophy },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? item.id === 'charm'
                        ? 'bg-[#EC4899] text-white'
                        : item.id === 'gifts'
                          ? 'bg-[#F59E0B] text-white'
                          : 'bg-[#0EA5E9] text-white'
                      : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Charm Level Legend */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {CHARM_TIERS.map((tier) => (
            <div
              key={tier.level}
              className="rounded-2xl border border-slate-200/80 bg-white px-3 py-2 text-center shadow-sm"
            >
              <p className="text-[11px] font-extrabold" style={{ color: tier.color }}>
                Lv.{tier.level} {tier.title}
              </p>
              <p className="text-[10px] text-[#64748B] tabular-nums mt-0.5">
                {tier.minCharm.toLocaleString('en-IN')}+
              </p>
            </div>
          ))}
        </div>

        {sorted.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FCE7F3] flex items-center justify-center mx-auto text-[#EC4899]">
              <Heart className="w-6 h-6 fill-[#EC4899]" />
            </div>
            <p className="font-display text-lg font-bold text-[#1E293B]">No rankings yet</p>
            <p className="text-sm text-[#64748B] max-w-sm mx-auto">
              Join a voice room, send or receive a gift, or win Bingo, Jackaroo, Ludo, Draw, or Quiz to climb the Charm board.
            </p>
          </div>
        ) : (
          <>
            {/* Top 3 Podium */}
            {podiumOrder.length > 0 && (
              <div className="rounded-3xl bg-gradient-to-br from-[#FFF1F5] via-[#FFFFFF] to-[#FEF9C3] border border-[#FBCFE8] p-5 sm:p-7 shadow-sm">
                <div className="grid grid-cols-3 gap-3 sm:gap-6 items-end">
                  {podiumOrder.map((entry) => {
                    const rank = sorted.findIndex((e) => e.userId === entry.userId) + 1;
                    const isFirst = rank === 1;
                    const tier = getCharmTier(entry.charm ?? 0);
                    return (
                      <div
                        key={entry.userId}
                        className={`flex flex-col items-center text-center ${
                          isFirst ? 'pb-4' : 'pb-0'
                        }`}
                      >
                        <div className="relative mb-2">
                          {isFirst && (
                            <Crown className="w-6 h-6 text-[#F59E0B] fill-[#FBBF24] mx-auto mb-1 drop-shadow-sm" />
                          )}
                          <Avatar
                            avatar={entry.avatar}
                            name={entry.name}
                            size={isFirst ? 'xl' : 'lg'}
                            vip={isVipActive(entry.vipExpiresAt)}
                          />
                          <span
                            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white shadow ${
                              rank === 1
                                ? 'bg-[#F59E0B]'
                                : rank === 2
                                  ? 'bg-[#64748B]'
                                  : 'bg-[#B45309]'
                            }`}
                          >
                            #{rank}
                          </span>
                        </div>
                        <p className="font-display text-xs sm:text-sm font-bold text-[#1E293B] truncate max-w-full mt-1">
                          {entry.name}
                        </p>
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full mt-1"
                          style={{ background: tier.bg, color: tier.color }}
                        >
                          Lv.{tier.level} {tier.title}
                        </span>
                        <p className="font-mono text-xs sm:text-sm font-extrabold text-[#DB2777] tabular-nums mt-1">
                          {metricFor(entry)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Full Rankings Table */}
            <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="grid grid-cols-[3rem_1fr_auto_auto] gap-4 px-5 py-3 border-b border-slate-100 text-xs font-bold text-[#64748B]">
                <span>Rank</span>
                <span>Player</span>
                <span className="hidden sm:block text-right">Level</span>
                <span className="text-right capitalize">{tab}</span>
              </div>

              <div className="divide-y divide-slate-100">
                {sorted.map((entry, idx) => {
                  const isSelf = entry.userId === currentUserId;
                  const tier = getCharmTier(entry.charm ?? 0);
                  return (
                    <div
                      key={entry.userId}
                      className={`grid grid-cols-[3rem_1fr_auto_auto] gap-4 items-center px-5 py-3.5 text-sm ${
                        isSelf ? 'bg-[#FFF1F5]' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <span
                        className={`font-mono font-extrabold tabular-nums ${
                          idx === 0
                            ? 'text-[#D97706]'
                            : idx === 1
                              ? 'text-[#475569]'
                              : idx === 2
                                ? 'text-[#B45309]'
                                : 'text-[#94A3B8]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          avatar={entry.avatar}
                          name={entry.name}
                          size="sm"
                          vip={isVipActive(entry.vipExpiresAt)}
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-[#1E293B] flex items-center gap-1 min-w-0">
                            {isVipActive(entry.vipExpiresAt) && (
                              <VipBadgeCrest level={entry.vipLevel ?? 1} size="xs" />
                            )}
                            <span className="truncate">
                              {entry.name}
                              {isSelf ? ' (you)' : ''}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#64748B] sm:hidden">
                            Lv.{tier.level} {tier.title}
                          </p>
                        </div>
                      </div>
                      <span
                        className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        style={{ background: tier.bg, color: tier.color }}
                      >
                        Lv.{tier.level} {tier.title}
                      </span>
                      <div className="flex items-center justify-end gap-2 shrink-0">
                        {!isSelf && (onOpenDirectChat || onAddFriend) && (
                          <div className="flex items-center gap-1">
                            {onOpenDirectChat && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenDirectChat({
                                    userId: entry.userId,
                                    name: entry.name,
                                    avatar: entry.avatar,
                                  })
                                }
                                aria-label={`Chat with ${entry.name}`}
                                title="Chat"
                                className="w-8 h-8 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0284C7] flex items-center justify-center cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onAddFriend && (
                              <button
                                type="button"
                                disabled={
                                  friendIds?.has(entry.userId) ||
                                  pendingOutgoingIds?.has(entry.userId)
                                }
                                onClick={() => onAddFriend(entry.userId)}
                                aria-label={`Add ${entry.name} as friend`}
                                title={
                                  friendIds?.has(entry.userId)
                                    ? 'Already friends'
                                    : pendingOutgoingIds?.has(entry.userId)
                                      ? 'Request sent'
                                      : 'Add friend'
                                }
                                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                                  friendIds?.has(entry.userId)
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : pendingOutgoingIds?.has(entry.userId)
                                      ? 'bg-slate-100 text-slate-400'
                                      : 'bg-pink-50 hover:bg-pink-100 text-[#DB2777]'
                                }`}
                              >
                                {friendIds?.has(entry.userId) ? (
                                  <UserCheck className="w-3.5 h-3.5" />
                                ) : (
                                  <UserPlus className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        )}
                        <span className="font-mono tabular-nums text-right font-extrabold text-[#DB2777] min-w-[3.2rem]">
                          {metricFor(entry)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
