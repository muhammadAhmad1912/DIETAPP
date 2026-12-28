import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { LoadingBlock } from '@/components/ui/LoadingBlock';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { FoodTile } from '@/components/foods/FoodTile';
import { MEAL_ICONS, mealTypeLabel } from '@/components/today/MealList';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { localRepo } from '@/services/local/repository';
import { Spacing } from '@/theme/tokens';
import type { MealWithItems } from '@/types/models';
import type { RootStackParamList } from '@/types/navigation';

/** A logged meal: totals, macro split and each food. */
export function MealDetailScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'MealDetail'>>();
  const { deleteMeal } = useAppData();
  const [meal, setMeal] = useState<MealWithItems | null>(null);

  useEffect(() => {
    void localRepo.getMealWithItems(route.params.mealId).then(setMeal);
  }, [route.params.mealId]);

  if (!meal) {
    return (
      <Screen>
        <LoadingBlock label="Loading meal…" />
      </Screen>
    );
  }

  const totals = meal.items.reduce(
    (acc, item) => {
      acc.calories += item.calories;
      acc.protein += item.protein_g;
      acc.carbs += item.carbs_g;
      acc.fat += item.fat_g;
      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  const MealIcon = MEAL_ICONS[meal.meal_type];
  const macros = [
    { l: 'Protein', g: totals.protein, k: totals.protein * 4, c: colors.protein },
    { l: 'Carbs', g: totals.carbs, k: totals.carbs * 4, c: colors.carbs },
    { l: 'Fat', g: totals.fat, k: totals.fat * 9, c: colors.fat },
  ];
  const macroKcal = macros.reduce((s, m) => s + m.k, 0);

  return (
    <Screen scroll>
      <View style={styles.typeRow}>
        <View style={[styles.typeIcon, { backgroundColor: `${colors.calories}1F` }]}>
          <MealIcon size={16} color={colors.calories} strokeWidth={2.2} />
        </View>
        <AppText variant="labelM" muted>
          {mealTypeLabel(meal.meal_type)} · {format(new Date(meal.logged_at), 'EEE d MMM, HH:mm')}
        </AppText>
      </View>
      <AppText variant="titleL" accessibilityRole="header" style={{ marginTop: Spacing.sm }}>
        {meal.name}
      </AppText>

      <View style={styles.bigRow}>
        <AppText variant="displayL" tabular>
          {Math.round(totals.calories).toLocaleString()}
        </AppText>
        <AppText variant="body" muted>
          kcal
        </AppText>
      </View>

      <View style={styles.split}>
        {macroKcal > 0 ? (
          macros.map((m) => (
            <View key={m.l} style={[styles.seg, { flex: Math.max(0.03, m.k / macroKcal), backgroundColor: m.c }]} />
          ))
        ) : (
          <View style={[styles.seg, { flex: 1, backgroundColor: colors.surfaceMuted }]} />
        )}
      </View>
      <View style={styles.macroCols}>
        {macros.map((m) => (
          <View key={m.l} style={{ gap: 2 }}>
            <View style={styles.legend}>
              <View style={[styles.dot, { backgroundColor: m.c }]} />
              <AppText variant="labelM" muted>
                {m.l}
              </AppText>
            </View>
            <AppText variant="number" tabular>
              {Math.round(m.g)} g
            </AppText>
          </View>
        ))}
      </View>

      <SectionHeader title="Foods" size="l" meta={`${meal.items.length} item${meal.items.length === 1 ? '' : 's'}`} style={styles.section} />
      {meal.items.map((item, i) => (
        <View key={item.id}>
          {i > 0 ? <Hairline style={{ marginLeft: 58 }} /> : null}
          <View style={styles.item}>
            <FoodTile food={{ name: item.food_name, protein_g: item.protein_g, carbs_g: item.carbs_g, fat_g: item.fat_g }} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyL" numberOfLines={1}>
                {item.food_name}
              </AppText>
              <AppText variant="labelS" faint tabular>
                {item.servings} × {Math.round(item.serving_size_g / item.servings)} g · P {Math.round(item.protein_g)} · C{' '}
                {Math.round(item.carbs_g)} · F {Math.round(item.fat_g)}
              </AppText>
            </View>
            <AppText variant="bodyStrong" tabular>
              {Math.round(item.calories)}
            </AppText>
          </View>
        </View>
      ))}

      <Button
        title="Save to log again"
        style={{ marginTop: Spacing.xxl }}
        disabled={!meal.items.length}
        onPress={() => navigation.navigate('SaveMeal', { mealId: meal.id })}
      />
      <Button
        title="Delete meal"
        variant="danger"
        style={{ marginTop: Spacing.sm }}
        onPress={() => {
          Alert.alert('Delete meal?', 'This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                await deleteMeal(meal.id);
                navigation.goBack();
              },
            },
          ]);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typeIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: Spacing.md },
  split: { flexDirection: 'row', gap: 3, height: 10, marginTop: Spacing.lg },
  seg: { borderRadius: 5 },
  macroCols: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  section: { marginTop: Spacing.xl + 8, marginBottom: Spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
});
