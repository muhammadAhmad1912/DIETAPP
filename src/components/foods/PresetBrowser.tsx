import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressableScale } from '@/components/ui/PressableScale';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useTheme } from '@/contexts/ThemeContext';
import { refreshPresets, usePresets } from '@/services/presets/presets';
import { Gutter, Spacing } from '@/theme/tokens';
import type { MealType } from '@/types/models';
import { byMealFit, type PresetMeal } from '@/utils/presets';

const PAGE = 30;

/** One tab of the meal library: chips (cuisine or restaurant), then the meals. */
export function PresetBrowser({
  kind,
  mealType,
  mealLabel,
  renderPreset,
}: {
  kind: PresetMeal['kind'];
  mealType: MealType;
  mealLabel: string;
  renderPreset: (p: PresetMeal) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const { rows, status } = usePresets();
  const [chip, setChip] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const mine = useMemo(() => rows.filter((p) => p.kind === kind), [rows, kind]);
  const groupOf = (p: PresetMeal) => (kind === 'home' ? p.cuisine : p.chain ?? '');
  const chips = useMemo(
    () => [...new Set(mine.map((p) => (kind === 'home' ? p.cuisine : p.chain ?? '')))],
    [mine, kind],
  );
  const list = byMealFit(chip ? mine.filter((p) => groupOf(p) === chip) : mine, mealType);
  const shown = list.slice(0, limit);
  const fits = shown.filter((p) => p.meals.includes(mealType));
  const rest = shown.filter((p) => !p.meals.includes(mealType));

  if (!mine.length) {
    return (
      <View style={[styles.pad, styles.empty]}>
        <AppText muted>
          {status === 'loading'
            ? 'Loading meals…'
            : 'Connect to the internet once to load the meals. After that they work offline.'}
        </AppText>
        {status === 'unavailable' ? (
          <Button title="Try again" onPress={() => void refreshPresets()} />
        ) : null}
      </View>
    );
  }

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.pad, styles.chips]}
      >
        {[null, ...chips].map((c) => {
          const active = c === chip;
          return (
            <PressableScale
              key={c ?? 'all'}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setChip(c);
                setLimit(PAGE);
              }}
              style={[styles.chip, { backgroundColor: active ? colors.lime : colors.surface }]}
            >
              <AppText variant="labelM" color={active ? colors.onLime : colors.textSecondary}>
                {c ?? 'All'}
              </AppText>
            </PressableScale>
          );
        })}
      </ScrollView>

      <View style={styles.pad}>
        <AppText variant="labelS" faint style={{ marginTop: Spacing.md }}>
          ~ means an estimate. Real portions and recipes vary.
        </AppText>
        {fits.length ? (
          <View style={{ marginTop: Spacing.md }}>
            <SectionHeader title={`Good for ${mealLabel.toLowerCase()}`} />
            {fits.map(renderPreset)}
          </View>
        ) : null}
        {rest.length ? (
          <View style={{ marginTop: Spacing.lg }}>
            <SectionHeader title={fits.length ? 'Everything else' : 'All meals'} />
            {rest.map(renderPreset)}
          </View>
        ) : null}
        {list.length > limit ? (
          <PressableScale
            onPress={() => setLimit((n) => n + PAGE)}
            accessibilityRole="button"
            style={[styles.more, { backgroundColor: colors.surface }]}
          >
            <AppText variant="labelM">Show more ({list.length - limit})</AppText>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: Gutter },
  empty: { marginTop: Spacing.xl, gap: Spacing.md },
  chips: { gap: 8, paddingTop: Spacing.md },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  more: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg },
});
