import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Icon, Icons } from '@/components/ui/Icon';
import { InventoryAddSheet } from '@/components/ui/InventoryAddSheet';
import { PressableScale } from '@/components/ui/PressableScale';
import { CircleHelp, ClipboardList, ShoppingBasket } from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { useInventory } from '@/contexts/InventoryContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Radius, Spacing } from '@/theme/tokens';
import type { InventoryItem } from '@/types/database';
import type { MainTabParamList, RootStackParamList } from '@/types/navigation';
import { inventoryToFood } from '@/utils/foodHelpers';

type InventoryNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Inventory'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export function InventoryScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<InventoryNav>();
  const { user } = useAuth();
  const { favorites, toggleFavoriteFood } = useAppData();
  const { items, loading, syncing, error, sync, removeItem } = useInventory();
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  const isFavoriteItem = (item: InventoryItem) =>
    favorites.some(
      (f) =>
        (item.barcode != null &&
          item.barcode.length > 0 &&
          f.barcode === item.barcode) ||
        f.name.toLowerCase() === item.name.toLowerCase(),
    );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.brand?.toLowerCase().includes(q) ?? false) ||
        (item.barcode?.includes(q) ?? false) ||
        (item.category?.toLowerCase().includes(q) ?? false),
    );
  }, [items, query]);

  const confirmDelete = (item: InventoryItem) => {
    Alert.alert('Delete food?', `Remove “${item.name}” from inventory?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void removeItem(item.id),
      },
    ]);
  };

  const openAdd = () => {
    if (!user) {
      Alert.alert('Sign in required', 'Sign in to manage inventory.');
      return;
    }
    setAddOpen(true);
  };

  return (
    <Screen padded={false}>
      <View style={[styles.header, { paddingHorizontal: Spacing.lg }]}>
        <View>
          <AppText variant="titleL">Pantry</AppText>
          <AppText faint variant="labelS">
            {items.length} food{items.length === 1 ? '' : 's'} · pull to sync
          </AppText>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.shortcuts}
        style={{ flexGrow: 0 }}
      >
        {[
          { label: 'Grocery list', Icon: ShoppingBasket, tint: colors.carbs, onPress: () => navigation.navigate('GroceryList') },
          { label: 'Meal planner', Icon: ClipboardList, tint: colors.primary, onPress: () => navigation.navigate('MealPlanner') },
          { label: 'Can I eat this?', Icon: CircleHelp, tint: colors.fat, onPress: () => navigation.navigate('CanIEatThis') },
        ].map((s) => (
          <PressableScale
            key={s.label}
            accessibilityRole="button"
            onPress={s.onPress}
            style={[styles.shortcut, { backgroundColor: colors.surface }]}
          >
            <s.Icon size={16} color={s.tint} strokeWidth={2} />
            <AppText variant="labelM">{s.label}</AppText>
          </PressableScale>
        ))}
      </ScrollView>

      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <Input
            placeholder="Search foods…"
            value={query}
            onChangeText={setQuery}
          />
        </View>
        <Pressable
          accessibilityLabel="Add to inventory"
          onPress={openAdd}
          style={({ pressed }) => [
            styles.addBtn,
            {
              backgroundColor: colors.primary,
              transform: [{ scale: pressed ? 0.96 : 1 }],
              shadowColor: colors.primary,
            },
          ]}
        >
          <Icon name={Icons.add} size={26} color={colors.textInverse} />
        </Pressable>
      </View>

      {error ? (
        <AppText
          style={{
            color: colors.danger,
            paddingHorizontal: Spacing.md,
            marginBottom: Spacing.sm,
          }}
        >
          {error}
        </AppText>
      ) : null}

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: Spacing.md,
          paddingBottom: Spacing.xxl + 40,
          gap: Spacing.sm,
        }}
        refreshControl={
          <RefreshControl
            refreshing={loading || syncing}
            onRefresh={() => void sync()}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon={Icons.inventory}
            title={query.trim() ? 'No matches' : 'No inventory yet'}
            message={
              query.trim()
                ? 'Try a different search.'
                : 'Add foods manually or scan a barcode. Items sync to your account.'
            }
            actionTitle={query.trim() ? undefined : 'Add food'}
            onAction={query.trim() ? undefined : openAdd}
          />
        }
        renderItem={({ item }) => (
          <Card tint={colors.cardCalories} style={styles.itemCard} elevated={false}>
            <Pressable
              onPress={() =>
                navigation.navigate('InventoryItemDetail', { itemId: item.id })
              }
              style={styles.itemMain}
            >
              <View style={[styles.itemIcon, { backgroundColor: colors.surface }]}>
                <Icon name={Icons.calories} size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyBold" numberOfLines={1}>
                  {item.name}
                </AppText>
                <AppText muted variant="caption" numberOfLines={1}>
                  {item.brand ? `${item.brand} · ` : ''}
                  {item.calories != null
                    ? `${Math.round(item.calories)} kcal`
                    : 'No macros'}
                  {item.barcode ? ` · ${item.barcode}` : ''}
                </AppText>
              </View>
              <Pressable
                accessibilityLabel={
                  isFavoriteItem(item) ? 'Remove from favorites' : 'Add to favorites'
                }
                onPress={(e) => {
                  e.stopPropagation?.();
                  void toggleFavoriteFood({
                    ...inventoryToFood(item),
                    is_favorite: isFavoriteItem(item),
                  });
                }}
                hitSlop={10}
                style={styles.starBtn}
              >
                <Icon
                  name={isFavoriteItem(item) ? Icons.star : Icons.starOutline}
                  size={22}
                  color={
                    isFavoriteItem(item) ? colors.primary : colors.textSecondary
                  }
                />
              </Pressable>
              <AppText style={{ color: colors.primary, fontWeight: '800' }}>
                {Number(item.quantity)} {item.unit}
              </AppText>
            </Pressable>
            <View style={styles.itemActions}>
              <Pressable
                onPress={() =>
                  navigation.navigate('InventoryItemDetail', { itemId: item.id })
                }
                style={[styles.actionBtn, { backgroundColor: colors.surface }]}
                hitSlop={6}
              >
                <Icon name={Icons.edit} size={18} color={colors.primary} />
                <AppText
                  variant="caption"
                  style={{ color: colors.primary, fontWeight: '700' }}
                >
                  Edit
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => confirmDelete(item)}
                style={[styles.actionBtn, { backgroundColor: colors.surface }]}
                hitSlop={6}
              >
                <Icon name={Icons.trash} size={18} color={colors.danger} />
                <AppText
                  variant="caption"
                  style={{ color: colors.danger, fontWeight: '700' }}
                >
                  Delete
                </AppText>
              </Pressable>
            </View>
          </Card>
        )}
      />

      <InventoryAddSheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        onAddManual={() => {
          setAddOpen(false);
          navigation.navigate('AddInventoryItem');
        }}
        onScanBarcode={() => {
          setAddOpen(false);
          navigation.navigate('BarcodeScanner', { mode: 'inventory' });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  shortcuts: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  shortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 999,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  addBtn: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  itemCard: {
    padding: Spacing.sm,
    gap: Spacing.sm,
  },
  itemMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starBtn: {
    padding: 4,
  },
  itemActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.xs,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.sm,
  },
});
