import { format } from 'date-fns';
import { isSupabaseConfigured, supabase } from '@/services/supabase/client';
import type { AiItem } from '@/utils/aiMeal';

/**
 * AI features. Every call goes to our own server function, which holds the
 * key; the app never talks to the AI provider. Receipt and coaching are still
 * placeholders.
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

function explain(code: string, resetsAt: unknown): string {
  const at = typeof resetsAt === 'string' ? new Date(resetsAt) : null;
  const back = at && !Number.isNaN(at.getTime()) ? ` It’s back at ${format(at, 'h:mm a')}.` : '';
  switch (code) {
    case 'limit_user':
      return `You’ve used today’s AI adds.${back} Search still works.`;
    case 'limit_app':
      return `AI is fully used for today.${back} Search still works.`;
    case 'limit_kind':
      return `You’ve used today’s photos.${back} You can still type your meal.`;
    case 'bad_photo':
      return 'That photo couldn’t be read. Try another one.';
    case 'no_food':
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

export interface AiReceiptLine {
  name: string;
  quantity: number | null;
  unit: string | null;
}

type MealReply = { items: AiItem[]; left: number | null };

async function readMeal(body: { text?: string; image?: string }, timeout: number): Promise<MealReply> {
  if (!isSupabaseConfigured) throw new AiError(explain('not_ready', null));
  const { data, error } = await supabase.functions.invoke<{ items: AiItem[]; left: number }>(
    'ai-meal',
    { body, timeout },
  );
  if (error) {
    const res = (error as { context?: unknown }).context;
    // A reply from the server says why; anything else never got there.
    if (res && typeof (res as Response).json === 'function') {
      const reply = await (res as Response).json().catch(() => null);
      const message =
        reply?.code === 'no_food' && body.image
          ? 'I couldn’t see any food in that photo.'
          : explain(reply?.code ?? '', reply?.resets_at);
      throw new AiError(message, reply?.left ?? null);
    }
    throw new AiError('Can’t reach the AI. Check your internet. Search still works.');
  }
  if (!data?.items?.length) throw new AiError(explain('no_food', null));
  return { items: data.items, left: data.left ?? null };
}

export const aiService = {
  /** "2 eggs and a paratha" → the foods in it. Throws an AiError to show as is. */
  readMealText: (text: string) => readMeal({ text }, 30_000),

  /** A plate → the foods on it, weighed by eye. The photo is not stored anywhere. */
  async readMealPhoto(image: string, note: string): Promise<MealReply> {
    const { items, left } = await readMeal(note ? { image, text: note } : { image }, 60_000);
    // The photo shows the real portion, so its grams win over a usual serving.
    return { items: items.map((i) => ({ ...i, weighed: true })), left };
  },

  async suggestMeal(_request: AiMealSuggestionRequest): Promise<never> {
    throw new Error('AI meal suggestions are not implemented yet.');
  },

  /**
   * Read a shopping receipt photo into lines. Placeholder: the receipt
   * screen falls back to typing when this throws. The photo is deleted
   * right after this call either way.
   */
  async readReceipt(_request: { imageUri: string }): Promise<AiReceiptLine[]> {
    throw new Error('AI receipt reading is not implemented yet.');
  },

  async coach(_prompt: string): Promise<never> {
    throw new Error('AI coaching is not implemented yet.');
  },
};
