import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/contexts/ThemeContext';
import { formatAmount, restockChoices } from '@/services/supabase/inventory';
import { Gutter, Spacing } from '@/theme/tokens';
import type { InventoryItem } from '@/types/database';

/** "I bought it": add an amount back to a pantry item. */
export function RestockSheet({
  item,
  onClose,
  onRestock,
}: {
  item: InventoryItem | null;
  onClose: () => void;
  onRestock: (item: InventoryItem, amount: number) => Promise<void> | void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const choices = item ? restockChoices(item) : [];

  useEffect(() => {
    if (item) setText(String(restockChoices(item)[0]));
  }, [item]);

  const amount = Number(text.replace(',', '.'));
  const valid = Number.isFinite(amount) && amount > 0;

  const save = async () => {
    if (!item || !valid) return;
    setSaving(true);
    try {
      await onRestock(item, Math.round(amount * 100) / 100);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={item != null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheet,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.sm },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            {item ? (
              <>
                <AppText variant="titleL">Bought {item.name}?</AppText>
                <AppText variant="body" muted style={{ marginTop: 4 }}>
                  You have {formatAmount(Number(item.quantity), item.unit)}. How much did you add?
                </AppText>

                <View style={styles.chips}>
                  {choices.map((c) => {
                    const active = Number(text) === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => setText(String(c))}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.chip,
                          { backgroundColor: active ? colors.ink : colors.surface },
                        ]}
                      >
                        <AppText variant="labelM" color={active ? colors.onInk : colors.text}>
                          +{formatAmount(c, item.unit)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.field, { backgroundColor: colors.surface }]}>
                  <TextInput
                    value={text}
                    onChangeText={setText}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                    accessibilityLabel={`Amount of ${item.name} bought`}
                    style={[styles.input, { color: colors.text }]}
                  />
                  <AppText variant="body" muted>
                    {item.unit}
                  </AppText>
                </View>

                <Button
                  title={valid ? `Add ${formatAmount(amount, item.unit)}` : 'Enter an amount'}
                  variant="accent"
                  disabled={!valid}
                  loading={saving}
                  onPress={() => void save()}
                  style={{ marginTop: Spacing.md }}
                />
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: Gutter, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: Spacing.md },
  chips: { flexDirection: 'row', gap: 8, marginTop: Spacing.md },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 18, justifyContent: 'center' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 52,
    borderRadius: 16,
    paddingHorizontal: 16,
    marginTop: Spacing.md,
  },
  input: { flex: 1, fontSize: 20, fontWeight: '600' },
});
