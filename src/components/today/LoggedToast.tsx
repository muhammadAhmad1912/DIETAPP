import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { Check } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';

interface LoggedToastProps {
  title: string;
  detail: string;
  onDone: () => void;
  durationMs?: number;
}

/** Ink pill that drops in from the top with a popping lime check, then lifts away. */
export function LoggedToast({ title, detail, onDone, durationMs = 2400 }: LoggedToastProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const t = setTimeout(onDone, durationMs);
    return () => clearTimeout(t);
  }, [onDone, durationMs]);

  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 8 }]}>
      <Animated.View
        entering={FadeInUp.duration(280).easing(Easing.out(Easing.cubic))}
        exiting={FadeOutUp.duration(200).easing(Easing.in(Easing.cubic))}
        style={[styles.toast, { backgroundColor: colors.ink }]}
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${title}. ${detail}`}
      >
        <Animated.View
          entering={FadeIn.delay(140).duration(200)}
          style={[styles.check, { backgroundColor: colors.lime }]}
        >
          <Check size={16} color={colors.onLime} strokeWidth={3} />
        </Animated.View>
        <View>
          <AppText variant="bodyStrong" color={colors.onInk}>
            {title}
          </AppText>
          <AppText variant="labelS" color={colors.textTertiary} tabular>
            {detail}
          </AppText>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 10,
    paddingRight: 20,
    paddingVertical: 10,
    borderRadius: 999,
    shadowColor: '#14161B',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  check: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
