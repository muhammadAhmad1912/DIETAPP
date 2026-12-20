import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { stockFill, stockLevel } from '@/services/supabase/inventory';
import type { InventoryItem } from '@/types/database';

/** Thin bar showing how much of an item is left (amber when low). */
export function StockBar({ item, width = '100%' }: { item: InventoryItem; width?: number | `${number}%` }) {
  const { colors } = useTheme();
  const level = stockLevel(item);
  const fill = stockFill(item);
  const tint = level === 'out' ? colors.danger : level === 'low' ? colors.carbs : colors.primary;
  return (
    <View
      style={{ width, height: 5, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <View
        style={{
          width: `${Math.max(level === 'out' ? 0 : 4, Math.round(fill * 100))}%`,
          height: '100%',
          borderRadius: 3,
          backgroundColor: tint,
        }}
      />
    </View>
  );
}
