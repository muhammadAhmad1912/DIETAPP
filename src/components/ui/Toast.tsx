import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { Gutter } from '@/theme/tokens';

export type ToastOptions = {
  message: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  /** ms; default 4000 (6000 with an action). */
  duration?: number;
  /** Lift above a tab bar or bottom button. */
  offset?: number;
};

type Listener = (t: (ToastOptions & { id: number }) | null) => void;
const listeners = new Set<Listener>();
let nextId = 1;

/** Show a short message at the bottom (non-blocking). Replaces the previous one. */
export function showToast(options: ToastOptions) {
  const t = { ...options, id: nextId++ };
  listeners.forEach((l) => l(t));
}

export function hideToast() {
  listeners.forEach((l) => l(null));
}

const EASE = Easing.out(Easing.cubic);

/** Mount once near the app root. */
export function ToastHost() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const l: Listener = (t) => setToast(t);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!toast) return;
    timer.current = setTimeout(
      () => setToast((cur) => (cur?.id === toast.id ? null : cur)),
      toast.duration ?? (toast.actionLabel ? 6000 : 4000),
    );
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast]);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={FadeInDown.duration(220).easing(EASE)}
          exiting={FadeOutDown.duration(180).easing(EASE)}
          style={[
            styles.toast,
            { backgroundColor: colors.ink, bottom: insets.bottom + 84 + (toast.offset ?? 0) },
          ]}
          accessibilityLiveRegion="polite"
        >
          <AppText variant="body" color={colors.onInk} style={{ flex: 1 }} numberOfLines={2}>
            {toast.message}
          </AppText>
          {toast.actionLabel ? (
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              onPress={async () => {
                setToast(null);
                await toast.onAction?.();
              }}
              style={[styles.action, { backgroundColor: colors.lime }]}
            >
              <AppText variant="labelM" color={colors.onLime}>
                {toast.actionLabel}
              </AppText>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: Gutter,
    right: Gutter,
    minHeight: 52,
    borderRadius: 18,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  action: { paddingHorizontal: 14, height: 36, borderRadius: 18, justifyContent: 'center' },
});
