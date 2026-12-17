import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';

/**
 * HUD palette — the "instrument" look (dot grid, glowing caps, LED, mono
 * labels) on a surface that follows the app theme. `*Hot` is the accent end
 * of each gradient: brighter on dark, deeper on light so it reads on white.
 */
const dark = {
  panel: '#14171C',
  edge: '#232831',
  grid: 'rgba(255,255,255,0.07)',
  dot: 'rgba(255,255,255,0.06)',
  off: 'rgba(255,255,255,0.06)',
  chip: 'rgba(255,255,255,0.08)',
  chipEdge: 'rgba(255,255,255,0.12)',
  baseline: 'rgba(255,255,255,0.16)',
  text: '#F3F1EC',
  dim: '#7A808B',
  lime: '#C9F26B',
  limeHot: '#E4FF9A',
  ember: '#FF6B3D',
  emberHot: '#FF9A6E',
  ice: '#6FD8FF',
  iceHot: '#B8EEFF',
  violet: '#8B7CFF',
  violetHot: '#C2B9FF',
  glow: 0.14,
};

export type HudPalette = typeof dark;

const light: HudPalette = {
  panel: '#FFFFFF',
  edge: '#ECE7DE',
  grid: 'rgba(20,22,27,0.07)',
  dot: 'rgba(20,22,27,0.07)',
  off: 'rgba(20,22,27,0.06)',
  chip: '#F5F2EC',
  chipEdge: '#E4DED3',
  baseline: 'rgba(20,22,27,0.16)',
  text: '#14161B',
  dim: '#8A8F98',
  lime: '#3DC970',
  limeHot: '#1FA455',
  ember: '#FF7A4D',
  emberHot: '#EE5222',
  ice: '#4FA6FF',
  iceHot: '#1F78E6',
  violet: '#7E6DFF',
  violetHot: '#5A45F2',
  glow: 0.1,
};

export function useHud(): HudPalette {
  const { isDark } = useTheme();
  return isDark ? dark : light;
}

interface HudPanelProps {
  label: string;
  /** Right-side readout in the header (e.g. "AVG 1,912"). */
  readout?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Instrument panel with a faint dot grid, a status LED and a mono-style header. */
export function HudPanel({ label, readout, children, style }: HudPanelProps) {
  const hud = useHud();
  return (
    <View style={[styles.panel, { backgroundColor: hud.panel, borderColor: hud.edge }, style]}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <Pattern id="hudDots" width="14" height="14" patternUnits="userSpaceOnUse">
            <Circle cx="1" cy="1" r="1" fill={hud.dot} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#hudDots)" />
      </Svg>
      <View style={styles.head}>
        <View style={styles.labelRow}>
          <View style={[styles.led, { backgroundColor: hud.lime, shadowColor: hud.lime }]} />
          <AppText variant="overline" color={hud.dim}>
            {label}
          </AppText>
        </View>
        {readout ? (
          <AppText variant="overline" color={hud.limeHot} tabular>
            {readout}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderRadius: 28,
    padding: 18,
    paddingTop: 16,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  led: {
    width: 6,
    height: 6,
    borderRadius: 3,
    shadowOpacity: 0.9,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
});
