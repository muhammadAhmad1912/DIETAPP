import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { ArrowRight, RotateCw } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';

/** Same dark card in both themes, like the Log food button in light mode. */
const PANEL = '#14171C';
const EDGE = '#2A303A';
const TEXT = '#F3F1EC';
const DIM = '#A3A8B2';
const LIME = '#C9F26B';
const INK = '#14161B';
/** Protein, carbs, fat: what the sentence gets turned into. */
const ARCS = ['#8B7CFF', '#F5BC4A', '#F583B0'];

const SIZE = 40;
const R = 16;
const ROUND = 2 * Math.PI * R;

interface AiAddCardProps {
  busy: boolean;
  /** Why the last try didn't work; tapping tries again. */
  error?: string | null;
  /** Reading a photo instead of a sentence. */
  photo?: boolean;
  /** AI adds left today, once known. */
  left?: number | null;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Turns the typed sentence into foods: a macro ring that spins while it works. */
export function AiAddCard({ busy, error, photo, left, onPress, style }: AiAddCardProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setSlow(true), 1800);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [busy]);

  const title = busy
    ? slow
      ? 'Working out the calories'
      : photo
        ? 'Looking at your plate'
        : 'Reading your meal'
    : error
      ? 'That didn’t work'
      : photo
        ? 'Read this photo with AI'
        : 'Add it all with AI';
  const detail = busy
    ? 'This takes a few seconds'
    : error ??
      (left != null
        ? `${left} ${photo ? (left === 1 ? 'photo ' : 'photos ') : ''}left today`
        : 'Finds the foods and calories');

  return (
    <PressableScale
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      accessibilityState={{ busy, disabled: busy }}
      style={[styles.card, style]}
    >
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <Pattern id="aiDots" width="14" height="14" patternUnits="userSpaceOnUse">
            <Circle cx="1" cy="1" r="1" fill="rgba(255,255,255,0.05)" />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#aiDots)" />
      </Svg>
      <MacroRing busy={busy} />
      <Animated.View key={title} entering={FadeIn.duration(220)} style={styles.words}>
        <AppText variant="bodyStrong" color={TEXT} numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="labelS" color={DIM} numberOfLines={2} tabular>
          {detail}
        </AppText>
      </Animated.View>
      <View style={[styles.go, busy && { opacity: 0.35 }]}>
        {error && !busy ? (
          <RotateCw size={18} color={INK} strokeWidth={2.4} />
        ) : (
          <ArrowRight size={19} color={INK} strokeWidth={2.4} />
        )}
      </View>
    </PressableScale>
  );
}

function MacroRing({ busy }: { busy: boolean }) {
  const turn = useSharedValue(0);
  const core = useSharedValue(1);

  useEffect(() => {
    if (busy) {
      turn.value = 0;
      turn.value = withRepeat(withTiming(360, { duration: 1300, easing: Easing.linear }), -1, false);
      core.value = withRepeat(
        withTiming(0.55, { duration: 650, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      cancelAnimation(turn);
      cancelAnimation(core);
      // Finish the turn it is on, so it settles instead of snapping back.
      turn.value = withTiming(turn.value > 0 ? 360 : 0, { duration: 300 }, (done) => {
        if (done) turn.value = 0;
      });
      core.value = withTiming(1, { duration: 200 });
    }
  }, [busy, turn, core]);

  const ringStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const coreStyle = useAnimatedStyle(() => ({ transform: [{ scale: core.value }] }));

  return (
    <View style={styles.mark}>
      <Animated.View style={[StyleSheet.absoluteFill, ringStyle]}>
        <Svg width={SIZE} height={SIZE}>
          {ARCS.map((color, i) => (
            <Circle
              key={color}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              stroke={color}
              strokeWidth={4}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${ROUND * 0.22} ${ROUND * 0.78}`}
              rotation={i * 120 - 90}
              origin={`${SIZE / 2}, ${SIZE / 2}`}
            />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.core, coreStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: EDGE,
    backgroundColor: PANEL,
    overflow: 'hidden',
  },
  mark: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  core: { width: 10, height: 10, borderRadius: 5, backgroundColor: LIME },
  words: { flex: 1, gap: 2 },
  go: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LIME,
  },
});
