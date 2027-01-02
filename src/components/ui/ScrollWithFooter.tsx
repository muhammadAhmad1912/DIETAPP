import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type KeyboardEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeContext';
import { Spacing } from '@/theme/tokens';

/** Space kept between the field being typed in and the edge of the list. */
const GAP = 16;
/** Room for a field's label above it. */
const LABEL = 28;

/**
 * A scrolling form with its buttons pinned underneath. The buttons ride on top
 * of the keyboard, and the field being typed in is scrolled clear of them.
 */
export function ScrollWithFooter({
  children,
  footer,
  contentContainerStyle,
}: {
  children: ReactNode;
  footer: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  /** How far the keyboard reaches up over this screen. */
  const [covered, setCovered] = useState(0);

  useEffect(() => {
    const move = (e: KeyboardEvent) => {
      // Measured each time, so the header's height never has to be guessed.
      root.current?.measureInWindow((_x, y, _w, h) => {
        Keyboard.scheduleLayoutAnimation(e);
        setCovered(Math.max(0, Math.round(y + h - e.endCoordinates.screenY)));
      });
    };
    const subs =
      Platform.OS === 'ios'
        ? [Keyboard.addListener('keyboardWillChangeFrame', move)]
        : [
            Keyboard.addListener('keyboardDidShow', move),
            Keyboard.addListener('keyboardDidHide', () => setCovered(0)),
          ];
    return () => subs.forEach((sub) => sub.remove());
  }, []);

  const revealField = () => {
    requestAnimationFrame(() => {
      const field = TextInput.State.currentlyFocusedInput();
      if (!field) return;
      field.measureInWindow((_x, y, _w, h) => {
        frame.current?.measureInWindow((_fx, top, _fw, height) => {
          const below = y + h + GAP - (top + height);
          const above = top + LABEL - y;
          const move = below > 0 ? below : above > 0 ? -above : 0;
          if (move) scroller.current?.scrollTo({ y: Math.max(0, offset.current + move), animated: true });
        });
      });
    });
  };

  return (
    <View ref={root} collapsable={false} style={[styles.fill, { paddingBottom: covered }]}>
      {/* Resizes when the keyboard opens; moving to another field fires onFocus. */}
      <View ref={frame} collapsable={false} style={styles.fill} onLayout={revealField} onFocus={revealField}>
        <ScrollView
          ref={scroller}
          contentContainerStyle={contentContainerStyle}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          scrollEventThrottle={16}
          onScroll={(e) => {
            offset.current = e.nativeEvent.contentOffset.y;
          }}
        >
          {children}
        </ScrollView>
      </View>
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
            paddingBottom: covered > 0 ? Spacing.sm : Math.max(insets.bottom, Spacing.md),
          },
        ]}
      >
        {footer}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
