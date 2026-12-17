import React, { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Plus } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { FluidFill } from '@/components/water/FluidFill';
import { useTheme } from '@/contexts/ThemeContext';
import { formatLitres } from '@/utils/water';

interface WaterVesselProps {
  currentMl: number;
  goalMl: number;
  onAdd: (amountMl: number) => void;
  /** Opens the full Water screen when the vessel itself is tapped. */
  onOpen?: () => void;
  amounts?: number[];
}

const HEIGHT = 156;

/** Compact hydration vessel for Today — a living water line plus quick-add chips. */
export function WaterVessel({
  currentMl,
  goalMl,
  onAdd,
  onOpen,
  amounts = [250, 500],
}: WaterVesselProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [sloshKey, setSloshKey] = useState(0);
  const ratio = goalMl > 0 ? currentMl / goalMl : 0;
  const pct = goalMl > 0 ? Math.round(ratio * 100) : 0;
  const remaining = Math.max(0, goalMl - currentMl);

  const add = (ml: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSloshKey((k) => k + 1);
    onAdd(ml);
  };

  return (
    <Pressable
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={`Water: ${currentMl} of ${goalMl} millilitres, ${pct} percent${onOpen ? '. Open hydration' : ''}`}
      style={[styles.vessel, { backgroundColor: colors.waterSoft }]}
    >
      <FluidFill width={width} height={HEIGHT} ratio={ratio} sloshKey={sloshKey} />

      <View style={styles.content} pointerEvents="box-none">
        <View pointerEvents="none">
          <AppText variant="displayL" tabular>
            {formatLitres(currentMl)}
          </AppText>
          <AppText variant="labelM" muted>
            {remaining > 0
              ? `${formatLitres(remaining)} to go · ${pct}%`
              : `Goal reached · ${pct}%`}
          </AppText>
        </View>
        <View style={styles.chips}>
          {amounts.map((ml) => (
            <PressableScale
              key={ml}
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel={`Add ${ml} millilitres of water`}
              onPress={() => add(ml)}
              style={[styles.chip, { backgroundColor: colors.surface }]}
            >
              <Plus size={15} color={colors.water} strokeWidth={2.4} />
              <AppText variant="labelM" tabular>
                {ml} ml
              </AppText>
            </PressableScale>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  vessel: { height: HEIGHT, borderRadius: 28, overflow: 'hidden' },
  content: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
  },
  chips: { gap: 8, alignItems: 'flex-end' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
});
