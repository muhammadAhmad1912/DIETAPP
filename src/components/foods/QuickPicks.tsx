import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Clock, Minus, Plus, Refrigerator, Sparkles, Star, Utensils, type LucideIcon } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { FoodTile } from '@/components/foods/FoodTile';
import { useTheme } from '@/contexts/ThemeContext';
import { Gutter, Spacing, type ThemeColors } from '@/theme/tokens';
import type { Food } from '@/types/models';
import { scaleByGrams } from '@/utils/nutrition';

/** The kinds of food in Log food > My foods. One shows at a time, each with its own look. */
export type PickKind = 'forYou' | 'pantry' | 'meals' | 'favorites' | 'recent';

const KINDS: ReadonlyArray<{
  value: PickKind;
  label: string;
  icon: LucideIcon;
  color: (c: ThemeColors) => string;
}> = [
  { value: 'forYou', label: 'For you', icon: Sparkles, color: (c) => c.protein },
  { value: 'pantry', label: 'Pantry', icon: Refrigerator, color: (c) => c.success },
  { value: 'meals', label: 'Meals', icon: Utensils, color: (c) => c.calories },
  { value: 'favorites', label: 'Favorites', icon: Star, color: (c) => c.carbs },
  { value: 'recent', label: 'Recent', icon: Clock, color: (c) => c.water },
];

/** Five icon buttons that always fit across the screen. */
export function KindPicker({ value, onChange }: { value: PickKind; onChange: (v: PickKind) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.kinds} accessibilityRole="tablist">
      {KINDS.map((k) => {
        const active = k.value === value;
        const color = k.color(colors);
        return (
          <PressableScale
            key={k.value}
            onPress={() => onChange(k.value)}
            accessibilityRole="tab"
            accessibilityLabel={k.label}
            accessibilityState={{ selected: active }}
            style={styles.kind}
          >
            <View style={[styles.kindIcon, { backgroundColor: active ? color : colors.surface }]}>
              <k.icon size={20} color={active ? '#FFFFFF' : color} strokeWidth={2} />
            </View>
            <AppText variant="labelS" numberOfLines={1} color={active ? colors.text : colors.textSecondary}>
              {k.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

interface PickProps {
  food: Food;
  /** Servings in the basket (0 = not added). */
  quantity: number;
  onAdd: () => void;
  onAdjust: (delta: number) => void;
  onLongPress: () => void;
}

const servings = (n: number) => `${n % 1 === 0 ? n : n.toFixed(1)}×`;

function Stepper({ food, quantity, onAdjust }: Pick<PickProps, 'food' | 'quantity' | 'onAdjust'>) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stepper, { backgroundColor: colors.lime }]}>
      <Pressable
        onPress={() => onAdjust(-1)}
        hitSlop={6}
        style={styles.step}
        accessibilityRole="button"
        accessibilityLabel={`Less ${food.name}`}
      >
        <Minus size={15} color={colors.onLime} strokeWidth={2.4} />
      </Pressable>
      <AppText variant="labelM" color={colors.onLime} tabular style={styles.stepValue}>
        {servings(quantity)}
      </AppText>
      <Pressable
        onPress={() => onAdjust(1)}
        hitSlop={6}
        style={styles.step}
        accessibilityRole="button"
        accessibilityLabel={`More ${food.name}`}
      >
        <Plus size={15} color={colors.onLime} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

/** A suggestion: wide tinted card that says why it is there. */
export function ForYouCard({
  food,
  grams,
  bestFit,
  approx,
  reason,
  quantity,
  onAdd,
  onAdjust,
  onLongPress,
}: PickProps & {
  grams: number;
  bestFit: boolean;
  /** Library estimate: show "~" before the calories. */
  approx?: boolean;
  reason: string | null;
}) {
  const { colors } = useTheme();
  const n = scaleByGrams(food, grams);
  const inMeal = quantity > 0;
  return (
    <PressableScale
      onPress={inMeal ? () => onAdjust(1) : onAdd}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`Add ${food.name}, ${Math.round(n.calories)} calories${reason ? `, ${reason}` : ''}`}
      style={[styles.card, { backgroundColor: colors.cardProtein }]}
    >
      <FoodTile food={food} size={60} radius={18} />
      <View style={styles.cardText}>
        <AppText variant="bodyL" numberOfLines={1}>
          {food.name}
        </AppText>
        <AppText variant="labelM" muted tabular numberOfLines={1}>
          {approx ? '~' : ''}
          {Math.round(n.calories)} kcal · {Math.round(n.protein_g)} g protein
        </AppText>
        <View style={styles.reason}>
          {bestFit ? (
            <View style={[styles.badge, { backgroundColor: colors.lime }]}>
              <AppText variant="labelS" color={colors.onLime}>
                Best fit
              </AppText>
            </View>
          ) : null}
          {reason ? (
            <AppText variant="labelS" color={colors.protein} numberOfLines={1} style={{ flexShrink: 1 }}>
              {reason}
            </AppText>
          ) : null}
        </View>
      </View>
      {inMeal ? (
        <Stepper food={food} quantity={quantity} onAdjust={onAdjust} />
      ) : (
        <View style={[styles.add, { backgroundColor: colors.surface }]}>
          <Plus size={18} color={colors.text} strokeWidth={2.2} />
        </View>
      )}
    </PressableScale>
  );
}

/** A pantry food: square tile that leads with how much is left. */
export function PantryTile({
  food,
  width,
  left,
  per,
  quantity,
  onAdd,
  onAdjust,
  onLongPress,
  onToggleFavorite,
}: PickProps & { width: number; left: string; per: string | null; onToggleFavorite: () => void }) {
  const { colors } = useTheme();
  const inMeal = quantity > 0;
  return (
    <PressableScale
      onPress={inMeal ? () => onAdjust(1) : onAdd}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`Add ${food.name}, ${left}`}
      style={[styles.tile, { width, backgroundColor: colors.primaryMuted }]}
    >
      <View style={styles.tileTop}>
        <FoodTile food={food} size={48} style={{ backgroundColor: colors.surface }} />
        <Pressable
          onPress={onToggleFavorite}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={food.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Star
            size={18}
            strokeWidth={1.9}
            color={food.is_favorite ? colors.carbs : colors.textTertiary}
            fill={food.is_favorite ? colors.carbs : 'transparent'}
          />
        </Pressable>
      </View>
      <AppText variant="bodyStrong" numberOfLines={1}>
        {food.name}
      </AppText>
      <AppText variant="labelS" muted numberOfLines={1}>
        {per ?? ' '}
      </AppText>
      <View style={styles.tileFoot}>
        {inMeal ? (
          <Stepper food={food} quantity={quantity} onAdjust={onAdjust} />
        ) : (
          <AppText variant="labelM" color={colors.primary} numberOfLines={1}>
            {left}
          </AppText>
        )}
      </View>
    </PressableScale>
  );
}

/** A favorite: round picture, tap to add, tap its star to take it off the list. */
export function FavoriteBubble({
  food,
  width,
  quantity,
  onAdd,
  onAdjust,
  onLongPress,
  onToggleFavorite,
}: PickProps & { width: number; onToggleFavorite: () => void }) {
  const { colors } = useTheme();
  const size = Math.min(84, width - 16);
  const inMeal = quantity > 0;
  return (
    <View style={[styles.bubble, { width }]}>
      <View>
        <PressableScale
          onPress={inMeal ? () => onAdjust(1) : onAdd}
          onLongPress={onLongPress}
          accessibilityRole="button"
          accessibilityLabel={`Add ${food.name}, ${Math.round(food.calories)} calories`}
        >
          <FoodTile food={food} size={size} radius={size / 2} />
        </PressableScale>
        <Pressable
          onPress={onToggleFavorite}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${food.name} from favorites`}
          style={[styles.bubbleStar, { backgroundColor: colors.surface }]}
        >
          <Star size={13} strokeWidth={2} color={colors.carbs} fill={colors.carbs} />
        </Pressable>
      </View>
      <AppText variant="labelM" numberOfLines={2} style={{ textAlign: 'center' }}>
        {food.name}
      </AppText>
      {inMeal ? (
        <Stepper food={food} quantity={quantity} onAdjust={onAdjust} />
      ) : (
        <AppText variant="labelS" muted tabular>
          {Math.round(food.calories)} kcal
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', paddingHorizontal: Gutter - 8, marginTop: Spacing.md },
  kind: { flex: 1, alignItems: 'center', gap: 6 },
  kindIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 32, borderRadius: 16 },
  step: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 26, textAlign: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 24 },
  cardText: { flex: 1, gap: 2 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  add: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tile: { borderRadius: 22, padding: 14, gap: 2 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  tileFoot: { height: 32, marginTop: 6, flexDirection: 'row', alignItems: 'center' },
  bubble: { alignItems: 'center', gap: 6 },
  bubbleStar: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
