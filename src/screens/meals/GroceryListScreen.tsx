import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { ShoppingView } from '@/components/pantry/ShoppingView';
import { useTheme } from '@/contexts/ThemeContext';
import { generateGroceryList } from '@/services/grocery/groceryList';
import { Spacing } from '@/theme/tokens';
import type { RootStackParamList } from '@/types/navigation';

/**
 * Shopping list opened from the meal planner or You. Same list as the
 * Shopping side of the Pantry tab.
 */
export function GroceryListScreen() {
  const { colors } = useTheme();
  const route = useRoute<RouteProp<RootStackParamList, 'GroceryList'>>();
  const [ready, setReady] = useState(!route.params?.regenerate);

  useEffect(() => {
    if (!route.params?.regenerate) return;
    void generateGroceryList({ preserveChecked: true }).finally(() => setReady(true));
  }, [route.params?.regenerate]);

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      {ready ? (
        <ShoppingView
          header={
            <View style={{ marginBottom: Spacing.md }}>
              <AppText variant="titleL" accessibilityRole="header">
                Shopping list
              </AppText>
              <AppText variant="body" muted style={{ marginTop: 4 }}>
                Tick things off as you buy them. Food you keep in your pantry is topped up.
              </AppText>
            </View>
          }
        />
      ) : null}
    </SafeAreaView>
  );
}
