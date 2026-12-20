import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { Easing, FadeOut, LinearTransition } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Package,
  Plus,
  ScanBarcode,
  Search,
  ShoppingBasket,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { IconButton } from '@/components/ui/IconButton';
import { InventoryAddSheet } from '@/components/ui/InventoryAddSheet';
import { PressableScale } from '@/components/ui/PressableScale';
import { FoodTile } from '@/components/foods/FoodTile';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { useInventory } from '@/contexts/InventoryContext';
import { byStock, formatAmount, stockLevel } from '@/services/supabase/inventory';
import { StockBar } from '@/components/pantry/StockBar';
import { RestockSheet } from '@/components/pantry/RestockSheet';
import { useTheme } from '@/contexts/ThemeContext';
import { Gutter, Spacing } from '@/theme/tokens';
import type { InventoryItem } from '@/types/database';
import type { MainTabParamList, RootStackParamList } from '@/types/navigation';
import { inventoryToFood } from '@/utils/foodHelpers';

type InventoryNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Inventory'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const SMOOTH = LinearTransition.duration(240).easing(Easing.out(Easing.cubic));
const ALL = '__all__';

/** Pantry — what's in your kitchen, searchable, swipe to remove. */
export function InventoryScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<InventoryNav>();
  const { user } = useAuth();
  const { favorites, toggleFavoriteFood } = useAppData();
  const { items, loading, syncing, error, sync, removeItem, restock } = useInventory();
  const [restocking, setRestocking] = useState<InventoryItem | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>(ALL);
  const [addOpen, setAddOpen] = useState(false);

  const isFavoriteItem = (item: InventoryItem) =>
    favorites.some(
      (f) =>
        (item.barcode != null && item.barcode.length > 0 && f.barcode === item.barcode) ||
        f.name.toLowerCase() === item.name.toLowerCase(),
    );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of items) {
      const c = it.category?.trim();
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== ALL && item.category?.trim() !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.brand?.toLowerCase().includes(q) ?? false) ||
        (item.barcode?.includes(q) ?? false) ||
        (item.category?.toLowerCase().includes(q) ?? false)
      );
    }).sort(byStock);
  }, [items, query, category]);

  const withMacros = items.filter((i) => i.calories != null).length;
  const lowItems = items.filter((i) => stockLevel(i) !== 'ok');

  const openAdd = () => {
    if (!user) {
      Alert.alert('Sign in required', 'Sign in to manage your pantry.');
      return;
    }
    setAddOpen(true);
  };

  const header = (
    <View>
      <View style={styles.titleRow}>
        <AppText variant="titleL" accessibilityRole="header">
          Pantry
        </AppText>
        <View style={styles.titleActions}>
          <IconButton
            icon={ScanBarcode}
            accessibilityLabel="Scan a barcode into your pantry"
            onPress={() => navigation.navigate('BarcodeScanner', { mode: 'inventory' })}
          />
          <IconButton icon={Plus} tone="ink" accessibilityLabel="Add to pantry" onPress={openAdd} />
        </View>
      </View>

      <View style={styles.bigRow}>
        <AppText variant="displayL" tabular>
          {items.length}
        </AppText>
        <AppText variant="body" muted>
          {items.length === 1 ? 'food in stock' : 'foods in stock'}
        </AppText>
      </View>
      <AppText variant="labelM" muted style={styles.subline}>
        {syncing
          ? 'Syncing with your account…'
          : items.length
            ? `${withMacros} with nutrition · pull down to sync`
            : 'Synced to your account'}
      </AppText>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.shortcuts}
        style={styles.bleed}
      >
        {[
          { label: 'Grocery list', Icon: ShoppingBasket, tint: colors.carbs, onPress: () => navigation.navigate('GroceryList') },
          { label: 'Meal planner', Icon: ClipboardList, tint: colors.protein, onPress: () => navigation.navigate('MealPlanner') },
          { label: 'Can I eat this?', Icon: CircleHelp, tint: colors.fat, onPress: () => navigation.navigate('CanIEatThis') },
        ].map((s) => (
          <PressableScale
            key={s.label}
            accessibilityRole="button"
            onPress={s.onPress}
            style={[styles.shortcut, { backgroundColor: colors.surface }]}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: `${s.tint}24` }]}>
              <s.Icon size={15} color={s.tint} strokeWidth={2.2} />
            </View>
            <AppText variant="labelM">{s.label}</AppText>
          </PressableScale>
        ))}
      </ScrollView>

      {lowItems.length > 0 ? (
        <PressableScale
          onPress={() => navigation.navigate('RunningLow')}
          accessibilityRole="button"
          accessibilityLabel={`${lowItems.length} running low. Open to choose what to buy`}
          style={[styles.lowCard, { backgroundColor: `${colors.carbs}24` }]}
        >
          <View style={[styles.lowIcon, { backgroundColor: colors.carbs }]}>
            <AppText variant="labelM" color={colors.onLime} tabular>
              {lowItems.length}
            </AppText>
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="bodyStrong">Running low</AppText>
            <AppText variant="labelM" muted numberOfLines={1}>
              {lowItems.map((i) => i.name).join(', ')}
            </AppText>
          </View>
          <ChevronRight size={20} color={colors.textSecondary} strokeWidth={2} />
        </PressableScale>
      ) : null}

      {items.length > 0 ? (
        <View style={[styles.field, { backgroundColor: colors.surface }]}>
          <Search size={19} color={colors.textTertiary} strokeWidth={2} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your pantry"
            placeholderTextColor={colors.textTertiary}
            returnKeyType="search"
            accessibilityLabel="Search your pantry"
            style={[styles.input, { color: colors.text }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
              <X size={17} color={colors.textTertiary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {categories.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cats}
          style={styles.bleed}
        >
          {[ALL, ...categories].map((c) => {
            const active = c === category;
            return (
              <Pressable
                key={c}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.cat,
                  { backgroundColor: active ? colors.ink : 'transparent', borderColor: active ? colors.ink : colors.border },
                ]}
              >
                <AppText variant="labelM" color={active ? colors.onInk : colors.textSecondary}>
                  {c === ALL ? 'All' : c}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {error ? (
        <AppText variant="labelM" color={colors.danger} style={{ marginTop: Spacing.sm }}>
          {error}
        </AppText>
      ) : null}

      {filtered.length > 0 ? (
        <AppText variant="overline" muted style={styles.listLabel}>
          {query.trim() || category !== ALL
            ? `${filtered.length} match${filtered.length === 1 ? '' : 'es'}`
            : stockLevel(filtered[0]!) !== 'ok'
              ? 'Running low'
              : 'In stock'}
        </AppText>
      ) : null}
    </View>
  );

  return (
    <Screen padded={false}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={loading || syncing}
            onRefresh={() => void sync()}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          loading ? undefined : query.trim() || category !== ALL ? (
            <AppText variant="body" muted style={styles.noMatch}>
              Nothing matches “{query.trim() || category}”.
            </AppText>
          ) : (
            <View style={styles.empty}>
              <View style={[styles.emptyIcon, { backgroundColor: colors.surface }]}>
                <Package size={30} color={colors.carbs} strokeWidth={1.8} />
              </View>
              <AppText variant="titleM" style={{ textAlign: 'center' }}>
                Your pantry is empty
              </AppText>
              <AppText variant="body" muted style={{ textAlign: 'center' }}>
                Add what's in your kitchen and it shows up when you log meals.
              </AppText>
              <Button title="Add food" variant="accent" onPress={openAdd} style={{ marginTop: Spacing.md }} />
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <Animated.View layout={SMOOTH} exiting={FadeOut.duration(160)}>
            {index > 0 &&
            !query.trim() &&
            category === ALL &&
            stockLevel(item) === 'ok' &&
            stockLevel(filtered[index - 1]!) !== 'ok' ? (
              <AppText variant="overline" muted style={styles.groupLabel}>
                In stock
              </AppText>
            ) : index > 0 ? (
              <Hairline style={{ marginLeft: 58 }} />
            ) : null}
            <PantryRow
              onRestock={() => setRestocking(item)}
              item={item}
              favorite={isFavoriteItem(item)}
              onOpen={() => navigation.navigate('InventoryItemDetail', { itemId: item.id })}
              onToggleFavorite={() =>
                void toggleFavoriteFood({ ...inventoryToFood(item), is_favorite: isFavoriteItem(item) })
              }
              onDelete={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                void removeItem(item.id);
              }}
            />
          </Animated.View>
        )}
      />

      <RestockSheet item={restocking} onClose={() => setRestocking(null)} onRestock={restock} />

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

function PantryRow({
  item,
  favorite,
  onRestock,
  onOpen,
  onToggleFavorite,
  onDelete,
}: {
  item: InventoryItem;
  favorite: boolean;
  onRestock: () => void;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const qty = Number(item.quantity);
  const level = stockLevel(item);
  const low = level === 'low';
  const out = level === 'out';

  return (
    <ReanimatedSwipeable
      friction={1.6}
      rightThreshold={44}
      overshootRight={false}
      renderRightActions={(_p, _t, methods) => (
        <Pressable
          onPress={() => {
            methods.close();
            onDelete();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.name}`}
          style={[styles.swipeAction, { backgroundColor: colors.danger }]}
        >
          <Trash2 size={18} color="#FFFFFF" strokeWidth={2} />
          <AppText variant="labelM" color="#FFFFFF">
            Delete
          </AppText>
        </Pressable>
      )}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        style={({ pressed }) => [styles.row, { backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 }]}
      >
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.thumb} />
        ) : (
          <FoodTile
            food={{
              name: item.name,
              protein_g: item.protein_g ?? 0,
              carbs_g: item.carbs_g ?? 0,
              fat_g: item.fat_g ?? 0,
            }}
          />
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyL" numberOfLines={1}>
            {item.name}
          </AppText>
          <AppText variant="labelS" faint numberOfLines={1} tabular>
            {[
              item.brand,
              item.calories != null ? `${Math.round(item.calories)} kcal` : 'No nutrition yet',
              item.protein_g != null ? `${Math.round(item.protein_g)} g protein` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
          <View style={{ marginTop: 4 }}>
            <StockBar item={item} />
          </View>
        </View>
        <Pressable
          onPress={onToggleFavorite}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Star
            size={19}
            color={favorite ? colors.carbs : colors.textTertiary}
            fill={favorite ? colors.carbs : 'transparent'}
            strokeWidth={1.9}
          />
        </Pressable>
        <View
          style={[
            styles.qty,
            {
              backgroundColor: out ? `${colors.danger}1F` : low ? `${colors.carbs}2E` : colors.surface,
            },
          ]}
        >
          <AppText
            variant="labelM"
            tabular
            color={out ? colors.danger : colors.text}
          >
            {out ? 'Out' : formatAmount(qty, item.unit)}
          </AppText>
        </View>
        {low || out ? (
          <Pressable
            onPress={onRestock}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`I bought ${item.name}`}
            style={[styles.restock, { backgroundColor: colors.lime }]}
          >
            <Plus size={16} color={colors.onLime} strokeWidth={2.4} />
          </Pressable>
        ) : null}
      </Pressable>
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Gutter, paddingBottom: Spacing.xxl },
  bleed: { marginHorizontal: -Gutter, flexGrow: 0 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  titleActions: { flexDirection: 'row', gap: 10 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  subline: { marginTop: 2, marginBottom: Spacing.lg },
  shortcuts: { gap: 10, paddingHorizontal: Gutter },
  shortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 6,
    paddingRight: 14,
    height: 44,
    borderRadius: 22,
  },
  shortcutIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    height: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 10,
    marginTop: Spacing.lg,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  cats: { gap: 8, paddingHorizontal: Gutter, paddingTop: Spacing.md },
  cat: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listLabel: { marginTop: Spacing.xl, marginBottom: Spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  thumb: { width: 44, height: 44, borderRadius: 14 },
  lowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 20,
    marginTop: Spacing.md,
  },
  lowIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { marginTop: Spacing.lg, marginBottom: Spacing.xs },
  restock: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 56, height: 30, paddingHorizontal: 10, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  swipeAction: {
    width: 96,
    marginVertical: 6,
    marginLeft: 8,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  noMatch: { marginTop: Spacing.lg },
  empty: { alignItems: 'center', gap: 8, paddingTop: Spacing.xl, paddingHorizontal: Spacing.md },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
});
