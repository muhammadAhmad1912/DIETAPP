import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import * as Haptics from 'expo-haptics';
import { format, parseISO } from 'date-fns';
import { Check, ChevronDown, Minus, Plus, Trash2, X } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { showToast } from '@/components/ui/Toast';
import { FoodTile } from '@/components/foods/FoodTile';
import { StockBar } from '@/components/pantry/StockBar';
import { useAuth } from '@/contexts/AuthContext';
import { useInventory } from '@/contexts/InventoryContext';
import { useTheme } from '@/contexts/ThemeContext';
import { generateGroceryList } from '@/services/grocery/groceryList';
import { cancelLowStockReminder } from '@/services/pantry/lowStock';
import {
  addToShopping,
  clearBought,
  getShoppingList,
  markBought,
  pantryMatch,
  removeFromShopping,
  setShoppingQuantity,
  skipSuggestion,
  suggestions as findSuggestions,
  toBuy,
  undoBought,
} from '@/services/shopping/shopping';
import { formatAmount, getPantryItems, stepFor, usualAmount } from '@/services/supabase/inventory';
import { subscribeRemoteChanges } from '@/services/sync/engine';
import { Gutter, Spacing } from '@/theme/tokens';
import type { InventoryItem } from '@/types/database';
import type { GroceryItem, GroceryList } from '@/types/models';

const EASE = Easing.out(Easing.cubic);
const SMOOTH = LinearTransition.duration(240).easing(EASE);
const IN = FadeIn.duration(200).easing(EASE);
const OUT = FadeOut.duration(160).easing(EASE);

/** Amount shown on a list item: "12 pcs", "1000 g", or the meal-plan grams. */
function amountOf(g: GroceryItem): { qty: number; unit: string } | null {
  if (g.quantity && g.quantity > 0) return { qty: g.quantity, unit: g.unit ?? 'pcs' };
  if (g.total_grams > 0) return { qty: Math.round(g.total_grams), unit: 'g' };
  return null;
}

function noteOf(g: GroceryItem): string | null {
  if (g.note?.trim()) return g.note.trim();
  if (g.dates.length) {
    const days = g.dates.slice(0, 3).map((d) => format(parseISO(d), 'EEE'));
    return `For your meal plan · ${days.join(', ')}${g.dates.length > 3 ? '…' : ''}`;
  }
  return null;
}

/**
 * The shopping list, tied to the pantry: running-low items are suggested,
 * ticking off something you keep in the pantry tops it up (with Undo);
 * anything else is just marked bought, with a button to add it.
 */
export function ShoppingView({ header, bottomPad = 0 }: { header?: React.ReactNode; bottomPad?: number }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { items: pantry, refresh: refreshPantry } = useInventory();
  const [list, setList] = useState<GroceryList | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [showBought, setShowBought] = useState(false);

  const load = useCallback(async () => setList(await getShoppingList()), []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => subscribeRemoteChanges(() => void load()), [load]);
  // Pantry changed (logging, edits): suggestions may change too.
  useEffect(() => {
    void load();
  }, [pantry, load]);

  const waiting = useMemo(() => (list ? toBuy(list) : []), [list]);
  const bought = useMemo(() => (list ? list.items.filter((i) => i.checked) : []), [list]);
  const suggested = useMemo(() => (list ? findSuggestions(pantry, list) : []), [pantry, list]);
  const pantryById = useMemo(() => new Map(pantry.map((p) => [p.id, p])), [pantry]);

  const add = async (entries: Parameters<typeof addToShopping>[0]) => {
    void Haptics.selectionAsync();
    setList(await addToShopping(entries));
    await cancelLowStockReminder();
  };

  const submitDraft = async () => {
    const name = draft.trim();
    if (!name) return;
    setDraft('');
    await add([{ name }]);
  };

  const tick = async (g: GroceryItem) => {
    if (!user) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const res = await markBought(g.id, user.id);
    await Promise.all([load(), refreshPantry()]);
    if (!res) return;
    if (!res.inPantry) {
      showToast({
        message: `${res.name} bought`,
        actionLabel: 'Add to pantry',
        onAction: () => putInPantry(g),
      });
      return;
    }
    showToast({
      message: `${res.name} is in your pantry · +${formatAmount(res.amount, res.unit)}`,
      actionLabel: 'Undo',
      onAction: async () => {
        await undoBought(res.undo);
        await Promise.all([load(), refreshPantry()]);
      },
    });
  };

  const putInPantry = async (g: GroceryItem) => {
    if (!user) return;
    // Looks it up again: it may have been put back or cleared since.
    const now = (await getShoppingList()).items.find((i) => i.id === g.id);
    if (!now?.checked || pantryMatch(await getPantryItems(), now)) return;
    const res = await markBought(g.id, user.id, { addNew: true });
    await Promise.all([load(), refreshPantry()]);
    if (res) showToast({ message: `${res.name} is in your pantry` });
  };

  const putBack = async (g: GroceryItem) => {
    void Haptics.selectionAsync();
    await undoBought({ groceryId: g.id, pantryBefore: null, createdPantryId: null });
    await load();
  };

  const step = async (g: GroceryItem, dir: 1 | -1) => {
    const amt = amountOf(g) ?? { qty: 1, unit: g.unit ?? 'pcs' };
    const s = stepFor({ unit: amt.unit }, amt.qty);
    const next = Math.max(s, Math.round((amt.qty + dir * s) * 100) / 100);
    void Haptics.selectionAsync();
    // Meal-plan amounts become an explicit quantity in grams.
    setList(await setShoppingQuantity(g.id, next, g.quantity ? undefined : amt.unit));
  };

  const fromMealPlan = async () => {
    const before = waiting.length;
    const next = await generateGroceryList({ preserveChecked: true });
    setList(next);
    const added = toBuy(next).length - before;
    showToast({
      message: added > 0 ? `Added ${added} from your meal plan` : 'Nothing new in your meal plan',
      duration: 2500,
    });
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: Gutter, paddingBottom: Spacing.xxl + bottomPad }}
    >
      {header}

      <View style={[styles.addField, { backgroundColor: colors.surface }]}>
        <Plus size={18} color={colors.textTertiary} strokeWidth={2.2} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => void submitDraft()}
          placeholder="Add to your list"
          placeholderTextColor={colors.textTertiary}
          returnKeyType="done"
          blurOnSubmit={false}
          accessibilityLabel="Add an item to your shopping list"
          style={[styles.addInput, { color: colors.text }]}
        />
        {draft.trim() ? (
          <Pressable
            onPress={() => void submitDraft()}
            style={[styles.addBtn, { backgroundColor: colors.ink }]}
            accessibilityRole="button"
            accessibilityLabel="Add"
          >
            <AppText variant="labelM" color={colors.onInk}>
              Add
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {suggested.length > 0 ? (
        <Animated.View layout={SMOOTH} entering={IN} style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="overline" muted>
              Running low
            </AppText>
            <Pressable
              hitSlop={10}
              onPress={() =>
                void add(suggested.map((p) => ({ name: p.name, pantry_item_id: p.id })))
              }
              accessibilityRole="button"
            >
              <AppText variant="labelM" color={colors.primary}>
                Add all
              </AppText>
            </Pressable>
          </View>
          {suggested.map((p, i) => (
            <Animated.View key={`s-${p.id}`} layout={SMOOTH} entering={IN} exiting={OUT}>
              {i > 0 ? <Hairline style={{ marginLeft: 54 }} /> : null}
              <SuggestionRow
                item={p}
                onAdd={() => void add([{ name: p.name, pantry_item_id: p.id }])}
                onSkip={async () => {
                  await skipSuggestion(p.id);
                  await refreshPantry();
                  showToast({
                    message: `Won't suggest ${p.name} until you restock it`,
                    actionLabel: 'Undo',
                    onAction: async () => {
                      await skipSuggestion(p.id, false);
                      await refreshPantry();
                    },
                  });
                }}
              />
            </Animated.View>
          ))}
        </Animated.View>
      ) : null}

      <Animated.View layout={SMOOTH} style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="overline" muted>
            {waiting.length ? `To buy · ${waiting.length}` : 'To buy'}
          </AppText>
        </View>
        {waiting.length === 0 ? (
          <AppText variant="body" muted style={{ paddingVertical: Spacing.md }}>
            {suggested.length
              ? 'Your list is empty. Add what’s running low above.'
              : 'Your list is empty. Type above to add something.'}
          </AppText>
        ) : (
          waiting.map((g, i) => {
            const amt = amountOf(g);
            const p = g.pantry_item_id ? pantryById.get(g.pantry_item_id) : undefined;
            return (
              <Animated.View key={g.id} layout={SMOOTH} entering={IN} exiting={OUT}>
                {i > 0 ? <Hairline style={{ marginLeft: 44 }} /> : null}
                <ReanimatedSwipeable
                  friction={1.6}
                  rightThreshold={44}
                  overshootRight={false}
                  renderRightActions={(_p, _t, methods) => (
                    <Pressable
                      onPress={async () => {
                        methods.close();
                        setList(await removeFromShopping(g.id));
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${g.name}`}
                      style={[styles.swipe, { backgroundColor: colors.danger }]}
                    >
                      <Trash2 size={18} color="#FFFFFF" strokeWidth={2} />
                    </Pressable>
                  )}
                >
                  <View style={[styles.row, { backgroundColor: colors.background }]}>
                    <Pressable
                      onPress={() => void tick(g)}
                      hitSlop={10}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: false }}
                      accessibilityLabel={`Bought ${g.name}`}
                      style={[styles.check, { borderColor: colors.border }]}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="bodyL" numberOfLines={1}>
                        {g.name}
                      </AppText>
                      {noteOf(g) || p ? (
                        <AppText variant="labelS" faint numberOfLines={1}>
                          {[noteOf(g), p ? `${formatAmount(Number(p.quantity), p.unit)} at home` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </AppText>
                      ) : null}
                    </View>
                    {editing === g.id ? (
                      <Animated.View
                        entering={FadeIn.duration(160)}
                        style={[styles.stepper, { backgroundColor: colors.surface }]}
                      >
                        <Pressable onPress={() => void step(g, -1)} style={styles.stepBtn} hitSlop={6} accessibilityLabel={`Less ${g.name}`}>
                          <Minus size={15} color={colors.text} strokeWidth={2.4} />
                        </Pressable>
                        <AppText variant="labelM" tabular style={styles.stepValue}>
                          {amt ? formatAmount(amt.qty, amt.unit) : '1 pcs'}
                        </AppText>
                        <Pressable onPress={() => void step(g, 1)} style={styles.stepBtn} hitSlop={6} accessibilityLabel={`More ${g.name}`}>
                          <Plus size={15} color={colors.text} strokeWidth={2.4} />
                        </Pressable>
                        <Pressable onPress={() => setEditing(null)} style={styles.stepBtn} hitSlop={6} accessibilityLabel="Done">
                          <Check size={15} color={colors.primary} strokeWidth={2.6} />
                        </Pressable>
                      </Animated.View>
                    ) : (
                      <Pressable
                        onPress={() => setEditing(g.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Change amount of ${g.name}`}
                        style={[styles.amount, { backgroundColor: colors.surface }]}
                      >
                        <AppText variant="labelM" tabular>
                          {amt ? formatAmount(amt.qty, amt.unit) : 'Amount'}
                        </AppText>
                      </Pressable>
                    )}
                  </View>
                </ReanimatedSwipeable>
              </Animated.View>
            );
          })
        )}
      </Animated.View>

      {bought.length > 0 ? (
        <Animated.View layout={SMOOTH} entering={IN} style={styles.section}>
          <Pressable
            onPress={() => setShowBought((v) => !v)}
            style={styles.sectionHead}
            accessibilityRole="button"
            accessibilityState={{ expanded: showBought }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="overline" muted>
                Bought · {bought.length}
              </AppText>
              <ChevronDown
                size={14}
                color={colors.textTertiary}
                style={{ transform: [{ rotate: showBought ? '180deg' : '0deg' }] }}
              />
            </View>
            <Pressable
              hitSlop={10}
              onPress={async () => setList(await clearBought())}
              accessibilityRole="button"
            >
              <AppText variant="labelM" color={colors.textSecondary}>
                Clear
              </AppText>
            </Pressable>
          </Pressable>
          {showBought
            ? bought.map((g) => {
                const stocked = pantryMatch(pantry, g) != null;
                return (
                <Animated.View key={`b-${g.id}`} entering={IN} exiting={OUT} style={styles.boughtRow}>
                  <Pressable
                    onPress={() => void putBack(g)}
                    disabled={stocked}
                    hitSlop={10}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: true, disabled: stocked }}
                    accessibilityLabel={`Put ${g.name} back on the list`}
                    style={[styles.check, styles.checkOn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  >
                    <Check size={13} color={colors.background} strokeWidth={3} />
                  </Pressable>
                  <AppText variant="body" muted style={{ flex: 1, textDecorationLine: 'line-through' }} numberOfLines={1}>
                    {g.name}
                  </AppText>
                  {stocked ? null : (
                    <Pressable onPress={() => void putInPantry(g)} hitSlop={10} accessibilityRole="button">
                      <AppText variant="labelM" color={colors.primary}>
                        Add to pantry
                      </AppText>
                    </Pressable>
                  )}
                </Animated.View>
                );
              })
            : null}
        </Animated.View>
      ) : null}

      <Pressable onPress={() => void fromMealPlan()} style={styles.planLink} accessibilityRole="button">
        <AppText variant="labelM" color={colors.textSecondary}>
          Add ingredients from your meal plan
        </AppText>
      </Pressable>
    </ScrollView>
  );
}

function SuggestionRow({
  item,
  onAdd,
  onSkip,
}: {
  item: InventoryItem;
  onAdd: () => void;
  onSkip: () => void;
}) {
  const { colors } = useTheme();
  const out = Number(item.quantity) <= 0;
  return (
    <ReanimatedSwipeable
      friction={1.6}
      rightThreshold={44}
      overshootRight={false}
      renderRightActions={(_p, _t, methods) => (
        <Pressable
          onPress={() => {
            methods.close();
            onSkip();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Don't need ${item.name}`}
          style={[styles.swipeWide, { backgroundColor: colors.surfaceMuted }]}
        >
          <X size={16} color={colors.text} strokeWidth={2.2} />
          <AppText variant="labelM">Not needed</AppText>
        </Pressable>
      )}
    >
      <View style={[styles.row, { backgroundColor: colors.background }]}>
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.thumb} />
        ) : (
          <FoodTile
            size={40}
            food={{ name: item.name, protein_g: item.protein_g ?? 0, carbs_g: item.carbs_g ?? 0, fat_g: item.fat_g ?? 0 }}
          />
        )}
        <View style={{ flex: 1, gap: 5 }}>
          <AppText variant="bodyL" numberOfLines={1}>
            {item.name}
          </AppText>
          <StockBar item={item} />
          <AppText variant="labelS" color={out ? colors.danger : colors.textSecondary} tabular>
            {out ? 'All gone' : `${formatAmount(Number(item.quantity), item.unit)} left`} · buy{' '}
            {formatAmount(usualAmount(item), item.unit)}
          </AppText>
        </View>
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={`Add ${item.name} to your list`}
          style={[styles.addPill, { backgroundColor: colors.lime }]}
        >
          <Plus size={15} color={colors.onLime} strokeWidth={2.4} />
          <AppText variant="labelM" color={colors.onLime}>
            Add
          </AppText>
        </Pressable>
      </View>
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  addField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    borderRadius: 25,
    paddingLeft: 16,
    paddingRight: 6,
  },
  addInput: { flex: 1, fontSize: 16, paddingVertical: 0 },
  addBtn: { paddingHorizontal: 14, height: 38, borderRadius: 19, justifyContent: 'center' },
  section: { marginTop: Spacing.lg },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 60 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  checkOn: { width: 22, height: 22, borderRadius: 11 },
  thumb: { width: 40, height: 40, borderRadius: 13 },
  amount: { paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 34, borderRadius: 17 },
  stepBtn: { width: 32, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 52, textAlign: 'center' },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
  },
  swipe: { width: 76, alignItems: 'center', justifyContent: 'center' },
  swipeWide: { width: 120, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  boughtRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingLeft: 2 },
  planLink: { alignSelf: 'center', paddingVertical: Spacing.lg },
});
