import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon, type AppIconName } from '@/components/ui/Icon';
import { useTheme } from '@/contexts/ThemeContext';
import { Radius, Spacing } from '@/theme/tokens';

interface EmptyStateProps {
  icon: AppIconName;
  title: string;
  message: string;
  actionTitle?: string;
  onAction?: () => void;
  actionLoading?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Softer inline empty (search miss) vs full card. */
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  message,
  actionTitle,
  onAction,
  actionLoading,
  style,
  compact = false,
}: EmptyStateProps) {
  const { colors } = useTheme();

  const body = (
    <Animated.View
      entering={FadeInUp.duration(340)}
      style={[styles.inner, compact && styles.innerCompact]}
    >
      <Animated.View
        entering={FadeIn.delay(40).duration(280)}
        style={[styles.iconWrap, { backgroundColor: colors.primaryMuted }]}
      >
        <Icon name={icon} size={compact ? 22 : 28} color={colors.primary} />
      </Animated.View>
      <AppText variant="bodyBold" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText muted style={{ textAlign: 'center' }}>
        {message}
      </AppText>
      {actionTitle && onAction ? (
        <Button
          title={actionTitle}
          onPress={onAction}
          loading={actionLoading}
          style={{ alignSelf: 'stretch', marginTop: Spacing.xs }}
        />
      ) : null}
    </Animated.View>
  );

  if (compact) {
    return <View style={style}>{body}</View>;
  }

  return (
    <Card tint={colors.cardCalories} style={[styles.card, style]}>
      {body}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
  },
  inner: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    width: '100%',
  },
  innerCompact: {
    paddingVertical: Spacing.sm,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
});
