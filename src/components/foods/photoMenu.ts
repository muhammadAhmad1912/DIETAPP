import { Alert, Linking, Platform } from 'react-native';
import {
  hasFoodPhoto,
  pickPhoto,
  pickPlatePhoto,
  removeFoodPhoto,
  saveFoodPhoto,
  type PlatePhoto,
} from '@/services/photos/foodPhotos';
import type { PhotoFood } from '@/utils/foodPhotos';

function cameraOff() {
  Alert.alert('Camera is off', 'Allow the camera in Settings to take food photos.', [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open Settings', onPress: () => void Linking.openSettings() },
  ]);
}

/** A photo of the whole plate, for the AI to read. */
export function askForPlatePhoto(onPick: (photo: PlatePhoto) => void) {
  const pick = async (from: 'camera' | 'library') => {
    try {
      const photo = await pickPlatePhoto(from);
      if (photo === 'denied') cameraOff();
      else if (photo) onPick(photo);
    } catch {
      Alert.alert('Could not use that photo', 'Please try again.');
    }
  };
  Alert.alert(
    'Photo of your food',
    'Google’s AI reads the photo. This app doesn’t keep it. Leave out faces and cards.',
    [
      { text: 'Take photo', onPress: () => void pick('camera') },
      { text: 'Choose from Photos', onPress: () => void pick('library') },
      ...(Platform.OS === 'ios' ? [{ text: 'Cancel', style: 'cancel' as const }] : []),
    ],
    { cancelable: true },
  );
}

/** Take, choose or remove. Calls back with a temporary photo, or null for remove. */
export function askForPhoto(
  title: string,
  hasPhoto: boolean,
  onChange: (uri: string | null) => void | Promise<void>,
) {
  const failed = () => Alert.alert('Could not save the photo', 'Please try again.');
  const pick = async (from: 'camera' | 'library') => {
    try {
      const uri = await pickPhoto(from);
      if (uri === 'denied') {
        cameraOff();
      } else if (uri) await onChange(uri);
    } catch {
      failed();
    }
  };
  const remove = async () => {
    try {
      await onChange(null);
    } catch {
      failed();
    }
  };
  Alert.alert(
    title,
    'Photos stay on this phone.',
    [
      { text: 'Take photo', onPress: () => void pick('camera') },
      { text: 'Choose from Photos', onPress: () => void pick('library') },
      ...(hasPhoto
        ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: () => void remove() }]
        : []),
      // Android shows three buttons at most; tapping outside cancels there.
      ...(Platform.OS === 'ios' ? [{ text: 'Cancel', style: 'cancel' as const }] : []),
    ],
    { cancelable: true },
  );
}

/** Same menu, saved straight away (used from food lists). */
export function editFoodPhoto(food: PhotoFood) {
  askForPhoto(food.name, hasFoodPhoto(food), (uri) =>
    uri ? saveFoodPhoto(food, uri) : removeFoodPhoto(food),
  );
}
