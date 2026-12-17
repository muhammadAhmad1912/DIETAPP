import React from 'react';
import { ScrollView, StyleSheet, View, type ViewProps } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeContext';
import { Spacing } from '@/theme/tokens';

interface ScreenProps extends ViewProps {
  scroll?: boolean;
  padded?: boolean;
  /** Soft enter transition for screen content (default on). */
  animated?: boolean;
}

export function Screen({
  children,
  scroll,
  padded = true,
  animated = true,
  style,
  ...rest
}: ScreenProps) {
  const { colors } = useTheme();

  const body = animated ? (
    <Animated.View
      entering={FadeInDown.duration(320)}
      style={[
        scroll ? styles.scrollInner : styles.content,
        padded && styles.padded,
        style,
      ]}
      {...rest}
    >
      {children}
    </Animated.View>
  ) : (
    <View
      style={[
        scroll ? styles.scrollInner : styles.content,
        padded && styles.padded,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={['top', 'left', 'right']}
    >
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { flex: 1 },
  /** Avoid flex:1 inside ScrollView — it blocks scrolling when content is tall. */
  scrollInner: { flexGrow: 0 },
  padded: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  scroll: { paddingBottom: Spacing.lg, flexGrow: 1 },
});
