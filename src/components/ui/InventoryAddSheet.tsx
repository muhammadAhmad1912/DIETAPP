import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, PencilLine, ReceiptText, ScanBarcode, type LucideIcon } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { useTheme } from '@/contexts/ThemeContext';
import { Gutter, Spacing } from '@/theme/tokens';

interface InventoryAddSheetProps {
  visible: boolean;
  onClose: () => void;
  onAddManual: () => void;
  onScanBarcode: () => void;
  onScanReceipt?: () => void;
}

/** Bottom sheet: add to pantry by barcode (fast) or by hand. */
export function InventoryAddSheet({
  visible,
  onClose,
  onAddManual,
  onScanBarcode,
  onScanReceipt,
}: InventoryAddSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const options: Array<{ title: string; sub: string; icon: LucideIcon; tint: string; onPress: () => void }> = [
    {
      title: 'Scan a barcode',
      sub: 'Nutrition fills in automatically',
      icon: ScanBarcode,
      tint: colors.water,
      onPress: onScanBarcode,
    },
    {
      title: 'Add by hand',
      sub: 'Name, quantity and macros',
      icon: PencilLine,
      tint: colors.carbs,
      onPress: onAddManual,
    },
    ...(onScanReceipt
      ? [
          {
            title: 'Scan a receipt',
            sub: 'Add a whole shop at once',
            icon: ReceiptText,
            tint: colors.protein,
            onPress: onScanReceipt,
          },
        ]
      : []),
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.sm,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <AppText variant="titleL" style={{ marginBottom: Spacing.md }}>
            Add to pantry
          </AppText>
          {options.map((o, i) => (
            <View key={o.title}>
              {i > 0 ? <Hairline style={{ marginLeft: 62 }} /> : null}
              <Pressable
                onPress={o.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={[styles.iconWrap, { backgroundColor: `${o.tint}24` }]}>
                  <o.icon size={21} color={o.tint} strokeWidth={2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="bodyL">{o.title}</AppText>
                  <AppText variant="labelS" faint>
                    {o.sub}
                  </AppText>
                </View>
                <ChevronRight size={18} color={colors.textTertiary} />
              </Pressable>
            </View>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: Gutter,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: Spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14 },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
