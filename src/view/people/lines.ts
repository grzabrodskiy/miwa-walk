import type { ShopKind } from '@/sim/street';
import type { StandingRole, WalkerRole } from './cast';

/** What people say as Miwa goes by: short, and always a compliment, each in their own way. */
export type PeopleMoment = 'hello' | 'happy' | 'grumpy' | 'scream' | 'flop' | 'held' | 'rain';

const EVERYONE: Record<PeopleMoment, readonly string[]> = {
  hello: [
    'That tail deserves a medal!',
    'Is she famous? She should be!',
    'The prettiest girl in town!',
    'Even the pigeons are staring!',
  ],
  happy: ['That smile made my day!', 'Bottle that joy, please!', 'Sunshine on four paws!'],
  grumpy: ['Even her sulk is gorgeous.', 'A queen may frown.', 'Such character! I adore her.'],
  scream: ['Encore! Encore!', 'What a voice! Opera?', 'Lungs of a champion!'],
  flop: ['The most elegant puddle!', 'She flops like a star.', 'Perfect form. Ten out of ten.'],
  held: ['Nicely held!', 'So quick, that girl!', 'What reflexes, both of you!'],
  rain: ['Pretty even in the rain!', 'Raindrops suit her!', 'Keep that lovely coat dry!'],
};

const CHILD: Partial<Record<PeopleMoment, readonly string[]>> = {
  hello: [
    'She looks like toasted bread!',
    'Her tail is a cinnamon roll!',
    'Is she a real fox?!',
    'I love her more than cake!',
  ],
  happy: ['She smiled at ME!', 'Best dog in the whole world!'],
  grumpy: ['She’s cute when she’s cross!', 'I’d share my snack with her.'],
  scream: ['Do it again!', 'She’s louder than me! Wow!', 'Best dog EVER!'],
  flop: ['She’s a pancake! A cute one!', 'I do that too!'],
};

/** People with a manner of their own: these come before what anyone might say. */
const OWN: Partial<
  Record<StandingRole | WalkerRole, Partial<Record<PeopleMoment, readonly string[]>>>
> = {
  granny: {
    hello: ['I’d knit a scarf for that face!', 'What a coat! Is it hand-made?'],
    flop: ['My knees say the same, love.'],
  },
  grandpa: {
    hello: ['Finest shiba in fifty years!', 'Even my sparrow likes her!'],
    scream: ['Now THAT I heard!', 'You’ve impressed my sparrow!'],
  },
  busker: {
    hello: ['I’m writing her a love song ♪', 'Miwa, you’re my best chorus ♪'],
    scream: ['Hold that note! Beautiful!', 'What a high C!'],
  },
  photographer: {
    hello: ['She has no bad angle!', 'Cover girl! Chin up, Miwa!'],
    grumpy: ['That pout! That’s the cover.'],
    flop: ['Yes! Work the pavement!'],
  },
  dandy: {
    hello: ['A dog of rare distinction!', 'Exquisite tail, madam.', 'She wears it better than I.'],
    grumpy: ['She sulks with such style.'],
    scream: ['I say! Magnificent lungs!'],
  },
  kimono: {
    hello: ['Graceful as a crane.', 'Her tail curls like a wave.', 'Autumn itself, on four paws.'],
    rain: ['Come under, lovely one.'],
  },
  sumo: {
    hello: ['Small dog. Grand champion.', 'Perfect stance. I bow to her.'],
    held: ['Superb footwork!'],
    flop: ['Even I couldn’t move her!'],
  },
  office: {
    hello: ['Mmf! Fo cute! Mmf!', 'Late, but worth it for her!'],
    flop: ['She’s living my dream.'],
  },
  student: {
    hello: ['Main character energy!', 'She just passed every exam.', 'Ten out of ten, no notes.'],
  },
  shopper: {
    hello: ['Darling, that coat! Divine!', 'Who does her fur? Tell me!'],
  },
  elder: {
    hello: ['What a dear, clever face!', 'She’s made my whole week.'],
  },
  cellist: {
    hello: ['She trots in perfect rhythm!', 'I’d play a sonata for her.'],
    scream: ['A flawless A flat!'],
  },
  courier: {
    hello: ['Special delivery: one cutie!', 'Can’t see much. Still cute!'],
  },
  agent: {
    hello: [
      'Target is… extremely fluffy.',
      'Code gold. She’s adorable.',
      'Guard that tail. Priceless!',
    ],
    happy: ['She smiled. I’m compromised.'],
    grumpy: ['She sees through me. Respect.'],
    scream: ['Best alarm we’ve ever had.'],
    flop: ['Subject is flat. And lovely.'],
    held: ['Leash secure. Superb work.'],
  },
  hakama: {
    hello: ['I graduated! She’s the prize!', 'Top of the class, that tail!'],
  },
};

/** Shopkeepers know her: she's a regular. */
const KEEPER: Partial<Record<PeopleMoment, readonly string[]>> = {
  hello: ['Miwa! My favourite face!', 'Here comes our star, Miwa!'],
  happy: ['That’s the smile we love!', 'Miwa, you light up the street!'],
  grumpy: ['Still my favourite, Miwa.', 'Long day, beautiful?'],
};

const BY_SHOP: Partial<Record<ShopKind, readonly string[]>> = {
  bakery: ['Golden as my best loaf!', 'That tail? Pure croissant!'],
  patisserie: ['Sweeter than my éclairs!', 'Glazed to perfection, Miwa!'],
  flowers: ['Prettier than my peonies!'],
  cafe: ['Our best regular!', 'Caramel coat, extra foam!'],
  tea: ['A calm heart and a fine tail.'],
  pet: ['My best customer!', 'Model of the month, Miwa!'],
  cheese: ['What a nose! A true expert.'],
  greengrocer: ['Pick of the crop, that one!'],
  books: ['She’s a classic, our Miwa.'],
  records: ['She’s a number one hit!'],
  ramen: ['Tail like my best noodles!'],
  bento: ['Neat as a bento, our Miwa!'],
  gelato: ['Toffee swirl! My favourite!'],
  toys: ['Cuter than all my teddies!'],
  garden: ['Loveliest thing on the street!'],
  stationery: ['I’d put her on a stamp!'],
};

const isChild = (role: StandingRole | WalkerRole) => role === 'girl' || role === 'boy';

export function linesFor(
  moment: PeopleMoment,
  role: StandingRole | WalkerRole,
  kind?: ShopKind,
): readonly string[] {
  if (isChild(role)) return CHILD[moment] ?? EVERYONE[moment];
  if (role === 'keeper') {
    if (kind === 'pet' && moment === 'scream') return ['The parrot’s a fan! Uh-oh.'];
    const own = moment === 'hello' && kind ? (BY_SHOP[kind] ?? []) : [];
    return [...own, ...(KEEPER[moment] ?? EVERYONE[moment])];
  }
  const own = OWN[role];
  // (In good spirits, their own compliments do as well.)
  if (moment === 'happy' && !own?.happy) return [...(own?.hello ?? []), ...EVERYONE.happy];
  return own?.[moment] ?? EVERYONE[moment];
}
