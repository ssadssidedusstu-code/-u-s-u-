import type { AvatarId, GiftDefinition, RoomBackdropId } from '../../shared/types.ts';

export const BACKDROP_ASSETS: Record<
  RoomBackdropId,
  { id: RoomBackdropId; label: string; src: string; gradient: string }
> = {
  lounge: {
    id: 'lounge',
    label: 'Twilight Rooftop',
    src: '/src/assets/images/room_backdrop_lounge_1797614804703.jpg',
    gradient: 'linear-gradient(135deg, #1b2238 0%, #2a1d2f 55%, #131218 100%)',
  },
  karaoke: {
    id: 'karaoke',
    label: 'Vinyl Studio',
    src: '/src/assets/images/room_backdrop_karaoke_1797614807097.jpg',
    gradient: 'linear-gradient(135deg, #2d1e17 0%, #1c1614 60%, #131218 100%)',
  },
  games: {
    id: 'games',
    label: 'Game Lounge',
    src: '/src/assets/images/room_backdrop_games_1797614806697.jpg',
    gradient: 'linear-gradient(135deg, #2c2218 0%, #1e1a22 55%, #131218 100%)',
  },
  chill: {
    id: 'chill',
    label: 'Rainy Window',
    src: '/src/assets/images/room_backdrop_chill_1797614806297.jpg',
    gradient: 'linear-gradient(135deg, #18212c 0%, #1d1b28 60%, #131218 100%)',
  },
};

export interface AvatarOption {
  id: AvatarId;
  label: string;
  src?: string;
  bg?: string;
  fg?: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'preset_1',
    label: 'Headphones',
    src: '/src/assets/images/avatar_preset_1_1797614805922.jpg',
    bg: 'linear-gradient(135deg, #3c2635, #1f1b26)',
    fg: '#F7F5F2',
  },
  {
    id: 'preset_2',
    label: 'Glasses',
    src: '/src/assets/images/avatar_preset_2_1797614807684.jpg',
    bg: 'linear-gradient(135deg, #273746, #1c222d)',
    fg: '#F7F5F2',
  },
  {
    id: 'mono_coral',
    label: 'Coral',
    bg: 'linear-gradient(135deg, #F25C69, #A62D42)',
    fg: '#FFF7F8',
  },
  {
    id: 'mono_amber',
    label: 'Amber',
    bg: 'linear-gradient(135deg, #F5A623, #B56414)',
    fg: '#1D1408',
  },
  {
    id: 'mono_sage',
    label: 'Sage',
    bg: 'linear-gradient(135deg, #5AA686, #285C4B)',
    fg: '#F4FBF8',
  },
  {
    id: 'mono_indigo',
    label: 'Indigo',
    bg: 'linear-gradient(135deg, #6A82FB, #35418C)',
    fg: '#F5F7FF',
  },
  {
    id: 'mono_plum',
    label: 'Plum',
    bg: 'linear-gradient(135deg, #9C6ADE, #4E2F7A)',
    fg: '#FAF6FF',
  },
  {
    id: 'mono_teal',
    label: 'Teal',
    bg: 'linear-gradient(135deg, #43B0B8, #1C5D68)',
    fg: '#F3FCFD',
  },
];

export const CLIENT_GIFTS: GiftDefinition[] = [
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

export const QUICK_REACTIONS = ['👏', '😂', '🔥', '❤️', '🎉', '😮'];

export const DRAW_COLORS = [
  '#F7F5F2',
  '#F25C69',
  '#F5A623',
  '#2ECC8F',
  '#64A8FF',
  '#C287FF',
  '#8C6239',
  '#131218',
];
