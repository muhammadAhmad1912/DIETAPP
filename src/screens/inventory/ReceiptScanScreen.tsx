import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Check, Minus, Plus, ReceiptText, X } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { showToast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { useInventory } from '@/contexts/InventoryContext';
import { useTheme } from '@/contexts/ThemeContext';
import { AiError, aiService } from '@/services/ai';
import { localRepo } from '@/services/local/repository';
import {
  discardPlatePhoto,
  pickReceiptPhoto,
  receiptFromCamera,
  type PlatePhoto,
} from '@/services/photos/foodPhotos';
import { usePresets } from '@/services/presets/presets';
import { addReceiptToPantry, getShoppingList, toBuy } from '@/services/shopping/shopping';
import {
  formatAmount,
  gramsPerUnit,
  matchPantryItem,
  stepFor,
  usualAmount,
} from '@/services/supabase/inventory';
import { Gutter, Spacing } from '@/theme/tokens';
import { receiptRows, settledRow, type ReceiptRow } from '@/utils/receipt';

const EASE = Easing.out(Easing.cubic);
const SMOOTH = LinearTransition.duration(240).easing(EASE);
const UNITS = ['pcs', 'pack', 'g', 'kg', 'ml', 'L'];

type Line = ReceiptRow & { key: string };

type Stage = 'camera' | 'reading' | 'review';

let keySeq = 0;
const nextKey = () => `l${++keySeq}`;

const GROUPS: ReadonlyArray<{ group: Line['group']; title: string }> = [
  { group: 'bought', title: 'On your receipt' },
  { group: 'cook', title: 'For cooking · tick to add' },
  { group: 'list', title: 'From your shopping list' },
  { group: 'typed', title: 'Also bought' },
];

/** A row that didn't come from the receipt photo. */
const plainRow = (r: Pick<ReceiptRow, 'name' | 'quantity' | 'unit' | 'on' | 'group'> & Partial<ReceiptRow>): Line => ({
  key: nextKey(),
  original: r.name,
  printed: '',
  unit_size_g: null,
  food: null,
  grocery_id: null,
  pantry_item_id: null,
  listOnly: false,
  ...r,
});

/**
 * Receipt scanning: photograph a receipt, check the list the AI read, add it
 * all to the pantry (ticking matching things off the shopping list). Nothing
 * is saved until the button is tapped, and the photo is deleted once read.
 */
export function ReceiptScanScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { items: pantry, refresh } = useInventory();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [stage, setStage] = useState<Stage>('camera');
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const { rows: presets } = usePresets();

  const startReview = async (photo: PlatePhoto | null) => {
    setStage('reading');
    setNote(null);
    setFailed(false);
    let read: Line[] = [];
    const waiting = toBuy(await getShoppingList());
    if (photo) {
      try {
        const { items, left } = await aiService.readReceipt(photo.base64);
        read = receiptRows(
          items,
          { list: waiting, pantry, mine: await localRepo.getFoods(), presets },
          { gramsPerUnit, usualAmount },
        ).map((r) => ({ ...r, key: nextKey() }));
        setNote(
          `Untick what you don’t want and fix any amounts.${
            left != null ? ` ${left} receipt ${left === 1 ? 'scan' : 'scans'} left today.` : ''
          }`,
        );
      } catch (e) {
        setNote(e instanceof AiError ? e.message : 'That photo couldn’t be read. Type what you bought below.');
        setFailed(true);
      } finally {
        discardPlatePhoto(photo);
      }
    }
    // Things on your shopping list that weren't on the receipt.
    const found = new Set(read.map((r) => r.grocery_id));
    const rest = waiting
      .filter((g) => !found.has(g.id))
      .map((g) =>
        plainRow({
          name: g.name,
          quantity: g.quantity && g.quantity > 0 ? g.quantity : g.total_grams > 0 ? Math.round(g.total_grams) : 1,
          unit: g.unit ?? (g.total_grams > 0 && !g.quantity ? 'g' : 'pcs'),
          on: false,
          group: 'list',
          grocery_id: g.id,
          pantry_item_id: g.pantry_item_id ?? null,
        }),
      );
    // Keep anything typed before trying another photo.
    setLines((old) => [...read, ...rest, ...old.filter((l) => l.group === 'typed')]);
    setStage('review');
  };

  /** One photo at a time, so a double tap can't use two scans. */
  const working = useRef(false);
  const readPhoto = async (get: () => Promise<PlatePhoto | null>) => {
    if (working.current) return;
    working.current = true;
    try {
      const photo = await get();
      if (photo) await startReview(photo);
    } catch {
      setStage('camera');
      Alert.alert('Could not use that photo', 'Please try again.');
    } finally {
      working.current = false;
    }
  };

  const takePhoto = () =>
    readPhoto(async () => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const shot = await camera.current?.takePictureAsync({ quality: 0.8, shutterSound: false });
      if (!shot) return null;
      setStage('reading');
      return receiptFromCamera(shot);
    });

  const addLine = () => {
    const name = draft.trim();
    if (!name) return;
    const p = matchPantryItem(pantry, { name });
    setLines((ls) => [
      ...ls,
      plainRow({
        name,
        quantity: p ? usualAmount(p) : 1,
        unit: p?.unit ?? 'pcs',
        on: true,
        group: 'typed',
        pantry_item_id: p?.id ?? null,
      }),
    ]);
    setDraft('');
    void Haptics.selectionAsync();
  };

  const patch = (key: string, p: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  const chosen = lines.filter((l) => l.on && l.name.trim() && l.quantity > 0);
  const forPantry = chosen.filter((l) => !settledRow(l).listOnly).length;

  const save = async () => {
    if (!user || !chosen.length) return;
    setSaving(true);
    try {
      const { stocked, ticked } = await addReceiptToPantry(chosen.map(settledRow), user.id);
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        message: stocked
          ? `Added ${stocked} ${stocked === 1 ? 'thing' : 'things'} to your pantry`
          : `Ticked ${ticked} off your shopping list`,
        duration: 3000,
      });
      navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  if (stage === 'camera') {
    if (!permission) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
    if (!permission.granted) {
      return (
        <SafeAreaView edges={['bottom']} style={[styles.center, { backgroundColor: colors.background }]}>
          <ReceiptText size={36} color={colors.textSecondary} strokeWidth={1.8} />
          <AppText variant="titleM" style={{ textAlign: 'center' }}>
            Allow the camera to scan receipts
          </AppText>
          <AppText variant="body" muted style={{ textAlign: 'center' }}>
            Google’s AI reads the photo. This app doesn’t keep it.
          </AppText>
          <Button title="Allow camera" variant="accent" onPress={() => void requestPermission()} />
          <Button
            title="Choose from Photos"
            variant="secondary"
            onPress={() => void readPhoto(pickReceiptPhoto)}
          />
          <Button title="Type it instead" variant="ghost" onPress={() => void startReview(null)} />
        </SafeAreaView>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
        <View style={[styles.cameraHint, { top: insets.top + 64 }]}>
          <AppText variant="bodyStrong" color="#FFFFFF" style={{ textAlign: 'center' }}>
            Fit the whole receipt in the frame
          </AppText>
          <AppText variant="labelS" color="#FFFFFF" style={{ textAlign: 'center', marginTop: 2 }}>
            Google’s AI reads it. This app doesn’t keep the photo. Cover names and card details.
          </AppText>
        </View>
        <View style={[styles.cameraBar, { paddingBottom: insets.bottom + Spacing.lg }]}>
          <Pressable
            onPress={() => void startReview(null)}
            hitSlop={10}
            accessibilityRole="button"
            style={styles.cameraSide}
          >
            <AppText variant="labelM" color="#FFFFFF">
              Type it instead
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => void takePhoto()}
            accessibilityRole="button"
            accessibilityLabel="Take a photo of the receipt"
            style={styles.shutter}
          >
            <View style={styles.shutterInner} />
          </Pressable>
          <Pressable
            onPress={() => void readPhoto(pickReceiptPhoto)}
            hitSlop={10}
            accessibilityRole="button"
            style={[styles.cameraSide, { alignItems: 'flex-end' }]}
          >
            <AppText variant="labelM" color="#FFFFFF">
              From Photos
            </AppText>
          </Pressable>
        </View>
      </View>
    );
  }

  if (stage === 'reading') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
        <AppText variant="bodyStrong">Reading your receipt</AppText>
        <AppText variant="body" muted style={{ textAlign: 'center' }}>
          A long one can take up to a minute.
        </AppText>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 44}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: Gutter, paddingBottom: 140 + insets.bottom }}
      >
        <AppText variant="titleL" accessibilityRole="header">
          What did you buy?
        </AppText>
        {note ? (
          <Animated.View entering={FadeIn.duration(200)} style={[styles.note, { backgroundColor: colors.surface }]}>
            <AppText variant="labelM" muted>
              {note}
            </AppText>
            {failed ? (
              <Pressable
                onPress={() => setStage('camera')}
                hitSlop={8}
                accessibilityRole="button"
                style={{ marginTop: 8, alignSelf: 'flex-start' }}
              >
                <AppText variant="labelM" color={colors.primary}>
                  Try another photo
                </AppText>
              </Pressable>
            ) : null}
          </Animated.View>
        ) : (
          <AppText variant="body" muted style={{ marginTop: 4 }}>
            Tick what you bought and fix any amounts.
          </AppText>
        )}

        {GROUPS.map(({ group, title }) => {
          const rows = lines.filter((l) => l.group === group);
          return rows.length ? (
            <View key={group}>
              <AppText variant="overline" muted style={styles.label}>
                {title}
              </AppText>
              {rows.map((l, i) => (
                <Animated.View
                  key={l.key}
                  layout={SMOOTH}
                  entering={FadeIn.duration(180)}
                  exiting={FadeOut.duration(150)}
                >
                  {i > 0 ? <Hairline style={{ marginLeft: 44 }} /> : null}
                  <LineRow
                    line={l}
                    onToggle={() => {
                      void Haptics.selectionAsync();
                      patch(l.key, { on: !l.on });
                    }}
                    onName={(name) => patch(l.key, { name })}
                    onStep={(dir) => {
                      const s = stepFor({ unit: l.unit }, l.quantity);
                      patch(l.key, { quantity: Math.max(s, Math.round((l.quantity + dir * s) * 100) / 100), on: true });
                    }}
                    onUnit={() => {
                      const next = UNITS[(UNITS.indexOf(l.unit) + 1) % UNITS.length] ?? 'pcs';
                      const quantity = next === 'g' || next === 'ml' ? Math.max(50, l.quantity) : l.quantity;
                      patch(l.key, { unit: next, quantity });
                    }}
                    onRemove={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  />
                </Animated.View>
              ))}
            </View>
          ) : null;
        })}

        <View style={[styles.addField, { backgroundColor: colors.surface }]}>
          <Plus size={18} color={colors.textTertiary} strokeWidth={2.2} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={addLine}
            placeholder="Add something else"
            placeholderTextColor={colors.textTertiary}
            returnKeyType="done"
            blurOnSubmit={false}
            accessibilityLabel="Add an item from the receipt"
            style={[styles.addInput, { color: colors.text }]}
          />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.md, backgroundColor: colors.background }]}>
        <Button
          title={
            !chosen.length
              ? 'Tick what you bought'
              : forPantry
                ? `Add ${forPantry} to pantry`
                : `Tick ${chosen.length} off your list`
          }
          variant="accent"
          disabled={!chosen.length || saving}
          loading={saving}
          onPress={() => void save()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function LineRow({
  line,
  onToggle,
  onName,
  onStep,
  onUnit,
  onRemove,
}: {
  line: Line;
  onToggle: () => void;
  onName: (name: string) => void;
  onStep: (dir: 1 | -1) => void;
  onUnit: () => void;
  onRemove: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onToggle}
        hitSlop={10}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: line.on }}
        accessibilityLabel={`Bought ${line.name}`}
        style={[
          styles.check,
          { backgroundColor: line.on ? colors.ink : 'transparent', borderColor: line.on ? colors.ink : colors.border },
        ]}
      >
        {line.on ? <Check size={14} color={colors.onInk} strokeWidth={3} /> : null}
      </Pressable>
      <View style={{ flex: 1 }}>
        <TextInput
          value={line.name}
          onChangeText={onName}
          accessibilityLabel="Item name"
          style={[styles.nameInput, { color: line.on ? colors.text : colors.textSecondary }]}
        />
        {line.listOnly ? (
          <AppText variant="labelS" color={colors.primary} numberOfLines={1}>
            Ticks it off your list only
          </AppText>
        ) : null}
        {line.printed ? (
          <AppText variant="labelS" faint numberOfLines={1}>
            {line.printed}
          </AppText>
        ) : null}
      </View>
      <View style={[styles.stepper, { backgroundColor: colors.surface }]}>
        <Pressable onPress={() => onStep(-1)} style={styles.stepBtn} hitSlop={4} accessibilityLabel={`Less ${line.name}`}>
          <Minus size={14} color={colors.text} strokeWidth={2.4} />
        </Pressable>
        <Pressable onPress={onUnit} accessibilityRole="button" accessibilityLabel="Change unit">
          <AppText variant="labelM" tabular style={styles.stepValue}>
            {formatAmount(line.quantity, line.unit)}
          </AppText>
        </Pressable>
        <Pressable onPress={() => onStep(1)} style={styles.stepBtn} hitSlop={4} accessibilityLabel={`More ${line.name}`}>
          <Plus size={14} color={colors.text} strokeWidth={2.4} />
        </Pressable>
      </View>
      {line.group === 'list' ? null : (
        <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel={`Remove ${line.name}`}>
          <X size={16} color={colors.textTertiary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: Gutter },
  cameraHint: {
    position: 'absolute',
    left: Gutter,
    right: Gutter,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  cameraBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Gutter,
    paddingTop: Spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  cameraSide: { width: 104 },
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#FFFFFF' },
  note: { marginTop: Spacing.sm, padding: 12, borderRadius: 14 },
  label: { marginTop: Spacing.lg, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  nameInput: { fontSize: 16, paddingVertical: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 32, borderRadius: 16 },
  stepBtn: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 50, textAlign: 'center' },
  addField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    marginTop: Spacing.lg,
  },
  addInput: { flex: 1, fontSize: 16, paddingVertical: 0 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: Gutter, paddingTop: Spacing.sm },
});
