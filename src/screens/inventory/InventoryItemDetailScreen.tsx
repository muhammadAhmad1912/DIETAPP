import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { PhotoField } from '@/components/foods/PhotoField';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useInventory } from '@/contexts/InventoryContext';
import { ExpiryField } from '@/components/pantry/ExpiryField';
import { commitPhoto } from '@/services/photos/foodPhotos';
import { defaultLowAt } from '@/services/supabase/inventory';
import { useTheme } from '@/contexts/ThemeContext';
import { Spacing } from '@/theme/tokens';
import type { RootStackParamList } from '@/types/navigation';

/** Units measured by weight/volume; for anything else ask the weight of one. */
const WEIGHT_UNITS = ['g', 'gr', 'gram', 'grams', 'kg', 'ml', 'l', 'ltr', 'litre', 'liter', 'oz', 'lb'];

export function InventoryItemDetailScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'InventoryItemDetail'>>();
  const { items, updateItem, removeItem } = useInventory();
  const item = useMemo(
    () => items.find((i) => i.id === route.params.itemId) ?? null,
    [items, route.params.itemId],
  );

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [unitSize, setUnitSize] = useState('');
  const [lowAt, setLowAt] = useState('');
  const [expiry, setExpiry] = useState<string | null>(null);
  const [category, setCategory] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [serving, setServing] = useState('100');
  const [photo, setPhoto] = useState<string | null | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    setName(item.name);
    setBrand(item.brand ?? '');
    setBarcode(item.barcode ?? '');
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setUnitSize(item.unit_size_g != null ? String(item.unit_size_g) : '');
    setLowAt(item.low_at != null ? String(item.low_at) : '');
    setExpiry(item.expiry_date ?? null);
    setCategory(item.category ?? '');
    setCalories(item.calories != null ? String(item.calories) : '');
    setProtein(item.protein_g != null ? String(item.protein_g) : '');
    setCarbs(item.carbs_g != null ? String(item.carbs_g) : '');
    setFat(item.fat_g != null ? String(item.fat_g) : '');
    setServing(item.serving_size_g != null ? String(item.serving_size_g) : '100');
  }, [item]);

  if (!item) {
    return (
      <Screen>
        <AppText>Item not found.</AppText>
      </Screen>
    );
  }

  const save = async () => {
    if (!name.trim()) {
      Alert.alert('Name required');
      return;
    }
    setSaving(true);
    try {
      await updateItem(item.id, {
        name: name.trim(),
        brand: brand.trim() || null,
        barcode: barcode.trim() || null,
        quantity: Number(quantity) || 0,
        unit: unit.trim() || 'pcs',
        category: category.trim() || null,
        calories: calories ? Number(calories) : null,
        protein_g: protein ? Number(protein) : null,
        carbs_g: carbs ? Number(carbs) : null,
        fat_g: fat ? Number(fat) : null,
        serving_size_g: serving ? Number(serving) : null,
        unit_size_g: Number(unitSize) > 0 ? Number(unitSize) : null,
        low_at: lowAt.trim() !== '' && Number(lowAt) >= 0 ? Number(lowAt) : null,
        expiry_date: expiry,
      });
      await commitPhoto(photo, { name: name.trim(), brand: brand.trim() || null }, item).catch(() =>
        Alert.alert('Saved without the photo', 'Open the food to add the photo again.'),
      );
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert('Delete food?', item.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await removeItem(item.id);
          navigation.goBack();
        },
      },
    ]);
  };

  return (
    <Screen
      scroll
      footer={
        <>
          <Button
            title="Delete"
            variant="danger"
            accessibilityLabel="Delete food"
            disabled={saving}
            style={styles.delete}
            onPress={confirmDelete}
          />
          <Button title="Save changes" onPress={save} loading={saving} style={styles.save} />
        </>
      }
    >
      <AppText variant="titleL">Edit food</AppText>
      <AppText muted style={{ marginBottom: Spacing.md }}>
        Source: {item.source}
      </AppText>

      <Card tint={colors.cardCalories} style={styles.section}>
        <AppText variant="titleM">Details</AppText>
        <PhotoField food={item} draft={photo} onChange={setPhoto} fallbackUrl={item.image_url} />
        <Input label="Name" value={name} onChangeText={setName} />
        <Input label="Brand" value={brand} onChangeText={setBrand} />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Input
              label="Quantity"
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input label="Unit" value={unit} onChangeText={setUnit} />
          </View>
        </View>
        {!WEIGHT_UNITS.includes(unit.trim().toLowerCase()) ? (
          <Input
            label={`Weight of one ${unit.trim() || 'pcs'} (g)`}
            placeholder="e.g. 50 for one egg"
            value={unitSize}
            onChangeText={setUnitSize}
            keyboardType="decimal-pad"
          />
        ) : null}
        <Input
          label={`Warn me when down to (${unit.trim() || 'pcs'})`}
          placeholder={`${defaultLowAt({ unit: unit.trim() || 'pcs', unit_size_g: Number(unitSize) > 0 ? Number(unitSize) : null })} (default)`}
          value={lowAt}
          onChangeText={setLowAt}
          keyboardType="decimal-pad"
        />
        <ExpiryField value={expiry} name={name} category={category} onChange={setExpiry} />
        <Input label="Category" value={category} onChangeText={setCategory} />
        <Input
          label="Barcode"
          value={barcode}
          onChangeText={setBarcode}
          keyboardType="number-pad"
        />
      </Card>

      <Card tint={colors.cardProtein} style={styles.section}>
        <AppText variant="titleM">Nutrition (per serving)</AppText>
        <Input
          label="Serving size"
          value={serving}
          onChangeText={setServing}
          keyboardType="decimal-pad"
          suffix="g"
          tint={colors.surface}
        />
        <Input
          label="Calories"
          value={calories}
          onChangeText={setCalories}
          keyboardType="decimal-pad"
          suffix="kcal"
          tint={colors.cardCalories}
        />
        <Input
          label="Protein"
          value={protein}
          onChangeText={setProtein}
          keyboardType="decimal-pad"
          suffix="g"
          tint={colors.cardProtein}
        />
        <Input
          label="Carbs"
          value={carbs}
          onChangeText={setCarbs}
          keyboardType="decimal-pad"
          suffix="g"
          tint={colors.cardCarbs}
        />
        <Input
          label="Fat"
          value={fat}
          onChangeText={setFat}
          keyboardType="decimal-pad"
          suffix="g"
          tint={colors.cardFat}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm, marginBottom: Spacing.md },
  row: { flexDirection: 'row', gap: Spacing.sm },
  delete: { flex: 1, paddingHorizontal: Spacing.sm },
  save: { flex: 2 },
});
