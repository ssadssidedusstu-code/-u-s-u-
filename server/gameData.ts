import type {
  AvatarId,
  EmojiQuizPuzzle,
  GiftDefinition,
  RoomBackdropId,
  RoomCategory,
} from '../shared/types.ts';

export const GIFT_CATALOG: GiftDefinition[] = [
  { id: 'coffee', name: 'Espresso', emoji: '☕', price: 10, accent: '#D69E72', tier: 'classic' },
  { id: 'rose', name: 'Velvet Rose', emoji: '🌹', price: 20, accent: '#F25C69', tier: 'classic' },
  { id: 'heart_balloon', name: 'Love Balloon', emoji: '🎈', price: 30, accent: '#FB7185', tier: 'classic' },
  { id: 'vinyl', name: 'Vinyl Spin', emoji: '🎵', price: 50, accent: '#7CA6FF', tier: 'classic' },
  { id: 'headphones', name: 'Gold Cans', emoji: '🎧', price: 100, accent: '#F5A623', tier: 'premium' },
  { id: 'champagne', name: 'Champagne', emoji: '🍾', price: 150, accent: '#FBBF24', tier: 'premium' },
  { id: 'fireworks', name: 'Starburst', emoji: '🎆', price: 200, accent: '#FF8566', tier: 'premium' },
  { id: 'crown', name: 'Host Crown', emoji: '👑', price: 500, accent: '#FFD166', tier: 'signature' },
  { id: 'ring', name: 'Diamond Ring', emoji: '💍', price: 1_000, accent: '#67E8F9', tier: 'signature' },
  { id: 'sports_car', name: 'Sports Car', emoji: '🏎️', price: 5_000, accent: '#EF4444', tier: 'signature' },
  { id: 'super_yacht', name: 'Royal Yacht', emoji: '🛥️', price: 25_000, accent: '#38BDF8', tier: 'signature' },
  { id: 'private_jet', name: 'Private Jet', emoji: '✈️', price: 100_000, accent: '#A78BFA', tier: 'signature' },
  { id: 'castle', name: 'Dream Castle', emoji: '🏰', price: 250_000, accent: '#F472B6', tier: 'signature' },
  { id: 'rocket', name: 'Galaxy Rocket', emoji: '🚀', price: 500_000, accent: '#818CF8', tier: 'signature' },
  { id: 'phoenix', name: 'Golden Phoenix', emoji: '🔥', price: 1_000_000, accent: '#F97316', tier: 'signature' },
  { id: 'crown_empire', name: 'Empire Crown', emoji: '💎', price: 2_500_000, accent: '#E879F9', tier: 'signature' },
];

export const DRAW_WORDS: string[] = [
  'lighthouse',
  'vinyl record',
  'umbrella',
  'bicycle',
  'espresso',
  'volcano',
  'compass',
  'saxophone',
  'campfire',
  'telescope',
  'pineapple',
  'hot air balloon',
  'submarine',
  'bonsai',
  'hourglass',
  'astronaut',
  'headphones',
  'lantern',
  'origami',
  'skateboard',
  'cactus',
  'carousel',
  'polaroid',
  'moonlight',
  'teapot',
  'waterfall',
  'snowflake',
  'microphone',
  'typewriter',
  'flamingo',
];

export const EMOJI_QUIZ_PUZZLES: EmojiQuizPuzzle[] = [
  { id: 'eq1', category: 'Movie', emojis: '🦁👑🌅', answer: 'the lion king', hint: 'Classic animated savannah story' },
  { id: 'eq2', category: 'Movie', emojis: '🚢🧊💔', answer: 'titanic', hint: 'Famous 1997 ocean liner drama' },
  { id: 'eq3', category: 'Food', emojis: '🧀🍅🌿🍞', answer: 'margherita pizza', hint: 'Classic Italian basil pie' },
  { id: 'eq4', category: 'Travel', emojis: '🗼🥐🎨', answer: 'paris', hint: 'City of Light' },
  { id: 'eq5', category: 'Music', emojis: '🌧️☔💜', answer: 'purple rain', hint: 'Iconic Prince anthem' },
  { id: 'eq6', category: 'Movie', emojis: '🕷️🕸️🏙️', answer: 'spider man', hint: 'Web-slinger in New York' },
  { id: 'eq7', category: 'Food', emojis: '🥑🍞🧂', answer: 'avocado toast', hint: 'Weekend brunch staple' },
  { id: 'eq8', category: 'Movie', emojis: '🧙‍♂️⚡🦉', answer: 'harry potter', hint: 'Boy wizard with a scar' },
  { id: 'eq9', category: 'Activity', emojis: '⛺🔥🌲✨', answer: 'camping', hint: 'Sleeping under the stars' },
  { id: 'eq10', category: 'Movie', emojis: '🐟🔍🌊', answer: 'finding nemo', hint: 'Lost clownfish adventure' },
  { id: 'eq11', category: 'Drink', emojis: '🍵🥛🧊🧋', answer: 'bubble tea', hint: 'Chewy tapioca pearl drink' },
  { id: 'eq12', category: 'Travel', emojis: '🗽🚕🍎', answer: 'new york', hint: 'The Big Apple' },
];

export const TRUTH_PROMPTS: string[] = [
  'What is the most unexpected song stuck in your head this week?',
  'If you could drop into any city tonight for dinner, where would you go?',
  'What is a tiny everyday habit that instantly improves your mood?',
  'What movie can you quote almost from start to finish?',
  'Who in your life gives the absolute best advice?',
  'What is the last thing that made you laugh way harder than expected?',
  'What skill have you secretly always wanted to learn?',
  'What was your very first concert or live show?',
];

export const DARE_PROMPTS: string[] = [
  'Hum the chorus of a famous song for 5 seconds and let the room guess it.',
  'Give a 10-second enthusiastic radio DJ intro for the next speaker.',
  'Share your most controversial food opinion right now with confidence.',
  'Read the last text message you sent using a dramatic movie-trailer voice.',
  'Name 4 animals starting with the letter C in under 6 seconds.',
  'Compliment the person closest to your seat number in one sentence.',
  'Describe your day so far using only sound effects for 5 seconds.',
  'Pitch a ridiculous invention in 15 seconds like you are on Shark Tank.',
];

export const WILDCARD_PROMPTS: string[] = [
  'Hot take: the room votes whether they agree or disagree with your next sentence.',
  'Speed round: everyone in chat drops the last emoji they used.',
  'DJ pick: recommend one track that matches this room’s vibe right now.',
  'Two truths and a lie: tell three quick facts and let chat vote!',
  'Spotlight: pass the next turn to whoever sits across from you.',
];

export const QUICK_REACTIONS = ['👏', '😂', '🔥', '❤️', '🎉', '😮'];

export interface SeedRoomConfig {
  id: string;
  roomCode?: string;
  title: string;
  topic: string;
  category: RoomCategory;
  backdrop: RoomBackdropId;
  customBackdrop?: string | null;
  hostName: string;
  isPinned?: boolean;
}

export const SEED_ROOMS: SeedRoomConfig[] = [
  {
    id: 'room-3690',
    roomCode: '3690',
    title: 'Room 3690',
    topic: 'Custom voice room · Search ID #3690 to jump right in.',
    category: 'Late Night',
    backdrop: 'lounge',
    customBackdrop: '/assets/aistudio/IMG_2c6d042a-d12b-47a0-9bfd-da48fa414da7_f5cba3d6.jpg',
    hostName: 'Open Stage',
    isPinned: true,
  },
  {
    id: 'midnight-rooftop',
    title: 'Midnight Rooftop Lounge',
    topic: 'Open mic hangout, evening stories, and chill conversations.',
    category: 'Hangout',
    backdrop: 'lounge',
    hostName: 'Open Stage',
    isPinned: true,
  },
  {
    id: 'vinyl-karaoke',
    title: 'Acoustic & Vinyl Booth',
    topic: 'Take a seat, share a song, or test your favorite playlist.',
    category: 'Karaoke',
    backdrop: 'karaoke',
    hostName: 'Open Stage',
  },
  {
    id: 'sketch-party',
    title: 'Draw & Guess Night',
    topic: 'Hop in the game tab to sketch words together or try emoji trivia.',
    category: 'Party Games',
    backdrop: 'games',
    hostName: 'Open Stage',
  },
  {
    id: 'rainy-window',
    title: 'Rainy Window Co-Work',
    topic: 'Quiet late-night audio check-ins and focus sessions.',
    category: 'Study & Chill',
    backdrop: 'chill',
    hostName: 'Open Stage',
  },
];

export const AVATAR_IDS: AvatarId[] = [
  'preset_1',
  'preset_2',
  'mono_coral',
  'mono_amber',
  'mono_sage',
  'mono_indigo',
  'mono_plum',
  'mono_teal',
];
