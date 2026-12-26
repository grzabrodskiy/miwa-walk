import type { ShopKind } from '@/sim/street';
import type { ShopTurn } from '@/sim/types';
import { shopkeeper } from './shopItems';

/** What Miwa's fed in each shop that has something for her. */
const MEALS: Partial<Record<ShopKind, string>> = {
  ramen: 'a bowl of noodles',
  bento: 'grilled salmon',
  cafe: 'a puppuccino',
  tea: 'a rice cracker',
  bakery: 'a warm crust',
  patisserie: 'a sponge finger',
  gelato: 'a lick of vanilla',
  cheese: 'the end of a Gouda',
};

const NEWS: Record<Exclude<ShopTurn, 'item' | 'stays'>, readonly string[]> = {
  meal: ['Miwa had {meal}: she’ll walk nicely for a bit', '{Meal} for Miwa: no trouble for a bit'],
  back: [
    'Miwa had {meal}, and she’s still thinking about it',
    '{Meal} for Miwa. She keeps looking back',
  ],
  gift: ['The {keeper} can’t resist Miwa: +1 treat', 'A treat for Miwa’s good looks: +1'],
  clock: [
    'Your watch was fast: {min} more minutes',
    'By the {keeper}’s clock, {min} minutes to spare',
  ],
  chat: [
    'The {keeper} wouldn’t stop talking: −{min} min',
    'The whole shop had to meet Miwa: −{min} min',
  ],
  broke: [
    'Miwa brought a shelf down. You tidied up: − strength',
    'Crash! You put it all back: − strength',
  ],
};

/** What came of a visit, in one line: it all counts for something. `also`: what else they had for you. */
export function shopNews(
  turn: ShopTurn,
  kind: ShopKind,
  minutes: number,
  pick: number,
  also: string | null,
): string | null {
  if (turn === 'item') return `The ${shopkeeper(kind)} had ${also} too: off the list!`;
  if (turn === 'stays') return null; // (she's saying so herself)
  const lines = NEWS[turn];
  const meal = MEALS[kind] ?? 'a little something';
  return lines[Math.floor(pick * lines.length)]!.replace('{meal}', meal)
    .replace('{Meal}', meal[0]!.toUpperCase() + meal.slice(1))
    .replace('{keeper}', shopkeeper(kind))
    .replace('{min}', String(minutes));
}
