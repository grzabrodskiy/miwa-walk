import type { FriendId } from '@/sim/Friend';
import { KITTEN_ID } from '@/sim/Kitten';
import type { Breed } from '@/sim/NpcDog';
import { WALKER_ROLES, walkerRole, type WalkerRole } from '@/sim/people';
import { SHOP_KINDS, type ShopKind } from '@/sim/street';
import type { SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import { CAT_COATS } from '../CatView';
import { BREED_LOOKS } from '../dogBreeds';
import {
  ASKERS,
  gloveOwnerAt,
  pupOwnerAt,
  standingAt,
  type StandingPerson,
  type StandingRole,
  walletOwnerAt,
} from '../people/cast';
import { shopkeeper, SHOP_ITEMS } from '../shopItems';

type Local = Exclude<StandingRole, 'keeper'>;
/** Everybody there is to meet on the street, one key each. */
export type FriendKey =
  | `keeper:${ShopKind}`
  | `local:${Local}`
  | `walker:${WalkerRole}`
  | `pal:${FriendId}`
  | `dog:${Breed}`
  | `cat:${number}`
  | 'kittens'
  | 'mame';

interface About {
  name: string;
  /** What there is to say about them, once you've met. */
  line: string;
}

const LOCALS: Record<Local, About> = {
  granny: { name: 'Granny', line: 'Knitted her own shawl. Has offered to do one for Miwa.' },
  grandpa: { name: 'Grandpa', line: 'The sparrow thinks his cap is a nest. He hasn’t said no.' },
  girl: { name: 'Balloon girl', line: 'Would swap the balloon for Miwa. Has asked twice.' },
  boy: { name: 'Beetle catcher', line: 'No beetles today. One excellent dog, though.' },
  busker: { name: 'Busker', line: 'Working on a song about Miwa. It’s mostly chorus.' },
  photographer: { name: 'Photographer', line: 'Says Miwa has no bad side. She knows.' },
  dandy: { name: 'Dandy', line: 'Tips his hat only to dogs of quality. It’s been off all day.' },
  kimono: { name: 'Kimono lady', line: 'She bows, Miwa bows. It can go on for a while.' },
  sumo: { name: 'Wrestler', line: 'Never been moved in the ring. Melts at one paw.' },
};
const WALKERS: Record<WalkerRole, About> = {
  office: { name: 'Late for work', line: 'Late every morning. Never too late for Miwa.' },
  student: {
    name: 'Skateboarder',
    line: 'Promises Miwa a ride one day. Miwa is thinking about it.',
  },
  shopper: { name: 'Film star', line: 'Only takes off the sunglasses for Miwa.' },
  elder: { name: 'Kerchief lady', line: 'Slow and steady. Miwa slows down to match.' },
  cellist: { name: 'Cellist', line: 'Half musician, half cello, all smiles.' },
  courier: { name: 'Courier', line: 'Too many parcels to wave. Wiggles an elbow instead.' },
  agent: { name: 'Agent', line: 'Definitely not following anybody. Definitely likes dogs.' },
  hakama: { name: 'Graduate', line: 'Top of her class. Says Miwa should have a diploma, too.' },
};
const KEEPERS: Record<ShopKind, string> = {
  bakery: 'Up since four. Smells of bread, which Miwa has noticed.',
  cafe: 'Draws a shiba in the foam. It’s getting better.',
  flowers: 'Saves Miwa the petals that fall.',
  books: 'Reads aloud when it’s quiet. Miwa likes the ones with dogs.',
  ramen: 'The broth takes a day and a half. Miwa takes a second.',
  tea: 'Believes a good dog and a good tea can’t be rushed.',
  patisserie: 'One cake always comes out small. Purely by chance.',
  garden: 'Forgives digging. Almost encourages it.',
  stationery: 'Has a stamp of Miwa’s paw. Uses it on everything.',
  bento: 'Cuts the carrots into little dogs.',
  pet: 'Knows every tail on this street by name.',
  greengrocer: 'Polishes the pears. Lets Miwa choose one.',
  gelato: 'Has a flavor in mind called Shiba. Won’t say what’s in it.',
  toys: 'Tests every squeaker personally.',
  records: 'Swears Miwa’s ears move to the bass.',
  cheese: 'Cuts generously when somebody’s watching from down there.',
};
const PALS: Record<FriendId, About> = {
  kuro: { name: 'Kuro', line: 'Strong and silent. Sees off cats, pigeons and yappers.' },
  goma: { name: 'Goma', line: 'Follows her nose, and it knows all the shops.' },
  mochi: { name: 'Mochi', line: 'So calm it’s catching. You’ll hear the bell first.' },
  kinako: { name: 'Kinako', line: 'The littlest one. Everybody’s happier when she’s about.' },
};
const DOGS: Record<Breed, About> = {
  chihuahua: { name: 'Chihuahua', line: 'The smallest dog here, and in charge of it all.' },
  pomeranian: { name: 'Pomeranian', line: 'Mostly fluff. The rest is opinions.' },
  pug: { name: 'Pug', line: 'Snores standing up. A gift.' },
  dachshund: { name: 'Dachshund', line: 'The front half says hello first.' },
  terrier: { name: 'Terrier', line: 'Has a plan. It involves digging.' },
  beagle: { name: 'Beagle', line: 'Heard a biscuit open three streets away.' },
  spaniel: { name: 'Spaniel', line: 'Those ears have been in every puddle in town.' },
  poodle: { name: 'Poodle', line: 'Fresh from the salon. Look, don’t ruffle.' },
  collie: { name: 'Collie', line: 'Would like everybody to stand a little closer together.' },
  lab: { name: 'Labrador', line: 'Loves you. Loves Miwa. Loves that lamp post.' },
  husky: { name: 'Husky', line: 'Sings along when Miwa does.' },
  shepherd: { name: 'Shepherd', line: 'On duty. Permitted himself one wag.' },
  dane: { name: 'Great Dane', line: 'Enormous. Hides behind Miwa.' },
};
const CATS: readonly About[] = [
  { name: 'Gray tabby', line: 'Owns the wall. Lets the houses lean on it.' },
  { name: 'Black cat', line: 'Good luck, whatever you’ve heard.' },
  { name: 'White cat', line: 'Spotless. Nobody’s ever seen how.' },
  { name: 'Tuxedo cat', line: 'Always dressed for dinner. Always asks when it is.' },
  { name: 'Brown tabby', line: 'Purrs like a small motorbike.' },
  { name: 'Cream cat', line: 'Comes over for the company, and stays for the view.' },
];

export interface FriendPage {
  name: string;
  keys: readonly FriendKey[];
  /** Under the title once they've all been met. */
  full: string;
}
const names = <K extends string>(all: Record<K, unknown>) => Object.keys(all) as K[];

/** The friends' pages in Miwa's album. */
export const FRIEND_PAGES: readonly FriendPage[] = [
  {
    name: 'Neighbors',
    keys: [
      ...SHOP_KINDS.map((k) => `keeper:${k}` as const),
      ...names(LOCALS).map((k) => `local:${k}` as const),
      ...WALKER_ROLES.map((k) => `walker:${k}` as const),
    ],
    full: 'The whole street. She couldn’t be prouder.',
  },
  {
    name: 'Animals',
    keys: [
      ...names(PALS).map((k) => `pal:${k}` as const),
      ...names(BREED_LOOKS).map((k) => `dog:${k}` as const),
      ...CATS.map((_, i) => `cat:${i}` as const),
      'kittens',
      'mame',
    ],
    full: 'Every tail in town.',
  },
];
export const FRIEND_KEYS: readonly FriendKey[] = FRIEND_PAGES.flatMap((p) => p.keys);

const isA = <K extends string>(all: Record<K, unknown>, id: string): id is K => id in all;

/** Who that is, and where you'd come across them (for somebody you haven't met yet). */
export function aboutFriend(key: FriendKey): About & { hint: string } {
  const [kind, id = ''] = key.split(':');
  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  if (kind === 'keeper' && isA(KEEPERS, id))
    return {
      name: cap(shopkeeper(id)),
      line: KEEPERS[id],
      hint: `Sometimes out in front of a ${SHOP_ITEMS[id].shop}.`,
    };
  if (kind === 'local' && isA(LOCALS, id))
    return { ...LOCALS[id], hint: 'Likes to stand and watch the street go by.' };
  if (kind === 'walker' && isA(WALKERS, id))
    return { ...WALKERS[id], hint: 'Walks by, going the other way. Say hi in time.' };
  if (kind === 'pal' && isA(PALS, id))
    return { ...PALS[id], hint: 'A shiba, somewhere along the street.' };
  if (kind === 'dog' && isA(DOGS, id))
    return { ...DOGS[id], hint: 'Waits outside a shop for somebody.' };
  const cat = kind === 'cat' ? CATS[Number(id)] : undefined;
  if (cat) return { ...cat, hint: 'Sits by the wall. Say hi before Miwa gets ideas.' };
  if (kind === 'mame')
    return {
      name: 'Mame',
      line: 'Lost and found. She’s growing up on this street, and she knows whose nose it was.',
      hint: 'There’s a poster about her on a lamp post.',
    };
  return {
    name: 'The kittens',
    line: 'Three of them, one box, no rules.',
    hint: 'A cat who won’t run has a reason to stay.',
  };
}

const personKey = ({ role, kind }: Pick<StandingPerson, 'role' | 'kind'>): FriendKey =>
  role === 'keeper' ? `keeper:${kind}` : `local:${role}`;

/** Whoever's usually outside this building. */
export function keyAt(seed: number, chunk: number): FriendKey | null {
  const p = standingAt(seed, chunk);
  return p && personKey(p);
}

/**
 * Who you've just met, if that's what this is. `personAt`: whoever's standing outside a building,
 * as they are on the street (they may be there for something: see StreetPeople).
 */
export function whoMet(
  e: SimEvent,
  sim: WalkSim,
  personAt: (chunk: number) => StandingPerson | null = (chunk) => standingAt(sim.seed, chunk),
): FriendKey | null {
  const breed = (id: number): FriendKey | null => {
    const dog = sim.dogs.find((d) => d.id === id);
    if (!dog) return null;
    return dog.friend ? `pal:${dog.friend}` : `dog:${dog.breed}`;
  };
  switch (e.type) {
    case 'hello': {
      if (e.chunk === null) return sim.passer && `walker:${walkerRole(sim.seed, sim.passer.n)}`;
      const p = personAt(e.chunk);
      return p && personKey(p);
    }
    case 'ask':
      return e.how === 'done' ? `local:${ASKERS[e.kind]}` : null;
    case 'dogFriend':
    case 'shyOut':
      return breed(e.id);
    case 'catFriend':
      return e.id === KITTEN_ID ? 'mame' : `cat:${e.id % CAT_COATS}`;
    case 'kitten': {
      if (e.what === 'found') return 'mame';
      if (e.what === 'home') return 'local:girl';
      const p = e.what === 'told' ? personAt(e.chunk!) : null;
      return p && personKey(p);
    }
    case 'find':
      if (e.kind === 'kittens') return 'kittens';
      if (e.kind === 'puppy') return 'pal:kinako';
      return e.kind === 'friend' && e.friend ? `pal:${e.friend}` : null;
    case 'findEnd':
      if (e.how !== 'returned') return null;
      if (e.kind === 'glove') return personKey(gloveOwnerAt(sim.gloveWho, 0));
      if (e.kind === 'wallet') return personKey(walletOwnerAt(sim.seed, 0));
      return e.kind === 'puppy' ? personKey(pupOwnerAt(sim.seed, 0)) : null;
    default:
      return null;
  }
}
