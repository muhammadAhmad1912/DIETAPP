/**
 * "Running low" follow-up after logging food: a popup offering to add the
 * items to the grocery list, and an evening phone reminder if not now.
 */
import { Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import { addManualGroceryItems, getGroceryList } from '@/services/grocery/groceryList';
import { requestNotificationPermissions } from '@/services/notifications/notifications';
import { formatAmount, type PantryChange } from '@/services/supabase/inventory';

export const LOW_STOCK_NOTIFICATION_ID = 'pantry-low';

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Items already waiting (unticked) on the grocery list are left out. */
async function notOnGroceryList(changes: PantryChange[]): Promise<PantryChange[]> {
  const list = await getGroceryList();
  const waiting = new Set(
    (list?.items ?? []).filter((i) => !i.checked).map((i) => i.name.trim().toLowerCase()),
  );
  return changes.filter((c) => !waiting.has(c.name.trim().toLowerCase()));
}

/** Next 6 pm (or tomorrow 10 am if it's already evening). */
function reminderTime(now = new Date()): Date {
  const at = new Date(now);
  at.setHours(18, 0, 0, 0);
  if (at.getTime() - now.getTime() >= 30 * 60 * 1000) return at;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  return tomorrow;
}

export async function scheduleLowStockReminder(names: string[]) {
  if (!names.length) return;
  const granted = await requestNotificationPermissions();
  if (!granted) return;
  await Notifications.cancelScheduledNotificationAsync(LOW_STOCK_NOTIFICATION_ID).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: LOW_STOCK_NOTIFICATION_ID,
    content: {
      title: 'Running low',
      body: `${joinNames(names)} ${names.length === 1 ? 'is' : 'are'} running low. Add to your grocery list?`,
      data: { type: 'pantry-low' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderTime() },
  });
}

export async function cancelLowStockReminder() {
  await Notifications.cancelScheduledNotificationAsync(LOW_STOCK_NOTIFICATION_ID).catch(() => {});
}

/** Call after food was taken from the pantry. */
export async function promptLowStock(changes: PantryChange[]): Promise<void> {
  const low = await notOnGroceryList(changes.filter((c) => c.becameLow));
  if (!low.length) return;
  const names = low.map((c) => c.name);
  const lines = low
    .map((c) => `• ${c.name}: ${c.left > 0 ? `${formatAmount(c.left, c.unit)} left` : 'all gone'}`)
    .join('\n');
  const title = low.length === 1 ? `${names[0]} is running low` : 'Running low';

  Alert.alert(title, `${lines}\n\nAdd ${low.length === 1 ? 'it' : 'them'} to your grocery list?`, [
    {
      text: 'Not now',
      style: 'cancel',
      onPress: () => void scheduleLowStockReminder(names),
    },
    {
      text: 'Add to grocery list',
      onPress: async () => {
        await addManualGroceryItems(names.map((name) => ({ name, note: 'Running low' })));
        await cancelLowStockReminder();
      },
    },
  ]);
}
