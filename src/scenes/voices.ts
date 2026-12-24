import type { FriendId } from '@/sim/Friend';
import type { FindKind } from '@/sim/Finds';
import type { GagId } from '@/sim/gags';
import type { ShopKind } from '@/sim/street';

/**
 * What each owner says, by moment. Placeholders: {item} (the thing bought), {shop}
 * (that kind of shop), {min} (minutes), {reason} (what they must be home for, as said
 * to Miwa: "your nap"). Nobody repeats a line while there's another to say (LineMemory).
 */
export interface Voice {
  /** Taking over the leash (the player switched owners). */
  takeOver: readonly string[];
  call: readonly string[];
  praise: readonly string[];
  treat: Readonly<Record<'lure' | 'reward' | 'snack', readonly string[]>>;
  start: readonly string[];
  warn: readonly string[];
  done: readonly string[];
  timeUp: readonly string[];
  rainStart: readonly string[];
  rainStop: readonly string[];
  /** Setting out on a snowy day; Miwa's zoomies in it; and head-first into it. */
  snow: readonly string[];
  zoomies: readonly string[];
  snowDive: readonly string[];
  /** Coming out of a shop Miwa asked to go into. */
  eager: readonly string[];
  /** She's locked onto a shop door; she won't go in; she held out. */
  pull: readonly string[];
  balk: readonly string[];
  giveUp: readonly string[];
  /** She's flopped flat on the pavement. */
  flop: readonly string[];
  /** Her mood turned happy, or grumpy. */
  moodHappy: readonly string[];
  moodGrumpy: readonly string[];
  /** Out of breath: Miwa's leading, back the way they came. */
  ledBack: readonly string[];
  /** Trying the door she refused again: still no. */
  refused: readonly string[];
  /** A treat at that door, and she's changed her mind. */
  reconsider: readonly string[];
  /** Stood firm as she bolted: stopped dead at the end of the leash. */
  held: readonly string[];
  /** She's off to read a lamp post or hydrant. */
  scent: readonly string[];
  soldOut: readonly string[];
  /** Coming out with something off the list; an ordinary visit; one she made a scene of. */
  bought: Readonly<Record<ShopKind, readonly string[]>>;
  exit: Readonly<Record<ShopKind, readonly string[]>>;
  gags: Readonly<Record<GagId, readonly string[]>>;
  /** Somebody in there gave Miwa a little something. */
  fed: Readonly<Partial<Record<ShopKind, readonly string[]>>>;
  fedAny: readonly string[];
  animals: Readonly<Record<AnimalLine, readonly string[]>>;
  /** What she turned up, when you let her; the glove's back. */
  finds: Readonly<Record<Exclude<FindKind, 'friend'>, readonly string[]>>;
  gloveBack: readonly string[];
  gloveKept: readonly string[];
  /** Got away with it; paid up; not welcome there; and none too welcome anywhere else. */
  away: readonly string[];
  paid: readonly string[];
  barred: readonly string[];
  snubbed: readonly string[];
  /** Two of her friends meet ({a} ran up to {b}) and start a game. */
  play: readonly string[];
  /** Her shiba friends: spotted, coming along, off home again. */
  friends: Readonly<
    Record<FriendId, Readonly<Record<'hello' | 'along' | 'bye', readonly string[]>>>
  >;
}

export type AnimalLine =
  | 'kittens'
  | 'cat'
  | 'catIgnored'
  | 'birds'
  | 'birdsIgnored'
  | 'greet'
  | 'bigDog'
  | 'dogIgnored'
  | 'yappy';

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
  treat: {
    lure: ['Treat, Miwa!', 'Look what I have!', 'Ooh, what’s this, Miwa?', 'Biscuit beats that!'],
    reward: ['Here you go!', 'You earned this one!', 'That’s for listening!', 'Good choice, Miwa!'],
    snack: ['Snack time!', 'Just because I love you.', 'One for you, Miwa.', 'Catch!'],
  },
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
    'Clear sky again, Miwa!',
    'Maybe there is a rainbow somewhere!',
    'That was refreshing!',
    'All fresh and clean. Onward!',
  ],
  snow: [
    'Miwa, look! It snowed in the night!',
    'Everything is white! Come on, Miwa!',
    'Snow! First paw prints are yours, Miwa!',
    'A snow day! Smell how fresh it is!',
  ],
  zoomies: [
    'There she goes! Snow zoomies!',
    'Wheee! Look at you go!',
    'Somebody likes the snow!',
    'Run, little snowplough, run!',
    'Mind my knees, Miwa!',
  ],
  snowDive: [
    'Head first! Naturally.',
    'Did you find anything, Miwa?',
    'You have a white nose!',
    'And she is in up to her ears!',
    'Is it tasty snow?',
  ],
  eager: ['Happy now, Miwa?', 'You got your way again.', 'Was that worth the pulling?'],
  pull: ['What is it, Miwa?', 'You smell something, huh?', 'Again?!', 'Okay, okay…'],
  balk: ['Come on, Miwa!', "It's just a shop!", "Don't be silly.", 'Pretty please?'],
  giveUp: ['Fine, next time.', "Okay, we'll skip it.", 'You win this one.'],
  refused: ['Still no? Okay, okay.', 'Another shop first, then?', 'Right. Not this one yet.'],
  reconsider: ['There we go!', 'Bribery works!', 'Good girl, in we go.'],
  held: ['Not today, kitty!', 'Nope! Got you, Miwa.', 'Saw that coming!', 'Nice try, missy.'],
  scent: [
    'Catching up on the local news?',
    'Every lamp post, Miwa?',
    'Who was here? Anyone we know?',
    'Go on, have a good sniff.',
  ],
  flop: [
    'Not the flop, Miwa!',
    'Pancake mode. Great.',
    'The pavement is not a bed!',
    "Oh no, she's melted.",
  ],
  moodHappy: [
    "There's that shiba smile!",
    'Look at that curly tail go!',
    'Happy girl, happy walk!',
  ],
  moodGrumpy: [
    'Uh-oh, full shiba stubborn mode.',
    'Okay, okay, I hear you, Miwa.',
    "I'll make it up to you, Miwa.",
  ],
  ledBack: [
    'Miwa, wait, I need a minute!',
    'Wrong way, Miwa! Okay, you lead…',
    'Puff… where are we going?',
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
    greengrocer: ['Ripe pears! Sweet and juicy.', 'The best pears on the street, Miwa.'],
    gelato: ['Pistachio gelato. Not for dogs, Miwa!', 'Gelato! Quick, before it melts.'],
    toys: ['A teddy bear for my niece. So soft!', 'Look, Miwa: a teddy. Not yours!'],
    records: ['A jazz record! Sunday sorted.', 'Real vinyl, Miwa. Listen to that.'],
    cheese: ['Aged gouda. I can smell it already.', 'Gouda! Yes, Miwa, I know you can smell it.'],
  },
  exit: {
    cafe: [
      "No, you can't have my croissant.",
      'Everyone wanted to pet you!',
      'You like it in there, don’t you?',
    ],
    tea: [
      'Did you like all those smells?',
      'You sat so nicely in there.',
      "You can't drink matcha, silly.",
    ],
    bakery: [
      "You didn't have to stare at the baguettes.",
      'I know, it smelled amazing in there.',
      'You sniffed the whole bottom shelf!',
    ],
    patisserie: [
      'No cake for dogs, sorry Miwa.',
      'I saw you looking at that éclair.',
      'Such good manners near all that cake!',
    ],
    bento: [
      'You sniffed out the salmon, didn’t you?',
      'Sushi is not for dogs, Miwa.',
      'Stop licking your lips, Miwa.',
    ],
    ramen: [
      "You can't slurp noodles, Miwa.",
      'Smells good in there, doesn’t it?',
      'Everyone loved you in there!',
    ],
    books: [
      'We are not buying the cat book.',
      'Did you find anything good to sniff?',
      'So quiet in there! Good girl.',
    ],
    flowers: [
      'Smell the flowers, not the florist.',
      'Lovely in there, wasn’t it?',
      'You sniffed every single bucket!',
    ],
    stationery: [
      "No, the stickers aren't treats.",
      'All that paper, and nothing to eat.',
      'You sat like a good office dog.',
    ],
    garden: [
      'No digging in there. Well done!',
      'So many green smells!',
      'Thank you for leaving the pots alone.',
    ],
    pet: [
      'You sniffed every single shelf.',
      'Yes, that was the good shop.',
      'We can’t take all of it home, Miwa.',
    ],
    greengrocer: ['You sniffed every crate, Miwa.', 'Fresh and crunchy in there!'],
    gelato: ['It’s cold in there, isn’t it?', 'No gelato for dogs. I know. I know.'],
    toys: ['So many toys, and you were so good!', 'No, we can’t take them all home.'],
    records: ['You liked the jazz, admit it.', 'Your ears never stopped moving!'],
    cheese: ['Your nose never stopped, did it?', 'That was the best-smelling shop ever.'],
  },
  gags: {
    baguette: [
      'Miwa! We haven’t paid for that baguette!',
      'That baguette isn’t ours, Miwa!',
      'Um, Miwa? The baguette?',
    ],
    foam: [
      'You’ve got a foam moustache, Miwa!',
      'Whose cappuccino was that?',
      'Very distinguished. Lick it off!',
    ],
    prints: [
      'You left nose prints on the glass!',
      'They’ll be cleaning that all day!',
      'You had the best view in there.',
    ],
    frosting: [
      'There’s blueberry cream on your nose!',
      'And who tested the blueberry cake?',
      'No cake, I said. And yet…',
    ],
    nap: [
      'You napped through the whole thing!',
      'Good morning, sleepyhead!',
      'Was the tea house too cosy?',
    ],
    daisy: [
      'A daisy! It suits you, Miwa.',
      'The florist did your hair! Lovely.',
      'Look at you, all dressed up!',
    ],
    pollen: [
      'How many flowers did you sniff?',
      'Your nose is yellow! Bless you!',
      'Uh-oh. I know that face…',
    ],
    glasses: [
      'Reading glasses! So clever, Miwa.',
      'And what are we reading, professor?',
      'You do look smarter in those.',
    ],
    pencil: [
      'That is a pencil, not a stick!',
      'Going to write a letter, Miwa?',
      'I’ll take that, thank you!',
    ],
    note: [
      'There’s a sticky note on you!',
      'Somebody left you a message, Miwa.',
      'Reminder: one very good dog.',
    ],
    mud: [
      'You found the only mud in there!',
      'Paw prints everywhere, Miwa!',
      'Who’s been digging in the pots?',
    ],
    prawn: [
      'Is that a fried prawn?! We didn’t buy that!',
      'Miwa! That prawn isn’t paid for!',
      'Oh no. Whose prawn is that?',
    ],
    noodle: [
      'You’ve got noodles, Miwa. Slurp!',
      'So you can slurp noodles!',
      'Table manners, missy!',
    ],
    duck: [
      'Okay, ONE squeaky duck.',
      'Squeak, squeak! You chose that one?',
      'I heard that squeak all over the shop!',
    ],
    carrot: [
      'Miwa! We haven’t paid for that carrot!',
      'A carrot heist? Really, Miwa?',
      'That carrot isn’t ours, missy!',
    ],
    pistachio: [
      'You licked the pistachio, Miwa!',
      'There’s gelato on your nose!',
      'Green looks good on you!',
    ],
    plush: [
      'You adopted a stuffed dog!',
      'Is that your new friend, Miwa?',
      'Gently! He’s very soft.',
    ],
    howl: [
      'You howled along to the music!',
      'What a voice! Encore, Miwa!',
      'They asked if you do weddings!',
    ],
    cheese: [
      'That’s a whole wedge! We haven’t paid!',
      'Miwa! That cheese isn’t ours!',
      'You found the cheese. We didn’t buy it!',
    ],
  },
  fed: {
    cafe: [
      'A puppuccino! Lucky girl.',
      'Cream just for you! Aren’t you lucky?',
      'The barista spoiled you again!',
    ],
    tea: ['A rice cracker, just for you!', 'They saved you a biscuit. So kind!'],
    bakery: [
      'A dog biscuit, fresh from the oven!',
      'One biscuit means one, Miwa.',
      'The baker has a soft spot for you!',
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
  finds: {
    glove: [
      'A yellow glove! Somebody was looking for that…',
      'That’s the lost glove! Take it back, or keep it?',
      'Clever nose! They’re just back that way.',
    ],
    biscuits: [
      'A whole bag of biscuits! Well sniffed!',
      'Jackpot! I’ll carry the rest.',
      'Biscuits! That nose is magic.',
    ],
    ball: [
      'You found a ball! Look at you!',
      'Finders keepers, Miwa!',
      'Best day ever, isn’t it? A ball!',
    ],
    butterfly: [
      'Hold still… it’s on your nose!',
      'Oh, Miwa! You’ve made a friend!',
      'It thinks you’re a flower!',
    ],
    kittens: [
      'Kittens! Oh, look at them!',
      'Three of them! Gently, Miwa.',
      'I can’t. They’re too small. I can’t.',
    ],
    pigeon: [
      'Miwa. There’s a pigeon on you.',
      'You’ve got a passenger!',
      'Don’t look now, but… pigeon.',
    ],
  },
  gloveBack: ['You’re a hero, Miwa!', 'Case closed, detective!', 'You made somebody’s day!'],
  gloveKept: [
    'All right, it’s yours now, Miwa!',
    'Finders keepers, then!',
    'Your very own glove. You goose!',
  ],
  away: [
    'Run, Miwa! Oh, we’re terrible!',
    'We got away with it! Shh!',
    'I can’t believe we did that!',
  ],
  paid: [
    'There. All paid for!',
    'Now it tastes even better, doesn’t it?',
    'Good girl. Honest paws!',
  ],
  barred: ['Not that one, Miwa. They remember us!', 'We’d better not show our faces there!'],
  snubbed: [
    'No treats for you. Word’s got round!',
    'They’ve heard about you, Miwa!',
    'They were watching you the whole time!',
  ],
  play: [
    '{a} and {b}! Best friends!',
    'Oh, {a} came all this way for {b}!',
    'Go on, {b}, {a} wants to play!',
    'Zoomies! {a} and {b} have the zoomies!',
    'Look at {a} and {b} go, Miwa!',
  ],
  friends: {
    kuro: {
      hello: [
        'It’s Kuro! Say hello!',
        'Look who’s here! Morning, Kuro!',
        'Your friend Kuro, Miwa!',
      ],
      along: [
        'Coming with us, Kuro? Lovely!',
        'Two shibas! I’m so lucky!',
        'Kuro’s walking us today!',
      ],
      bye: ['Bye, Kuro! See you soon!', 'Home you go, Kuro. Thank you!'],
    },
    goma: {
      hello: [
        'Goma! Love the bandana!',
        'It’s Goma, toasted just right!',
        'There’s Goma! Go on, Miwa!',
      ],
      along: [
        'Lead on, Goma! You know the way.',
        'Goma’s showing us the good corners!',
        'Sesame and orange. What a pair!',
      ],
      bye: ['Bye, Goma! Stay dapper!', 'Thanks for the tour, Goma!'],
    },
    mochi: {
      hello: [
        'Mochi! You fluffy little rice cake!',
        'I hear a bell… it’s Mochi!',
        'Look, Miwa, it’s Mochi!',
      ],
      along: [
        'Jingle along with us, Mochi!',
        'Mochi’s coming! Listen to that bell!',
        'A shiba and a snowball. Perfect.',
      ],
      bye: ['Bye-bye, Mochi! Jingle safely!', 'Off you roll, Mochi!'],
    },
    kinako: {
      hello: [
        'Kinako! Oh, look at that bow!',
        'It’s baby Kinako! Gently, Miwa.',
        'Hello, tiny Kinako!',
      ],
      along: [
        'Keep up, little Kinako! Good girl!',
        'Miwa, you’re a big sister today!',
        'Those tiny legs! Go, Kinako!',
      ],
      bye: ['Nap time, Kinako! Bye!', 'Run home, little one!'],
    },
  },
  animals: {
    kittens: ['What’s in the box, Miwa? Gently!', 'Shh… I think there are kittens.'],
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
    birdsIgnored: ['Lovely pigeons today.', 'Hello, birdies!', 'Hello there, pigeons!'],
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

/**
 * Him: a big, bald samurai. Few words, soft on Miwa, and he talks like The Art of War
 * (and a little Musashi): every walk a campaign, every cat a battle best not fought.
 * The walk is squeezed in before his training ({reason}: shodo practice, kumite…).
 */
const SAMURAI: Voice = {
  takeOver: [
    'I take command. Come, Miwa.',
    'With me now, little warrior.',
    'At your service, Miwa.',
  ],
  call: ['Miwa! To my side.', 'Miwa. With me.', 'Here, little warrior.', 'Miwa! Heel.'],
  praise: [
    'Swift as the wind. Well done.',
    'Quiet as the forest. Good girl.',
    'Discipline wins battles, Miwa.',
    'You honour me, Miwa.',
    'A true companion.',
    'Victory begins with discipline.',
    'I am proud of you.',
    'Strong and loyal. Good.',
  ],
  treat: {
    lure: [
      'Offer bait, and the enemy follows.',
      'A biscuit is a mighty weapon.',
      'This way lies glory. And chicken.',
    ],
    reward: ['Reward the brave. Well done.', 'Honour, and a biscuit.', 'Discipline tastes good.'],
    snack: ['A gift, little one.', 'Rations for the warrior.', 'Eat. Then we march.'],
  },
  start: [
    'Speed is the essence of war. {min} minutes till {reason}!',
    'Plan, then march. {min} minutes before {reason}.',
    'Every battle is won before it is fought. {min} minutes, Miwa.',
    'A warrior is never late. {min} minutes till {reason}.',
  ],
  warn: [
    'Swift as the wind, Miwa! {min} minutes.',
    '{min} minutes left. Strike like fire!',
    'Only {min} minutes till {reason}. Focus!',
  ],
  done: [
    'Victory, Miwa! Just in time for {reason}.',
    'Win first, then go to battle. We did. Now, {reason}.',
    'The campaign is won. Now, {reason}.',
    'Well fought, Miwa. Right on time for {reason}.',
  ],
  timeUp: [
    'A wise warrior knows when to retreat. Home, Miwa.',
    'Retreat today, fight tomorrow. Off to {reason}.',
    'Enough for today. Tomorrow we return.',
    'We fought well, Miwa. The rest another day.',
  ],
  rainStart: [
    'Know the weather, win the day. Onward.',
    'Rain. A warrior does not melt.',
    'Umbrella up. Stay close, little one.',
    'Rain cleans the street. Good.',
  ],
  rainStop: [
    'The sky clears. As it should.',
    'Sun again. We endured.',
    'The storm yields to us, Miwa.',
  ],
  snow: [
    'Fresh snow. A blank scroll, Miwa.',
    'Snow. The street holds its breath.',
    'Walk softly. We are first today.',
    'White morning. Write on it with your paws.',
  ],
  zoomies: [
    'Swift as the winter wind!',
    'A cavalry charge of one. Magnificent.',
    'Yes! Scatter them, little one!',
    'Such footwork. I take notes.',
  ],
  snowDive: [
    'A bold attack. The snow yields.',
    'You strike without fear. Good.',
    'White nose. A badge of honour.',
    'What does the snow tell you, scout?',
  ],
  eager: ['You chose the ground. Happy?', 'Your wish was granted.', 'Was that worth the pulling?'],
  pull: [
    'What do you see, scout?',
    'Patience, Miwa. Opportunity comes.',
    'Hold. Do not charge blindly.',
    'Very well…',
  ],
  balk: [
    'Courage, Miwa. It is only a shop.',
    'Fear is the first enemy. Come.',
    'Do not be stubborn.',
    'Please, little one.',
  ],
  giveUp: [
    'Retreat is also strategy.',
    'Know when not to fight. Fine.',
    'You win this battle. Not the war.',
  ],
  refused: [
    'A closed gate is a lesson in patience.',
    'Go around. Then return.',
    'The same door twice? No.',
  ],
  reconsider: [
    'Every gate has its key.',
    'Persuasion, not force.',
    'The wise general pays his troops.',
  ],
  held: [
    'The mountain does not move.',
    'Anticipate. Then hold.',
    'Firm ground wins, Miwa.',
    'I saw your plan, little one.',
  ],
  scent: [
    'Gather intelligence, little scout.',
    'Know the terrain. Read it well.',
    'Spies were here. Report, Miwa.',
    'Study the ground. Then we march.',
  ],
  flop: [
    'Immovable as the mountain. Truly.',
    'A perfect defence. Now rise.',
    'A warrior does not lie down, Miwa.',
    'The flop. Again.',
  ],
  moodHappy: ['A light heart walks far.', 'You smile like a fox, little one.', 'Harmony. Good.'],
  moodGrumpy: [
    'A small dog, a mountain of stubbornness.',
    'I have offended the general.',
    'Anger passes. Patience, little one.',
  ],
  ledBack: [
    'Breath first. Then the road.',
    'Lead on, then. Briefly.',
    'The student leads… for now.',
  ],
  soldOut: [
    'No {item}. Water finds another way. Another {shop}!',
    'Out of {item}. We adapt. Another {shop}.',
    'Sold out. A warrior adapts. Onward!',
    'No {item} today. Not to worry, Miwa.',
  ],
  bought: {
    bakery: ['A fine baguette. Paws off, Miwa.', 'An army marches on its stomach.'],
    cafe: ['Strong beans. Strong mornings.', 'Espresso beans. A clear mind for battle.'],
    flowers: ['Tulips. Even warriors love flowers.', 'Fresh tulips. Not for eating.'],
    books: [
      '{item}. Know yourself, know the world.',
      '{item}! I will read it again.',
      'A warrior reads, Miwa. {item}.',
      '{item}. Wisdom for a quiet evening.',
    ],
    ramen: ['Miso ramen. Dinner is decided.', 'Ramen. Fuel for the warrior.'],
    tea: ['Proper sencha. Calm in a cup.', 'Sencha. Calm mind, clear aim.'],
    patisserie: ['Blueberry cake. A worthy reward.', 'Cake. Not for dogs, Miwa.'],
    garden: ['Fresh basil. It smells like summer.', 'Basil. Patience, grown in a pot.'],
    stationery: ['A notebook. For my battle plans.', 'Plan well, win easily. A notebook.'],
    bento: ['Salmon bento. Lunch is secured.', 'A good bento. We eat well today.'],
    pet: ['Lamb kibble, your favourite, Miwa.', 'Your kibble. As promised.'],
    greengrocer: ['Ripe pears. Simple things are best.', 'Pears, in their season. Good.'],
    gelato: ['Pistachio gelato. A small reward.', 'Even a warrior eats gelato. Quickly.'],
    toys: ['A teddy bear. For my nephew. Truly.', 'A gift. Not for you, little one.'],
    records: ['Jazz. Discipline in freedom.', 'A record. Music calms the spirit.'],
    cheese: ['Aged gouda. Patience, made food.', 'Aged cheese: time is the master.'],
  },
  exit: {
    cafe: [
      'My croissant is not for you.',
      'Everyone bowed to you, Miwa.',
      'A fine resting place for warriors.',
    ],
    tea: ['Matcha is not for dogs.', 'Calm and quiet. Good girl.', 'You sat with great dignity.'],
    bakery: [
      'You stared down every baguette.',
      'It smelled good. I know.',
      'You resisted. A strong mind.',
    ],
    patisserie: [
      'No cake for dogs. Sorry.',
      'The éclair did not tempt you. Much.',
      'Discipline, among the cakes.',
    ],
    bento: [
      'You found the salmon by nose alone.',
      'Sushi is not for dogs, Miwa.',
      'Stop licking your lips.',
    ],
    ramen: [
      'You cannot slurp noodles, Miwa.',
      'They all loved you in there.',
      'A hot broth warms the heart.',
    ],
    books: [
      'We are not buying the cat book.',
      'Silence. You do it well.',
      'You sniffed the wisdom of ages.',
    ],
    flowers: ['Smell the flowers, not the florist.', 'Even you walked softly in there.'],
    stationery: ['Paper. No threat to us.', 'You sat like a scribe. Good.'],
    garden: [
      'No digging. True restraint.',
      'You left the pots in peace.',
      'A garden calms the mind.',
    ],
    pet: ['You inspected every shelf.', 'A well stocked armoury.'],
    greengrocer: ['You inspected every crate. Thorough.', 'The carrots are safe. For now.'],
    gelato: ['You stared at the gelato. I saw.', 'A sweet shop. A test of will.'],
    toys: ['A stuffed dog is not an enemy.', 'So many toys. You were strong.'],
    records: ['Music and dog. A fine pair.', 'You listened well, Miwa.'],
    cheese: ['Your nose led the whole way.', 'You stood guard by the gouda.'],
  },
  gags: {
    baguette: [
      'Miwa. That baguette is unpaid.',
      'You carry a stolen sword, Miwa.',
      'The baker’s bread is not ours.',
    ],
    foam: [
      'The moustache of an old master.',
      'You wear foam with honour.',
      'Whose cappuccino has fallen?',
    ],
    prints: [
      'You have signed the glass, Miwa.',
      'A scout presses close. Too close.',
      'Nose prints. Our mark on history.',
    ],
    frosting: [
      'Blueberry on the nose. A confession.',
      'The cake has been tested, I see.',
      'Evidence, little one. On your nose.',
    ],
    nap: [
      'You slept as the mountain sleeps.',
      'Rest is also training.',
      'Awake, warrior. We march.',
    ],
    daisy: [
      'A flower. The warrior’s other face.',
      'Beauty and strength. Well worn.',
      'The florist honours you.',
    ],
    pollen: [
      'The flowers have marked you.',
      'Hold… a storm gathers in your nose.',
      'Yellow nose. Brave nose.',
    ],
    glasses: [
      'The scholar and the warrior: one path.',
      'You see clearly now, Miwa.',
      'A wise face. Wiser than mine.',
    ],
    pencil: [
      'The pen is mightier. Give it here.',
      'A pencil is not a stick.',
      'A small spear. I will carry it.',
    ],
    note: [
      'A message, delivered by dog.',
      'You carry secret orders, Miwa.',
      'A paw print. The seal of the general.',
    ],
    mud: [
      'You found the only mud. Of course.',
      'An army leaves tracks, Miwa.',
      'You dug well. Too well.',
    ],
    prawn: [
      'Miwa. We did not pay for that prawn.',
      'A stolen prawn weighs heavy.',
      'The chef will count his prawns.',
    ],
    noodle: ['So. You can slurp noodles.', 'One long noodle. One long life.', 'Slurp with honour.'],
    duck: [
      'A yellow captive. It squeaks.',
      'One squeaky duck. One.',
      'It talks too much, that duck.',
    ],
    carrot: [
      'Miwa. That carrot is not paid for.',
      'A stolen carrot. Consider your path.',
      'The carrot is not ours, Miwa.',
    ],
    pistachio: [
      'Green war paint. Fearsome.',
      'The gelato fought back, I see.',
      'You failed the test of will.',
    ],
    plush: [
      'You have taken a prisoner. Gently.',
      'A new recruit. A quiet one.',
      'Even warriors need a soft friend.',
    ],
    howl: [
      'You howled with the trumpet.',
      'Your war song, Miwa. Magnificent.',
      'A duet to stir the troops.',
    ],
    cheese: [
      'Miwa. That cheese is not paid for.',
      'A whole wedge. The honour of our house!',
      'A cheese taken is a debt owed.',
    ],
  },
  fed: {
    cafe: [
      'A puppuccino. You are spoiled.',
      'Cream, for a warrior. Hm.',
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
  finds: {
    glove: [
      'The lost glove. Its owner is behind us.',
      'Return it, Miwa? Or claim it?',
      'A glove. Someone back there is cold.',
    ],
    biscuits: [
      'Spoils of war! Well scouted.',
      'Supplies! The army marches on.',
      'A fine nose wins the campaign.',
    ],
    ball: ['A trophy! Bear it proudly.', 'The orb is yours, Miwa.', 'To the victor, the ball.'],
    butterfly: [
      'Be still. The butterfly has chosen.',
      'Even the wind bows to you.',
      'A haiku sits upon your nose.',
    ],
    kittens: [
      'Three small warriors. I am undone.',
      'Kittens. I… have dust in my eye.',
      'Guard them well, mother cat.',
    ],
    pigeon: [
      'A general must have a mount.',
      'Walk softly. You carry a rider.',
      'The enemy has changed sides!',
    ],
  },
  gloveBack: [
    'A debt of honour, repaid.',
    'Well done. The hand is warm again.',
    'Kindness is the greater victory.',
  ],
  gloveKept: [
    'So be it. The glove is yours.',
    'A trophy. We shall not speak of it.',
    'You have chosen, little one.',
  ],
  away: [
    'A swift retreat. Tell no one.',
    'We fled. The poets will be kind.',
    'Today we are bandits, Miwa.',
  ],
  paid: ['The debt is settled.', 'Honour restored. Eat in peace.', 'We walk with heads high.'],
  barred: ['That door is closed to bandits.', 'We may not return there today.'],
  snubbed: [
    'Our name goes before us, Miwa.',
    'No gifts for bandits.',
    'They guard their shelves from us.',
  ],
  play: [
    '{a} challenges {b}. An honourable duel!',
    '{a} and {b}. Old rivals, older friends.',
    'Observe the footwork, Miwa.',
    '{b} accepts the challenge!',
    'A bow before battle. Well raised, {b}.',
  ],
  friends: {
    kuro: {
      hello: [
        'Kuro. A shiba of honour.',
        'We are well met, Kuro.',
        'Greet your old comrade, Miwa.',
      ],
      along: [
        'Kuro! March with us, old friend.',
        'An ally joins the column.',
        'Two shibas. We cannot be defeated.',
      ],
      bye: ['Farewell, Kuro. Until next time.', 'Go well, brave Kuro.'],
    },
    goma: {
      hello: [
        'Goma. The scout in indigo.',
        'A fine bandana, Goma.',
        'Goma knows every road, Miwa.',
      ],
      along: [
        'Scout ahead, Goma.',
        'Goma takes the vanguard. Good.',
        'With Goma, no ambush can surprise us.',
      ],
      bye: ['Your scouting is done, Goma.', 'Rest well, Goma. The road is safe.'],
    },
    mochi: {
      hello: [
        'The bell announces Lady Mochi.',
        'Mochi. White as the first snow.',
        'Bow politely, Miwa. It is Mochi.',
      ],
      along: [
        'We march to the sound of the bell.',
        'Mochi honours us with her company.',
        'Snow walks beside fire. Beautiful.',
      ],
      bye: ['Farewell, Mochi. The bell fades.', 'Until the next snow, Mochi.'],
    },
    kinako: {
      hello: [
        'Kinako. Small, and afraid of nothing.',
        'Young Kinako. A great bow, a greater heart.',
        'Be gentle, Miwa. She is an apprentice.',
      ],
      along: [
        'Short legs. Great spirit.',
        'Watch and learn, young Kinako.',
        'Miwa, you have a pupil today.',
      ],
      bye: ['Well marched, little Kinako.', 'Home, apprentice. You have earned a nap.'],
    },
  },
  animals: {
    kittens: ['A fortress of cardboard. Approach softly.', 'Something stirs in the box.'],
    cat: [
      'Know your enemy. It is a cat.',
      'Steady. Do not take the bait.',
      'A cat. Let it pass, Miwa.',
      'Leave the cat in peace, Miwa.',
    ],
    catIgnored: [
      'To win without fighting: supreme skill.',
      'The cat is beneath us. Good.',
      'Fine discipline, Miwa.',
    ],
    birds: [
      'Pigeons. A feint. Hold, Miwa!',
      'Do not chase what flies.',
      'Leave the birds, little hunter.',
    ],
    birdsIgnored: ['Still as the mountain. Good.', 'At ease, pigeons. We pass.'],
    greet: [
      'Make allies, Miwa. Greet with respect.',
      'Go on. Say hello.',
      'A worthy companion!',
      'Greet nicely, Miwa.',
    ],
    bigDog: ['When he is stronger, avoid him.', 'Stand tall, Miwa. I am here.'],
    dogIgnored: [
      'The best battle is the one never fought.',
      'To win without fighting. Wise.',
      'Walk on, then.',
    ],
    yappy: ['Loud drums, small army.', 'The noisy one has already lost.', 'Calm, Miwa. Calm.'],
  },
};

export const VOICES: Readonly<Record<OwnerId, Voice>> = { woman: WOMAN, samurai: SAMURAI };
