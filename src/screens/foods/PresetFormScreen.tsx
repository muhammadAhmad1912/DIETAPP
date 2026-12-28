import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PhotoField } from '@/components/foods/PhotoField';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { useAppData } from '@/contexts/AppDataContext';
import { commitPhoto } from '@/services/photos/foodPhotos';
import { Spacing } from '@/theme/tokens';
import type { RootStackParamList } from '@/types/navigation';
import { MY_PRESET, parsePresetForm } from '@/utils/presets';

const show = (n: number | undefined) => (n == null ? '' : String(n));

/** Add, change or delete one of your own presets. */
export function PresetFormScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'PresetForm'>>();
  const { myPresets, savePreset, deleteFood } = useAppData();
  const editing = params?.foodId ? myPresets.find((f) => f.id === params.foodId) : undefined;

  const [form, setForm] = useState({
    name: editing?.name ?? params?.name ?? '',
    grams: show(editing?.serving_size_g),
    calories: show(editing?.calories),
    protein: show(editing?.protein_g),
    carbs: show(editing?.carbs_g),
    fat: show(editing?.fat_g),
  });
  const [photo, setPhoto] = useState<string | null | undefined>();
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const parsed = parsePresetForm(form);
  const errors = tried ? parsed.errors : {};

  const field = (key: keyof typeof form, label: string, suffix: string, placeholder = '0') => (
    <View style={{ flex: 1 }}>
      <Input
        label={label}
        value={form[key]}
        onChangeText={(t) => setForm((f) => ({ ...f, [key]: t }))}
        keyboardType="decimal-pad"
        suffix={suffix}
        placeholder={placeholder}
        error={errors[key]}
        maxLength={6}
      />
    </View>
  );

  const save = async () => {
    setTried(true);
    if (!parsed.values) return;
    setSaving(true);
    try {
      await savePreset({ ...parsed.values, id: editing?.id });
    } catch {
      setSaving(false);
      Alert.alert('Could not save', 'Please try again.');
      return;
    }
    await commitPhoto(photo, { name: parsed.values.name, brand: MY_PRESET }, editing).catch(() =>
      Alert.alert('Saved without the photo', 'Hold the preset to add the photo again.'),
    );
    navigation.goBack();
  };

  const remove = () => {
    if (!editing) return;
    Alert.alert(`Delete ${editing.name}?`, 'Meals you already logged stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteFood(editing.id).then(() => navigation.goBack()),
      },
    ]);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll>
        <AppText variant="titleL">{editing ? 'Edit preset' : 'Add a preset'}</AppText>
        <AppText muted style={{ marginBottom: Spacing.md }}>
          Fill this in for one serving. Only you can see it.
        </AppText>
        <View style={styles.form}>
          <PhotoField
            food={{ name: editing?.name ?? '', brand: MY_PRESET }}
            draft={photo}
            onChange={setPhoto}
          />
          <Input
            label="Name"
            placeholder={`e.g. Mum's biryani`}
            value={form.name}
            onChangeText={(name) => setForm((f) => ({ ...f, name }))}
            error={errors.name}
            maxLength={80}
            autoFocus={!editing && !form.name}
          />
          <View style={styles.row}>
            {field('calories', 'Calories', 'kcal', parsed.fromMacros ? String(parsed.fromMacros) : '0')}
            {field('grams', 'Serving weight', 'g', 'Optional')}
          </View>
          <View style={styles.row}>
            {field('protein', 'Protein', 'g')}
            {field('carbs', 'Carbs', 'g')}
            {field('fat', 'Fat', 'g')}
          </View>
          <AppText variant="labelS" faint>
            Leave calories empty to work them out from protein, carbs and fat. Without a weight, one
            serving counts as 100 g.
          </AppText>
          <Button title={editing ? 'Save changes' : `Save to ${MY_PRESET}s`} onPress={save} loading={saving} />
          {editing ? <Button title="Delete preset" variant="ghost" onPress={remove} /> : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.md },
  row: { flexDirection: 'row', gap: 10 },
});
