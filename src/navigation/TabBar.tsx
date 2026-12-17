import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  ChartColumn,
  House,
  Package,
  Plus,
  User,
  type LucideIcon,
} from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { MealTypeSheet } from '@/components/ui/MealTypeSheet';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';
import { Motion } from '@/theme/tokens';
import type { MainTabParamList } from '@/types/navigation';
import type { MealType } from '@/types/models';

type TabName = keyof MainTabParamList;

/** Visible tabs, in order. History and Weight stay as hidden routes. */
const LEFT: Array<{ name: TabName; label: string; icon: LucideIcon }> = [
  { name: 'Dashboard', label: 'Today', icon: House },
  { name: 'Progress', label: 'Trends', icon: ChartColumn },
];
const RIGHT: Array<{ name: TabName; label: string; icon: LucideIcon }> = [
  { name: 'Inventory', label: 'Pantry', icon: Package },
  { name: 'More', label: 'You', icon: User },
];

export const TAB_BAR_HEIGHT = 58;

/** Flush bottom bar: four tabs around a centre ink "log" button. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [logOpen, setLogOpen] = useState(false);
  const parent = navigation.getParent();
  const activeName = state.routes[state.index]?.name as TabName | undefined;

  const go = (name: TabName) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    });
    if (activeName !== name && !event.defaultPrevented) {
      void Haptics.selectionAsync();
      navigation.navigate(name);
    }
  };

  const renderTab = (tab: (typeof LEFT)[number]) => (
    <TabItem
      key={tab.name}
      label={tab.label}
      icon={tab.icon}
      focused={activeName === tab.name}
      onPress={() => go(tab.name)}
    />
  );

  return (
    <>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.tabBar,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 8),
          },
        ]}
      >
        {LEFT.map(renderTab)}
        <View style={styles.centerSlot}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Log food"
            onPress={() => setLogOpen(true)}
            style={[styles.logBtn, { backgroundColor: colors.ink }]}
          >
            <Plus size={26} color={colors.lime} strokeWidth={2.4} />
          </PressableScale>
        </View>
        {RIGHT.map(renderTab)}
      </View>

      <MealTypeSheet
        visible={logOpen}
        onClose={() => setLogOpen(false)}
        title="Log food"
        subtitle="Pick a meal, or scan a barcode"
        onSelectMeal={(mealType: MealType) => {
          setLogOpen(false);
          parent?.navigate('AddMeal', { mealType });
        }}
        onScanBarcode={() => {
          setLogOpen(false);
          parent?.navigate('BarcodeScanner', { mode: 'meal' });
        }}
      />
    </>
  );
}

function TabItem({
  label,
  icon: IconCmp,
  focused,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  focused: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const dot = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    dot.value = withSpring(focused ? 1 : 0, Motion.release);
  }, [focused, dot]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: dot.value,
    transform: [{ scale: dot.value }],
  }));

  const tint = focused ? colors.text : colors.tabInactive;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      style={styles.tab}
    >
      <Animated.View
        style={[styles.dot, { backgroundColor: colors.calories }, dotStyle]}
      />
      <IconCmp size={23} color={tint} strokeWidth={focused ? 2.1 : 1.75} />
      <AppText
        variant="labelS"
        color={tint}
        style={[styles.label, focused && styles.labelActive]}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    ...Platform.select({
      ios: {
        shadowColor: '#14161B',
        shadowOpacity: 0.05,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: -4 },
      },
      android: { elevation: 12 },
      default: {},
    }),
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    minHeight: TAB_BAR_HEIGHT - 6,
    paddingTop: 6,
  },
  dot: {
    position: 'absolute',
    top: 0,
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  label: { marginTop: 3, fontSize: 11 },
  labelActive: { fontFamily: 'DMSans_600SemiBold' },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 2,
  },
  logBtn: {
    width: 58,
    height: 46,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
