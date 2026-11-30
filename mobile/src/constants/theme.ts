/**
 * Beedero app shell. Same tokens as frontend/app/globals.css — the product
 * lives on the dark surface, with one yellow.
 */

export const Colors = {
  light: {
    text: '#ffffff',
    background: '#111319',
    backgroundElement: '#15181f',
    backgroundSelected: '#171a20',
    textSecondary: 'rgba(255, 255, 255, 0.45)',
  },
  dark: {
    text: '#ffffff',
    background: '#111319',
    backgroundElement: '#15181f',
    backgroundSelected: '#171a20',
    textSecondary: 'rgba(255, 255, 255, 0.45)',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Brand = {
  black: '#050604',
  yellow: '#f9de4a',
  white: '#ffffff',
  bg: '#111319',
  surface: '#15181f',
  elevated: '#171a20',
  border: 'rgba(255, 255, 255, 0.1)',
  muted: 'rgba(255, 255, 255, 0.45)',
  faint: 'rgba(255, 255, 255, 0.3)',
  danger: '#f87171',
} as const;

export const FontFamily = {
  regular: 'ClashGrotesk-Regular',
  medium: 'ClashGrotesk-Medium',
  semibold: 'ClashGrotesk-Semibold',
  bold: 'ClashGrotesk-Bold',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = 88;
export const MaxContentWidth = 800;
