import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, Droplet, Minus } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { FluidFill } from '@/components/water/FluidFill';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { localRepo } from '@/services/local/repository';
import { Gutter, Spacing } from '@/theme/tokens';
import type { RootStackParamList } from '@/types/navigation';
import type { WaterLog } from '@/types/models';
import { toDateKey } from '@/utils/dates';
import { WATER_PRESETS, formatLitres } from '@/utils/water';

const GLASS_W = 220;
const GLASS_H = 300;
const DAY_START = 6; // timeline spans 06:00–23:00
const DAY_END = 23;

/** Full hydration view: tall fluid glass, presets, undo, and today's drinks. */
export function WaterScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile, today, addWater, removeWater } = useAppData();
  const [logs, setLogs] = useState<WaterLog[]>([]);
  const [preset, setPreset] = useState<number>(250);
  const [sloshKey, setSloshKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const goal = profile?.water_goal_ml ?? 2500;
  const total = logs.reduce((s, l) => s + l.amount_ml, 0);
  const ratio = goal > 0 ? total / goal : 0;
  const pct = Math.round(ratio * 100);
  const remaining = Math.max(0, goal - total);

  const load = useCallback(async () => {
    setLogs(await localRepo.getWaterLogsForDate(toDateKey()));
  }, []);

  // Reload whenever the shared totals change (adds from elsewhere included).
  useEffect(() => {
    void load();
  }, [load, today?.water_ml]);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSloshKey((k) => k + 1);
    try {
      await addWater(preset);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const subtract = async () => {
    if (busy || total <= 0) return;
    setBusy(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSloshKey((k) => k + 1);
    try {
      await removeWater(preset);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const now = new Date();
  const toX = (d: Date) => {
    const h = d.getHours() + d.getMinutes() / 60;
    return Math.max(0, Math.min(1, (h - DAY_START) / (DAY_END - DAY_START)));
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
        />
        <AppText variant="bodyL" accessibilityRole="header">
          Hydration
        </AppText>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.readout}>
          <AppText variant="displayXL" tabular>
            {formatLitres(total)}
          </AppText>
          <AppText variant="body" muted>
            of {formatLitres(goal)} today
            {remaining > 0 ? ` · ${formatLitres(remaining)} to go` : ' · goal reached'}
          </AppText>
        </View>

        <View style={styles.glassRow}>
          <View
            style={[styles.glass, { backgroundColor: colors.waterSoft }]}
            accessible
            accessibilityLabel={`${pct} percent of daily water goal`}
          >
            <FluidFill
              width={GLASS_W}
              height={GLASS_H}
              ratio={ratio}
              sloshKey={sloshKey}
              minLevel={14}
              rich
            />
            <View style={styles.pctWrap} pointerEvents="none">
              <AppText
                variant="titleL"
                tabular
                color={ratio > 0.42 ? '#FFFFFF' : colors.water}
              >
                {pct}%
              </AppText>
            </View>
          </View>
          <View style={styles.ticks} pointerEvents="none">
            {[0.75, 0.5, 0.25].map((t) => (
              <View
                key={t}
                style={[styles.tick, { top: GLASS_H * (1 - t) - 8 }]}
              >
                <View style={[styles.tickLine, { backgroundColor: colors.textTertiary }]} />
                <AppText variant="labelS" faint tabular>
                  {formatLitres(Math.round((goal * t) / 50) * 50)}
                </AppText>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.presets}>
          {WATER_PRESETS.map((p) => {
            const active = p.ml === preset;
            return (
              <PressableScale
                key={p.ml}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${p.label}, ${p.ml} millilitres`}
                onPress={() => setPreset(p.ml)}
                style={[
                  styles.preset,
                  { backgroundColor: active ? colors.water : colors.surface },
                ]}
              >
                <Droplet
                  size={20}
                  color={active ? '#FFFFFF' : colors.water}
                  strokeWidth={2}
                  fill={active ? 'rgba(255,255,255,0.25)' : 'transparent'}
                />
                <AppText variant="bodyStrong" color={active ? '#FFFFFF' : colors.text}>
                  {p.ml} ml
                </AppText>
                <AppText
                  variant="labelS"
                  color={active ? 'rgba(255,255,255,0.8)' : colors.textTertiary}
                >
                  {p.label}
                </AppText>
              </PressableScale>
            );
          })}
        </View>

        <View style={styles.cta}>
          <IconButton
            icon={Minus}
            tone="sunken"
            size={56}
            accessibilityLabel={`Remove ${preset} ml`}
            onPress={() => void subtract()}
            style={{ opacity: total > 0 ? 1 : 0.4 }}
          />
          <Button
            title={`Add ${preset} ml`}
            variant="accent"
            onPress={() => void add()}
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.timeline}>
          <View style={styles.timelineHead}>
            <AppText variant="labelM" muted>
              Today
            </AppText>
            <AppText variant="labelS" faint>
              {logs.length} drink{logs.length === 1 ? '' : 's'}
            </AppText>
          </View>
          <View style={styles.axis}>
            <View style={[styles.axisLine, { backgroundColor: colors.border }]} />
            {logs.map((l) => (
              <View
                key={l.id}
                style={[
                  styles.sip,
                  {
                    left: `${toX(new Date(l.logged_at)) * 100}%`,
                    backgroundColor: colors.water,
                    borderColor: colors.background,
                    width: 8 + Math.min(8, l.amount_ml / 100),
                    height: 8 + Math.min(8, l.amount_ml / 100),
                  },
                ]}
              />
            ))}
            <View
              style={[
                styles.now,
                { left: `${toX(now) * 100}%`, backgroundColor: colors.text },
              ]}
            />
          </View>
          <View style={styles.axisLabels}>
            {['6 am', '12 pm', '6 pm', '11 pm'].map((t) => (
              <AppText key={t} variant="labelS" faint>
                {t}
              </AppText>
            ))}
          </View>
        </View>
      </ScrollView>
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
  scroll: { paddingHorizontal: Gutter, paddingBottom: Spacing.xl },
  readout: { alignItems: 'center', marginTop: Spacing.md },
  glassRow: {
    alignSelf: 'center',
    marginTop: Spacing.lg,
    marginBottom: Spacing.lg,
    width: GLASS_W + 56,
    paddingLeft: 28,
  },
  glass: {
    width: GLASS_W,
    height: GLASS_H,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    borderBottomLeftRadius: 72,
    borderBottomRightRadius: 72,
    overflow: 'hidden',
  },
  pctWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 64,
    alignItems: 'center',
  },
  ticks: { position: 'absolute', left: 28 + GLASS_W - 8, top: 0, bottom: 0 },
  tick: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6 },
  tickLine: { width: 10, height: 1.5 },
  presets: { flexDirection: 'row', gap: 10 },
  preset: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 96,
    borderRadius: 24,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: Spacing.md,
  },
  timeline: { marginTop: Spacing.xl, gap: 10 },
  timelineHead: { flexDirection: 'row', justifyContent: 'space-between' },
  axis: { height: 28, justifyContent: 'center' },
  axisLine: { height: 2, borderRadius: 1 },
  sip: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 2,
    marginLeft: -6,
  },
  now: { position: 'absolute', width: 2, height: 20, marginLeft: -1 },
  axisLabels: { flexDirection: 'row', justifyContent: 'space-between' },
});
