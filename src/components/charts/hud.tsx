import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { AppText } from '@/components/ui/AppText';

/**
 * HUD palette — chart panels are always dark "instrument" surfaces,
 * in both light and dark app themes, so the neon reads consistently.
 */
export const Hud = {
  panel: '#0E1114',
  edge: '#1D232B',
  grid: 'rgba(255,255,255,0.07)',
  dot: 'rgba(255,255,255,0.05)',
  text: '#F3F1EC',
  dim: '#6C717C',
  lime: '#C9F26B',
  limeHot: '#E4FF9A',
  ember: '#FF6B3D',
  emberHot: '#FF9A6E',
  ice: '#6FD8FF',
  iceHot: '#B8EEFF',
  violet: '#8B7CFF',
} as const;

interface HudPanelProps {
  label: string;
  /** Right-side readout in the header (e.g. "AVG 1,912"). */
  readout?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Dark instrument panel with a faint dot grid and a mono-style header. */
export function HudPanel({ label, readout, children, style }: HudPanelProps) {
  return (
    <View style={[styles.panel, style]}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <Pattern id="hudDots" width="14" height="14" patternUnits="userSpaceOnUse">
            <Circle cx="1" cy="1" r="1" fill={Hud.dot} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#hudDots)" />
      </Svg>
      <View style={styles.head}>
        <View style={styles.labelRow}>
          <View style={styles.led} />
          <AppText variant="overline" color={Hud.dim}>
            {label}
          </AppText>
        </View>
        {readout ? (
          <AppText variant="overline" color={Hud.lime} tabular>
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
    backgroundColor: Hud.panel,
    borderColor: Hud.edge,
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
    backgroundColor: Hud.lime,
    shadowColor: Hud.lime,
    shadowOpacity: 0.9,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
});
