import { Fonts } from '@/theme/tokens';
import React from 'react';
import { View } from 'react-native';
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { TabNavigator } from './TabNavigator';
import { linking } from './linking';
import { AuthScreen } from '@/screens/auth/AuthScreen';
import { OnboardingScreen } from '@/screens/onboarding/OnboardingScreen';
import { AddMealScreen } from '@/screens/meals/AddMealScreen';
import { SaveMealScreen } from '@/screens/meals/SaveMealScreen';
import { MealDetailScreen } from '@/screens/meals/MealDetailScreen';
import { FoodSearchScreen } from '@/screens/foods/FoodSearchScreen';
import { BarcodeScannerScreen } from '@/screens/foods/BarcodeScannerScreen';
import { DayDetailScreen } from '@/screens/history/DayDetailScreen';
import { QuickAddScreen } from '@/screens/settings/QuickAddScreen';
import { SettingsScreen } from '@/screens/settings/SettingsScreen';
import { AddInventoryItemScreen } from '@/screens/inventory/AddInventoryItemScreen';
import { InventoryItemDetailScreen } from '@/screens/inventory/InventoryItemDetailScreen';
import { FavoritesScreen } from '@/screens/foods/FavoritesScreen';
import { PresetFormScreen } from '@/screens/foods/PresetFormScreen';
import { CanIEatThisScreen } from '@/screens/foods/CanIEatThisScreen';
import { MealPlannerScreen } from '@/screens/meals/MealPlannerScreen';
import { GroceryListScreen } from '@/screens/meals/GroceryListScreen';
import { ReceiptScanScreen } from '@/screens/inventory/ReceiptScanScreen';
import { WaterScreen } from '@/screens/water/WaterScreen';
import { WeightTrackerScreen } from '@/screens/weight/WeightTrackerScreen';
import { LoadingBlock } from '@/components/ui/LoadingBlock';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { RootStackParamList } from '@/types/navigation';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { ready: authReady, user } = useAuth();
  const { ready: dataReady, profile } = useAppData();
  const { colors, isDark } = useTheme();

  if (!authReady || !dataReady) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.background,
          paddingHorizontal: 40,
        }}
      >
        <LoadingBlock label="Getting things ready…" />
      </View>
    );
  }

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      primary: colors.primary,
    },
  };

  const onboarded = Boolean(profile?.onboarding_completed);

  return (
    <NavigationContainer linking={linking} theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { color: colors.text, fontFamily: Fonts.semibold, fontSize: 17 },
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
          animationDuration: 280,
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
        }}
      >
        {!user ? (
          <Stack.Screen
            name="Auth"
            component={AuthScreen}
            options={{ headerShown: false }}
          />
        ) : !onboarded ? (
          <Stack.Screen
            name="Onboarding"
            component={OnboardingScreen}
            options={{ headerShown: false }}
          />
        ) : (
          <>
            <Stack.Screen
              name="MainTabs"
              component={TabNavigator}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="AddInventoryItem"
              component={AddInventoryItemScreen}
              options={{ title: '' }}
            />
            <Stack.Screen
              name="InventoryItemDetail"
              component={InventoryItemDetailScreen}
              options={{ title: '' }}
            />
            <Stack.Screen
              name="AddMeal"
              component={AddMealScreen}
              options={{ headerShown: false, animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="FoodSearch"
              component={FoodSearchScreen}
              options={{ title: '', animation: 'fade_from_bottom' }}
            />
            <Stack.Screen
              name="BarcodeScanner"
              component={BarcodeScannerScreen}
              options={{
                title: '',
                headerShown: false,
                animation: 'fade_from_bottom',
              }}
            />
            <Stack.Screen
              name="MealDetail"
              component={MealDetailScreen}
              options={{ title: '', animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="DayDetail"
              component={DayDetailScreen}
              options={{ title: '', animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="QuickAdd"
              component={QuickAddScreen}
              options={{ headerShown: false, animation: 'fade' }}
            />
            <Stack.Screen
              name="Weight"
              component={WeightTrackerScreen}
              options={{ headerShown: false, animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="Water"
              component={WaterScreen}
              options={{ headerShown: false, animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{ title: '', animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="Favorites"
              component={FavoritesScreen}
              options={{ title: '', animation: 'fade_from_bottom' }}
            />
            <Stack.Screen
              name="CanIEatThis"
              component={CanIEatThisScreen}
              options={{
                title: '',
                animation: 'fade_from_bottom',
              }}
            />
            <Stack.Screen
              name="MealPlanner"
              component={MealPlannerScreen}
              options={{ title: '', animation: 'fade_from_bottom' }}
            />
            <Stack.Screen
              name="GroceryList"
              component={GroceryListScreen}
              options={{ title: '', animation: 'fade_from_bottom' }}
            />
            <Stack.Screen
              name="SaveMeal"
              component={SaveMealScreen}
              options={{ title: '', animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="PresetForm"
              component={PresetFormScreen}
              options={{ title: '', animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="ReceiptScan"
              component={ReceiptScanScreen}
              options={{ title: '', animation: 'fade_from_bottom' }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
