import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressableScale } from '@/components/ui/PressableScale';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useTheme } from '@/contexts/ThemeContext';
import { refreshPresets, usePresets } from '@/services/presets/presets';
import { Gutter, Spacing } from '@/theme/tokens';
import type { Food, MealType } from '@/types/models';
import { byMealFit, type PresetMeal } from '@/utils/presets';

const PAGE = 30;
const ALL = 'All';
const MINE = 'Mine';
const EATING_OUT = 'Eating out';

/** The meal library: one row of filters, plus restaurants under "Eating out". */
export function PresetBrowser({
  mealType,
  mealLabel,
  renderPreset,
  mine,
  renderMine,
  onAdd,
}: {
  mealType: MealType;
  mealLabel: string;
  renderPreset: (p: PresetMeal) => React.ReactNode;
  /** Presets the user added. */
  mine: Food[];
  renderMine: (f: Food) => React.ReactNode;
  onAdd: () => void;
}) {
  const { colors } = useTheme();
  const { rows, status } = usePresets();
  const [filter, setFilter] = useState(ALL);
  const [chain, setChain] = useState(ALL);
  const [limit, setLimit] = useState(PAGE);

  const cuisines = useMemo(
    () => [...new Set(rows.filter((p) => p.kind === 'home').map((p) => p.cuisine))],
    [rows],
  );
  const chains = useMemo(
    () => [...new Set(rows.flatMap((p) => (p.chain ? [p.chain] : [])))],
    [rows],
  );
  const matching = rows.filter((p) => {
    if (filter === ALL) return true;
    if (filter === MINE) return false;
    if (filter === EATING_OUT) return p.kind === 'outside' && (chain === ALL || p.chain === chain);
    return p.kind === 'home' && p.cuisine === filter;
  });
  const list = byMealFit(matching, mealType);
  const showMine = filter === MINE || (filter === ALL && mine.length > 0);
  const shown = list.slice(0, limit);
  const fits = shown.filter((p) => p.meals.includes(mealType));
  const rest = shown.filter((p) => !p.meals.includes(mealType));

  return (
    <View>
      <Chips
        options={[ALL, MINE, EATING_OUT, ...cuisines]}
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setChain(ALL);
          setLimit(PAGE);
        }}
      />
      {filter === EATING_OUT ? (
        <Chips
          small
          options={[ALL, ...chains]}
          value={chain}
          onChange={(c) => {
            setChain(c);
            setLimit(PAGE);
          }}
        />
      ) : null}

      <View style={styles.pad}>
        <PressableScale
          onPress={onAdd}
          accessibilityRole="button"
          style={[styles.add, { backgroundColor: colors.surface }]}
        >
          <Plus size={18} color={colors.text} strokeWidth={2.2} />
          <AppText variant="labelM">Add your own preset</AppText>
        </PressableScale>

        {showMine ? (
          <View style={{ marginTop: Spacing.md }}>
            <SectionHeader title="My presets" meta={mine.length ? 'Hold to edit' : undefined} />
            {mine.length ? (
              mine.map(renderMine)
            ) : (
              <AppText muted style={{ marginTop: Spacing.sm }}>
                Meals you add will show here.
              </AppText>
            )}
          </View>
        ) : null}

        {filter !== MINE && !rows.length ? (
          <View style={styles.empty}>
            <AppText muted>
              {status === 'loading'
                ? 'Loading meals…'
                : 'Connect to the internet once to load the meals. After that they work offline.'}
            </AppText>
            {status === 'unavailable' ? (
              <Button title="Try again" onPress={() => void refreshPresets()} />
            ) : null}
          </View>
        ) : null}
        {list.length ? (
          <AppText variant="labelS" faint style={{ marginTop: Spacing.md }}>
            Hold a meal to add your own photo. ~ means an estimate; real portions vary.
          </AppText>
        ) : null}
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

function Chips({
  options,
  value,
  onChange,
  small,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  small?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.pad, styles.chips, small && { paddingTop: 10 }]}
    >
      {options.map((o) => {
        const active = o === value;
        return (
          <PressableScale
            key={o}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o)}
            style={[
              styles.chip,
              small && styles.chipSmall,
              { backgroundColor: active ? colors.lime : colors.surface },
            ]}
          >
            <AppText
              variant={small ? 'labelS' : 'labelM'}
              color={active ? colors.onLime : colors.textSecondary}
            >
              {o}
            </AppText>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: Gutter },
  empty: { marginTop: Spacing.xl, gap: Spacing.md },
  chips: { gap: 8, paddingTop: Spacing.md },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chipSmall: { height: 32, paddingHorizontal: 12, borderRadius: 16 },
  add: {
    height: 46,
    borderRadius: 23,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
  },
  more: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg },
});
