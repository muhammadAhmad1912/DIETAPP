import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { File } from 'expo-file-system';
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
import { aiService } from '@/services/ai';
import { addReceiptToPantry, getShoppingList, toBuy } from '@/services/shopping/shopping';
import { formatAmount, matchPantryItem, stepFor, usualAmount } from '@/services/supabase/inventory';
import { Gutter, Spacing } from '@/theme/tokens';

const EASE = Easing.out(Easing.cubic);
const SMOOTH = LinearTransition.duration(240).easing(EASE);
const UNITS = ['pcs', 'pack', 'g', 'kg', 'ml', 'L'];

type Line = {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  on: boolean;
  fromList: boolean;
};

type Stage = 'camera' | 'reading' | 'review';

let keySeq = 0;
const nextKey = () => `l${++keySeq}`;

/** Delete the photo straight away: receipts aren't kept. */
function deletePhoto(uri: string | null) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Already gone (or never written): nothing to keep anyway.
  }
}

/**
 * Receipt scanning: take a photo, check the list, add it all to the pantry
 * (ticking matching things off the shopping list). Reading the receipt
 * automatically is an AI placeholder for now, so the list starts from what's
 * on your shopping list and you tick or type the rest.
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

  const startReview = async (photoUri: string | null) => {
    setStage('reading');
    let read: Line[] = [];
    let aiNote: string | null = null;
    if (photoUri) {
      try {
        const res = await aiService.readReceipt({ imageUri: photoUri });
        read = res.map((r) => ({
          key: nextKey(),
          name: r.name,
          quantity: r.quantity ?? 1,
          unit: r.unit ?? 'pcs',
          on: true,
          fromList: false,
        }));
      } catch {
        aiNote = 'Reading receipts automatically is coming soon. Tick what you bought and add anything else below.';
      } finally {
        deletePhoto(photoUri);
      }
    }
    // Things on your shopping list are the likely buys.
    const list = await getShoppingList();
    const fromList: Line[] = toBuy(list)
      .filter((g) => !read.some((r) => r.name.trim().toLowerCase() === g.name.trim().toLowerCase()))
      .map((g) => ({
        key: nextKey(),
        name: g.name,
        quantity: g.quantity && g.quantity > 0 ? g.quantity : g.total_grams > 0 ? Math.round(g.total_grams) : 1,
        unit: g.unit ?? (g.total_grams > 0 && !g.quantity ? 'g' : 'pcs'),
        on: false,
        fromList: true,
      }));
    setLines([...read, ...fromList]);
    setNote(aiNote);
    setStage('review');
  };

  const takePhoto = async () => {
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const photo = await camera.current?.takePictureAsync({ quality: 0.5, shutterSound: false });
      await startReview(photo?.uri ?? null);
    } catch {
      await startReview(null);
    }
  };


  const addLine = () => {
    const name = draft.trim();
    if (!name) return;
    const p = matchPantryItem(pantry, { name });
    setLines((ls) => [
      ...ls,
      {
        key: nextKey(),
        name,
        quantity: p ? usualAmount(p) : 1,
        unit: p?.unit ?? 'pcs',
        on: true,
        fromList: false,
      },
    ]);
    setDraft('');
    void Haptics.selectionAsync();
  };

  const patch = (key: string, p: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  const chosen = lines.filter((l) => l.on && l.name.trim() && l.quantity > 0);

  const save = async () => {
    if (!user || !chosen.length) return;
    setSaving(true);
    try {
      const n = await addReceiptToPantry(
        chosen.map((l) => ({ name: l.name, quantity: l.quantity, unit: l.unit })),
        user.id,
      );
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({ message: `Added ${n} ${n === 1 ? 'thing' : 'things'} to your pantry`, duration: 3000 });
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
            The photo is only used to read the receipt and is deleted straight after.
          </AppText>
          <Button title="Allow camera" variant="accent" onPress={() => void requestPermission()} />
          <Button title="Type it instead" variant="secondary" onPress={() => void startReview(null)} />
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
        </View>
        <View style={[styles.cameraBar, { paddingBottom: insets.bottom + Spacing.lg }]}>
          <Pressable onPress={() => void startReview(null)} hitSlop={10} accessibilityRole="button">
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
          <View style={{ width: 96 }} />
        </View>
      </View>
    );
  }

  if (stage === 'reading') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
        <AppText variant="body" muted>
          Reading your receipt…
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
          </Animated.View>
        ) : (
          <AppText variant="body" muted style={{ marginTop: 4 }}>
            Tick what you bought and fix any amounts.
          </AppText>
        )}

        {lines.some((l) => l.fromList) ? (
          <AppText variant="overline" muted style={styles.label}>
            From your shopping list
          </AppText>
        ) : null}
        {lines.map((l, i) => (
          <Animated.View key={l.key} layout={SMOOTH} entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)}>
            {i > 0 && l.fromList === lines[i - 1]!.fromList ? <Hairline style={{ marginLeft: 44 }} /> : null}
            {i > 0 && !l.fromList && lines[i - 1]!.fromList ? (
              <AppText variant="overline" muted style={styles.label}>
                Also bought
              </AppText>
            ) : null}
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
          title={chosen.length ? `Add ${chosen.length} to pantry` : 'Tick what you bought'}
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
      <TextInput
        value={line.name}
        onChangeText={onName}
        accessibilityLabel="Item name"
        style={[styles.nameInput, { color: line.on ? colors.text : colors.textSecondary }]}
      />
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
      {line.fromList ? null : (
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
  nameInput: { flex: 1, fontSize: 16, paddingVertical: 4 },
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
