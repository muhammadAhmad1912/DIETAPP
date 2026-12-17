import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { format, parseISO } from 'date-fns';
import { Droplet } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { LoadingBlock } from '@/components/ui/LoadingBlock';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { MacroMeters } from '@/components/today/MacroMeters';
import { MealRow } from '@/components/meals/MealRow';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { localRepo } from '@/services/local/repository';
import { Spacing } from '@/theme/tokens';
import type { DailyTotals } from '@/types/models';
import type { RootStackParamList } from '@/types/navigation';
import { friendlyDateLabel } from '@/utils/dates';
import { formatLitres } from '@/utils/water';

/** One past day: totals, macros, water and its meals. */
export function DayDetailScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'DayDetail'>>();
  const { goals, profile } = useAppData();
  const [day, setDay] = useState<DailyTotals | null>(null);

  useEffect(() => {
    void localRepo.getDailyTotals(route.params.date).then(setDay);
  }, [route.params.date]);

  if (!day || !goals) {
    return (
      <Screen>
        <LoadingBlock label="Loading day…" />
      </Screen>
    );
  }

  const over = day.calories > goals.calorie_goal * 1.1;
  const left = goals.calorie_goal - day.calories;

  return (
    <Screen scroll>
      <AppText variant="overline" muted>
        {format(parseISO(day.date), 'EEEE, d MMMM')}
      </AppText>
      <AppText variant="titleL" accessibilityRole="header" style={{ marginTop: 4 }}>
        {friendlyDateLabel(day.date)}
      </AppText>

      <View style={styles.bigRow}>
        <AppText variant="displayL" tabular color={over ? colors.warning : colors.text}>
          {Math.round(day.calories).toLocaleString()}
        </AppText>
        <AppText variant="body" muted>
          of {goals.calorie_goal.toLocaleString()} kcal
        </AppText>
      </View>
      <AppText variant="labelM" muted style={{ marginBottom: Spacing.lg }}>
        {day.meals.length === 0
          ? 'Nothing logged this day'
          : left >= 0
            ? `${Math.round(left).toLocaleString()} kcal under goal`
            : `${Math.round(-left).toLocaleString()} kcal over goal`}
      </AppText>

      <MacroMeters
        macros={[
          { label: 'Protein', current: day.protein_g, goal: goals.protein_g, color: colors.protein },
          { label: 'Carbs', current: day.carbs_g, goal: goals.carbs_g, color: colors.carbs },
          { label: 'Fat', current: day.fat_g, goal: goals.fat_g, color: colors.fat },
        ]}
      />

      <View style={styles.water}>
        <View style={[styles.waterIcon, { backgroundColor: colors.water }]}>
          <Droplet size={14} color="#FFFFFF" fill="#FFFFFF" />
        </View>
        <AppText variant="bodyStrong" tabular>
          {formatLitres(day.water_ml)}
        </AppText>
        <AppText variant="labelM" muted>
          water{profile ? ` of ${formatLitres(profile.water_goal_ml)}` : ''}
        </AppText>
      </View>

      <SectionHeader
        title="Meals"
        size="l"
        meta={day.meals.length ? `${day.meals.length} logged` : undefined}
        style={styles.section}
      />
      {day.meals.length === 0 ? (
        <AppText variant="body" muted>
          No meals were logged on this day.
        </AppText>
      ) : (
        day.meals.map((meal, i) => (
          <View key={meal.id}>
            {i > 0 ? <Hairline style={{ marginLeft: 56 }} /> : null}
            <MealRow meal={meal} onPress={() => navigation.navigate('MealDetail', { mealId: meal.id })} />
          </View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: Spacing.lg },
  water: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: Spacing.lg },
  waterIcon: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: Spacing.xl + 8, marginBottom: Spacing.xs },
});
