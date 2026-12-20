import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { Gutter } from '@/theme/tokens';

export type ToastOptions = {
  message: string;
  /** With a title it shows as a card (used for "Running low"). */
  title?: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  /** Second, quieter button on cards (default "Not now"). */
  dismissLabel?: string;
  onDismiss?: () => void;
  /** ms; default 4000 (6000 with an action, 12000 for cards). */
  duration?: number;
};

type Shown = ToastOptions & { id: number };
type Listener = (t: Shown | null) => void;
const listeners = new Set<Listener>();
let nextId = 1;

/** Show a message at the bottom (non-blocking). Replaces the previous one. */
export function showToast(options: ToastOptions) {
  const t = { ...options, id: nextId++ };
  listeners.forEach((l) => l(t));
}

export function hideToast() {
  listeners.forEach((l) => l(null));
}

const EASE = Easing.out(Easing.cubic);
const EXIT_MS = 200;

/** Mount once at the app root. Sits above every screen. */
export function ToastHost() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Shown | null>(null);
  // Keep the layer mounted a moment after hiding so the exit can play.
  const [layerOn, setLayerOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const l: Listener = (t) => setToast(t);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  useEffect(() => {
    if (toast) {
      setLayerOn(true);
      return;
    }
    const t = setTimeout(() => setLayerOn(false), EXIT_MS + 50);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!toast) return;
    const ms = toast.duration ?? (toast.title ? 12000 : toast.actionLabel ? 6000 : 4000);
    timer.current = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), ms);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast]);

  const act = async () => {
    const t = toast;
    setToast(null);
    await t?.onAction?.();
  };
  const dismiss = () => {
    const t = toast;
    setToast(null);
    t?.onDismiss?.();
  };

  const bottom = insets.bottom + 88;

  const body = !toast ? null : toast.title ? (
    <Animated.View
      key={toast.id}
      entering={FadeInDown.duration(260).easing(EASE)}
      exiting={FadeOutDown.duration(EXIT_MS).easing(EASE)}
      style={[styles.card, { backgroundColor: colors.background, borderColor: colors.border, bottom }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <AppText variant="titleM">{toast.title}</AppText>
      <AppText variant="body" muted style={{ marginTop: 4 }}>
        {toast.message}
      </AppText>
      <View style={styles.cardButtons}>
        <Pressable
          onPress={dismiss}
          accessibilityRole="button"
          style={[styles.cardBtn, { backgroundColor: colors.surface }]}
        >
          <AppText variant="labelM">{toast.dismissLabel ?? 'Not now'}</AppText>
        </Pressable>
        {toast.actionLabel ? (
          <Pressable
            onPress={() => void act()}
            accessibilityRole="button"
            style={[styles.cardBtn, { backgroundColor: colors.ink }]}
          >
            <AppText variant="labelM" color={colors.onInk}>
              {toast.actionLabel}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  ) : (
    <Animated.View
      key={toast.id}
      entering={FadeInDown.duration(220).easing(EASE)}
      exiting={FadeOutDown.duration(EXIT_MS).easing(EASE)}
      style={[styles.toast, { backgroundColor: colors.ink, bottom }]}
      accessibilityLiveRegion="polite"
    >
      <AppText variant="body" color={colors.onInk} style={{ flex: 1 }} numberOfLines={2}>
        {toast.message}
      </AppText>
      {toast.actionLabel ? (
        <Pressable
          hitSlop={10}
          accessibilityRole="button"
          onPress={() => void act()}
          style={[styles.action, { backgroundColor: colors.lime }]}
        >
          <AppText variant="labelM" color={colors.onLime}>
            {toast.actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </Animated.View>
  );

  const layer = (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {body}
    </View>
  );

  // iOS: a full-window layer so it shows above every screen and sheet.
  // Only mounted while something is showing, so it never catches taps.
  if (Platform.OS === 'ios') {
    return layerOn || toast ? <FullWindowOverlay>{layer}</FullWindowOverlay> : null;
  }
  return layer;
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
  card: {
    position: 'absolute',
    left: Gutter,
    right: Gutter,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  cardButtons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cardBtn: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
