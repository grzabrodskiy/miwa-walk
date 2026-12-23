import type { ShopKind } from '@/sim/street';
import type { StandingRole, WalkerRole } from './cast';

/** What people say as Miwa goes by: short, warm, and about what she's actually doing. */
export type PeopleMoment = 'hello' | 'happy' | 'grumpy' | 'scream' | 'flop' | 'held' | 'rain';

const EVERYONE: Record<PeopleMoment, readonly string[]> = {
  hello: ['What a lovely shiba!', 'Hello, gorgeous!', 'Look at that tail!', 'Well, hello there!'],
  happy: ['What a smile!', 'Somebody’s happy!', 'Best dog on the street!'],
  grumpy: ['Uh-oh, that face…', 'Somebody’s in a mood.', 'She has opinions!'],
  scream: ['Goodness!', 'Was that the dog?!', 'What a voice!', 'My ears!'],
  flop: ['Is she all right?', 'Same, honestly.', 'She’s made her choice.'],
  held: ['Nicely held!', 'Good catch!', 'Phew, close one!'],
  rain: ['Lovely weather for ducks!', 'Keep her dry!', 'Almost over, I think!'],
};

const CHILD: Partial<Record<PeopleMoment, readonly string[]>> = {
  hello: ['Doggy! Hi, doggy!', 'So fluffy!', 'She looked at me!', 'Hi hi hi!'],
  happy: ['She’s smiling at me!', 'Can we get one? Please?'],
  grumpy: ['Why is she cross?', 'She needs a cuddle.'],
  scream: ['Do it again!', 'I can do that too!', 'Best dog EVER!'],
  flop: ['She’s a pancake!', 'I do that too!'],
};

/** Shopkeepers know her: she's a regular. */
const KEEPER: Partial<Record<PeopleMoment, readonly string[]>> = {
  hello: ['Miwa! Over here!', 'There’s our Miwa!', 'Off shopping, Miwa?'],
  happy: ['Miwa’s in a good mood!', 'That’s the smile we like!'],
  grumpy: ['Long day, Miwa?', 'Not today, eh, Miwa?'],
};

const BY_SHOP: Partial<Record<ShopKind, readonly string[]>> = {
  bakery: ['Fresh bread, Miwa!', 'I saw you sniff that!'],
  patisserie: ['No licking the glass!', 'The éclairs say hello!'],
  flowers: ['Smell the roses, Miwa!'],
  cafe: ['The usual, Miwa?'],
  tea: ['Kettle’s on, Miwa!'],
  pet: ['My best customer!', 'New biscuits, Miwa!'],
  cheese: ['She smelled the cheddar!'],
  greengrocer: ['Crisp apples today!'],
  books: ['A well-read dog!'],
  records: ['She’s got rhythm!'],
  ramen: ['Broth’s ready, Miwa!'],
  bento: ['Lunch is packed, Miwa!'],
  gelato: ['One scoop, Miwa?'],
  toys: ['The squeaky ones are in!'],
  garden: ['Mind the basil, Miwa!'],
  stationery: ['Paw prints welcome!'],
};

const isChild = (role: StandingRole | WalkerRole) => role === 'girl' || role === 'boy';

export function linesFor(
  moment: PeopleMoment,
  role: StandingRole | WalkerRole,
  kind?: ShopKind,
): readonly string[] {
  if (isChild(role)) return CHILD[moment] ?? EVERYONE[moment];
  if (role === 'keeper') {
    const own = moment === 'hello' && kind ? (BY_SHOP[kind] ?? []) : [];
    return [...own, ...(KEEPER[moment] ?? EVERYONE[moment])];
  }
  return EVERYONE[moment];
}
