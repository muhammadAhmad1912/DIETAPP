import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Activity,
  Apple,
  CalendarDays,
  ChevronRight,
  Circle,
  CircleCheck,
  CircleHelp,
  ClipboardList,
  CloudSun,
  Coffee,
  Droplet,
  Dumbbell,
  Ellipsis,
  Flame,
  House,
  Leaf,
  Minus,
  Moon,
  Package,
  PencilLine,
  Plus,
  Scale,
  ScanBarcode,
  Search,
  Settings,
  ShoppingBasket,
  Sparkles,
  Star,
  Sun,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Trophy,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';

export type AppIconName = keyof typeof Ionicons.glyphMap;

export const Icons = {
  calories: 'flame' as AppIconName,
  protein: 'barbell' as AppIconName,
  carbs: 'leaf' as AppIconName,
  fat: 'nutrition' as AppIconName,
  water: 'water' as AppIconName,
  meals: 'restaurant' as AppIconName,
  planner: 'clipboard' as AppIconName,
  grocery: 'cart' as AppIconName,
  checkOutline: 'ellipse-outline' as AppIconName,
  dashboard: 'home' as AppIconName,
  history: 'calendar' as AppIconName,
  progress: 'stats-chart' as AppIconName,
  streak: 'flame' as AppIconName,
  consistency: 'trophy' as AppIconName,
  analytics: 'pulse' as AppIconName,
  weight: 'fitness' as AppIconName,
  inventory: 'cube' as AppIconName,
  more: 'ellipsis-horizontal' as AppIconName,
  settings: 'settings-outline' as AppIconName,
  chevron: 'chevron-forward' as AppIconName,
  add: 'add' as AppIconName,
  scan: 'barcode' as AppIconName,
  search: 'search' as AppIconName,
  suggest: 'sparkles' as AppIconName,
  star: 'star' as AppIconName,
  starOutline: 'star-outline' as AppIconName,
  breakfast: 'sunny' as AppIconName,
  lunch: 'partly-sunny' as AppIconName,
  dinner: 'moon' as AppIconName,
  snack: 'cafe' as AppIconName,
  check: 'checkmark-circle' as AppIconName,
  warning: 'warning' as AppIconName,
  help: 'help-circle' as AppIconName,
  close: 'close' as AppIconName,
  remove: 'remove' as AppIconName,
  edit: 'create-outline' as AppIconName,
  trash: 'trash-outline' as AppIconName,
} as const;

interface IconProps {
  name: AppIconName;
  size?: number;
  color?: string;
}

/** Ionicons names used by older screens → the redesign's lucide set. */
const LUCIDE: Partial<Record<string, { C: LucideIcon; filled?: boolean }>> = {
  flame: { C: Flame },
  barbell: { C: Dumbbell },
  leaf: { C: Leaf },
  nutrition: { C: Apple },
  water: { C: Droplet },
  restaurant: { C: UtensilsCrossed },
  clipboard: { C: ClipboardList },
  cart: { C: ShoppingBasket },
  'ellipse-outline': { C: Circle },
  home: { C: House },
  calendar: { C: CalendarDays },
  'stats-chart': { C: TrendingUp },
  trophy: { C: Trophy },
  pulse: { C: Activity },
  fitness: { C: Scale },
  cube: { C: Package },
  'ellipsis-horizontal': { C: Ellipsis },
  'settings-outline': { C: Settings },
  'chevron-forward': { C: ChevronRight },
  add: { C: Plus },
  barcode: { C: ScanBarcode },
  search: { C: Search },
  sparkles: { C: Sparkles },
  star: { C: Star, filled: true },
  'star-outline': { C: Star },
  sunny: { C: Sun },
  'partly-sunny': { C: CloudSun },
  moon: { C: Moon },
  cafe: { C: Coffee },
  'checkmark-circle': { C: CircleCheck },
  warning: { C: TriangleAlert },
  'help-circle': { C: CircleHelp },
  close: { C: X },
  remove: { C: Minus },
  'create-outline': { C: PencilLine },
  'trash-outline': { C: Trash2 },
};

export function Icon({ name, size = 22, color }: IconProps) {
  const { colors } = useTheme();
  const tint = color ?? colors.primary;
  const mapped = LUCIDE[name];
  if (mapped) {
    return (
      <mapped.C
        size={size}
        color={tint}
        strokeWidth={2}
        fill={mapped.filled ? tint : 'transparent'}
      />
    );
  }
  return <Ionicons name={name} size={size} color={tint} />;
}
