import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { addDays, format, parseISO } from 'date-fns';
import { Minus, Plus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { expiryLabel, expiryState, shelfLifeDays } from '@/services/pantry/expiry';
import { toDateKey } from '@/utils/dates';

/**
 * Expiry date without a date picker: quick picks (with a suggestion for
 * fresh food like milk or bread), then nudge a day at a time.
 */
export function ExpiryField({
  value,
  onChange,
  name,
  category,
}: {
  value: string | null;
  onChange: (date: string | null) => void;
  name: string;
  category?: string | null;
}) {
  const { colors } = useTheme();
  const suggested = shelfLifeDays(name, category);
  const today = new Date();
  const pick = (days: number) => {
    void Haptics.selectionAsync();
    onChange(toDateKey(addDays(today, days)));
  };
  const nudge = (dir: 1 | -1) => {
    void Haptics.selectionAsync();
    const base = value ? parseISO(value) : today;
    onChange(toDateKey(addDays(base, dir)));
  };

  const chips: Array<{ label: string; days: number | null; hint?: boolean }> = [
    { label: 'None', days: null },
    ...(suggested != null ? [{ label: `${suggested} days · usual`, days: suggested, hint: true }] : []),
    { label: '3 days', days: 3 },
    { label: '1 week', days: 7 },
    { label: '2 weeks', days: 14 },
    { label: '1 month', days: 30 },
    { label: '6 months', days: 182 },
  ].filter((c, i, all) => c.hint || !all.some((o) => o.hint && o.days === c.days));

  const state = expiryState(value);
  const tone =
    state === 'expired' || state === 'today' ? colors.danger : state === 'soon' ? colors.carbs : colors.text;
  const selectedDays = value
    ? Math.round((parseISO(value).getTime() - parseISO(toDateKey(today)).getTime()) / 86400000)
    : null;

  return (
    <View style={{ gap: 10 }}>
      <AppText variant="labelM" muted>
        Expiry date
      </AppText>
      <View style={[styles.valueRow, { backgroundColor: colors.surface }]}>
        <Pressable onPress={() => nudge(-1)} hitSlop={6} style={styles.nudge} accessibilityLabel="One day earlier">
          <Minus size={16} color={colors.text} strokeWidth={2.4} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppText variant="bodyStrong" color={value ? tone : colors.textSecondary}>
            {value ? format(parseISO(value), 'EEE d MMM yyyy') : 'No expiry date'}
          </AppText>
          {value ? (
            <AppText variant="labelS" color={tone}>
              {expiryLabel(value)}
            </AppText>
          ) : null}
        </View>
        <Pressable onPress={() => nudge(1)} hitSlop={6} style={styles.nudge} accessibilityLabel="One day later">
          <Plus size={16} color={colors.text} strokeWidth={2.4} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {chips.map((c) => {
          const active = c.days == null ? value == null : selectedDays === c.days;
          return (
            <Pressable
              key={c.label}
              onPress={() => (c.days == null ? onChange(null) : pick(c.days))}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.ink : c.hint ? `${colors.lime}55` : 'transparent',
                  borderColor: active ? colors.ink : c.hint ? colors.lime : colors.border,
                },
              ]}
            >
              <AppText variant="labelM" color={active ? colors.onInk : colors.text}>
                {c.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  valueRow: { flexDirection: 'row', alignItems: 'center', height: 56, borderRadius: 18, paddingHorizontal: 6 },
  nudge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, justifyContent: 'center' },
});
