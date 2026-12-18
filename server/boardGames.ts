import { randomUUID } from 'node:crypto';
import type { AvatarId, BoardColor, JackarooCard } from '../shared/types.ts';

export const BOT_ROSTER: Array<{
  id: string;
  name: string;
  avatar: AvatarId;
  bio: string;
}> = [
  { id: 'bot_luna', name: 'Luna (Bot)', avatar: 'preset_1', bio: 'Always down for Bingo & late-night vibes.' },
  { id: 'bot_kai', name: 'Kai (Bot)', avatar: 'mono_indigo', bio: 'Jackaroo strategist & chill DJ.' },
  { id: 'bot_momo', name: 'Momo (Bot)', avatar: 'preset_2', bio: 'Ludo champion in training!' },
  { id: 'bot_leo', name: 'Leo (Bot)', avatar: 'mono_coral', bio: 'Bringing hype reactions to the stage.' },
  { id: 'bot_nadia', name: 'Nadia (Bot)', avatar: 'mono_amber', bio: 'Quiz fan & friendly voice room host helper.' },
  { id: 'bot_theo', name: 'Theo (Bot)', avatar: 'mono_sage', bio: 'Just vibing on mic and rolling lucky sixes.' },
];

export const BOT_CHAT_LINES: string[] = [
  'Anyone up for a round of Bingo?',
  'Who wants to try Jackaroo or Ludo on stage?',
  'Nice vibes in here today!',
  'Drop a reaction if you are listening.',
  'Good luck everyone!',
  'I am rolling a 6 next turn, watch this.',
  'This room music mood is spotless.',
  'Who else is playing on mobile?',
];

export const BOT_REPLY_LINES: string[] = [
  'Hey! Welcome to the stage — grab a mic seat anytime.',
  'Hi there! Ready for Bingo, Jackaroo, or Ludo?',
  'Hey! Glad you joined us.',
  'Hello! Let us know which game you want to play next.',
];

export const BOARD_COLORS: BoardColor[] = ['red', 'blue', 'green', 'yellow'];
export const TRACK_LENGTH = 24;
export const SAFE_ABS_SQUARES = new Set([0, 3, 6, 9, 12, 15, 18, 21]);

// --- Bingo Helpers ---
export function generateBingoGrid(): number[][] {
  const ranges: Array<[number, number]> = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75],
  ];
  const cols: number[][] = ranges.map(([min, max]) => {
    const pool: number[] = [];
    for (let n = min; n <= max; n++) pool.push(n);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 5);
  });

  const grid: number[][] = [];
  for (let r = 0; r < 5; r++) {
    const row: number[] = [];
    for (let c = 0; c < 5; c++) {
      row.push(r === 2 && c === 2 ? 0 : cols[c][r]);
    }
    grid.push(row);
  }
  return grid;
}

export function hasBingoLine(grid: number[][], marked: Set<number>): boolean {
  const isHit = (n: number) => n === 0 || marked.has(n);
  // Rows
  for (let r = 0; r < 5; r++) {
    if (grid[r].every(isHit)) return true;
  }
  // Cols
  for (let c = 0; c < 5; c++) {
    let ok = true;
    for (let r = 0; r < 5; r++) {
      if (!isHit(grid[r][c])) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  // Diagonals
  if ([0, 1, 2, 3, 4].every((i) => isHit(grid[i][i]))) return true;
  if ([0, 1, 2, 3, 4].every((i) => isHit(grid[i][4 - i]))) return true;
  return false;
}

// --- Jackaroo Helpers ---
const SUITS: JackarooCard['suit'][] = ['♠', '♥', '♦', '♣'];
const RANKS: JackarooCard['rank'][] = [
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
];

export function createShuffledDeck(): JackarooCard[] {
  const deck: JackarooCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: randomUUID().slice(0, 8), rank, suit });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function jackarooCardSteps(rank: JackarooCard['rank']): number {
  switch (rank) {
    case 'A': return 1;
    case '2': return 2;
    case '3': return 3;
    case '4': return -4;
    case '5': return 5;
    case '6': return 6;
    case '7': return 7;
    case '8': return 8;
    case '9': return 9;
    case '10': return 10;
    case 'J': return 11;
    case 'Q': return 12;
    case 'K': return 13;
  }
}

export function toAbsolutePos(slot: number, relPos: number): number | null {
  if (relPos < 0 || relPos >= TRACK_LENGTH) return null;
  return (slot * 6 + relPos) % TRACK_LENGTH;
}

export function canPlayJackarooMarble(card: JackarooCard, relPos: number): boolean {
  if (relPos === 25) return false; // already finished
  if (relPos === -1) return card.rank === 'A' || card.rank === 'K';
  if (card.rank === '4') return relPos > 0 && relPos < TRACK_LENGTH;
  const steps = jackarooCardSteps(card.rank);
  return relPos + steps <= 25;
}
