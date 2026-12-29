/**
 * Design tokens — "Calm data, warm food".
 * Source of truth: Figma "AIInventory — UI Redesign v1" (Design System page).
 *
 * Legacy keys (primary, cardCalories, tabInactive, …) are kept and mapped onto
 * the new palette so screens that haven't been redesigned yet keep working.
 */

const light = {
  // Surfaces
  background: '#F5F2EC', // canvas — warm paper
  surface: '#FFFFFF',
  surfaceMuted: '#ECE7DE', // sunken
  ink: '#14161B', // structure + primary actions
  onInk: '#FFFFFF',
  // Icon-only action buttons (Log food, add). Ink flips to off-white in dark
  // mode, where a lime icon would vanish, so dark uses a lime fill instead.
  action: '#14161B',
  onAction: '#C9F26B',

  // Text
  text: '#14161B',
  textSecondary: '#5A5F6B',
  textTertiary: '#9BA0AA',
  textInverse: '#FFFFFF',

  // Lines
  border: '#E4DED3',

  // Brand
  primary: '#0F4D3F', // pine
  primaryMuted: '#DCEAE3',
  limeBackdrop: '#0F4D3F', // sits behind a lime icon, dark in both themes
  lime: '#C9F26B', // single hero accent
  onLime: '#14161B',
  accent: '#FF6B3D',

  // Status
  danger: '#E5484D',
  warning: '#E0792B',
  success: '#1F9D6B',

  // Nutrients — one colour each, everywhere
  calories: '#FF6B3D',
  protein: '#6E5BFF',
  carbs: '#F2AE2E',
  fat: '#F2679E',
  water: '#2F8CFF',
  waterSoft: '#DCEBFF',

  overlay: 'rgba(20, 22, 27, 0.45)',
  tabBar: '#FFFFFF',
  tabInactive: '#9BA0AA',

  // Soft tints (legacy card backgrounds; now quiet, near-canvas)
  cardCalories: '#FBF8F3',
  cardProtein: '#EFEDFF',
  cardCarbs: '#FDF3E0',
  cardFat: '#FDEAF2',
  cardWater: '#E8F1FF',
  cardMeal: '#FBF0EA',
};

const dark: typeof light = {
  background: '#0F1114',
  surface: '#181B20',
  surfaceMuted: '#22262C',
  ink: '#F3F1EC',
  onInk: '#14161B',
  action: '#C9F26B',
  onAction: '#14161B',

  text: '#F3F1EC',
  textSecondary: '#A3A8B2',
  textTertiary: '#6C717C',
  textInverse: '#0F1114',

  border: '#2A2E35',

  primary: '#86D9B4',
  primaryMuted: '#173229',
  limeBackdrop: '#0F4D3F',
  lime: '#C9F26B',
  onLime: '#14161B',
  accent: '#FF7A50',

  danger: '#F87171',
  warning: '#F0954A',
  success: '#4CC593',

  calories: '#FF7A50',
  protein: '#8B7CFF',
  carbs: '#F5BC4A',
  fat: '#F583B0',
  water: '#4D9DFF',
  waterSoft: '#16263D',

  overlay: 'rgba(0, 0, 0, 0.6)',
  tabBar: '#15181C',
  tabInactive: '#6C717C',

  cardCalories: '#181B20',
  cardProtein: '#1E1B33',
  cardCarbs: '#2A2416',
  cardFat: '#2D1A24',
  cardWater: '#14233A',
  cardMeal: '#2A1E18',
};

export const Colors = { light, dark } as const;

export type ThemeColors = typeof light;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/** Horizontal page gutter used by redesigned screens. */
export const Gutter = 24;

export const Radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  full: 999,
} as const;

export const Fonts = {
  display: 'BricolageGrotesque_600SemiBold',
  displayMedium: 'BricolageGrotesque_500Medium',
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
} as const;

/**
 * Type ramp. Numbers lead (Bricolage), words support (DM Sans).
 * Weight is carried by the font family, so no fontWeight is set here.
 */
export const Typography = {
  // New ramp
  displayXL: { fontFamily: Fonts.display, fontSize: 64, lineHeight: 66, letterSpacing: -2.5 },
  displayL: { fontFamily: Fonts.display, fontSize: 44, lineHeight: 48, letterSpacing: -1.5 },
  titleL: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.6 },
  titleM: { fontFamily: Fonts.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  number: { fontFamily: Fonts.displayMedium, fontSize: 22, lineHeight: 26, letterSpacing: -0.4 },
  bodyL: { fontFamily: Fonts.medium, fontSize: 17, lineHeight: 22 },
  bodyStrong: { fontFamily: Fonts.semibold, fontSize: 15, lineHeight: 20 },
  labelM: { fontFamily: Fonts.semibold, fontSize: 13, lineHeight: 18 },
  labelS: { fontFamily: Fonts.medium, fontSize: 12, lineHeight: 16 },
  overline: {
    fontFamily: Fonts.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  },

  // Legacy names (used across not-yet-redesigned screens)
  hero: { fontFamily: Fonts.display, fontSize: 36, lineHeight: 40, letterSpacing: -1 },
  title: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.6 },
  subtitle: { fontFamily: Fonts.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  body: { fontFamily: Fonts.regular, fontSize: 15, lineHeight: 21 },
  bodyBold: { fontFamily: Fonts.semibold, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: Fonts.medium, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: Fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1 },
  metric: { fontFamily: Fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 },
};

export const Motion = {
  press: { damping: 18, stiffness: 420 },
  release: { damping: 14, stiffness: 320 },
  fill: { damping: 14, stiffness: 90 },
} as const;
