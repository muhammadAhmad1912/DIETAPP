import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { showToast } from '@/components/ui/Toast';
import { useAppData } from '@/contexts/AppDataContext';
import { useMealDraft } from '@/contexts/MealDraftContext';
import { localRepo } from '@/services/local/repository';
import { Spacing } from '@/theme/tokens';
import type { MealType, SavedMealItem } from '@/types/models';
import type { RootStackParamList } from '@/types/navigation';
import { scaleByGrams } from '@/utils/nutrition';
import { isAiId } from '@/utils/aiMeal';
import { isPresetId } from '@/utils/presets';
import { isSavedOnlyId } from '@/utils/savedMeals';

/** Name a set of foods to log again in one tap; also renames or deletes one. */
export function SaveMealScreen() {
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'SaveMeal'>>();
  const { savedMeals, saveSavedMeal, deleteSavedMeal } = useAppData();
  const { items: draft } = useMealDraft();
  const editing = params.savedId ? savedMeals.find((m) => m.id === params.savedId) : undefined;

  const [items, setItems] = useState<SavedMealItem[]>(editing?.items ?? []);
  const [mealType, setMealType] = useState<MealType>(editing?.meal_type ?? params.mealType ?? 'snack');
  const [name, setName] = useState(editing?.name ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (params.savedId) return;
    void (async () => {
      if (params.mealId) {
        const [meal, foods] = await Promise.all([
          localRepo.getMealWithItems(params.mealId),
          localRepo.getFoods(),
        ]);
        if (!meal) return;
        setMealType(meal.meal_type);
        setItems(
          meal.items.map((i) => ({
            food_id: i.food_id,
            food_name: i.food_name,
            brand: foods.find((f) => f.id === i.food_id)?.brand ?? null,
            // A logged item keeps its total grams in serving_size_g.
            grams: i.serving_size_g,
            serving_size_g: i.servings > 0 ? i.serving_size_g / i.servings : i.serving_size_g,
            calories: i.calories,
            protein_g: i.protein_g,
            carbs_g: i.carbs_g,
            fat_g: i.fat_g,
          })),
        );
        return;
      }
      const next: SavedMealItem[] = [];
      for (const { food, grams } of draft) {
        const n = scaleByGrams(food, grams);
        const id = isPresetId(food.id) || isAiId(food.id)
          ? (await localRepo.savePresetFood(food)).id
          : food.id.startsWith('inv-') || isSavedOnlyId(food.id)
            ? null
            : food.id;
        next.push({
          food_id: id,
          food_name: food.name,
          brand: food.brand,
          grams,
          serving_size_g: food.serving_size_g,
          calories: n.calories,
          protein_g: n.protein_g,
          carbs_g: n.carbs_g,
          fat_g: n.fat_g,
        });
      }
      setItems(next);
    })();
    // The foods are taken once, as they were when this screen opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kcal = Math.round(items.reduce((s, i) => s + i.calories, 0));
  const placeholder = `My ${mealType}`;

  const save = async () => {
    setSaving(true);
    try {
      const label = name.trim() || placeholder;
      await saveSavedMeal({ id: editing?.id, name: label, meal_type: mealType, items });
      showToast({ message: `${label} saved` });
      navigation.goBack();
    } catch {
      setSaving(false);
      Alert.alert('Could not save', 'Please try again.');
    }
  };

  const remove = () => {
    if (!editing) return;
    Alert.alert(`Delete ${editing.name}?`, 'Meals you already logged stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteSavedMeal(editing.id).then(() => navigation.goBack()),
      },
    ]);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll>
        <AppText variant="titleL">{editing ? 'Edit saved meal' : 'Save this meal'}</AppText>
        <AppText muted style={{ marginBottom: Spacing.md }}>
          It will be in Log food, ready to log in one tap.
        </AppText>
        <Input label="Name" placeholder={placeholder} value={name} onChangeText={setName} maxLength={80} />
        <View style={{ marginTop: Spacing.lg }}>
          {items.map((it, i) => (
            <View key={`${it.food_name}-${i}`}>
              {i > 0 ? <Hairline /> : null}
              <View style={styles.row}>
                <AppText variant="body" numberOfLines={1} style={{ flex: 1 }}>
                  {it.food_name}
                </AppText>
                <AppText variant="labelM" muted tabular>
                  {Math.round(it.grams)} g · {Math.round(it.calories)} kcal
                </AppText>
              </View>
            </View>
          ))}
          <AppText variant="bodyStrong" tabular style={{ marginTop: Spacing.sm }}>
            {kcal.toLocaleString()} kcal in total
          </AppText>
        </View>
        <View style={styles.buttons}>
          <Button
            title={editing ? 'Save changes' : 'Save meal'}
            onPress={save}
            loading={saving}
            disabled={!items.length}
          />
          {editing ? <Button title="Delete saved meal" variant="ghost" onPress={remove} /> : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  buttons: { gap: Spacing.sm, marginTop: Spacing.xl },
});
