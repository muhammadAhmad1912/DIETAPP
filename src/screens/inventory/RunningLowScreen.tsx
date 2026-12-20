import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Plus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { FoodTile } from '@/components/foods/FoodTile';
import { StockBar } from '@/components/pantry/StockBar';
import { RestockSheet } from '@/components/pantry/RestockSheet';
import { useInventory } from '@/contexts/InventoryContext';
import { useTheme } from '@/contexts/ThemeContext';
import { addManualGroceryItems, getGroceryList } from '@/services/grocery/groceryList';
import { cancelLowStockReminder } from '@/services/pantry/lowStock';
import { byStock, formatAmount, stockLevel } from '@/services/supabase/inventory';
import { Gutter, Spacing } from '@/theme/tokens';
import type { InventoryItem } from '@/types/database';

const key = (name: string) => name.trim().toLowerCase();

/**
 * Everything running low or out. Tick what should go on the grocery list
 * (untick what you don't want again), or tap + when you've bought it.
 */
export function RunningLowScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { items, restock } = useInventory();
  const [onList, setOnList] = useState<Set<string>>(new Set());
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [restocking, setRestocking] = useState<InventoryItem | null>(null);
  const [saving, setSaving] = useState(false);

  const low = useMemo(
    () => items.filter((i) => stockLevel(i) !== 'ok').sort(byStock),
    [items],
  );

  const loadList = useCallback(async () => {
    const list = await getGroceryList();
    setOnList(new Set((list?.items ?? []).filter((g) => !g.checked).map((g) => key(g.name))));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadList();
    }, [loadList]),
  );

  const selectable = low.filter((i) => !onList.has(key(i.name)));
  const selected = selectable.filter((i) => !unticked.has(i.id));

  const toggle = (id: string) => {
    void Haptics.selectionAsync();
    setUnticked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addSelected = async () => {
    if (!selected.length) return;
    setSaving(true);
    try {
      await addManualGroceryItems(selected.map((i) => ({ name: i.name, note: 'Running low' })));
      await cancelLowStockReminder();
      await loadList();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Added to grocery list',
        selected.map((i) => i.name).join(', '),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={[]} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 120 + insets.bottom }]}>
        <AppText variant="titleL" accessibilityRole="header">
          Running low
        </AppText>
        <AppText variant="body" muted style={{ marginTop: 4, marginBottom: Spacing.lg }}>
          Tick what to put on your grocery list. Tap + when you've bought it.
        </AppText>

        {low.length === 0 ? (
          <AppText variant="body" muted>
            Nothing is running low. Nice.
          </AppText>
        ) : (
          low.map((item, i) => {
            const listed = onList.has(key(item.name));
            const ticked = !listed && !unticked.has(item.id);
            const out = stockLevel(item) === 'out';
            return (
              <View key={item.id}>
                {i > 0 ? <Hairline style={{ marginLeft: 44 }} /> : null}
                <View style={styles.row}>
                  <Pressable
                    onPress={() => (listed ? undefined : toggle(item.id))}
                    disabled={listed}
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ticked, disabled: listed }}
                    accessibilityLabel={`Add ${item.name} to grocery list`}
                    style={[
                      styles.check,
                      {
                        backgroundColor: ticked ? colors.ink : 'transparent',
                        borderColor: ticked ? colors.ink : colors.border,
                        opacity: listed ? 0.35 : 1,
                      },
                    ]}
                  >
                    {ticked ? <Check size={15} color={colors.onInk} strokeWidth={3} /> : null}
                  </Pressable>
                  {item.image_url ? (
                    <Image source={{ uri: item.image_url }} style={styles.thumb} />
                  ) : (
                    <FoodTile
                      size={40}
                      food={{
                        name: item.name,
                        protein_g: item.protein_g ?? 0,
                        carbs_g: item.carbs_g ?? 0,
                        fat_g: item.fat_g ?? 0,
                      }}
                    />
                  )}
                  <View style={{ flex: 1, gap: 5 }}>
                    <View style={styles.nameLine}>
                      <AppText variant="bodyL" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {item.name}
                      </AppText>
                      {listed ? (
                        <View style={[styles.tag, { backgroundColor: colors.surface }]}>
                          <AppText variant="labelS" muted>
                            On your list
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <StockBar item={item} />
                    <AppText variant="labelS" color={out ? colors.danger : colors.textSecondary} tabular>
                      {out ? 'All gone' : `${formatAmount(Number(item.quantity), item.unit)} left`}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() => setRestocking(item)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`I bought ${item.name}`}
                    style={[styles.plus, { backgroundColor: colors.lime }]}
                  >
                    <Plus size={18} color={colors.onLime} strokeWidth={2.4} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {low.length > 0 ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 12) + 4 },
          ]}
        >
          <Button
            title={
              selected.length
                ? `Add ${selected.length} to grocery list`
                : selectable.length
                  ? 'Nothing ticked'
                  : 'All on your grocery list'
            }
            variant="accent"
            disabled={!selected.length}
            loading={saving}
            onPress={() => void addSelected()}
          />
        </View>
      ) : null}

      <RestockSheet
        item={restocking}
        onClose={() => setRestocking(null)}
        onRestock={async (it, amount) => {
          await restock(it, amount);
          await loadList();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: Gutter, paddingTop: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: { width: 40, height: 40, borderRadius: 13 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  plus: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: Gutter, paddingTop: 12 },
});
