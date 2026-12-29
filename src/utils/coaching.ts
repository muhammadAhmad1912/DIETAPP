/**
 * Plain-language coaching from the user's own logs. Fixed rules, no AI.
 * Today is left out everywhere because it isn't finished yet, and nothing is
 * said until there are enough days to back it up.
 */
import { addDays, format, getDay, parseISO, startOfWeek } from 'date-fns';
import type { Food, Goals, GoalType, MealType } from '@/types/models';
import type { WeightPoint, WeightTrend } from '@/utils/weightTrend';

export type CoachDay = {
  date: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  meals: number;
  water_ml: number;
  byMeal: Partial<Record<MealType, { calories: number; protein_g: number }>>;
};

/** Finished days needed before a pattern means anything. */
const MIN_DAYS = 3;
/** Below this share of the goal, meals are probably missing from the log. */
const LOW_SHARE = 0.6;

const key = (d: Date) => format(d, 'yyyy-MM-dd');
const mean = (days: CoachDay[], f: (d: CoachDay) => number) =>
  days.length ? days.reduce((s, d) => s + f(d), 0) / days.length : 0;
const near = (n: number, step: number) => Math.round(n / step) * step;
const isWeekend = (d: CoachDay) => [0, 6].includes(getDay(parseISO(d.date)));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const onTarget = (d: CoachDay, goal: number) =>
  d.calories >= goal * 0.8 && d.calories <= goal * 1.2;

/** Finished days with at least one meal, from `start` (inclusive) up to yesterday. */
export function finishedDays(days: CoachDay[], start: string, today: string): CoachDay[] {
  return days.filter((d) => d.date >= start && d.date < today && d.meals > 0);
}

/** kcal more eaten on a weekend day than a weekday, or null without enough of both. */
function weekendGap(days: CoachDay[]): number | null {
  const we = days.filter(isWeekend);
  const wd = days.filter((d) => !isWeekend(d));
  if (we.length < 2 || wd.length < 3) return null;
  return mean(we, (d) => d.calories) - mean(wd, (d) => d.calories);
}

// ------------------------------------------------------- one line per chart

export function streakLine(s: { streak: number; longest: number; loggedToday: boolean }): string {
  if (s.streak === 0) return 'Log one meal today to start a new streak.';
  if (!s.loggedToday) return `Log something today to make it ${s.streak + 1}.`;
  if (s.streak >= s.longest) {
    return s.streak >= 3 ? 'This is your best run so far.' : 'Good start. Three days makes a habit easier.';
  }
  return `${plural(s.longest - s.streak + 1, 'more day')} to beat your best.`;
}

export function calorieLine(days: CoachDay[], goal: number | undefined): string {
  if (days.length < MIN_DAYS) {
    return `Log ${plural(MIN_DAYS - days.length, 'more full day')} to see what this means.`;
  }
  if (!goal) return 'Set a calorie goal to see how these days compare.';
  const avg = mean(days, (d) => d.calories);
  if (avg < goal * LOW_SHARE) {
    return 'These days are well under your goal. Some meals may not be logged.';
  }
  const gap = weekendGap(days);
  if (gap != null && Math.abs(gap) >= 200) {
    return `You eat about ${near(Math.abs(gap), 50)} kcal ${gap > 0 ? 'more' : 'less'} on weekend days than on weekdays.`;
  }
  const diff = avg - goal;
  if (Math.abs(diff) <= goal * 0.05) return 'On a normal day you land right around your goal.';
  return `On a normal day you eat about ${Math.max(50, near(Math.abs(diff), 50))} kcal ${diff > 0 ? 'over' : 'under'} your goal.`;
}

export function macroLine(days: CoachDay[], goals: Goals | null): string {
  if (days.length < MIN_DAYS) {
    return `Log ${plural(MIN_DAYS - days.length, 'more full day')} to see your balance.`;
  }
  if (!goals) return 'Set your goals to see how your balance compares.';
  const p = mean(days, (d) => d.protein_g);
  const c = mean(days, (d) => d.carbs_g);
  const f = mean(days, (d) => d.fat_g);
  if (p < goals.protein_g * 0.9) {
    return `On finished days you're about ${Math.round(goals.protein_g - p)} g short on protein.`;
  }
  if (f > goals.fat_g * 1.15) {
    return `Protein is on track. Fat runs about ${Math.round(f - goals.fat_g)} g over your goal.`;
  }
  if (c > goals.carbs_g * 1.15) {
    return `Protein is on track. Carbs run about ${Math.round(c - goals.carbs_g)} g over your goal.`;
  }
  return 'Protein is on track, and carbs and fat are in a good place.';
}

export function weightLine(trend: WeightTrend | null, goal: GoalType | undefined): string {
  if (!trend || trend.sampleSize < 3 || trend.daysSpanned < 7) {
    return 'Weigh in a few times over a week or more to see a real trend.';
  }
  const rate = Math.abs(trend.weeklyRateKg);
  if (trend.direction === 'down' && rate > 1) {
    return 'That is faster than about 1 kg a week. Make sure you are eating enough.';
  }
  if (trend.direction === 'stable' || rate < 0.1) {
    return goal === 'maintain'
      ? 'Steady, which is what you are aiming for.'
      : 'Steady for now. Changes usually show over a few weeks.';
  }
  if (goal === 'maintain') {
    return 'A small drift. Food and water move weight daily, so watch the next two weeks.';
  }
  const matches = goal === 'lose' ? trend.direction === 'down' : trend.direction === 'up';
  return matches
    ? `This is moving towards your goal to ${goal === 'lose' ? 'lose' : 'gain'} weight.`
    : 'This is moving away from your goal. Look at two or three weeks before changing anything.';
}

type Eaten = { name: string; times: number; calories: number; protein_g: number };

export function topFoodsLine(foods: Eaten[]): string | null {
  if (foods.length < 3) return null;
  const best = foods
    .filter((f) => f.calories > 0 && (f.protein_g * 4) / f.calories >= 0.25)
    .sort((a, b) => b.protein_g / b.calories - a.protein_g / a.calories)[0];
  return best
    ? `${best.name} gives you the most protein for its calories.`
    : 'None of these are high in protein. Adding one that is would help you stay full.';
}

// ------------------------------------------------------------- weekly recap

export type WeeklyRecap = {
  /** "15 – 21 Dec" */
  label: string;
  daysLogged: number;
  avgCalories: number;
  avgProtein: number;
  /** kg over the week; null without a weigh-in on both sides. */
  weightChange: number | null;
  /** One thing that went well (or what's needed for a recap). */
  highlight: string;
  enough: boolean;
};

/** The last finished Monday–Sunday week. */
export function weeklyRecap(
  days: CoachDay[],
  weights: WeightPoint[],
  goals: Goals | null,
  waterGoalMl: number,
  today: string,
): WeeklyRecap {
  const thisMonday = startOfWeek(parseISO(today), { weekStartsOn: 1 });
  const from = key(addDays(thisMonday, -7));
  const to = key(addDays(thisMonday, -1));
  const before = key(addDays(thisMonday, -14));
  const week = days.filter((d) => d.date >= from && d.date <= to && d.meals > 0);
  const prior = days.filter((d) => d.date >= before && d.date < from && d.meals > 0);
  const enough = week.length >= MIN_DAYS;

  const end = weights.filter((w) => w.date >= from && w.date <= to).at(-1);
  const start = weights.filter((w) => w.date >= before && w.date < from).at(-1);
  const weightChange = start && end ? Math.round((end.value - start.value) * 10) / 10 : null;

  const count = (f: (d: CoachDay) => boolean) => week.filter(f).length;
  const protein = goals ? count((d) => d.protein_g >= goals.protein_g * 0.9) : 0;
  const target = goals ? count((d) => onTarget(d, goals.calorie_goal)) : 0;
  const water = waterGoalMl > 0 ? count((d) => d.water_ml >= waterGoalMl) : 0;

  let highlight: string;
  if (!enough) {
    highlight =
      week.length === 0
        ? 'Nothing was logged last week. Log 3 days this week to get a recap.'
        : `Only ${plural(week.length, 'day')} logged. Log 3 or more this week to get a recap.`;
  } else if (week.length === 7) highlight = 'You logged every single day.';
  else if (protein >= 4) highlight = `You reached your protein goal on ${protein} days.`;
  else if (target >= 4) highlight = `You were close to your calorie goal on ${target} days.`;
  else if (water >= 4) highlight = `You reached your water goal on ${water} days.`;
  else if (prior.length && week.length > prior.length) {
    highlight = `You logged ${plural(week.length - prior.length, 'more day')} than the week before.`;
  } else highlight = `You logged ${week.length} days, enough to see how you eat.`;

  const a = parseISO(from);
  const b = parseISO(to);
  return {
    label: `${format(a, a.getMonth() === b.getMonth() ? 'd' : 'd MMM')} – ${format(b, 'd MMM')}`,
    daysLogged: week.length,
    avgCalories: mean(week, (d) => d.calories),
    avgProtein: mean(week, (d) => d.protein_g),
    weightChange,
    highlight,
    enough,
  };
}

// --------------------------------------------------------------------- tips

/** A food the user already has or eats that adds a good amount of protein. */
export function proteinPick(foods: Food[]): Food | null {
  const good = foods.filter(
    (f) =>
      f.protein_g >= 8 &&
      f.calories > 0 &&
      f.calories <= 400 &&
      (f.protein_g * 4) / f.calories >= 0.25,
  );
  return good.sort((a, b) => b.protein_g - a.protein_g)[0] ?? null;
}

/** Main meal that brings the least protein, among those logged often enough. */
function leastProteinMeal(days: CoachDay[]): MealType | null {
  const avg = (['breakfast', 'lunch', 'dinner'] as const)
    .map((m) => ({ m, d: days.filter((x) => x.byMeal[m]) }))
    .filter((x) => x.d.length >= MIN_DAYS)
    .map((x) => ({ m: x.m, p: mean(x.d, (d) => d.byMeal[x.m]!.protein_g) }))
    .sort((a, b) => a.p - b.p);
  return avg.length >= 2 ? avg[0]!.m : null;
}

/** True for everyone, shown after the personal ones so there is always a next tip. */
const LOGGING_TIPS = [
  'Oil, ghee, sauces and drinks are easy to forget. Adding them brings your calories much closer to the real number.',
  'Log a meal right after you eat it. The amounts are easiest to remember then.',
  'Weigh yourself at the same time of day, like just after waking up. It makes your weight line easier to trust.',
  'In Log food you can type a whole meal, like “two eggs and a paratha”, and add it all with AI.',
];

type TipInput = {
  days: CoachDay[];
  goals: Goals | null;
  waterGoalMl: number;
  pantry: Food[];
  usual: Food[];
  today: string;
};

/** Tips from the user's own logs first, then the ones that suit everyone. */
export function coachTips(input: TipInput): string[] {
  return [...personalTips(input), ...LOGGING_TIPS];
}

/**
 * Tips that apply to the last two weeks, most useful first. `pantry` foods
 * are suggested before `usual` ones, since they're ready to grab.
 */
function personalTips(input: TipInput): string[] {
  const { goals, waterGoalMl, pantry, usual, today } = input;
  const days = finishedDays(input.days, key(addDays(parseISO(today), -14)), today);
  if (days.length < MIN_DAYS || !goals) {
    return ['Log three full days and a tip based on your own meals will show here.'];
  }
  const avg = mean(days, (d) => d.calories);
  if (avg < goals.calorie_goal * LOW_SHARE) {
    return [
      'Your logged days look low. If you skip logging some meals, save your usual ones so they take one tap. If you really are eating this little, try to eat closer to your goal.',
    ];
  }
  const tips: string[] = [];

  const short = goals.protein_g - mean(days, (d) => d.protein_g);
  if (short >= 10 && short >= goals.protein_g * 0.1) {
    const own = proteinPick(pantry);
    const pick = own ?? proteinPick(usual);
    const meal = leastProteinMeal(days);
    const lead = `You're usually about ${Math.round(short)} g short on protein.`;
    tips.push(
      pick
        ? `${lead} ${pick.name}${own ? ' from your pantry' : ''}${meal ? ` at ${meal}` : ''} would add about ${Math.round(pick.protein_g)} g.`
        : `${lead} Eggs, yogurt or chicken${meal ? ` at ${meal}` : ''} would help.`,
    );
  }

  const gap = weekendGap(days);
  const weekend = mean(days.filter(isWeekend), (d) => d.calories);
  if (gap != null && gap >= 250 && weekend > goals.calorie_goal * 1.1) {
    tips.push(
      `Weekend days run about ${near(gap, 50)} kcal higher than weekdays. Planning just one weekend meal ahead makes a difference.`,
    );
  }

  const snacks = mean(days, (d) => d.byMeal.snack?.calories ?? 0);
  if (avg > goals.calorie_goal * 1.1 && snacks >= avg * 0.25) {
    tips.push(
      `Snacks are about ${Math.round((snacks / avg) * 100)}% of your calories. Swapping one for fruit or yogurt is an easy place to start.`,
    );
  }

  const drank = days.filter((d) => d.water_ml > 0);
  if (waterGoalMl > 0 && drank.length >= MIN_DAYS) {
    const missing = waterGoalMl - mean(drank, (d) => d.water_ml);
    if (missing >= waterGoalMl * 0.25) {
      tips.push(
        `You're usually about ${near(missing, 50)} ml short on water. A 250 ml glass with each main meal adds 750 ml.`,
      );
    }
  }

  if (days.length <= 8) {
    tips.push(
      `You logged ${days.length} of the last 14 days. Saving the meals you repeat lets you log them in one tap.`,
    );
  }

  return tips.length
    ? tips
    : ['Nothing to fix right now. Your last two weeks look steady, so keep doing what you do.'];
}
