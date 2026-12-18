import { Plus } from 'lucide-react';

export type MainTab = 'rooms' | 'games' | 'chat' | 'coins' | 'leaderboard' | 'profile' | 'admin';

interface NavbarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  onCreateRoom: () => void;
  chatBadgeCount?: number;
}

const NAV_ITEMS: Array<{ id: MainTab; label: string }> = [
  { id: 'rooms', label: 'Baithak' },
  { id: 'games', label: 'Rooms' },
  { id: 'chat', label: 'Chat' },
  { id: 'coins', label: 'Coins' },
  { id: 'leaderboard', label: 'Charm' },
  { id: 'profile', label: 'My' },
  { id: 'admin', label: 'Admin' },
];

export function Navbar({ activeTab, onSelectTab, onCreateRoom, chatBadgeCount = 0 }: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_12px_rgba(15,23,42,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('rooms')}
          className="font-display text-2xl font-extrabold tracking-tight text-[#1E293B] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
        >
          Baithak
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const showBadge = item.id === 'chat' && chatBadgeCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active ? 'text-[#0EA5E9]' : 'text-[#64748B] hover:text-[#1E293B]'
                }`}
              >
                <span>{item.label}</span>
                {showBadge && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold tabular-nums">
                    {chatBadgeCount > 99 ? '99+' : chatBadgeCount}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#22D3EE] to-[#0EA5E9] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={onCreateRoom}
          className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 shrink-0 stroke-[2.8]" />
          <span>Start Room</span>
        </button>
      </div>
    </header>
  );
}
