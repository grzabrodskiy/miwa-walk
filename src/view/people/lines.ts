import type { ShopKind } from '@/sim/street';
import type { StandingRole, WalkerRole } from './cast';

/** What people say as Miwa goes by: short, and always a compliment, each in their own way. */
export type PeopleMoment =
  | 'hello'
  | 'happy'
  | 'grumpy'
  | 'scream'
  | 'flop'
  | 'held'
  | 'rain'
  | 'snow'
  /** Looking for a glove; and Miwa's just brought it back. */
  | 'lost'
  | 'thanks'
  /** …and everybody's heard. */
  | 'hero'
  /** The shop she's stolen from: hey! Off she goes with it, or it's been paid for. */
  | 'stolen'
  | 'away'
  | 'paid'
  /** …and the other shops have heard about that. */
  | 'thief';

const EVERYONE: Record<PeopleMoment, readonly string[]> = {
  lost: [
    'Anyone seen a yellow glove?',
    'My glove! It was here…',
    'One hand’s ever so cold.',
    'Oh dear, just the one glove…',
    'It must be here somewhere!',
    'A clever dog could find it…',
  ],
  thanks: [
    'My glove! You clever girl!',
    'You found it! What a star!',
    'Miwa, you’re a hero!',
    'Best detective in town!',
    'Oh, you wonderful dog!',
    'Not even chewed! Thank you!',
  ],
  hero: [
    'That’s her! The glove dog!',
    'You found the glove! Bravo!',
    'The whole street’s heard, Miwa!',
    'Make way for the detective!',
    'I’ve lost a sock, you know…',
    'Our hero! Good as gold!',
  ],
  stolen: [
    'Hey! That’s not paid for!',
    'Stop that dog! …Please?',
    'Ahem! Forgetting something?',
    'Oi! Little orange bandit!',
    'Come back with that!',
    'I saw that, young lady!',
  ],
  away: [
    'And don’t come back!',
    'I’ll remember those ears!',
    'Bandit! Adorable bandit!',
    'I’m telling the whole street!',
    'Not in my shop again!',
  ],
  paid: [
    'All square! Bless you both!',
    'An honest dog! Well, nearly.',
    'Now that’s good manners!',
    'She may come back any time!',
    'Thank you! Enjoy it, Miwa!',
  ],
  thief: [
    'I’m watching you, Miwa.',
    'Paws where I can see them!',
    'I’ve heard about you, bandit.',
    'Hide the sausages. It’s her.',
    'No free samples today, missy!',
    'Word gets round, you know.',
  ],
  hello: [
    'That tail deserves a medal!',
    'Is she famous? She should be!',
    'The prettiest girl in town!',
    'Even the pigeons are staring!',
    'Look at those little socks!',
    'She walks like she owns it!',
    'Was she painted by hand?',
    'I’ve never seen such ears!',
    'That’s a face for postcards!',
    'Somebody bottle that charm!',
    'What a magnificent bottom!',
    'She just winked at me!',
    'A cloud with a curly tail!',
    'Those eyebrows! Such wisdom!',
    'Best thing I’ve seen all day!',
    'My cat would be so jealous.',
    'I’d vote for her.',
    'Is that fur or velvet?',
    'She’s got the best strut!',
    'Hello, beautiful creature!',
    'Every street needs a Miwa!',
    'A fox! No, something better!',
  ],
  happy: [
    'That smile made my day!',
    'Bottle that joy, please!',
    'Sunshine on four paws!',
    'Now I’m smiling too!',
    'Look at her go! Pure joy!',
    'That grin could end wars.',
    'Happiest tail in town!',
    'She’s glowing!',
  ],
  grumpy: [
    'Even her sulk is gorgeous.',
    'A queen may frown.',
    'Such character! I adore her.',
    'Moody and marvellous.',
    'That side-eye is art.',
    'Still the fairest of them all.',
    'I like a dog with opinions.',
  ],
  scream: [
    'Encore! Encore!',
    'What a voice! Opera?',
    'Lungs of a champion!',
    'She should be on the radio!',
    'Bravo! They heard that at sea!',
    'Such feeling in that voice!',
    'Now that’s how you say it!',
  ],
  flop: [
    'The most elegant puddle!',
    'She flops like a star.',
    'Perfect form. Ten out of ten.',
    'What a beautiful rug!',
    'She makes lying down look good.',
    'That’s commitment. Bravo!',
  ],
  held: [
    'Nicely held!',
    'So quick, that girl!',
    'What reflexes, both of you!',
    'What a team you two are!',
    'She nearly flew! Amazing!',
  ],
  rain: [
    'Pretty even in the rain!',
    'Raindrops suit her!',
    'Keep that lovely coat dry!',
    'She brightens up a grey day!',
    'Somebody get her a tiny hat!',
    'Still gorgeous when damp!',
  ],
  snow: [
    'She was made for snow!',
    'Toast on a white plate!',
    'Look at those snowy paws!',
    'Snow suits her down to a T!',
    'Best thing on a snowy street!',
    'What a dainty little trail!',
    'She’s got snow on her nose!',
    'The snow came out to see her!',
    'A postcard with a tail!',
    'I could watch her all winter!',
  ],
};

const CHILD: Partial<Record<PeopleMoment, readonly string[]>> = {
  hello: [
    'She looks like toasted bread!',
    'Her tail is a cinnamon roll!',
    'Is she a real fox?!',
    'I love her more than cake!',
    'Her ears are so pointy! Wow!',
    'She has eyebrows! EYEBROWS!',
    'Can she come to my birthday?',
    'I drew her! It’s a good one!',
    'She’s softer than my teddy!',
    'I’m going to marry that dog.',
  ],
  happy: [
    'She smiled at ME!',
    'Best dog in the whole world!',
    'Her tail’s saying hello!',
    'She’s happy ’cause of me!',
  ],
  grumpy: [
    'She’s cute when she’s cross!',
    'I’d share my snack with her.',
    'She needs a hug. From me!',
    'I do that face too!',
  ],
  scream: ['Do it again!', 'She’s louder than me! Wow!', 'Best dog EVER!', 'I want to learn that!'],
  flop: ['She’s a pancake! A cute one!', 'I do that too!', 'Is she melting? So cute!'],
  rain: ['She needs tiny wellies!', 'Splash with me, Miwa!', 'Wet dogs are the BEST dogs!'],
  snow: [
    'She’s the best snow dog EVER!',
    'Let’s build a snow-Miwa!',
    'Her nose is all white!',
    'Can she pull my sledge?',
    'I want to roll in it too!',
  ],
  held: ['Whoa! So fast!', 'She’s a rocket!'],
};

/** People with a manner of their own: these come before what anyone might say. */
const OWN: Partial<
  Record<StandingRole | WalkerRole, Partial<Record<PeopleMoment, readonly string[]>>>
> = {
  granny: {
    hello: [
      'I’d knit a scarf for that face!',
      'What a coat! Is it hand-made?',
      'Ooh, come here, my treasure!',
      'Such manners! Well, nearly.',
      'Prettier than my wedding cake!',
    ],
    flop: ['My knees say the same, love.', 'You rest, my angel.'],
    happy: ['That smile! Like fresh jam.'],
  },
  grandpa: {
    hello: [
      'Finest shiba in fifty years!',
      'Even my sparrow likes her!',
      'They don’t make ’em like that!',
      'That’s a dog with a future.',
      'My old heart just skipped!',
    ],
    scream: ['Now THAT I heard!', 'You’ve impressed my sparrow!'],
    grumpy: ['A thinker, that one. Like me.'],
  },
  busker: {
    hello: [
      'I’m writing her a love song ♪',
      'Miwa, you’re my best chorus ♪',
      'She’s got the whole street ♪',
      'Curly tail, you stole my tune ♪',
      'This one’s in the key of Miwa ♪',
    ],
    scream: ['Hold that note! Beautiful!', 'What a high C!', 'Join the band! Please!'],
    happy: ['That’s a major-key smile ♪'],
  },
  photographer: {
    hello: [
      'She has no bad angle!',
      'Cover girl! Chin up, Miwa!',
      'The light LOVES her!',
      'I came for temples. Worth it!',
      'That’s my whole exhibition!',
    ],
    grumpy: ['That pout! That’s the cover.', 'Give me moody! Yes! Perfect!'],
    flop: ['Yes! Work the pavement!'],
    happy: ['Got it! The smile! Got it!'],
  },
  dandy: {
    hello: [
      'A dog of rare distinction!',
      'Exquisite tail, madam.',
      'She wears it better than I.',
      'I tip my hat to that profile.',
      'Such poise! Such eyebrows!',
    ],
    grumpy: ['She sulks with such style.', 'Disdain has never looked finer.'],
    scream: ['I say! Magnificent lungs!'],
    happy: ['A smile of the first order!'],
  },
  kimono: {
    hello: [
      'Graceful as a crane.',
      'Her tail curls like a wave.',
      'Autumn itself, on four paws.',
      'A brushstroke of a dog.',
      'The moon should envy her.',
    ],
    rain: ['Come under, lovely one.', 'Rain on gold. How beautiful.'],
    grumpy: ['Even storm clouds are lovely.'],
  },
  sumo: {
    hello: [
      'Small dog. Grand champion.',
      'Perfect stance. I bow to her.',
      'Strong neck. Kind eyes. Good.',
      'Such calm. I train years for it',
      'She’d win. I know it.',
    ],
    held: ['Superb footwork!'],
    flop: ['Even I couldn’t move her!', 'Unbeatable technique.'],
    scream: ['Fighting spirit! Yes!'],
  },
  office: {
    hello: [
      'Mmf! Fo cute! Mmf!',
      'Late, but worth it for her!',
      'My boss will understand. Look!',
      'Best meeting of my day!',
      'Can she take my nine o’clock?',
    ],
    flop: ['She’s living my dream.'],
    happy: ['I needed that smile. Thanks!'],
  },
  student: {
    hello: [
      'Main character energy!',
      'She just passed every exam.',
      'Ten out of ten, no notes.',
      'That walk has its own beat!',
      'New wallpaper. Done.',
    ],
    grumpy: ['Iconic. Unbothered. Legend.'],
    scream: ['That drop! So sick!'],
  },
  shopper: {
    hello: [
      'Darling, that coat! Divine!',
      'Who does her fur? Tell me!',
      'Orange IS the new black!',
      'She’s this season AND next.',
      'I’d walk behind her in Paris!',
    ],
    grumpy: ['That pout belongs on a runway.'],
    rain: ['Natural waterproof. So chic!'],
  },
  elder: {
    hello: [
      'What a dear, clever face!',
      'She’s made my whole week.',
      'Bless those fluffy cheeks!',
      'I’ll tell the whole club!',
      'Slow down, let me admire you!',
    ],
    happy: ['That smile warms my bones.'],
  },
  cellist: {
    hello: [
      'She trots in perfect rhythm!',
      'I’d play a sonata for her.',
      'Such tone! Such tempo!',
      'A masterpiece in four paws.',
      'She has a natural vibrato!',
    ],
    scream: ['A flawless A flat!', 'Con fuoco! Magnificent!'],
  },
  courier: {
    hello: [
      'Special delivery: one cutie!',
      'Can’t see much. Still cute!',
      'Is that a parcel of fluff?',
      'Handle with love! She’s gold!',
      'I’d carry her for free!',
    ],
    rain: ['Keep her dry, she’s precious!'],
  },
  agent: {
    hello: [
      'Target is… extremely fluffy.',
      'Code gold. She’s adorable.',
      'Guard that tail. Priceless!',
      'Asset confirmed: a good girl.',
      'Nobody said she’d be THIS cute',
    ],
    happy: ['She smiled. I’m compromised.'],
    grumpy: ['She sees through me. Respect.'],
    scream: ['Best alarm we’ve ever had.'],
    flop: ['Subject is flat. And lovely.'],
    held: ['Leash secure. Superb work.'],
  },
  hakama: {
    hello: [
      'I graduated! She’s the prize!',
      'Top of the class, that tail!',
      'My thesis should’ve been on her',
      'She’s my good-luck charm!',
      'Wisest eyes I’ve ever seen!',
    ],
    happy: ['Best graduation gift ever!'],
  },
};

/** Shopkeepers know her: she's a regular. */
const KEEPER: Partial<Record<PeopleMoment, readonly string[]>> = {
  hello: [
    'Miwa! My favourite face!',
    'Here comes our star, Miwa!',
    'The street’s awake: it’s Miwa!',
    'Miwa! You look radiant!',
    'I opened early just for you!',
    'Our Miwa! Fluffier than ever!',
  ],
  happy: [
    'That’s the smile we love!',
    'Miwa, you light up the street!',
    'That grin’s good for business!',
  ],
  grumpy: ['Still my favourite, Miwa.', 'Long day, beautiful?', 'Nobody sulks like our Miwa.'],
};

const BY_SHOP: Partial<Record<ShopKind, readonly string[]>> = {
  bakery: [
    'Golden as my best loaf!',
    'That tail? Pure croissant!',
    'Baked to perfection, you are!',
    'I named a bun after you!',
  ],
  patisserie: [
    'Sweeter than my éclairs!',
    'Glazed to perfection, Miwa!',
    'A cherry on top of my day!',
  ],
  flowers: [
    'Prettier than my peonies!',
    'The roses are blushing, Miwa!',
    'You’re the pick of the bunch!',
  ],
  cafe: ['Our best regular!', 'Caramel coat, extra foam!', 'I draw you in the latte foam!'],
  tea: [
    'A calm heart and a fine tail.',
    'A golden blend, our Miwa.',
    'You warm me more than sencha.',
  ],
  pet: [
    'My best customer!',
    'Model of the month, Miwa!',
    'The parrot says ’pretty girl’!',
    'Every biscuit here loves you!',
  ],
  cheese: [
    'What a nose! A true expert.',
    'Aged like a fine gouda!',
    'Mild, golden, unforgettable!',
  ],
  greengrocer: [
    'Pick of the crop, that one!',
    'A real peach, our Miwa!',
    'Fresher than my lettuces!',
  ],
  books: [
    'She’s a classic, our Miwa.',
    'I’d read a trilogy about her.',
    'Page one: a perfect dog.',
  ],
  records: [
    'She’s a number one hit!',
    'Smoother than vinyl, that coat',
    'No scratches. Mint condition!',
  ],
  ramen: [
    'Tail like my best noodles!',
    'Rich and golden, like my broth!',
    'Extra egg for that face!',
  ],
  bento: [
    'Neat as a bento, our Miwa!',
    'You’re the best bit of my day!',
    'I cut the carrots like you!',
  ],
  gelato: ['Toffee swirl! My favourite!', 'You’d melt anyone, Miwa!', 'Two scoops of adorable!'],
  toys: [
    'Cuter than all my teddies!',
    'I’d sell out of Miwa toys!',
    'The robots salute you, Miwa!',
  ],
  garden: [
    'Loveliest thing on the street!',
    'You make the plants grow!',
    'Better than a bed of tulips!',
  ],
  stationery: [
    'I’d put her on a stamp!',
    'I’ve drawn you nine times!',
    'Worth a thousand words, Miwa!',
  ],
};

const PARROT = ['The parrot’s a fan! Uh-oh.', 'Now the parrot does it too!'];

/** What someone might say: their own words first, then what anybody would (`others`). */
export interface Lines {
  own: readonly string[];
  others: readonly string[];
}

export function linesFor(
  moment: PeopleMoment,
  role: StandingRole | WalkerRole,
  kind?: ShopKind,
): Lines {
  const any = EVERYONE[moment];
  if (role === 'girl' || role === 'boy') return { own: CHILD[moment] ?? any, others: [] };
  if (role === 'keeper') {
    if (kind === 'pet' && moment === 'scream') return { own: PARROT, others: any };
    const shop = moment === 'hello' && kind ? (BY_SHOP[kind] ?? []) : [];
    return { own: [...shop, ...(KEEPER[moment] ?? any)], others: any };
  }
  const own = OWN[role];
  // (In good spirits, their usual compliments do as well.)
  if (moment === 'happy')
    return { own: [...(own?.happy ?? []), ...(own?.hello ?? [])], others: any };
  return { own: own?.[moment] ?? any, others: any };
}
