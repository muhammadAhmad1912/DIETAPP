import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DashboardScreen } from '@/screens/dashboard/DashboardScreen';
import { DailyHistoryScreen } from '@/screens/history/DailyHistoryScreen';
import { TrendsScreen } from '@/screens/trends/TrendsScreen';
import { InventoryScreen } from '@/screens/inventory/InventoryScreen';
import { YouScreen } from '@/screens/you/YouScreen';
import { TabBar } from '@/navigation/TabBar';
import type { MainTabParamList } from '@/types/navigation';

const Tab = createBottomTabNavigator<MainTabParamList>();

export function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Progress" component={TrendsScreen} />
      <Tab.Screen
        name="History"
        component={DailyHistoryScreen}
        options={{ tabBarButton: () => null }}
      />
      <Tab.Screen
        name="Inventory"
        component={InventoryScreen}
        options={{ tabBarButton: () => null }}
      />
      <Tab.Screen name="More" component={YouScreen} />
    </Tab.Navigator>
  );
}
