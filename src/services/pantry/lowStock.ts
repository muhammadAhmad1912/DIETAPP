/**
 * "Running low" follow-up after food leaves the pantry: a small toast with
 * "Add to list" (never a blocking popup), and an evening phone reminder
 * for anything not added.
 */
import * as Notifications from 'expo-notifications';
import { showToast } from '@/components/ui/Toast';
import { requestNotificationPermissions } from '@/services/notifications/notifications';
import { addToShopping, getShoppingList, toBuy } from '@/services/shopping/shopping';
import { formatAmount, type PantryChange } from '@/services/supabase/inventory';

export const LOW_STOCK_NOTIFICATION_ID = 'pantry-low';

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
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
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && !(await requestNotificationPermissions())) return;
  await Notifications.cancelScheduledNotificationAsync(LOW_STOCK_NOTIFICATION_ID).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: LOW_STOCK_NOTIFICATION_ID,
    content: {
      title: 'Running low',
      body: `${joinNames(names)} ${names.length === 1 ? 'is' : 'are'} running low. Add to your shopping list?`,
      data: { type: 'pantry-low' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderTime() },
  });
}

export async function cancelLowStockReminder() {
  await Notifications.cancelScheduledNotificationAsync(LOW_STOCK_NOTIFICATION_ID).catch(() => {});
}

/** Call after food was taken from the pantry. */
export async function promptLowStock(
  changes: PantryChange[],
  onAdded?: () => void,
): Promise<void> {
  const list = await getShoppingList();
  const waiting = new Set(toBuy(list).map((g) => g.name.trim().toLowerCase()));
  const low = changes.filter((c) => c.becameLow && !waiting.has(c.name.trim().toLowerCase()));
  if (!low.length) return;
  const names = low.map((c) => c.name);
  const first = low[0]!;
  const message =
    low.length === 1
      ? first.left > 0
        ? `Only ${formatAmount(first.left, first.unit)} of ${first.name} left. Add it to your shopping list?`
        : `You're out of ${first.name}. Add it to your shopping list?`
      : `${joinNames(names)} are running low. Add them to your shopping list?`;

  showToast({
    title: low.length === 1 && first.left <= 0 ? `Out of ${first.name}` : 'Running low',
    message,
    actionLabel: 'Add to list',
    dismissLabel: 'Not now',
    onAction: async () => {
      await addToShopping(low.map((c) => ({ name: c.name, pantry_item_id: c.pantryId })));
      await cancelLowStockReminder();
      onAdded?.();
      showToast({ message: `Added to your shopping list`, duration: 2500 });
    },
  });
  // If they don't act on it, remind them this evening.
  void scheduleLowStockReminder(names);
}
