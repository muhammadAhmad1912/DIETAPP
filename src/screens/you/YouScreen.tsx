import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  CalendarDays,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  ScanBarcode,
  Scale,
  Search,
  Settings,
  ShoppingBasket,
  Star,
  type LucideIcon,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { PressableScale } from '@/components/ui/PressableScale';
import { useAppData } from '@/contexts/AppDataContext';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { GOAL_OPTIONS } from '@/constants/config';
import { Spacing } from '@/theme/tokens';
import type { MainTabParamList, RootStackParamList } from '@/types/navigation';

type YouNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'More'>,
  NativeStackNavigationProp<RootStackParamList>
>;

type Row = { label: string; icon: LucideIcon; tint: string; onPress: () => void };

/** "You" tab — profile at a glance plus every tool that used to live in More. */
export function YouScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<YouNav>();
  const { profile, goals } = useAppData();
  const { user } = useAuth();

  const goalLabel =
    GOAL_OPTIONS.find((g) => g.value === profile?.goal)?.label ?? '—';

  const groups: Array<{ title: string; rows: Row[] }> = [
    {
      title: 'Tracking',
      rows: [
        { label: 'Weight', icon: Scale, tint: colors.success, onPress: () => navigation.navigate('Weight') },
        { label: 'Daily log', icon: CalendarDays, tint: colors.calories, onPress: () => navigation.navigate('History') },
        { label: 'Favorites', icon: Star, tint: colors.carbs, onPress: () => navigation.navigate('Favorites') },
      ],
    },
    {
      title: 'Food',
      rows: [
        { label: 'Search foods', icon: Search, tint: colors.protein, onPress: () => navigation.navigate('FoodSearch') },
        { label: 'Can I eat this?', icon: CircleHelp, tint: colors.fat, onPress: () => navigation.navigate('CanIEatThis') },
        { label: 'Meal planner', icon: ClipboardList, tint: colors.primary, onPress: () => navigation.navigate('MealPlanner') },
        { label: 'Grocery list', icon: ShoppingBasket, tint: colors.carbs, onPress: () => navigation.navigate('GroceryList') },
        { label: 'Scan to pantry', icon: ScanBarcode, tint: colors.water, onPress: () => navigation.navigate('BarcodeScanner', { mode: 'inventory' }) },
      ],
    },
    {
      title: 'App',
      rows: [
        { label: 'Goals, reminders & account', icon: Settings, tint: colors.textSecondary, onPress: () => navigation.navigate('Settings') },
      ],
    },
  ];

  return (
    <Screen scroll>
      <AppText variant="titleL" accessibilityRole="header">
        You
      </AppText>
      {user?.email ? (
        <AppText variant="labelS" faint style={{ marginTop: 4 }}>
          {user.email}
        </AppText>
      ) : null}

      <View style={styles.stats}>
        <Stat value={profile ? profile.weight_kg.toFixed(1) : '—'} unit="kg" label="Weight" />
        <Stat value={goals ? goals.calorie_goal.toLocaleString() : '—'} unit="kcal" label="Daily goal" />
        <Stat value={goalLabel} label="Aim" small />
      </View>

      {groups.map((group) => (
        <View key={group.title} style={styles.group}>
          <AppText variant="overline" muted style={styles.groupTitle}>
            {group.title}
          </AppText>
          {group.rows.map((row, i) => (
            <View key={row.label}>
              {i > 0 ? <Hairline style={{ marginLeft: 52 }} /> : null}
              <PressableScale
                accessibilityRole="button"
                onPress={row.onPress}
                haptic={false}
                style={styles.row}
              >
                <View style={[styles.rowIcon, { backgroundColor: `${row.tint}1F` }]}>
                  <row.icon size={19} color={row.tint} strokeWidth={1.9} />
                </View>
                <AppText variant="bodyL" style={{ flex: 1 }}>
                  {row.label}
                </AppText>
                <ChevronRight size={18} color={colors.textTertiary} />
              </PressableScale>
            </View>
          ))}
        </View>
      ))}
    </Screen>
  );
}

function Stat({
  value,
  unit,
  label,
  small,
}: {
  value: string;
  unit?: string;
  label: string;
  small?: boolean;
}) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="labelS" muted>
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <AppText variant={small ? 'bodyStrong' : 'number'} tabular numberOfLines={1}>
          {value}
        </AppText>
        {unit ? (
          <AppText variant="labelS" faint>
            {unit}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  group: { marginTop: Spacing.lg },
  groupTitle: { marginBottom: Spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    minHeight: 52,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
