import type { ShopKind } from '@/sim/street';

/**
 * What each owner says, by moment. Placeholders: {item} (the thing bought), {shop}
 * (that kind of shop), {min} (minutes), {reason} (what they must be home for, as said
 * to Miwa: "your nap"). Lines play from shuffle bags, so they rarely repeat.
 */
export interface Voice {
  /** Taking over the leash (the player switched owners). */
  takeOver: readonly string[];
  call: readonly string[];
  praise: readonly string[];
  treat: { readonly lure: string; readonly reward: string; readonly snack: string };
  start: readonly string[];
  warn: readonly string[];
  done: readonly string[];
  timeUp: readonly string[];
  rainStart: readonly string[];
  rainStop: readonly string[];
  /** Coming out of a shop Miwa asked to go into. */
  eager: readonly string[];
  /** She's locked onto a shop door; she won't go in; she held out. */
  pull: readonly string[];
  balk: readonly string[];
  giveUp: readonly string[];
  /** She's flopped flat on the pavement. */
  flop: readonly string[];
  soldOut: readonly string[];
  /** Coming out with something off the list; teasing Miwa about what she got up to. */
  bought: Readonly<Record<ShopKind, readonly string[]>>;
  exit: Readonly<Record<ShopKind, readonly string[]>>;
  /** Somebody in there gave Miwa a little something. */
  fed: Readonly<Partial<Record<ShopKind, readonly string[]>>>;
  fedAny: readonly string[];
  animals: Readonly<Record<AnimalLine, readonly string[]>>;
}

export type AnimalLine =
  'cat' | 'catIgnored' | 'birds' | 'birdsIgnored' | 'greet' | 'bigDog' | 'dogIgnored' | 'yappy';

export type OwnerId = 'woman' | 'samurai';
export const OWNER_IDS: readonly OwnerId[] = ['woman', 'samurai'];

/** Her: warm, chatty, a little teasing. */
const WOMAN: Voice = {
  takeOver: ['My turn, Miwa!', 'Hello again, Miwa!', "I've got you, Miwa."],
  call: ['Miwa!', 'Miwa, come!', 'Here, Miwa!', 'Miwa, this way!'],
  praise: [
    'Good girl!',
    'Wow!',
    'Good doge!',
    'Love you, Miwa!',
    'Best in class!',
    'Fantastic!',
    'Well done!',
    'So proud of you!',
  ],
  treat: { lure: 'Treat, Miwa!', reward: 'Here you go!', snack: 'Snack time!' },
  start: [
    "{min} minutes till {reason}, Miwa. Let's go!",
    'We have {min} minutes before {reason}. Quick shop!',
    'Shopping first, then {reason}. {min} minutes, Miwa!',
    '{min} minutes to get it all before {reason}. Easy!',
  ],
  warn: [
    '{min} minutes till {reason}, Miwa!',
    "Only {min} minutes left. Let's hurry!",
    'Hurry, Miwa! {min} minutes to go.',
  ],
  done: [
    'Great job, Miwa! Right on time for {reason}.',
    'All done, and just in time for {reason}!',
    'Well done, Miwa! Home in time for {reason}.',
    "That's everything! Off home for {reason}.",
  ],
  timeUp: [
    "It's time to go home. We'll finish the shopping another day.",
    'Oh well, time for {reason}! The rest can wait.',
    "Time's up, Miwa. Home for {reason}, we'll shop another day.",
    'That was a lovely walk anyway. The rest another day!',
  ],
  rainStart: [
    'Ooh, rain! Umbrella time.',
    'A little rain never hurt, Miwa!',
    'Good thing I brought the umbrella!',
    'Smell the rain. Lovely!',
    'Puddles! Careful, Miwa.',
  ],
  rainStop: [
    'The sun is back! Lovely.',
    'Blue sky again, Miwa!',
    'Maybe there is a rainbow somewhere!',
    'That was refreshing!',
    'All fresh and clean. Onward!',
  ],
  eager: ['Happy now, Miwa?', 'You got your way again.', 'Was that worth the pulling?'],
  pull: ['What is it, Miwa?', 'You smell something, huh?', 'Again?!', 'Okay, okay…'],
  balk: ['Come on, Miwa!', "It's just a shop!", "Don't be silly.", 'Pretty please?'],
  giveUp: ['Fine, next time.', "Okay, we'll skip it.", 'You win this one.'],
  flop: [
    'Not the flop, Miwa!',
    'Pancake mode. Great.',
    'The pavement is not a bed!',
    "Oh no, she's melted.",
  ],
  soldOut: [
    "Out of {item}! No worries, we'll find another {shop}.",
    'No {item} here. Another {shop}, Miwa. Onward!',
    "They'd just sold the last {item}. That's fine, more walk for us!",
    'No {item} today? Not to worry. Off we go!',
  ],
  bought: {
    bakery: ['Still warm! Smell that baguette, Miwa.', 'A perfect baguette. Paws off.'],
    cafe: ['Freshly roasted. Smell those beans!', 'Good espresso beans, at last.'],
    flowers: ['Look at these tulips, Miwa! Lovely.', 'Fresh tulips. Not for eating.'],
    books: [
      '{item}! I love to read it again.',
      "{item}. I've missed this one, Miwa.",
      'A fresh copy of {item}. Cosy evenings ahead!',
      '{item}. What a perfect gift for my niece!',
    ],
    ramen: ['Miso ramen. Dinner, sorted.', 'Cup ramen: dinner of champions.'],
    tea: ['Proper sencha. So fragrant.', 'The good sencha, at last.'],
    patisserie: ['That blueberry cake looks unreal.', 'Cake! Not for dogs, Miwa.'],
    garden: ['What a nice fresh basil!', 'Smell that basil. Pesto tonight.'],
    stationery: ['A new notebook. So many lists to make.', 'Such a nice notebook.'],
    bento: ['Salmon bento for lunch. Perfect.', 'Lunch is sorted, Miwa.'],
    pet: ['Lamb kibble, your favourite!', 'Look, Miwa: your kibble!'],
  },
  exit: {
    cafe: [
      'You charmed the barista again.',
      "No, you can't have my croissant.",
      'Everyone wanted to pet you!',
    ],
    tea: [
      'You napped through the whole tea!',
      'Did you enjoy your water bowl?',
      "You can't drink matcha, silly.",
    ],
    bakery: [
      "You didn't have to stare at the baguettes.",
      'You sniffed every single loaf!',
      'I know, it smelled amazing in there.',
    ],
    patisserie: [
      'That éclair was NOT for you.',
      'You left nose prints on the glass!',
      'No cake for dogs, sorry Miwa.',
    ],
    bento: [
      'You watched the chef the whole time.',
      'Sushi is not for dogs, Miwa.',
      'Stop licking your lips, Miwa.',
    ],
    ramen: [
      "You can't slurp noodles, Miwa.",
      'Were you begging under the counter?',
      'Everyone loved you in there!',
    ],
    books: [
      'You did not have to eat that book.',
      'We are not buying the cat book.',
      'Nobody reads that fast, Miwa.',
    ],
    flowers: [
      "Don't eat the tulips!",
      'You sneezed on the roses.',
      'Smell the flowers, not the florist.',
    ],
    stationery: [
      'That was a pencil, not a stick.',
      'You got ink on your paw!',
      "No, the stickers aren't treats.",
    ],
    garden: [
      "You can't dig in the plant pots!",
      'That was fertilizer, Miwa. Ew.',
      'You found the only mud in there.',
    ],
    pet: [
      'Okay, ONE squeaky toy.',
      'You picked the biggest treat bag again.',
      'You sniffed every single shelf.',
    ],
  },
  fed: {
    cafe: [
      'A puppuccino! Lucky girl.',
      'Whipped cream on your nose, Miwa!',
      'The barista spoiled you again!',
    ],
    tea: ['A rice cracker, just for you!', 'They saved you a biscuit. So kind!'],
    bakery: [
      'A dog biscuit, fresh from the oven!',
      'One biscuit means one, Miwa.',
      'Crumbs on your nose!',
    ],
    patisserie: ['A pup cake, just for you!', 'They made you a doggy macaron!'],
    bento: [
      'The chef likes you more than me.',
      'You sat so nicely for that chicken.',
      'A bit of salmon! Lucky girl.',
    ],
    ramen: ['A slice of chashu, just for you!', 'The chef saved you a bit of egg!'],
    pet: [
      'A free sample! Say thanks, Miwa.',
      'Was that treat yummy, Miwa?',
      'The nice lady gave you a chew!',
    ],
  },
  fedAny: ['Somebody spoiled you in there!'],
  animals: {
    cat: [
      'Here, kitty kitty!',
      'Miwa, leave the kitty alone!',
      "Oh, a cat. Don't even think about it!",
      'Hello, puss!',
      "Easy, Miwa. It's just a cat.",
    ],
    catIgnored: [
      'What a fluffy cat!',
      'Not bothered by the cat? Good girl.',
      'Look, a kitty! No? Okay.',
    ],
    birds: [
      'What nice pigeons!',
      'Miwa, leave the pigeons be!',
      'Look at all the pigeons!',
      'Not the birds, Miwa!',
    ],
    birdsIgnored: ['Lovely pigeons today.', 'Hello, birdies!', 'Morning, pigeons!'],
    greet: [
      'Want to meet a new friend?',
      'Say hello nicely, Miwa!',
      'What a cute pup!',
      'Ooh, a new friend!',
      'Hello there, doggy!',
    ],
    bigDog: ["What a big dog! It's okay, Miwa.", 'Gentle giant, Miwa. Be nice.'],
    dogIgnored: ['Too cool for that one, Miwa?', 'Not your type? Fair enough.', 'Hi, doggy!'],
    yappy: ["Someone's noisy today!", "Shh, little one, it's okay!", "Don't bark back, Miwa."],
  },
};

/** Him: a big, bald samurai. Few words, a warrior's turn of phrase, soft on Miwa. */
const SAMURAI: Voice = {
  takeOver: [
    'I take the leash. Come, Miwa.',
    'With me now, little warrior.',
    'At your service, Miwa.',
  ],
  call: ['Miwa! To my side.', 'Miwa. With me.', 'Here, little warrior.', 'Miwa! Heel.'],
  praise: [
    'Well done, warrior.',
    'Good girl. Truly.',
    'You honour me, Miwa.',
    "That's my brave girl.",
    'Strong and loyal. Good.',
    'Excellent, Miwa!',
    'I am proud of you.',
    'A true companion.',
  ],
  treat: {
    lure: 'Take it. And behave.',
    reward: 'Earned. Well done.',
    snack: 'A gift, little one.',
  },
  start: [
    '{min} minutes until {reason}, Miwa. We march!',
    '{min} minutes before {reason}. Swift and steady.',
    'Errands first, then {reason}. {min} minutes. Go!',
    'A warrior is never late. {min} minutes till {reason}.',
  ],
  warn: [
    '{min} minutes left. Move, Miwa!',
    'Only {min} minutes. Quicken your step.',
    '{min} minutes till {reason}. Focus!',
  ],
  done: [
    'Victory, Miwa! Just in time for {reason}.',
    'Mission complete. Home for {reason}, little warrior.',
    'Well fought, Miwa. Right on time for {reason}.',
    'Every item taken. Now, {reason}.',
  ],
  timeUp: [
    'Time to go home. We will finish the shopping another day.',
    'A wise warrior knows when to retreat. Home, Miwa.',
    'Enough for today. Home for {reason}. Tomorrow we return.',
    'We fought well, Miwa. The rest another day.',
  ],
  rainStart: [
    'Rain. A warrior does not melt.',
    'Only water, Miwa. Onward.',
    'Umbrella up. Stay close, little one.',
    'Rain cleans the street. Good.',
  ],
  rainStop: [
    'The sky clears. As it should.',
    'Sun again. We endured.',
    'Good. Dry paws ahead.',
    'The storm yields to us, Miwa.',
  ],
  eager: ['Happy now, Miwa?', 'Your wish was granted.', 'Was that worth the pulling?'],
  pull: ['What is it, Miwa?', 'You sense something?', 'Again?!', 'Very well…'],
  balk: [
    'Come, Miwa. Courage!',
    'It is only a shop.',
    'Do not be stubborn.',
    'Please, little one.',
  ],
  giveUp: ['Fine. Another time.', 'We skip it, then.', 'You win this battle.'],
  flop: [
    'A warrior does not lie down, Miwa.',
    'Rise, little one.',
    'The flop. Again.',
    'Up. Please.',
  ],
  soldOut: [
    'No {item}! No matter. Another {shop} awaits.',
    'Out of {item}. We press on to another {shop}.',
    'Sold out. A warrior adapts. Onward!',
    'No {item} today. Not to worry, Miwa.',
  ],
  bought: {
    bakery: ['A fine baguette. Paws off, Miwa.', 'Still warm. A good loaf.'],
    cafe: ['Strong beans. Strong mornings.', 'Good espresso beans. Excellent.'],
    flowers: ['Tulips. Even warriors love flowers.', 'Fresh tulips. Not for eating.'],
    books: [
      '{item}. A fine book for a quiet evening.',
      '{item}! I will read it again.',
      '{item}. My niece will love it.',
      'Even warriors read, Miwa. {item}.',
    ],
    ramen: ['Miso ramen. Dinner is decided.', 'Ramen. Fuel for the warrior.'],
    tea: ['Proper sencha. Calm in a cup.', 'The good sencha. At last.'],
    patisserie: ['Blueberry cake. A worthy reward.', 'Cake. Not for dogs, Miwa.'],
    garden: ['Fresh basil. It smells like summer.', 'Good basil. A fine harvest.'],
    stationery: ['A new notebook. For my battle plans.', 'A fine notebook.'],
    bento: ['Salmon bento. Lunch is secured.', 'A good bento. We eat well today.'],
    pet: ['Lamb kibble, your favourite, Miwa.', 'Your kibble. As promised.'],
  },
  exit: {
    cafe: [
      'You charmed the barista. Again.',
      'My croissant is not for you.',
      'Everyone bowed to you, Miwa.',
    ],
    tea: [
      'You slept through the whole tea.',
      'Matcha is not for dogs.',
      'Calm and quiet. Good girl.',
    ],
    bakery: [
      'You stared down every baguette.',
      'You sniffed every loaf. Thorough.',
      'It smelled good. I know.',
    ],
    patisserie: [
      'The éclair was not yours.',
      'Nose prints on the glass, Miwa.',
      'No cake for dogs. Sorry.',
    ],
    bento: [
      'You watched the chef like a hawk.',
      'Sushi is not for dogs, Miwa.',
      'Stop licking your lips.',
    ],
    ramen: [
      'You cannot slurp noodles, Miwa.',
      'Were you begging? Shameful. Cute.',
      'They all loved you in there.',
    ],
    books: [
      'You do not eat books, Miwa.',
      'We are not buying the cat book.',
      'No one reads that fast.',
    ],
    flowers: [
      'Do not eat the tulips.',
      'You sneezed on the roses.',
      'Smell the flowers, not the florist.',
    ],
    stationery: ['A pencil is not a stick.', 'Ink on your paw. Hm.', 'Stickers are not treats.'],
    garden: [
      'No digging in the pots.',
      'That was fertilizer, Miwa.',
      'You found the only mud. Of course.',
    ],
    pet: ['One squeaky toy. One.', 'The biggest treat bag again.', 'You inspected every shelf.'],
  },
  fed: {
    cafe: [
      'A puppuccino. You are spoiled.',
      'Cream on your nose, warrior.',
      'The barista spoils you.',
    ],
    tea: ['A rice cracker for you. Kind.', 'They saved you a biscuit. Bow, Miwa.'],
    bakery: ['A dog biscuit. Fresh from the oven.', 'One biscuit means one, Miwa.'],
    patisserie: ['A pup cake. Just for you.', 'A doggy macaron. Lucky girl.'],
    bento: ['The chef likes you more than me.', 'You sat well for that chicken.'],
    ramen: ['A slice of chashu. Lucky girl.', 'The chef saved you some egg.'],
    pet: ['A free sample. Say thank you.', 'A chew for you. Well earned.'],
  },
  fedAny: ['Somebody spoiled you in there.'],
  animals: {
    cat: [
      'A cat. Ignore it, Miwa.',
      'Steady. It is only a cat.',
      'Here, kitty. Do not run.',
      'Leave the cat in peace, Miwa.',
    ],
    catIgnored: [
      'Good. Cats are beneath us.',
      'Fine discipline, Miwa.',
      'A fluffy cat. We walk on.',
    ],
    birds: [
      'Pigeons. Hold, Miwa!',
      'Leave the birds, little hunter.',
      'Fine pigeons. Do not chase.',
    ],
    birdsIgnored: ['Peaceful birds. Good.', 'Morning, pigeons.'],
    greet: [
      'A new friend. Greet with respect.',
      'Go on. Say hello.',
      'A worthy companion!',
      'Greet nicely, Miwa.',
    ],
    bigDog: ['A big one. Stand tall, Miwa.', 'Do not fear. I am here.'],
    dogIgnored: ['Not interested? Wise.', 'Walk on, then.', 'Hello, dog.'],
    yappy: ['Loud little one.', 'Ignore the noise, Miwa.', 'Calm, Miwa. Calm.'],
  },
};

export const VOICES: Readonly<Record<OwnerId, Voice>> = { woman: WOMAN, samurai: SAMURAI };
