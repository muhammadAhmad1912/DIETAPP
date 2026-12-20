/**
 * Phone reminders for pantry expiry dates: 9 am two days before, and 9 am
 * on the day. Identifiers start with "pantry-" so the meal reminders code
 * leaves them alone.
 */
import * as Notifications from 'expo-notifications';
import { parseISO } from 'date-fns';
import { requestNotificationPermissions } from '@/services/notifications/notifications';
import type { InventoryItem } from '@/types/database';

const PREFIX = 'pantry-expiry-';
const MAX = 40; // iOS keeps at most 64 scheduled notifications in total.

let lastSignature = '';

function at9(dateKey: string, daysBefore: number): Date {
  const d = parseISO(dateKey);
  d.setDate(d.getDate() - daysBefore);
  d.setHours(9, 0, 0, 0);
  return d;
}

export async function syncExpiryReminders(items: InventoryItem[]): Promise<void> {
  const now = Date.now();
  const plan: Array<{ id: string; date: Date; title: string; body: string }> = [];
  for (const it of items) {
    if (!it.expiry_date || Number(it.quantity) <= 0) continue;
    const before = at9(it.expiry_date, 2);
    const onDay = at9(it.expiry_date, 0);
    if (before.getTime() > now) {
      plan.push({
        id: `${PREFIX}${it.id}-2`,
        date: before,
        title: `${it.name} expires in 2 days`,
        body: 'Plan it into a meal so it doesn’t go to waste.',
      });
    }
    if (onDay.getTime() > now) {
      plan.push({
        id: `${PREFIX}${it.id}-0`,
        date: onDay,
        title: `${it.name} expires today`,
        body: 'Use it today or check if it’s still good.',
      });
    }
  }
  plan.sort((a, b) => a.date.getTime() - b.date.getTime());
  const chosen = plan.slice(0, MAX);

  const signature = chosen.map((p) => `${p.id}@${p.date.getTime()}`).join('|');
  if (signature === lastSignature) return;

  try {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      if (!chosen.length || !canAskAgain) return;
      if (!(await requestNotificationPermissions())) return;
    }
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.identifier.startsWith(PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    for (const p of chosen) {
      await Notifications.scheduleNotificationAsync({
        identifier: p.id,
        content: { title: p.title, body: p.body, data: { type: 'pantry-expiry' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.date },
      });
    }
    lastSignature = signature;
  } catch {
    // Notifications unavailable (simulator / permissions): expiry tags still show in the app.
  }
}
