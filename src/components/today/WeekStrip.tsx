import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { format, parseISO } from 'date-fns';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';

export type WeekDay = { date: string; calories: number };

interface WeekStripProps {
  days: WeekDay[];
  goal: number;
  todayKey: string;
  onPressDay?: (date: string) => void;
}

const SIZE = 38;
const STROKE = 3.5;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/** Last 7 days as completion rings — today highlighted in the calorie colour. */
export function WeekStrip({ days, goal, todayKey, onPressDay }: WeekStripProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.row} accessibilityRole="summary">
      {days.map((d) => {
        const isToday = d.date === todayKey;
        const ratio = goal > 0 ? d.calories / goal : 0;
        const over = ratio > 1.1;
        const progress = Math.min(1, ratio);
        const stroke = isToday ? colors.calories : over ? colors.warning : colors.ink;
        const date = parseISO(d.date);

        return (
          <Pressable
            key={d.date}
            disabled={isToday || !onPressDay}
            onPress={() => onPressDay?.(d.date)}
            accessibilityLabel={`${format(date, 'EEEE')}: ${Math.round(d.calories)} kcal`}
            style={styles.day}
          >
            <AppText variant="labelS" color={isToday ? colors.text : colors.textTertiary}>
              {format(date, 'EEEEE')}
            </AppText>
            <View style={styles.ring}>
              <Svg width={SIZE} height={SIZE}>
                <Circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  stroke={colors.border}
                  strokeWidth={STROKE}
                  fill="none"
                />
                {progress > 0 ? (
                  <Circle
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={R}
                    stroke={stroke}
                    strokeWidth={STROKE}
                    strokeLinecap="round"
                    strokeDasharray={`${C} ${C}`}
                    strokeDashoffset={C * (1 - progress)}
                    rotation={-90}
                    origin={`${SIZE / 2}, ${SIZE / 2}`}
                    fill="none"
                  />
                ) : null}
              </Svg>
              <AppText
                variant="labelS"
                tabular
                color={isToday ? colors.text : colors.textSecondary}
                style={styles.num}
              >
                {format(date, 'd')}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 6 },
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  num: { position: 'absolute' },
});
