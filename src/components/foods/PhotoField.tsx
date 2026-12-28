import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Camera } from 'lucide-react-native';
import { askForPhoto } from '@/components/foods/photoMenu';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';
import { useFoodPhoto } from '@/services/photos/foodPhotos';
import type { PhotoFood } from '@/utils/foodPhotos';

/**
 * Photo picker for a form. Nothing is kept until the form is saved with
 * `commitPhoto(draft, …)`.
 */
export function PhotoField({
  food,
  draft,
  onChange,
  fallbackUrl,
}: {
  /** The food as saved now; an empty name while it's new. */
  food: PhotoFood;
  draft: string | null | undefined;
  onChange: (draft: string | null) => void;
  /** Product photo from the barcode, shown when there's no own photo. */
  fallbackUrl?: string | null;
}) {
  const { colors } = useTheme();
  const saved = useFoodPhoto(food);
  const own = draft === undefined ? saved : draft;
  const uri = own ?? fallbackUrl;
  return (
    <PressableScale
      onPress={() => askForPhoto(own ? 'Change photo' : 'Add a photo', own != null, onChange)}
      accessibilityRole="button"
      accessibilityLabel={own ? 'Change photo' : 'Add a photo'}
      style={styles.row}
    >
      <View style={[styles.box, { backgroundColor: colors.surface }]}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <Camera size={24} color={colors.textSecondary} strokeWidth={2} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong">{own ? 'Change photo' : 'Add a photo'}</AppText>
        <AppText variant="labelS" muted>
          Stays on this phone
        </AppText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  box: {
    width: 76,
    height: 76,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
