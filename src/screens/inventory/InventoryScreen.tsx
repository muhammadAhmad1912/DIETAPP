import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  type LayoutChangeEvent,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Minus,
  Package,
  Plus,
  ScanBarcode,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { IconButton } from '@/components/ui/IconButton';
import { InventoryAddSheet } from '@/components/ui/InventoryAddSheet';
import { PressableScale } from '@/components/ui/PressableScale';
import { FoodTile } from '@/components/foods/FoodTile';
import { StockBar } from '@/components/pantry/StockBar';
import { ShoppingView } from '@/components/pantry/ShoppingView';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { useInventory } from '@/contexts/InventoryContext';
import { useTheme } from '@/contexts/ThemeContext';
import { expiryLabel, expiryState } from '@/services/pantry/expiry';
import { getShoppingList, suggestions, toBuy } from '@/services/shopping/shopping';
import { byStock, formatAmount, stepFor, stockLevel } from '@/services/supabase/inventory';
import { Gutter, Spacing } from '@/theme/tokens';
import type { InventoryItem } from '@/types/database';
import type { MainTabParamList, RootStackParamList } from '@/types/navigation';
import { inventoryToFood } from '@/utils/foodHelpers';

type InventoryNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Inventory'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const EASE = Easing.out(Easing.cubic);
const SMOOTH = LinearTransition.duration(240).easing(EASE);
const ALL = '__all__';
const EXPIRING = '__expiring__';
type View_ = 'pantry' | 'shopping';

/** Pantry tab: what's at home, and the shopping list, side by side. */
export function InventoryScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<InventoryNav>();
  const route = useRoute<RouteProp<MainTabParamList, 'Inventory'>>();
  const { user } = useAuth();
  const { items } = useInventory();
  const [view, setView] = useState<View_>('pantry');
  const [toBuyCount, setToBuyCount] = useState(0);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    const v = route.params?.view;
    if (v) {
      setView(v);
      navigation.setParams({ view: undefined });
    }
  }, [route.params?.view, navigation]);

  // Badge: things to buy + running-low suggestions.
  useEffect(() => {
    void (async () => {
      const list = await getShoppingList();
      setToBuyCount(toBuy(list).length + suggestions(items, list).length);
    })();
  }, [items, view]);

  const openAdd = () => {
    if (!user) {
      Alert.alert('Sign in required', 'Sign in to manage your pantry.');
      return;
    }
    setAddOpen(true);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.top}>
        <View style={styles.titleRow}>
          <AppText variant="titleL" accessibilityRole="header">
            {view === 'pantry' ? 'Pantry' : 'Shopping'}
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
        <Segment
          value={view}
          onChange={(v) => {
            void Haptics.selectionAsync();
            setView(v);
          }}
          shoppingCount={toBuyCount}
        />
      </View>

      {view === 'pantry' ? (
        <Animated.View key="pantry" entering={FadeIn.duration(200).easing(EASE)} style={{ flex: 1 }}>
          <PantryList onOpenAdd={openAdd} onShowShopping={() => setView('shopping')} />
        </Animated.View>
      ) : (
        <Animated.View key="shopping" entering={FadeIn.duration(200).easing(EASE)} style={{ flex: 1 }}>
          <ShoppingView bottomPad={90} />
        </Animated.View>
      )}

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
        onScanReceipt={() => {
          setAddOpen(false);
          navigation.navigate('ReceiptScan');
        }}
      />
    </SafeAreaView>
  );
}

function Segment({
  value,
  onChange,
  shoppingCount,
}: {
  value: View_;
  onChange: (v: View_) => void;
  shoppingCount: number;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withTiming(value === 'pantry' ? 0 : 1, { duration: 240, easing: EASE });
  }, [value, x]);
  const pill = useAnimatedStyle(() => ({
    width: w / 2 - 4,
    transform: [{ translateX: x.value * (w / 2) }],
  }));
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[styles.segment, { backgroundColor: colors.surface }]}
      accessibilityRole="tablist"
    >
      {w > 0 ? <Animated.View style={[styles.segmentPill, { backgroundColor: colors.ink }, pill]} /> : null}
      {(['pantry', 'shopping'] as const).map((v) => {
        const active = v === value;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            style={styles.segmentBtn}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <AppText variant="labelM" color={active ? colors.onInk : colors.textSecondary}>
              {v === 'pantry' ? 'At home' : 'Shopping list'}
            </AppText>
            {v === 'shopping' && shoppingCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: active ? colors.lime : colors.carbs }]}>
                <AppText variant="labelS" color={colors.onLime} tabular>
                  {shoppingCount}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function PantryList({ onOpenAdd, onShowShopping }: { onOpenAdd: () => void; onShowShopping: () => void }) {
  const { colors } = useTheme();
  const navigation = useNavigation<InventoryNav>();
  const { favorites, toggleFavoriteFood } = useAppData();
  const { items, loading, syncing, error, sync, removeItem, updateItem } = useInventory();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>(ALL);
  const [editing, setEditing] = useState<string | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  // While you're changing an amount the list holds still: order, groups and
  // the running-low card only update once you're done.
  const frozen = useRef<{ order: string[]; levels: Map<string, string>; lowCount: number } | null>(null);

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

  const expiringCount = items.filter((i) => {
    const s = expiryState(i.expiry_date);
    return s === 'expired' || s === 'today' || s === 'soon';
  }).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (category === EXPIRING) {
        const s = expiryState(item.expiry_date);
        if (!(s === 'expired' || s === 'today' || s === 'soon')) return false;
      } else if (category !== ALL && item.category?.trim() !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.brand?.toLowerCase().includes(q) ?? false) ||
        (item.barcode?.includes(q) ?? false) ||
        (item.category?.toLowerCase().includes(q) ?? false)
      );
    });
    if (category === EXPIRING) {
      return list.sort((a, b) => (a.expiry_date ?? '').localeCompare(b.expiry_date ?? ''));
    }
    return list.sort(byStock);
  }, [items, query, category]);

  const liveLow = items.filter((i) => stockLevel(i) !== 'ok');
  const active = editing ?? typing;
  if (active && !frozen.current) {
    frozen.current = {
      order: filtered.map((i) => i.id),
      levels: new Map(filtered.map((i) => [i.id, stockLevel(i)])),
      lowCount: liveLow.length,
    };
  } else if (!active && frozen.current) {
    frozen.current = null;
  }
  const snap = frozen.current;
  const shown = snap
    ? [...filtered].sort(
        (a, b) =>
          (snap.order.indexOf(a.id) + 1 || 1e6) - (snap.order.indexOf(b.id) + 1 || 1e6),
      )
    : filtered;
  const levelOf = (i: InventoryItem) => (snap?.levels.get(i.id) as ReturnType<typeof stockLevel>) ?? stockLevel(i);
  const lowItems = snap ? liveLow.slice(0, Math.max(snap.lowCount, 0)) : liveLow;
  const lowCount = snap ? snap.lowCount : liveLow.length;
  const grouped = !query.trim() && category === ALL;

  const header = (
    <View>
      <View style={styles.bigRow}>
        <AppText variant="displayL" tabular>
          {items.length}
        </AppText>
        <AppText variant="body" muted>
          {items.length === 1 ? 'food at home' : 'foods at home'}
        </AppText>
      </View>
      <AppText variant="labelM" muted style={styles.subline}>
        {syncing ? 'Syncing with your account…' : 'Tap an amount to change it · pull down to sync'}
      </AppText>

      {lowCount > 0 ? (
        <PressableScale
          onPress={onShowShopping}
          accessibilityRole="button"
          accessibilityLabel={`${lowCount} running low. Open the shopping list`}
          style={[styles.lowCard, { backgroundColor: `${colors.carbs}24` }]}
        >
          <View style={[styles.lowIcon, { backgroundColor: colors.carbs }]}>
            <AppText variant="labelM" color={colors.onLime} tabular>
              {lowCount}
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

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.shortcuts}
        style={styles.bleed}
      >
        {[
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

      {categories.length > 0 || expiringCount > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cats}
          style={styles.bleed}
        >
          {[ALL, ...(expiringCount ? [EXPIRING] : []), ...categories].map((c) => {
            const active = c === category;
            const label = c === ALL ? 'All' : c === EXPIRING ? `Expiring soon · ${expiringCount}` : c;
            return (
              <Pressable
                key={c}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.cat,
                  {
                    backgroundColor: active ? colors.ink : c === EXPIRING ? `${colors.danger}14` : 'transparent',
                    borderColor: active ? colors.ink : c === EXPIRING ? `${colors.danger}55` : colors.border,
                  },
                ]}
              >
                <AppText
                  variant="labelM"
                  color={active ? colors.onInk : c === EXPIRING ? colors.danger : colors.textSecondary}
                >
                  {label}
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

      {shown.length > 0 ? (
        <AppText variant="overline" muted style={styles.listLabel}>
          {!grouped
            ? `${shown.length} match${shown.length === 1 ? '' : 'es'}`
            : levelOf(shown[0]!) !== 'ok'
              ? 'Running low'
              : 'Plenty'}
        </AppText>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={shown}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={async () => {
            setPulling(true);
            try {
              await sync();
            } finally {
              setPulling(false);
            }
          }}
          tintColor={colors.primary}
        />
      }
      ListEmptyComponent={
        loading ? undefined : query.trim() || category !== ALL ? (
          <AppText variant="body" muted style={styles.noMatch}>
            Nothing matches.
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
              Scan what's in your kitchen and it shows up when you log meals.
            </AppText>
            <Button title="Add food" variant="accent" onPress={onOpenAdd} style={{ marginTop: Spacing.md }} />
          </View>
        )
      }
      renderItem={({ item, index }) => (
        <Animated.View layout={SMOOTH} exiting={FadeOut.duration(160)}>
          {index > 0 && grouped && levelOf(item) === 'ok' && levelOf(shown[index - 1]!) !== 'ok' ? (
            <AppText variant="overline" muted style={styles.groupLabel}>
              Plenty
            </AppText>
          ) : index > 0 ? (
            <Hairline style={{ marginLeft: 58 }} />
          ) : null}
          <PantryRow
            item={item}
            favorite={isFavoriteItem(item)}
            editing={editing === item.id}
            typing={typing === item.id}
            onEdit={(on) => {
              setTyping(null);
              setEditing(on ? item.id : null);
            }}
            onType={(on) => {
              setEditing(null);
              setTyping(on ? item.id : null);
            }}
            onSet={(qty) => {
              void Haptics.selectionAsync();
              void updateItem(item.id, { quantity: Math.max(0, Math.round(qty * 100) / 100) });
            }}
            onStep={(dir) => {
              const qty = Number(item.quantity) || 0;
              const s = stepFor(item, qty);
              const next = Math.max(0, Math.round((qty + dir * s) * 100) / 100);
              void Haptics.selectionAsync();
              void updateItem(item.id, { quantity: next });
            }}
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
  );
}

function PantryRow({
  item,
  favorite,
  editing,
  typing,
  onEdit,
  onType,
  onSet,
  onStep,
  onOpen,
  onToggleFavorite,
  onDelete,
}: {
  item: InventoryItem;
  favorite: boolean;
  editing: boolean;
  typing: boolean;
  onEdit: (on: boolean) => void;
  onType: (on: boolean) => void;
  onSet: (qty: number) => void;
  onStep: (dir: 1 | -1) => void;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const qty = Number(item.quantity);
  const level = stockLevel(item);
  const low = level === 'low';
  const out = level === 'out';
  const exp = expiryState(item.expiry_date);
  const expColor = exp === 'expired' || exp === 'today' ? colors.danger : exp === 'soon' ? colors.carbs : null;

  // Close the stepper a few seconds after the last tap.
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touch = () => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => onEdit(false), 3500);
  };
  useEffect(() => () => {
    if (idle.current) clearTimeout(idle.current);
  }, []);
  const [text, setText] = useState('');
  // Second tap of a double-tap lands on the stepper that just opened:
  // treat that as "let me type it" rather than + or −.
  const openedAt = useRef(0);
  const quick = () => Date.now() - openedAt.current < 400;
  const startTyping = () => {
    if (idle.current) clearTimeout(idle.current);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setText(String(Number(qty.toFixed(2))));
    onType(true);
  };
  const commit = () => {
    const n = Number(text.replace(',', '.').trim());
    if (text.trim() !== '' && Number.isFinite(n) && n >= 0 && n !== qty) onSet(n);
    onType(false);
  };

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
            food={{ name: item.name, protein_g: item.protein_g ?? 0, carbs_g: item.carbs_g ?? 0, fat_g: item.fat_g ?? 0 }}
          />
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyL" numberOfLines={1}>
            {item.name}
          </AppText>
          {expColor && item.expiry_date ? (
            <AppText variant="labelS" color={expColor} numberOfLines={1}>
              {expiryLabel(item.expiry_date)}
            </AppText>
          ) : (
            <AppText variant="labelS" faint numberOfLines={1} tabular>
              {[
                item.brand,
                item.calories != null ? `${Math.round(item.calories)} kcal` : null,
                item.expiry_date ? expiryLabel(item.expiry_date) : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'No nutrition yet'}
            </AppText>
          )}
          <View style={{ marginTop: 4 }}>
            <StockBar item={item} />
          </View>
        </View>
        {editing || typing ? null : (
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
        )}
        {typing ? (
          <Animated.View
            entering={FadeIn.duration(160).easing(EASE)}
            style={[styles.stepper, { backgroundColor: colors.surface, paddingLeft: 12 }]}
          >
            <TextInput
              value={text}
              onChangeText={setText}
              autoFocus
              selectTextOnFocus
              keyboardType="decimal-pad"
              returnKeyType="done"
              onSubmitEditing={commit}
              onBlur={commit}
              accessibilityLabel={`Amount of ${item.name} in ${item.unit}`}
              style={[styles.typeInput, { color: colors.text }]}
            />
            <AppText variant="labelM" muted>
              {item.unit}
            </AppText>
            <Pressable onPress={commit} style={styles.stepBtn} hitSlop={6} accessibilityLabel="Save amount">
              <Check size={15} color={colors.primary} strokeWidth={2.6} />
            </Pressable>
          </Animated.View>
        ) : editing ? (
          <Animated.View
            entering={FadeIn.duration(160).easing(EASE)}
            style={[styles.stepper, { backgroundColor: colors.surface }]}
          >
            <Pressable
              onPress={() => {
                if (quick()) return startTyping();
                touch();
                onStep(-1);
              }}
              style={styles.stepBtn}
              hitSlop={6}
              accessibilityLabel={`Less ${item.name}`}
            >
              <Minus size={15} color={colors.text} strokeWidth={2.4} />
            </Pressable>
            <Pressable
              onPress={startTyping}
              accessibilityRole="button"
              accessibilityLabel={`${formatAmount(qty, item.unit)}. Tap to type an amount`}
            >
              <AppText
                variant="labelM"
                tabular
                style={[styles.stepValue, styles.typeHint, { borderBottomColor: colors.border }]}
                color={out ? colors.danger : colors.text}
              >
                {formatAmount(qty, item.unit)}
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => {
                if (quick()) return startTyping();
                touch();
                onStep(1);
              }}
              style={styles.stepBtn}
              hitSlop={6}
              accessibilityLabel={`More ${item.name}`}
            >
              <Plus size={15} color={colors.text} strokeWidth={2.4} />
            </Pressable>
            <Pressable
              onPress={() => (quick() ? startTyping() : onEdit(false))}
              style={styles.stepBtn}
              hitSlop={6}
              accessibilityLabel="Done"
            >
              <Check size={15} color={colors.primary} strokeWidth={2.6} />
            </Pressable>
          </Animated.View>
        ) : (
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              openedAt.current = Date.now();
              onEdit(true);
              touch();
            }}
            onLongPress={startTyping}
            delayLongPress={350}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}: ${formatAmount(qty, item.unit)}. Tap to change, hold to type`}
            style={[
              styles.qty,
              { backgroundColor: out ? `${colors.danger}1F` : low ? `${colors.carbs}2E` : colors.surface },
            ]}
          >
            <AppText variant="labelM" tabular color={out ? colors.danger : colors.text}>
              {out ? 'Out' : formatAmount(qty, item.unit)}
            </AppText>
          </Pressable>
        )}
      </Pressable>
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: Gutter, paddingBottom: Spacing.sm },
  list: { paddingHorizontal: Gutter, paddingBottom: Spacing.xxl + 90 },
  bleed: { marginHorizontal: -Gutter, flexGrow: 0 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  titleActions: { flexDirection: 'row', gap: 10 },
  segment: { flexDirection: 'row', height: 42, borderRadius: 21, padding: 2 },
  segmentPill: { position: 'absolute', top: 2, left: 2, bottom: 2, borderRadius: 19 },
  segmentBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: Spacing.md },
  subline: { marginTop: 2 },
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
  shortcuts: { gap: 10, paddingHorizontal: Gutter, paddingTop: Spacing.md },
  shortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 6,
    paddingRight: 14,
    height: 44,
    borderRadius: 22,
  },
  shortcutIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  field: {
    height: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 10,
    marginTop: Spacing.md,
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
  groupLabel: { marginTop: Spacing.lg, marginBottom: Spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  thumb: { width: 44, height: 44, borderRadius: 14 },
  qty: { minWidth: 56, height: 32, paddingHorizontal: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 34, borderRadius: 17 },
  stepBtn: { width: 32, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 54, textAlign: 'center' },
  typeHint: { borderBottomWidth: 1, borderStyle: 'dashed', paddingBottom: 1 },
  typeInput: { minWidth: 56, maxWidth: 90, fontSize: 16, paddingVertical: 0, textAlign: 'right', marginRight: 6 },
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
