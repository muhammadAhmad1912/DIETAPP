import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { PhotoField } from '@/components/foods/PhotoField';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon, Icons } from '@/components/ui/Icon';
import { useInventory } from '@/contexts/InventoryContext';
import { commitPhoto } from '@/services/photos/foodPhotos';
import { defaultLowAt } from '@/services/supabase/inventory';
import { ExpiryField } from '@/components/pantry/ExpiryField';
import { suggestExpiry } from '@/services/pantry/expiry';
import { useTheme } from '@/contexts/ThemeContext';
import { Radius, Spacing } from '@/theme/tokens';
import type { RootStackParamList } from '@/types/navigation';

/** Units measured by weight/volume; for anything else ask the weight of one. */
const WEIGHT_UNITS = ['g', 'gr', 'gram', 'grams', 'kg', 'ml', 'l', 'ltr', 'litre', 'liter', 'oz', 'lb'];

export function AddInventoryItemScreen() {
  const { colors } = useTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'AddInventoryItem'>>();
  const { addItem } = useInventory();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(route.params?.barcode ?? '');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [unitSize, setUnitSize] = useState('');
  const [lowAt, setLowAt] = useState('');
  const [expiry, setExpiry] = useState<string | null>(null);
  const [expiryTouched, setExpiryTouched] = useState(false);
  const [category, setCategory] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [serving, setServing] = useState('100');
  const [photo, setPhoto] = useState<string | null | undefined>();
  const [loading, setLoading] = useState(false);
  // Fresh food gets its usual shelf life filled in until you pick a date.
  useEffect(() => {
    if (!expiryTouched) setExpiry(suggestExpiry(name, category));
  }, [name, category, expiryTouched]);

  const save = async () => {
    if (!name.trim()) {
      Alert.alert('Name required');
      return;
    }
    setLoading(true);
    try {
      await addItem({
        name: name.trim(),
        brand: brand.trim() || null,
        barcode: barcode.trim() || null,
        quantity: Number(quantity) || 1,
        unit: unit.trim() || 'pcs',
        category: category.trim() || null,
        calories: calories ? Number(calories) : null,
        protein_g: protein ? Number(protein) : null,
        carbs_g: carbs ? Number(carbs) : null,
        fat_g: fat ? Number(fat) : null,
        serving_size_g: serving ? Number(serving) : 100,
        unit_size_g: Number(unitSize) > 0 ? Number(unitSize) : null,
        low_at: lowAt.trim() !== '' && Number(lowAt) >= 0 ? Number(lowAt) : null,
        expiry_date: expiry,
        source: barcode.trim() ? 'barcode_manual' : 'manual',
      });
      await commitPhoto(photo, { name: name.trim(), brand: brand.trim() || null }).catch(() =>
        Alert.alert('Saved without the photo', 'Open the food to add the photo again.'),
      );
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.navigate('MainTabs');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not save');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <AppText variant="titleL">Add food</AppText>
      <AppText muted style={{ marginBottom: Spacing.md }}>
        Save to your inventory with optional nutrition info.
      </AppText>

      <Card tint={colors.cardCalories} style={styles.section}>
        <AppText variant="titleM">Details</AppText>
        <PhotoField food={{ name: '' }} draft={photo} onChange={setPhoto} />
        <Input label="Name" placeholder="e.g. Greek yogurt" value={name} onChangeText={setName} />
        <Input label="Brand" placeholder="Optional" value={brand} onChangeText={setBrand} />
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
            <Input label="Unit" value={unit} onChangeText={setUnit} placeholder="pcs" />
          </View>
        </View>
        {!WEIGHT_UNITS.includes(unit.trim().toLowerCase()) ? (
          <Input
            label={`Weight of one ${unit.trim() || 'pcs'} (g)`}
            placeholder="e.g. 400 for a 400 g can"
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
        <ExpiryField
          value={expiry}
          name={name}
          category={category}
          onChange={(d) => {
            setExpiryTouched(true);
            setExpiry(d);
          }}
        />
        <Input label="Category" placeholder="Optional" value={category} onChangeText={setCategory} />
        <View style={styles.barcodeRow}>
          <View style={{ flex: 1 }}>
            <Input
              label="Barcode"
              placeholder="Optional"
              value={barcode}
              onChangeText={setBarcode}
              keyboardType="number-pad"
            />
          </View>
          <Pressable
            onPress={() =>
              navigation.navigate('BarcodeScanner', { mode: 'inventory' })
            }
            style={[styles.scanBtn, { backgroundColor: colors.primary }]}
          >
            <Icon name={Icons.scan} size={22} color={colors.textInverse} />
          </Pressable>
        </View>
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

      <Button
        title="Save to inventory"
        onPress={save}
        loading={loading}
        style={{ marginTop: Spacing.md, marginBottom: Spacing.xl }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm, marginBottom: Spacing.md },
  row: { flexDirection: 'row', gap: Spacing.sm },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  scanBtn: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
  },
});
