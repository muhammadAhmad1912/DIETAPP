import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Animated, { FadeIn, FadeOut, LinearTransition, Easing } from 'react-native-reanimated';
import { format } from 'date-fns';
import { ChevronLeft, Trash2 } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { IconButton } from '@/components/ui/IconButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { HudPanel } from '@/components/charts/hud';
import { NeonLineChart } from '@/components/charts/NeonLineChart';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { localRepo } from '@/services/local/repository';
import { Fonts, Gutter, Spacing } from '@/theme/tokens';
import { toDateKey } from '@/utils/dates';
import {
  analyzeWeightTrend,
  buildWeightSeries,
  DUPLICATE_WEIGHT_TODAY,
} from '@/utils/weightTrend';

const SMOOTH = LinearTransition.duration(240).easing(Easing.out(Easing.cubic));

/** Weight — scrollable, with the neon trend, a weigh-in field and history. */
export function WeightTrackerScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { profile, weightLogs, addWeight, refresh } = useAppData();
  const [weight, setWeight] = useState(profile ? String(profile.weight_kg) : '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'info' | 'error' } | null>(
    null,
  );

  const series = useMemo(() => buildWeightSeries(weightLogs, 30), [weightLogs]);
  const trend = useMemo(() => analyzeWeightTrend(series), [series]);
  const todayLog = weightLogs.find((w) => toDateKey(w.logged_at) === toDateKey());

  const trendColor =
    trend?.direction === 'down'
      ? colors.success
      : trend?.direction === 'up'
        ? colors.warning
        : colors.textSecondary;

  const save = async () => {
    const value = Number(weight.replace(',', '.'));
    if (!value || value <= 0) {
      setMessage({ text: 'Enter a valid weight, e.g. 75.2', tone: 'error' });
      return;
    }
    if (todayLog) {
      setMessage({ text: DUPLICATE_WEIGHT_TODAY, tone: 'info' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await addWeight(value);
      setMessage({ text: 'Morning weight saved. Nice consistency.', tone: 'success' });
    } catch (e) {
      setMessage({
        text: e instanceof Error ? e.message : 'Could not save weight right now.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    await localRepo.deleteWeightLog(id);
    await refresh();
    setMessage(null);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => navigation.goBack()} />
        <AppText variant="bodyL" accessibilityRole="header">
          Weight
        </AppText>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.bigRow}>
            <AppText variant="displayXL" tabular>
              {profile ? profile.weight_kg.toFixed(1) : '—'}
            </AppText>
            <AppText variant="bodyL" muted>
              kg
            </AppText>
          </View>
          <AppText variant="labelM" color={trendColor}>
            {trend ? `${trend.label} · ${trend.detail}` : 'Log a couple of days to see your trend'}
          </AppText>

          <HudPanel
            label="Last 30 weigh-ins"
            readout={trend ? `NEXT WK ${trend.predictedNextWeekKg.toFixed(1)} KG` : undefined}
            style={{ marginTop: Spacing.lg }}
          >
            <NeonLineChart
              points={series}
              forecast={
                trend ? { date: trend.forecastDate, value: trend.predictedNextWeekKg } : null
              }
              height={170}
              emptyLabel="Add at least two weigh-ins to see your chart"
            />
          </HudPanel>

          <SectionHeader
            title="Morning weigh-in"
            meta={todayLog ? 'done today' : undefined}
            style={styles.section}
          />
          <View style={styles.entry}>
            <View style={[styles.field, { backgroundColor: colors.surface }]}>
              <TextInput
                value={weight}
                onChangeText={(t) => {
                  setWeight(t);
                  setMessage(null);
                }}
                keyboardType="decimal-pad"
                placeholder="75.2"
                placeholderTextColor={colors.textTertiary}
                editable={!todayLog}
                accessibilityLabel="Weight in kilograms"
                style={[styles.input, { color: todayLog ? colors.textTertiary : colors.text }]}
              />
              <AppText variant="bodyStrong" faint>
                kg
              </AppText>
            </View>
            <Button
              title={todayLog ? 'Saved' : 'Save'}
              variant="accent"
              onPress={save}
              loading={saving}
              disabled={Boolean(todayLog)}
              style={{ paddingHorizontal: 28 }}
            />
          </View>
          {todayLog || message ? (
            <Animated.View entering={FadeIn.duration(180)}>
              <AppText
                variant="labelM"
                color={
                  message?.tone === 'error'
                    ? colors.danger
                    : message?.tone === 'success'
                      ? colors.success
                      : colors.textSecondary
                }
                style={{ marginTop: 10 }}
              >
                {message?.text ??
                  `Today's weigh-in is saved at ${todayLog!.weight_kg.toFixed(1)} kg. See you tomorrow.`}
              </AppText>
            </Animated.View>
          ) : null}

          <SectionHeader
            title="History"
            meta={weightLogs.length ? `${weightLogs.length} entries` : undefined}
            style={styles.section}
          />
          {weightLogs.length === 0 ? (
            <AppText variant="labelM" faint>
              Your weigh-ins will appear here.
            </AppText>
          ) : (
            weightLogs.map((item, i) => {
              const prev = weightLogs[i + 1];
              const diff = prev ? item.weight_kg - prev.weight_kg : null;
              return (
                <Animated.View key={item.id} layout={SMOOTH} exiting={FadeOut.duration(160)}>
                  {i > 0 ? <Hairline /> : null}
                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyL" tabular>
                        {item.weight_kg.toFixed(1)} kg
                      </AppText>
                      <AppText variant="labelS" faint>
                        {format(new Date(item.logged_at), 'EEE d MMM · HH:mm')}
                      </AppText>
                    </View>
                    {diff != null && Math.abs(diff) >= 0.05 ? (
                      <AppText
                        variant="labelM"
                        tabular
                        color={diff < 0 ? colors.success : colors.warning}
                      >
                        {diff > 0 ? '+' : '−'}
                        {Math.abs(diff).toFixed(1)}
                      </AppText>
                    ) : null}
                    <Pressable
                      onPress={() => void remove(item.id)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${item.weight_kg.toFixed(1)} kg entry`}
                      style={styles.trash}
                    >
                      <Trash2 size={17} color={colors.textTertiary} strokeWidth={1.9} />
                    </Pressable>
                  </View>
                </Animated.View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Gutter,
    paddingTop: Spacing.xs,
  },
  scroll: { paddingHorizontal: Gutter, paddingTop: Spacing.md, paddingBottom: Spacing.xxl },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  section: { marginTop: Spacing.xl, marginBottom: Spacing.md },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  field: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 8,
  },
  input: { flex: 1, fontFamily: Fonts.display, fontSize: 22, paddingVertical: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  trash: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
