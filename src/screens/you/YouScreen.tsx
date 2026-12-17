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
import { ACTIVITY_LEVELS, GOAL_OPTIONS } from '@/constants/config';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Segmented } from '@/components/ui/Segmented';
import type { ThemePreference } from '@/types/models';
import { Spacing } from '@/theme/tokens';
import type { MainTabParamList, RootStackParamList } from '@/types/navigation';

type YouNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'More'>,
  NativeStackNavigationProp<RootStackParamList>
>;

type Row = { label: string; icon: LucideIcon; tint: string; onPress: () => void };

/** "You" tab — profile at a glance plus every tool that used to live in More. */
export function YouScreen() {
  const { colors, preference, setPreference } = useTheme();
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

  const name = user?.email?.split('@')[0] ?? 'You';
  const activity = ACTIVITY_LEVELS.find((a) => a.value === profile?.activity_level)?.label;
  const plan = [goalLabel !== '—' ? goalLabel : null, activity, profile ? `${profile.height_cm} cm` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen scroll>
      <View style={styles.profile}>
        <View style={[styles.avatar, { backgroundColor: colors.lime }]}>
          <AppText variant="titleL" color={colors.onLime}>
            {name.charAt(0).toUpperCase()}
          </AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="titleL" accessibilityRole="header" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="labelM" muted numberOfLines={1}>
            {plan || user?.email || 'Your profile'}
          </AppText>
        </View>
      </View>

      <View style={styles.stats}>
        <Stat value={profile ? profile.weight_kg.toFixed(1) : '—'} unit="kg" label="Weight" color={colors.protein} />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Stat value={goals ? goals.calorie_goal.toLocaleString() : '—'} unit="kcal" label="Daily goal" color={colors.calories} />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Stat
          value={profile ? (profile.water_goal_ml / 1000).toFixed(1) : '—'}
          unit="L"
          label="Water goal"
          color={colors.water}
        />
      </View>

      <SectionHeader title="Appearance" size="l" style={styles.section} />
      <Segmented
        options={[
          { value: 'system', label: 'Auto' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value={preference}
        onChange={(v: ThemePreference) => void setPreference(v)}
      />

      {groups.map((group) => (
        <View key={group.title}>
          <SectionHeader title={group.title} size="l" style={styles.section} />
          {group.rows.map((row, i) => (
            <View key={row.label}>
              {i > 0 ? <Hairline style={{ marginLeft: 56 }} /> : null}
              <PressableScale
                accessibilityRole="button"
                onPress={row.onPress}
                haptic={false}
                style={styles.row}
              >
                <View style={[styles.rowIcon, { backgroundColor: `${row.tint}24` }]}>
                  <row.icon size={19} color={row.tint} strokeWidth={2} />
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

      {user?.email ? (
        <AppText variant="labelS" faint style={styles.footer}>
          Signed in as {user.email}
        </AppText>
      ) : null}
    </Screen>
  );
}

function Stat({ value, unit, label, color }: { value: string; unit?: string; label: string; color: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <View style={styles.statLabel}>
        <View style={[styles.statDot, { backgroundColor: color }]} />
        <AppText variant="labelS" muted>
          {label}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <AppText variant="titleL" tabular numberOfLines={1}>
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
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: Spacing.sm },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: Spacing.xl },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statDot: { width: 7, height: 7, borderRadius: 4 },
  section: { marginTop: Spacing.xl + 8, marginBottom: Spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    minHeight: 56,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { marginTop: Spacing.xl, textAlign: 'center' },
});
