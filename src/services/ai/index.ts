import { format } from 'date-fns';
import { isSupabaseConfigured, supabase } from '@/services/supabase/client';
import type { AiItem } from '@/utils/aiMeal';
import type { AiReceiptItem } from '@/utils/receipt';

/**
 * AI features. Every call goes to our own server function, which holds the
 * key; the app never talks to the AI provider.
 */

/** Longest sentence the server accepts. */
export const AI_TEXT_MAX = 300;

/** `message` is written for the person using the app. */
export class AiError extends Error {
  constructor(
    message: string,
    readonly left: number | null = null,
  ) {
    super(message);
  }
}

type Kind = 'text' | 'photo' | 'receipt';

function explain(code: string, resetsAt: unknown, kind: Kind = 'text'): string {
  const at = typeof resetsAt === 'string' ? new Date(resetsAt) : null;
  const back = at && !Number.isNaN(at.getTime()) ? ` It’s back at ${format(at, 'h:mm a')}.` : '';
  const instead = kind === 'receipt' ? 'You can still type what you bought.' : 'Search still works.';
  switch (code) {
    case 'limit_user':
      return `You’ve used today’s AI adds.${back} ${instead}`;
    case 'limit_app':
      return `AI is fully used for today.${back} ${instead}`;
    case 'limit_kind':
      return kind === 'receipt'
        ? `You’ve used today’s receipt scans.${back} ${instead}`
        : `You’ve used today’s photos.${back} You can still type your meal.`;
    case 'bad_photo':
      return 'That photo couldn’t be read. Try another one.';
    case 'no_food':
      if (kind === 'receipt') return 'I couldn’t find any food on that. Try a flat, sharp photo of the receipt.';
      if (kind === 'photo') return 'I couldn’t see any food in that photo.';
      return 'I couldn’t find a food in that. Try “2 eggs and toast”.';
    case 'not_ready':
      return 'AI isn’t set up on the server yet.';
    case 'bad_key':
      return 'The AI key on the server isn’t working.';
    case 'busy':
      return 'The AI is busy. Try again in a minute.';
    case 'signed_out':
      return 'Sign in again to use AI.';
    case 'bad_request':
      return `Keep it under ${AI_TEXT_MAX} letters and try again.`;
    default:
      return 'The AI didn’t answer. Try again in a moment.';
  }
}

export interface AiMealSuggestionRequest {
  remainingCalories: number;
  remainingProtein: number;
  remainingCarbs: number;
  remainingFat: number;
  preferences?: string[];
}

type Reply<T> = { items: T[]; left: number | null };
type MealReply = Reply<AiItem>;

async function ask<T>(
  kind: Kind,
  body: { text?: string; image?: string; receipt?: true },
  timeout: number,
): Promise<Reply<T>> {
  if (!isSupabaseConfigured) throw new AiError(explain('not_ready', null));
  const { data, error } = await supabase.functions.invoke<{ items: T[]; left: number }>(
    'ai-meal',
    { body, timeout },
  );
  if (error) {
    const res = (error as { context?: unknown }).context;
    // A reply from the server says why; anything else never got there.
    if (res && typeof (res as Response).json === 'function') {
      const reply = await (res as Response).json().catch(() => null);
      throw new AiError(explain(reply?.code ?? '', reply?.resets_at, kind), reply?.left ?? null);
    }
    throw new AiError(
      `Can’t reach the AI. Check your internet. ${kind === 'receipt' ? 'You can still type what you bought.' : 'Search still works.'}`,
    );
  }
  if (!data?.items?.length) throw new AiError(explain('no_food', null, kind));
  return { items: data.items, left: data.left ?? null };
}

export const aiService = {
  /** "2 eggs and a paratha" → the foods in it. Throws an AiError to show as is. */
  readMealText: (text: string) => ask<AiItem>('text', { text }, 30_000),

  /** A plate → the foods on it, weighed by eye. The photo is not stored anywhere. */
  async readMealPhoto(image: string, note: string): Promise<MealReply> {
    const { items, left } = await ask<AiItem>(
      'photo',
      note ? { image, text: note } : { image },
      60_000,
    );
    // The photo shows the real portion, so its grams win over a usual serving.
    return { items: items.map((i) => ({ ...i, weighed: true })), left };
  },

  async suggestMeal(_request: AiMealSuggestionRequest): Promise<never> {
    throw new Error('AI meal suggestions are not implemented yet.');
  },

  /** A receipt → the food on it. The photo is not stored anywhere. */
  readReceipt: (image: string) =>
    ask<AiReceiptItem>('receipt', { image, receipt: true }, 85_000),

  async coach(_prompt: string): Promise<never> {
    throw new Error('AI coaching is not implemented yet.');
  },
};
