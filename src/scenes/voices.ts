import type { FriendId } from '@/sim/Friend';
import type { FindKind } from '@/sim/Finds';
import type { GagId } from '@/sim/gags';
import type { ShopKind } from '@/sim/street';
import type { Guess, WishId } from '@/sim/Wish';

/**
 * What each owner says, by moment. Placeholders: {item} (the thing bought), {shop}
 * (that kind of shop), {keeper} (whoever keeps it), {reason} (what they must be home for, as said
 * to Miwa: "your nap"). Nobody repeats a line while there's another to say (LineMemory).
 */
export interface Voice {
  /** Taking over the leash (the player switched owners). */
  takeOver: readonly string[];
  /** She's dug in, or off her own way: come along (for all the good it does). */
  call: readonly string[];
  /** …and she's still at it: she isn't listening, and they know it. */
  nag: readonly string[];
  praise: readonly string[];
  /** …once too often. */
  spoiled: readonly string[];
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
  finds: Readonly<Record<Exclude<FindKind, 'friend' | 'stick'>, readonly string[]>>;
  gloveBack: readonly string[];
  gloveKept: readonly string[];
  /** The wallet: its owner has it; it's gone on biscuits; and that wasn't them. */
  walletBack: readonly string[];
  walletKept: readonly string[];
  walletNot: readonly string[];
  /** Another walk: they've something for you; or they want it back. */
  friend: readonly string[];
  robbed: readonly string[];
  /** A dog too shy to come out; giving it a treat; and out it comes, for one treat or for the last. */
  shy: readonly string[];
  shared: readonly string[];
  shyOut: readonly string[];
  lastTreat: readonly string[];
  /** The lost puppy: there she is; home; or coming along; and wanting to play. */
  pupLost: readonly string[];
  pupHome: readonly string[];
  pupKept: readonly string[];
  romp: readonly string[];
  /** The missing kitten: setting out, with that much of the story still to come… */
  kittenStart: Readonly<
    Record<'prints' | 'witness' | 'hiding' | 'basket' | 'home', readonly string[]>
  >;
  /** …and a bit more of it. */
  kitten: Readonly<
    Record<'poster' | 'prints' | 'told' | 'found' | 'home' | 'scared', readonly string[]>
  >;
  /** Miwa's giving her paw to somebody in the street; and to you. */
  paw: readonly string[];
  pawMe: readonly string[];
  /** Stroking her; and she's ducked your hand. */
  pet: readonly string[];
  petDuck: readonly string[];
  /**
   * Her secret wish: something's on her mind; wondering what, a bit nearer each time; that was
   * it; and that wasn't (what you tried).
   */
  wishAsk: readonly string[];
  wishClues: Readonly<Record<WishId, Readonly<Record<'some' | 'plain', readonly string[]>>>>;
  wishYes: Readonly<Record<WishId, readonly string[]>>;
  wishNo: Readonly<Record<Guess, readonly string[]>>;
  /** Got away with it; paid up; not welcome there; and none too welcome anywhere else. */
  away: readonly string[];
  paid: readonly string[];
  /** Stopped by the Shiba police: took the ticket, gave the officer a treat, or ran. */
  police: Readonly<Record<'ticket' | 'bribed' | 'ran', readonly string[]>>;
  /** A photo of Miwa, a swap, a chat with the gossip; or a scream, or their back, instead. */
  asks: Readonly<Record<'photo' | 'swap' | 'gossip' | 'shooed' | 'left', readonly string[]>>;
  barred: readonly string[];
  snubbed: readonly string[];
  /** Another walk: setting out owing a {shop}, or in its good books; and what comes of it. */
  startOwed: readonly string[];
  startFond: readonly string[];
  settled: readonly string[];
  saved: readonly string[];
  /** Whoever got their glove back had a biscuit for her. */
  metAgain: readonly string[];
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
  takeOver: [
    'My turn, Miwa!',
    'Hello again, Miwa!',
    "I've got you, Miwa.",
    'Me again! Did you miss me?',
    'Right, Miwa, where were we?',
  ],
  call: [
    'Miwa!',
    'Miwa, come!',
    'Here, Miwa!',
    'Miwa, this way!',
    'Miwa, over here!',
    'Come on, sweetie!',
    'To me, Miwa!',
    'Yoo-hoo, Miwa!',
  ],
  nag: [
    'Miwa? Miwa. MIWA!',
    'Am I talking to your tail?',
    'I’ll just say it to the lamp post.',
    'Those lovely big ears, and for what?',
    'Hello? Miwa’s answering machine?',
    'Fine. I’ll be quiet. Watch me.',
    'You heard “biscuit” from three rooms away!',
    'I’m wearing your name out, aren’t I?',
    'All right, all right. No more shouting.',
  ],
  spoiled: [
    'Good g… oh dear. Look at that face!',
    'Who’s a… yes, all right, your majesty.',
    'I’ve made a monster. A gorgeous one!',
    'Oh no, now you believe me!',
    'Easy, Miwa! You’re only mostly perfect.',
    'That’s the look of a dog with a fan club.',
  ],
  praise: [
    'Good girl!',
    'Wow!',
    'Good doge!',
    'Love you, Miwa!',
    'Best in class!',
    'Fantastic!',
    'Well done!',
    'So proud of you!',
    'Clever clogs!',
    'That’s my girl!',
    'Look at you, being so good!',
    'Gold star, Miwa!',
    'You’re a marvel!',
    'Oh, you superstar!',
    'Best ears in the business!',
    'See? We’re a team!',
  ],
  treat: {
    lure: ['Treat, Miwa!', 'Look what I have!', 'Ooh, what’s this, Miwa?', 'Biscuit beats that!'],
    reward: ['Here you go!', 'You earned this one!', 'That’s for being you!', 'Good choice, Miwa!'],
    snack: ['Snack time!', 'Just because I love you.', 'One for you, Miwa.', 'Catch!'],
  },
  start: [
    "Not long till {reason}, Miwa. Let's go!",
    'A quick shop before {reason}, Miwa!',
    'Shopping first, Miwa, then {reason}!',
    'All of it before {reason}? Easy!',
    'One list, one very good dog. Go!',
    'Home in time for {reason}, Miwa!',
    'Bag, list, dog. Next stop, {reason}!',
    'Let’s see what’s in the shops before {reason}!',
  ],
  warn: [
    'It’s nearly time for {reason}, Miwa!',
    "It's getting late. Let's hurry!",
    'Hurry, Miwa! Time’s flying.',
    'Quick paws, Miwa!',
    'No time for more lamp posts!',
    'Tick tock, Miwa. Soon it’s {reason}.',
  ],
  done: [
    'Great job, Miwa! Right on time for {reason}.',
    'All done, and just in time for {reason}!',
    'Well done, Miwa! Home in time for {reason}.',
    "That's everything! Off home for {reason}.",
    'Everything on the list! You were brilliant. Now, {reason}!',
    'We did it, Miwa! And in time for {reason}!',
    'Full basket, happy dog. Time for {reason}!',
  ],
  timeUp: [
    "It's time to go home. We'll finish the shopping another day.",
    'Oh well, time for {reason}! The rest can wait.',
    "Time's up, Miwa. Home for {reason}, we'll shop another day.",
    'That was a lovely walk anyway. The rest another day!',
    'Never mind the list. You were good company, Miwa.',
    'Home we go. The shops will still be there tomorrow!',
  ],
  rainStart: [
    'Ooh, rain! Umbrella time.',
    'A little rain never hurt, Miwa!',
    'Good thing I brought the umbrella!',
    'Smell the rain. Lovely!',
    'Puddles! Careful, Miwa.',
    'Quick, under here with me!',
    'There goes my hair. Yours is fine!',
    'Rain! At least the puddles are free.',
  ],
  rainStop: [
    'The sun is back! Lovely.',
    'Clear sky again, Miwa!',
    'Maybe there is a rainbow somewhere!',
    'That was refreshing!',
    'All fresh and clean. Onward!',
    'And… it’s stopped! Shake it off, Miwa.',
    'Look at that blue! Just for us.',
    'Umbrella down, noses up!',
  ],
  snow: [
    'Miwa, look! It snowed in the night!',
    'Everything is white! Come on, Miwa!',
    'Snow! First paw prints are yours, Miwa!',
    'A snow day! Smell how fresh it is!',
    'Snow! I’ve got my warm boots on. Have you?',
    'Look at that, Miwa! Like icing sugar!',
    'Our street’s a snow globe!',
  ],
  zoomies: [
    'There she goes! Snow zoomies!',
    'Wheee! Look at you go!',
    'Somebody likes the snow!',
    'Run, little snowplough, run!',
    'Mind my knees, Miwa!',
    'Round and round and round she goes!',
    'Is there a brake on this dog?',
    'You’ll make me dizzy, Miwa!',
  ],
  snowDive: [
    'Head first! Naturally.',
    'Did you find anything, Miwa?',
    'You have a white nose!',
    'And she is in up to her ears!',
    'Is it tasty snow?',
    'And where’s the rest of you, Miwa?',
    'Diving for treasure?',
    'Come up for air!',
  ],
  eager: [
    'Happy now, Miwa?',
    'You got your way again.',
    'Was that worth the pulling?',
    'See? It was only a shop.',
    'I hope it was everything you dreamed of.',
    'You and your shops, Miwa!',
  ],
  pull: [
    'What is it, Miwa?',
    'You smell something, huh?',
    'Again?!',
    'Okay, okay…',
    'Where’s the fire, Miwa?',
    'I’m coming, I’m coming!',
    'My arm, Miwa. My arm!',
    'You’ve got a plan, haven’t you?',
  ],
  balk: [
    'Come on, Miwa!',
    "It's just a shop!",
    "Don't be silly.",
    'Pretty please?',
    'They’re lovely in there, I promise!',
    'Two minutes, Miwa. Two!',
    'What did this shop ever do to you?',
    'I’ll be quick! Pinky paw!',
  ],
  giveUp: [
    'Fine, next time.',
    "Okay, we'll skip it.",
    'You win this one.',
    'All right, boss.',
    'Not this shop. Noted.',
    'You drive a hard bargain, Miwa.',
  ],
  refused: [
    'Still no? Okay, okay.',
    'Another shop first, then?',
    'Right. Not this one yet.',
    'Shall we both pretend I didn’t ask?',
    'Still a no. Let’s try next door.',
  ],
  reconsider: [
    'There we go!',
    'Bribery works!',
    'Good girl, in we go.',
    'Oh, NOW it’s a nice shop!',
    'I knew you had a price.',
    'Such a reasonable dog, suddenly.',
  ],
  held: [
    'Not today, kitty!',
    'Nope! Got you, Miwa.',
    'Saw that coming!',
    'Nice try, missy.',
    'Ha! I’ve been working out!',
    'Not on my watch, Miwa!',
    'Whoa there, rocket!',
    'I know that wiggle by now!',
  ],
  scent: [
    'Catching up on the local news?',
    'Every lamp post, Miwa?',
    'Who was here? Anyone we know?',
    'Go on, have a good sniff.',
    'Anything in the obituaries?',
    'Reading the comments again?',
    'Is that one from the pug? I bet it is.',
    'Take a message if it’s for me.',
  ],
  flop: [
    'Not the flop, Miwa!',
    'Pancake mode. Great.',
    'The pavement is not a bed!',
    "Oh no, she's melted.",
    'Is this a protest or a nap?',
    'I’m not carrying you. I’m not.',
    'People are looking, Miwa!',
    'Battery empty, I see.',
  ],
  moodHappy: [
    "There's that shiba smile!",
    'Look at that curly tail go!',
    'Happy girl, happy walk!',
    'You’re practically skipping!',
    'That tail could power the street!',
    'I love it when you smile like that.',
    'Somebody’s having a good day!',
  ],
  moodGrumpy: [
    'Uh-oh, full shiba stubborn mode.',
    'Okay, okay, I hear you, Miwa.',
    "I'll make it up to you, Miwa.",
    'That’s a look. That is a LOOK.',
    'What did I do? Tell me!',
    'Is it the treats? It’s the treats, isn’t it.',
    'Fine, I’m sorry. For whatever it was.',
  ],
  ledBack: [
    'Miwa, wait, I need a minute!',
    'Wrong way, Miwa! Okay, you lead…',
    'Puff… where are we going?',
    'Hang on, who’s walking who?',
    'Just… catching… my breath…',
    'Backwards it is. Lovely view, at least.',
  ],
  soldOut: [
    "Out of {item}! No worries, we'll find another {shop}.",
    'No {item} here. Another {shop}, Miwa. Onward!',
    "They'd just sold the last {item}. That's fine, more walk for us!",
    'No {item} today? Not to worry. Off we go!',
    'Not a single {item} left! On to the next {shop}.',
    'Somebody beat us to the {item}. Next {shop}, Miwa!',
  ],
  bought: {
    bakery: [
      'Still warm! Smell that baguette, Miwa.',
      'A perfect baguette. Paws off.',
      'Don’t look at me like that. It’s for soup.',
      'Crusty! Listen to that crackle.',
    ],
    cafe: [
      'Freshly roasted. Smell those beans!',
      'Good espresso beans, at last.',
      'That’s my mornings sorted, Miwa.',
      'Mmm, those beans! Better than perfume.',
    ],
    flowers: [
      'Look at these tulips, Miwa! Lovely.',
      'Fresh tulips. Not for eating.',
      'These will look perfect in the blue vase.',
      'Tulips, for no reason at all!',
    ],
    books: [
      '{item}! I love to read it again.',
      "{item}. I've missed this one, Miwa.",
      'A fresh copy of {item}. Cosy evenings ahead!',
      '{item}. What a perfect gift for my niece!',
    ],
    ramen: [
      'Miso ramen. Dinner, sorted.',
      'Cup ramen: dinner of champions.',
      'One bowl of happiness, ready to go.',
      'Noodles tonight. Slurping allowed.',
    ],
    tea: [
      'Proper sencha. So fragrant.',
      'The good sencha, at last.',
      'Kettle on the minute we’re home.',
      'That tin smells like a garden.',
    ],
    patisserie: [
      'That blueberry cake looks unreal.',
      'Cake! Not for dogs, Miwa.',
      'I’ll share it. With myself.',
      'Look at that icing! Almost too pretty to eat.',
    ],
    garden: [
      'What a nice fresh basil!',
      'Smell that basil. Pesto tonight.',
      'One more pot for the windowsill!',
      'I promise not to kill this one, Miwa.',
    ],
    stationery: [
      'A new notebook. So many lists to make.',
      'Such a nice notebook.',
      'Page one: “Miwa is good.”',
      'I needed it. I have only eleven others.',
    ],
    bento: [
      'Salmon bento for lunch. Perfect.',
      'Lunch is sorted, Miwa.',
      'Look how neatly it’s all packed!',
      'A lunch this pretty needs a bench.',
    ],
    pet: [
      'Lamb kibble, your favourite!',
      'Look, Miwa: your kibble!',
      'Dinner for a certain somebody!',
      'The good kibble. Only the best for you.',
    ],
    greengrocer: [
      'Ripe pears! Sweet and juicy.',
      'The best pears on the street, Miwa.',
      'Feel how heavy these are! Perfect pears.',
      'Pears for me, and the core for the birds.',
    ],
    gelato: [
      'Pistachio gelato. Not for dogs, Miwa!',
      'Gelato! Quick, before it melts.',
      'I’ll walk faster. It’s melting!',
      'Pistachio! My one weakness. Well, one of them.',
    ],
    toys: [
      'A teddy bear for my niece. So soft!',
      'Look, Miwa: a teddy. Not yours!',
      'He’s got your eyebrows, Miwa!',
      'A teddy bear! Don’t be jealous.',
    ],
    records: [
      'A jazz record! Sunday sorted.',
      'Real vinyl, Miwa. Listen to that.',
      'We’re dancing in the kitchen tonight!',
      'Side A for you, side B for me.',
    ],
    cheese: [
      'Aged gouda. I can smell it already.',
      'Gouda! Yes, Miwa, I know you can smell it.',
      'That is a serious cheese.',
      'You’ll get the rind. Maybe.',
    ],
  },
  exit: {
    cafe: [
      "No, you can't have my croissant.",
      'Everyone wanted to pet you!',
      'You like it in there, don’t you?',
      'They know you by name in there!',
      'One latte sniff is plenty, Miwa.',
    ],
    tea: [
      'Did you like all those smells?',
      'You sat so nicely in there.',
      "You can't drink matcha, silly.",
      'So peaceful. Even you whispered!',
      'That was the nicest-smelling shop yet.',
    ],
    bakery: [
      "You didn't have to stare at the baguettes.",
      'I know, it smelled amazing in there.',
      'You sniffed the whole bottom shelf!',
      'Crumbs on your whiskers? Hmm.',
      'We could have moved in, couldn’t we?',
    ],
    patisserie: [
      'No cake for dogs, sorry Miwa.',
      'I saw you looking at that éclair.',
      'Such good manners near all that cake!',
      'You breathed on every single cake.',
      'I’ve never seen you sit so straight!',
    ],
    bento: [
      'You sniffed out the salmon, didn’t you?',
      'Sushi is not for dogs, Miwa.',
      'Stop licking your lips, Miwa.',
      'They cut the radish into a flower! See?',
      'You followed the chef with your eyes the whole time.',
    ],
    ramen: [
      "You can't slurp noodles, Miwa.",
      'Smells good in there, doesn’t it?',
      'Everyone loved you in there!',
      'You had steam on your whiskers!',
      'I’m hungry now. Are you hungry?',
    ],
    books: [
      'We are not buying the cat book.',
      'Did you find anything good to sniff?',
      'So quiet in there! Good girl.',
      'You chose the comfiest rug to sit on.',
      'The bookseller says you’re a good listener.',
    ],
    flowers: [
      'Smell the flowers, not the florist.',
      'Lovely in there, wasn’t it?',
      'You sniffed every single bucket!',
      'You’ve got a petal on your back!',
      'You smell of roses now. It’s an improvement!',
    ],
    stationery: [
      "No, the stickers aren't treats.",
      'All that paper, and nothing to eat.',
      'You sat like a good office dog.',
      'You wanted that ball. It was an eraser.',
      'So many pens! I was very strong.',
    ],
    garden: [
      'No digging in there. Well done!',
      'So many green smells!',
      'Thank you for leaving the pots alone.',
      'You made friends with a gnome.',
      'You left the ferns alone. I’m so proud.',
    ],
    pet: [
      'You sniffed every single shelf.',
      'Yes, that was the good shop.',
      'We can’t take all of it home, Miwa.',
      'The hamsters talked about you all through it.',
      'You did the grand tour, didn’t you?',
    ],
    greengrocer: [
      'You sniffed every crate, Miwa.',
      'Fresh and crunchy in there!',
      'You looked very hard at that cucumber.',
      'A turnip isn’t a ball, but I see why you’d think so.',
      'They let you smell the melons!',
    ],
    gelato: [
      'It’s cold in there, isn’t it?',
      'No gelato for dogs. I know. I know.',
      'Seventeen flavours and none for you. Poor thing!',
      'I saw you licking the air.',
    ],
    toys: [
      'So many toys, and you were so good!',
      'No, we can’t take them all home.',
      'The robot dog was no match for you.',
      'You were very brave with that jack-in-the-box.',
    ],
    records: [
      'You liked the jazz, admit it.',
      'Your ears never stopped moving!',
      'Your tail kept perfect time!',
      'You’ve got better taste than me.',
    ],
    cheese: [
      'Your nose never stopped, did it?',
      'That was the best-smelling shop ever.',
      'I’ll smell of cheddar all day. Lucky you!',
      'You tried to look casual by the brie.',
    ],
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
  fedAny: [
    'Somebody spoiled you in there!',
    'Did you just get a snack? You did!',
    'How do you always find the kind ones?',
    'That face pays for itself!',
  ],
  finds: {
    puppy: [
      'Lost, are you? Her child was calling, back there!',
      'Kinako, you’re safe now. Shall we take you home?',
      'Home’s just back that way. Or do we have a guest today?',
      'Stick with Miwa, little one. She knows everything.',
      'There, there. You’ve got a big sister now.',
    ],
    wallet: [
      'A wallet! And there’s a photo in it. Look!',
      'Somebody’s wallet! Let’s find that face.',
      'Ooh, a detective job! Whose face is this?',
      'Good nose! Now, who does this belong to?',
    ],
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
  walletBack: [
    'Honest as the day is long, my girl!',
    'You found the wallet AND the face!',
    'Did you see them light up? That was you!',
    'A new friend, and you did that, Miwa!',
    'Case closed! I’m so proud of you!',
  ],
  walletKept: [
    'Well… biscuits don’t buy themselves.',
    'We’ll… call it a finder’s fee?',
    'Don’t look at me like that, Miwa.',
    'I feel a bit bad. Do you feel a bit bad?',
  ],
  walletNot: [
    'Not them! Let’s look at the photo again.',
    'Oops. Different face, Miwa!',
    'Worth a try! On we go.',
    'Hmm, no. Look closer, detective!',
  ],
  friend: [
    'One wallet, one friend for life!',
    'That’s one less thing to buy! Thank you!',
    'See, Miwa? Kindness comes back round.',
    'They remembered! I could hug them!',
    'You make friends better than anybody!',
  ],
  robbed: [
    'Oh dear. They remember us, Miwa.',
    'Look at the clouds, Miwa. Keep walking.',
    'That’s… fair, actually.',
    'I think we owe somebody an apology.',
  ],
  gloveBack: [
    'You’re a hero, Miwa!',
    'Case closed, detective!',
    'You made somebody’s day!',
    'Did you see their smile? You did that!',
    'Lost and found, with paws!',
  ],
  gloveKept: [
    'All right, it’s yours now, Miwa!',
    'Finders keepers, then!',
    'Your very own glove. You goose!',
    'Well, it does match your eyes.',
    'We’re going to need a tiny coat stand.',
  ],
  shy: [
    'Oh! There’s somebody behind the flowers.',
    'Hello, little eyes. We won’t bite.',
    'Gently, Miwa. That one’s ever so shy.',
    'Look at that poor thing tremble!',
    'Is that a planter with ears?',
    'Shh, Miwa. Let it come to us.',
    'Somebody could do with a friend. Or a biscuit.',
    'Don’t be frightened. She’s only loud sometimes!',
  ],
  shared: [
    'Here you are, sweetheart.',
    'This one’s for you, little one.',
    'Go on. It’s a good one!',
    'Your turn, shy one.',
    'There. No rush at all.',
    'Miwa won’t mind. Will you, Miwa?',
  ],
  shyOut: [
    'There you are! Aren’t you lovely?',
    'It’s out! Oh, look at that tail!',
    'You did that, Miwa! You and a biscuit!',
    'Hello, brave little thing!',
    'See? The street’s not so scary.',
    'Best treat I ever gave away!',
  ],
  lastTreat: [
    'That was our last one. Worth it!',
    'No treats left, and one new friend.',
    'You didn’t even grumble, Miwa. I saw that.',
    'You’d have liked that one. You’re a big-hearted girl.',
    'Empty pocket, full heart!',
    'Our last biscuit! And I’d do it again.',
    'You gave up your biscuit. I’m so proud of you!',
  ],
  pupLost: [
    'Miwa… is that little Kinako? All alone?',
    'Kinako? Where’s your person, sweetheart?',
    'Oh no. She’s been crying! Go on, Miwa.',
    'That’s Kinako! She shouldn’t be out by herself!',
    'A puppy, all on her own? Quick, Miwa!',
    'Oh, that little face. Come on, Miwa!',
  ],
  pupHome: [
    'Home safe! You’re the best big sister, Miwa.',
    'Look at that hug! You did that, Miwa.',
    'Off you go, little one. No more adventures!',
    'That child will never let go of her again!',
    'Rescue dog! You’re an actual rescue dog!',
    'I’m not crying. It’s the wind.',
    'All’s well that ends in a cuddle!',
  ],
  pupKept: [
    'I’ve rung your people, Kinako. You’re with us today!',
    'They said yes! Come on then, little one!',
    'Two dogs! It’s official: best day ever.',
    'They’ll fetch her after tea. Show her the shops, Miwa!',
    'She’s your apprentice today, Miwa. Teach her nicely!',
    'Only the good habits, Miwa. Only the good ones!',
    'Stay close, tiny legs!',
  ],
  kittenStart: {
    prints: [
      'Nose down, Miwa. There’s a kitten to find!',
      'Shopping first. And eyes open for little Mame!',
      'If anyone can sniff out a kitten, it’s you.',
    ],
    witness: [
      'She came this way. Somebody must have seen her!',
      'Let’s ask about Mame. People tell you everything, Miwa.',
      'One white kitten, one black ear. Let’s ask around!',
    ],
    hiding: [
      'By the planters, they said. Listen for a mew!',
      'Today’s the day, Miwa. Gently, now!',
      'Ears up, Miwa! She’s behind a planter somewhere.',
    ],
    basket: [
      'Let’s get you home, Mame. Comfy in there?',
      'Mame slept on my pillow. Miwa slept on me.',
      'A shopping list AND a kitten. Off we go!',
    ],
    home: [
      'I wonder how big Mame is today!',
      'Bandana on? Then we’re ready, hero.',
      'Let’s see if Mame’s out and about!',
    ],
  },
  kitten: {
    poster: [
      'Oh no. Poor little Mame! We’ll look for her, Miwa.',
      'A lost kitten! You’ve the best nose in town, Miwa.',
      'Somebody drew this with all their heart. We’ll find her.',
    ],
    prints: [
      'Look how tiny! She came right along here.',
      'Kitten feet! Clever girl, Miwa!',
      'Those are Mame’s! She can’t be far off.',
    ],
    told: [
      'By the planters! Thank you! Did you hear that, Miwa?',
      'That’s our Mame! We’re getting warmer.',
      'Behind a planter. Softly, softly, Miwa.',
    ],
    found: [
      'Hello, Mame. You’re safe now. In you hop!',
      'Got you, little one! Look, Miwa, she likes you!',
      'There. Snug as a bun. Let’s get you home!',
    ],
    home: [
      'Look at you in that bandana! I’m not crying. You’re crying.',
      'She’s home, Miwa. You did that!',
      'Green suits you. So does being a hero.',
    ],
    scared: [
      'Oh, Miwa! She’s run off. We’ll try again next time.',
      'That was a bit loud for a kitten. Another day!',
      'Gone! Whispers next time, Miwa. Whispers!',
    ],
  },
  romp: [
    'Oh, here they go again!',
    'Mind the bag! Mind the BAG!',
    'Kinako started it! I saw!',
    'Two of them! I’m outnumbered!',
    'Round we go! Hello! Goodbye! Hello!',
    'You’re as bad as each other!',
    'Big sister, my foot. You’re a puppy too!',
    'Is anybody here doing any shopping?',
  ],
  paw: [
    'Shaking hands with everybody! She’s running for mayor.',
    'You’ve never even met them, Miwa!',
    'Paw first, questions later. That’s my girl.',
    'Look at you, making friends!',
    'She does that. To absolutely everyone.',
    'That’s a yes, then. She likes you!',
    'Miwa, ambassador of the pavement!',
    'Such beautiful manners. She didn’t get them from me!',
  ],
  pawMe: [
    'For me? Thank you, Miwa!',
    'Hello, paw. Hello, you.',
    'Yes, yes, I felt that. Lovely to meet you too.',
    'Is that love, or is that biscuits?',
    'You’ve got my whole heart in that paw.',
    'Other one? No? Just the one, then.',
    'I know. I’m glad you’re here too.',
  ],
  pet: [
    'Softest head on the whole street.',
    'There. Is that the spot? That’s the spot.',
    'Oh, look at those ears go!',
    'You’re like a warm loaf of bread, Miwa.',
    'We’ve got a minute. We’ve always got a minute.',
    'Who’s my best girl? You are. You know you are.',
    'I could do this all day. The shops can wait.',
    'Eyes shut already? You big softie.',
    'Don’t tell the others you like this.',
    'All this fur, and it’s all lovely.',
    'You leaned! I felt that! You leaned!',
    'Hello, you gorgeous thing.',
  ],
  petDuck: [
    'Oh! No? No. All right.',
    'Your head was right there a second ago!',
    'Look, don’t touch. Understood.',
    'I’ve washed my hands, you know!',
    'How did you get that flat, Miwa?',
    'Too good for me today, are you?',
    'Fine. I’ll just admire you from here.',
    'Swerved by my own dog. Beautifully, too.',
  ],
  wishAsk: [
    'You’ve got a look on your face. What is it, Miwa?',
    'Something on your mind, sweetie?',
    'I know that look. You’re wishing for something.',
    'What are you trying to tell me?',
    'Hm? You want something. It’s not a biscuit, is it?',
    'Those eyes! What is it you’re after?',
    'You’re up to thinking. I can hear it from here.',
    'Is there something you’d love today, Miwa?',
  ],
  wishClues: {
    stroke: {
      some: [
        'Hello, you’re very close all of a sudden!',
        'You’re leaning on my leg. Is that on purpose?',
        'You keep bumping my hand, Miwa.',
      ],
      plain: [
        'It’s my hand you’re after, isn’t it?',
        'Somebody wants a fuss made of her.',
        'Shall we stop, so I can give you a proper stroke?',
      ],
    },
    howl: {
      some: [
        'Was that a hiccup, or the start of something?',
        'You’ve opened your mouth, and nothing came out!',
        'Clearing your throat, Miwa?',
      ],
      plain: [
        'There’s a big noise in there wanting out.',
        'Go on, let it out! I don’t mind who hears.',
        'You want to have a good scream, don’t you?',
      ],
    },
    sit: {
      some: [
        'Oh, are we sitting down now?',
        'What are you looking at out there?',
        'You’re in no hurry today, are you?',
      ],
      plain: [
        'You just want us to stop here for a bit, don’t you?',
        'Shall we stand still and watch the street go by?',
        'We do rush about. You’d like a minute’s peace.',
      ],
    },
    stick: {
      some: [
        'What did you see back there?',
        'You keep looking over your shoulder.',
        'Did we leave something behind, Miwa?',
      ],
      plain: [
        'It’s that stick, isn’t it? Back there.',
        'You’re still thinking about that stick!',
        'It was a good stick. Shall we go back for it?',
      ],
    },
  },
  wishYes: {
    stroke: [
      'That’s what you wanted! You only had to lean!',
      'All that, just for a stroke? Any time, my love.',
      'A cuddle! Of course it was a cuddle.',
      'I got it! You wanted my hand all along.',
    ],
    howl: [
      'That’s it! Feels better out than in!',
      'What a voice! You’ve been saving that up!',
      'THAT’s what you wanted! The whole street heard!',
      'Beautiful! A star is born!',
    ],
    sit: [
      'So that’s all you wanted. A minute with me.',
      'This is nice. You were right, Miwa.',
      'Just us, and the whole world going by.',
      'I’d never have stopped on my own. Thank you.',
    ],
    stick: [
      'The stick! You waited so nicely for it!',
      'That’s the best stick I’ve ever seen!',
      'Look how proud you are! It’s longer than you!',
      'We came back for a stick. No regrets.',
    ],
  },
  wishNo: {
    treat: [
      'You ate it, but that wasn’t it, was it?',
      'Not a biscuit. Well, not only a biscuit.',
      'Thank you, but no. Right. I’ll keep guessing.',
    ],
    scream: [
      'Loud! But no?',
      'So it’s not singing. The neighbours are glad.',
      'Lovely. And that wasn’t it at all, was it?',
    ],
    pet: [
      'Nice, but not that. All right, what then?',
      'You liked it. But it’s something else, hm?',
      'Not a cuddle? Now I’m really curious.',
    ],
  },
  away: [
    'Run, Miwa! Oh, we’re terrible!',
    'We got away with it! Shh!',
    'I can’t believe we did that!',
    'Don’t look back. Just look innocent!',
    'I’ve never run from a shop in my life!',
    'My heart! Was that wrong? That was wrong.',
  ],
  asks: {
    photo: [
      'Two minutes, two treats, one star. Fair!',
      'She held that pose like a professional.',
      'I blinked. Miwa didn’t.',
      'My dog has a portfolio now!',
    ],
    swap: [
      'A favour for a favour! One thing off the list.',
      'Swapped! And we made a friend, Miwa.',
      'Best deal on the street!',
      'Who needs shops? We have neighbours!',
    ],
    gossip: [
      'I know everything about everyone now. And one shop!',
      'That took a while. But now we know where to go!',
      'Miwa nodded the whole way through. So polite!',
      'Worth it. Follow the arrow, Miwa!',
    ],
    shooed: [
      'Sorry! She does that! Bye!',
      'Miwa ends conversations better than anyone.',
      'Not subtle. Very quick, though!',
      'Oops! We’ll send flowers!',
    ],
    left: [
      'Sorry! Got to run! Love the shawl!',
      'So rude of us. So late, though!',
      'We’ll catch up next time!',
      'Smile, wave, keep walking, Miwa!',
    ],
  },
  police: {
    ticket: [
      'Fair’s fair. It’s going on the fridge!',
      'A ticket! With a paw stamp. I love it.',
      'Sorry, officer! Worth every minute.',
      'Well, Miwa, now you have a record.',
    ],
    bribed: [
      'Nice doing business, officer!',
      'What ticket? Exactly. Good dog!',
      'Every shiba has a price. It’s a biscuit.',
      'Lovely cap, officer! Bye!',
    ],
    ran: [
      'Go, go, go! We’re outlaws!',
      'Sorry, officer! We’re late!',
      'Run, Miwa! Not that way! This way!',
      'I can’t believe we’re running from a shiba!',
    ],
  },
  paid: [
    'There. All paid for!',
    'Now it tastes even better, doesn’t it?',
    'Good girl. Honest paws!',
    'A clean conscience, and a full mouth!',
    'We’re respectable again, Miwa.',
  ],
  barred: [
    'Not that one, Miwa. They remember us!',
    'We’d better not show our faces there!',
    'Keep walking. Look at the clouds.',
    'I think that’s our picture by the till…',
  ],
  startOwed: [
    'We still owe the {keeper}, Miwa. Let’s put it right!',
    'Head down past the {shop}, Miwa. Or we could pay!',
    'I dreamt about the {keeper}. We really should pay.',
    'If the {keeper} waves, it may not be hello!',
    'New day, Miwa! Shall we settle up at the {shop}?',
    'I brought extra for the {keeper}. Just in case.',
    'The {keeper} will know that tail anywhere!',
    'Best behaviour today. The {keeper} remembers!',
  ],
  startFond: [
    'I bet the {keeper} remembers you, Miwa!',
    'The {keeper} liked us last time. Let’s say hello!',
    'Honest girls get treats. Shall we find the {shop}?',
    'Someone at the {shop} has a soft spot for you!',
    'Let’s see if the {keeper} saved you something!',
    'The {keeper} is your biggest fan, Miwa!',
    'Shopping day! And friends at the {shop}!',
  ],
  settled: [
    'There! We can look them in the eye again!',
    'That’s been on my mind all night!',
    'All paid. You may wag again, Miwa.',
    'They forgave you in about a second!',
    'See? Saying sorry isn’t so bad!',
    'Clean slate, clean paws!',
    'I feel lighter! My purse does too!',
    'Nobody can stay cross with you, can they?',
  ],
  saved: [
    'They kept that just for you, Miwa!',
    'See? Being honest is delicious!',
    'You’ve got friends everywhere!',
    'They remembered you! Of course they did!',
    'And one for my pocket. How kind!',
    'Good things come to good dogs!',
    'That’s what paying gets you, Miwa!',
    'I think you’re their favourite. Mine too!',
  ],
  metAgain: [
    'They remembered you, Miwa!',
    'A biscuit for a glove. Fair trade!',
    'You’ve made a friend for life!',
    'See what one kind thing can do?',
    'What a catch! And what a friend!',
    'They came out just to see you!',
    'Everybody loves my clever girl!',
    'I’m so proud I could burst!',
  ],
  snubbed: [
    'No treats for you. Word’s got round!',
    'They’ve heard about you, Miwa!',
    'They were watching you the whole time!',
    'Not so much as a crumb. We earned that.',
    'Well, that was a bit frosty!',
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
      'Don’t you dare, Miwa.',
      'That cat was here first!',
      'Look with your eyes, Miwa. Only your eyes!',
      'Oh, what a handsome kitty!',
      'Think happy thoughts. Not cat thoughts.',
    ],
    catIgnored: [
      'What a fluffy cat!',
      'Not bothered by the cat? Good girl.',
      'Look, a kitty! No? Okay.',
      'You didn’t even blink! Who are you?',
      'Cat? What cat? Well done.',
    ],
    birds: [
      'What nice pigeons!',
      'Miwa, leave the pigeons be!',
      'Look at all the pigeons!',
      'Not the birds, Miwa!',
      'They’re only having breakfast!',
      'Pigeons! Nobody make any sudden moves.',
      'I know what you’re thinking, Miwa.',
    ],
    birdsIgnored: [
      'Lovely pigeons today.',
      'Hello, birdies!',
      'Hello there, pigeons!',
      'Morning, pigeons! As you were.',
      'You’re letting them be! So grown up.',
    ],
    greet: [
      'Want to meet a new friend?',
      'Say hello nicely, Miwa!',
      'What a cute pup!',
      'Ooh, a new friend!',
      'Hello there, doggy!',
      'Ooh, look who’s coming!',
      'Nose to nose, that’s the way.',
      'Go on, make a friend!',
      'Tails up! That’s a good sign.',
    ],
    bigDog: [
      "What a big dog! It's okay, Miwa.",
      'Gentle giant, Miwa. Be nice.',
      'He could carry us both home!',
      'Goodness, is that a dog or a pony?',
    ],
    dogIgnored: [
      'Too cool for that one, Miwa?',
      'Not your type? Fair enough.',
      'Hi, doggy!',
      'Playing hard to get, are we?',
      'Hello, pup! She’s shy. She isn’t, but still.',
    ],
    yappy: [
      "Someone's noisy today!",
      "Shh, little one, it's okay!",
      "Don't bark back, Miwa.",
      'So much voice in such a small dog!',
      'Rise above it, Miwa.',
      'He’s got a lot to say today!',
    ],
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
    'I hold the leash. The leash holds me.',
    'The watch changes. I am here.',
  ],
  call: [
    'Miwa! To my side.',
    'Miwa. With me.',
    'Here, little warrior.',
    'Miwa! Heel.',
    'Miwa. The path is this way.',
    'To me, little fox.',
    'Return, brave one.',
  ],
  nag: [
    'A word said thrice is only wind.',
    'She has mastered not hearing.',
    'I speak. The mountain does not move.',
    'Such focus. Such deafness.',
    'Silence, then. It is a stronger voice.',
    'My voice grows. Her ears shrink.',
    'The wise man calls once. I am learning.',
    'Even the crow has stopped listening.',
  ],
  spoiled: [
    'I have praised a general into a shogun.',
    'Too much honey. Now she is the queen.',
    'Pride enters. Discipline leaves.',
    'I bowed once too often.',
    'She has read her own legend.',
  ],
  praise: [
    'Swift as the wind. Well done.',
    'Quiet as the forest. Good girl.',
    'Discipline wins battles, Miwa.',
    'You honour me, Miwa.',
    'A true companion.',
    'Victory begins with discipline.',
    'I am proud of you.',
    'Strong and loyal. Good.',
    'Sharp ears. Sharper mind.',
    'So moves a master.',
    'You listen like still water.',
    'The dojo would bow to you.',
    'Well done. I say it rarely. I say it often.',
    'No word was needed. This is trust.',
    'A thousand practices. One perfect moment.',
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
    'Speed is the essence of war. On, to {reason}!',
    'Plan, then march. Then {reason}.',
    'Every battle is won before it is fought, Miwa.',
    'A warrior is never late for {reason}.',
    'One list. One street. Then {reason}.',
    'The scroll is short, the road is long.',
    'We leave as shoppers. We return as legends!',
    'Tighten your collar, Miwa. Next, {reason}.',
  ],
  warn: [
    'Swift as the wind, Miwa!',
    'The hour is late. Strike like fire!',
    'It is nearly time for {reason}. Focus!',
    'The candle burns low.',
    'No more duels with lamp posts.',
  ],
  done: [
    'Victory, Miwa! Just in time for {reason}.',
    'Win first, then go to battle. We did. Now, {reason}.',
    'The campaign is won. Now, {reason}.',
    'Well fought, Miwa. Right on time for {reason}.',
    'The scroll is complete. Now, {reason}.',
    'Every item taken.. Now, {reason}.',
  ],
  timeUp: [
    'A wise warrior knows when to retreat. Home, Miwa.',
    'Retreat today, fight tomorrow. Off to {reason}.',
    'Enough for today. Tomorrow we return.',
    'We fought well, Miwa. The rest another day.',
    'The list won today. We shall meet it again.',
    'Even the moon goes home, Miwa.',
  ],
  rainStart: [
    'Know the weather, win the day. Onward.',
    'Rain. A warrior does not melt.',
    'Umbrella up. Stay close, little one.',
    'Rain cleans the street. Good.',
    'The clouds attack. Raise the shield.',
    'Let it fall. We are not made of paper.',
  ],
  rainStop: [
    'The sky clears. As it should.',
    'Sun again. We endured.',
    'The storm yields to us, Miwa.',
    'The clouds retreat. Lower the shield.',
    'Every storm tires before a patient man.',
  ],
  snow: [
    'Fresh snow. A blank scroll, Miwa.',
    'Snow. The street holds its breath.',
    'Walk softly. We are first today.',
    'White morning. Write on it with your paws.',
    'The mountain has come to the street.',
    'Cold air, clear mind. Forward.',
  ],
  zoomies: [
    'Swift as the winter wind!',
    'A cavalry charge of one. Magnificent.',
    'Yes! Scatter them, little one!',
    'Such footwork. I take notes.',
    'No enemy could draw a bow on that.',
    'The storm has four legs.',
  ],
  snowDive: [
    'A bold attack. The snow yields.',
    'You strike without fear. Good.',
    'White nose. A badge of honour.',
    'What does the snow tell you, scout?',
    'She seeks the truth. Beneath the snow.',
    'A tail. Only a tail remains.',
  ],
  eager: [
    'You chose the ground. Happy?',
    'Your wish was granted.',
    'Was that worth the pulling?',
    'The siege is over. You have your shop.',
    'You wished to enter. We entered. Balance.',
  ],
  pull: [
    'What do you see, scout?',
    'Patience, Miwa. Opportunity comes.',
    'Hold. Do not charge blindly.',
    'Very well…',
    'The scout has seen something.',
    'Strong pull. Stronger grip.',
    'Where the nose goes, the war goes.',
  ],
  balk: [
    'Courage, Miwa. It is only a shop.',
    'Fear is the first enemy. Come.',
    'Do not be stubborn.',
    'Please, little one.',
    'It is not an ambush. It is a shop.',
    'Even mountains must go shopping.',
    'I will go first. Follow my back.',
  ],
  giveUp: [
    'Retreat is also strategy.',
    'Know when not to fight. Fine.',
    'You win this battle. Not the war.',
    'The gate stands. We bow, and pass on.',
  ],
  refused: [
    'A closed gate is a lesson in patience.',
    'Go around. Then return.',
    'The same door twice? No.',
    'She has spoken. Twice.',
    'The gate is still a gate.',
  ],
  reconsider: [
    'Every gate has its key.',
    'Persuasion, not force.',
    'The wise general pays his troops.',
    'A small bribe. An old tactic.',
    'Diplomacy, with biscuits.',
  ],
  held: [
    'The mountain does not move.',
    'Anticipate. Then hold.',
    'Firm ground wins, Miwa.',
    'I saw your plan, little one.',
    'Rooted like the old pine.',
    'Good speed. Not good enough.',
    'The leash is short. My patience is long.',
  ],
  scent: [
    'Gather intelligence, little scout.',
    'Know the terrain. Read it well.',
    'Spies were here. Report, Miwa.',
    'Study the ground. Then we march.',
    'An ancient text. She reads every word.',
    'News from the front, Miwa?',
    'The pug was here. We remain calm.',
  ],
  flop: [
    'Immovable as the mountain. Truly.',
    'A perfect defence. Now rise.',
    'A warrior does not lie down, Miwa.',
    'The flop. Again.',
    'The fortress will not be moved.',
    'I have faced armies. Not this.',
    'She has become one with the street.',
  ],
  moodHappy: [
    'A light heart walks far.',
    'You smile like a fox, little one.',
    'Harmony. Good.',
    'The tail flies like a banner.',
    'Joy is also a kind of strength.',
    'Good. The morale of the troops is high.',
  ],
  moodGrumpy: [
    'A small dog, a mountain of stubbornness.',
    'I have offended the general.',
    'Anger passes. Patience, little one.',
    'The war council is displeased.',
    'I bow. I do not know why. But I bow.',
    'Clouds on the mountain. They will pass.',
  ],
  ledBack: [
    'Breath first. Then the road.',
    'Lead on, then. Briefly.',
    'The student leads… for now.',
    'Even the river rests. Somewhere.',
    'A tactical… pause.',
  ],
  soldOut: [
    'No {item}. Water finds another way. Another {shop}!',
    'Out of {item}. We adapt. Another {shop}.',
    'Sold out. A warrior adapts. Onward!',
    'No {item} today. Not to worry, Miwa.',
    'The {item} has fallen before us. To the next {shop}.',
    'An empty shelf. A full heart. Another {shop}.',
  ],
  bought: {
    bakery: [
      'A fine baguette. Paws off, Miwa.',
      'An army marches on its stomach.',
      'A sword of bread. Well balanced.',
      'Bread. The oldest ally.',
    ],
    cafe: [
      'Strong beans. Strong mornings.',
      'Espresso beans. A clear mind for battle.',
      'The black bean. It wakes the dragon.',
      'Coffee. For the hour before dawn.',
    ],
    flowers: [
      'Tulips. Even warriors love flowers.',
      'Fresh tulips. Not for eating.',
      'Even steel should stand beside a flower.',
      'They bloom, they fall. Beautiful.',
    ],
    books: [
      '{item}. Know yourself, know the world.',
      '{item}! I will read it again.',
      'A warrior reads, Miwa. {item}.',
      '{item}. Wisdom for a quiet evening.',
    ],
    ramen: [
      'Miso ramen. Dinner is decided.',
      'Ramen. Fuel for the warrior.',
      'Three minutes of patience. Then glory.',
      'A humble bowl. A noble meal.',
    ],
    tea: [
      'Proper sencha. Calm in a cup.',
      'Sencha. Calm mind, clear aim.',
      'Water, leaf, silence.',
      'The kettle will sing tonight.',
    ],
    patisserie: [
      'Blueberry cake. A worthy reward.',
      'Cake. Not for dogs, Miwa.',
      'Small. Blue. Dangerous to discipline.',
      'One slice. I am strong. Two slices.',
    ],
    garden: [
      'Fresh basil. It smells like summer.',
      'Basil. Patience, grown in a pot.',
      'Basil. I shall guard it with my life.',
      'A small forest for the windowsill.',
    ],
    stationery: [
      'A notebook. For my battle plans.',
      'Plan well, win easily. A notebook.',
      'Empty pages. Full of courage.',
      'For haiku. And shopping lists.',
    ],
    bento: [
      'Salmon bento. Lunch is secured.',
      'A good bento. We eat well today.',
      'Order in a box. I approve.',
      'Every grain of rice in formation.',
    ],
    pet: [
      'Lamb kibble, your favourite, Miwa.',
      'Your kibble. As promised.',
      'Provisions for my second in command.',
      'The kibble is secured, Miwa.',
    ],
    greengrocer: [
      'Ripe pears. Simple things are best.',
      'Pears, in their season. Good.',
      'The pear does not hurry. Yet it ripens.',
      'Two pears. Balanced, like a good stance.',
    ],
    gelato: [
      'Pistachio gelato. A small reward.',
      'Even a warrior eats gelato. Quickly.',
      'Cold. Green. Honourable.',
      'We march at double speed. It melts.',
    ],
    toys: [
      'A teddy bear. For my nephew. Truly.',
      'A gift. Not for you, little one.',
      'He has kind eyes. He will be safe with me.',
      'A soft warrior joins our house.',
    ],
    records: [
      'Jazz. Discipline in freedom.',
      'A record. Music calms the spirit.',
      'The trumpet. A battle call for the feet.',
      'I dance alone. Tell no one, Miwa.',
    ],
    cheese: [
      'Aged gouda. Patience, made food.',
      'Aged cheese: time is the master.',
      'A golden shield. Edible.',
      'It smells of victory. And feet.',
    ],
  },
  exit: {
    cafe: [
      'My croissant is not for you.',
      'Everyone bowed to you, Miwa.',
      'A fine resting place for warriors.',
      'The foam bowed before you.',
      'They offered you a chair. Respect.',
    ],
    tea: [
      'Matcha is not for dogs.',
      'Calm and quiet. Good girl.',
      'You sat with great dignity.',
      'One leaf fell. You did not chase it.',
      'Even your tail was silent.',
    ],
    bakery: [
      'You stared down every baguette.',
      'It smelled good. I know.',
      'You resisted. A strong mind.',
      'A hundred loaves, and no surrender.',
      'You guarded the oven well.',
    ],
    patisserie: [
      'No cake for dogs. Sorry.',
      'The éclair did not tempt you. Much.',
      'Discipline, among the cakes.',
      'You faced the cream, and did not blink.',
      'A battlefield of sugar. We survived.',
    ],
    bento: [
      'You found the salmon by nose alone.',
      'Sushi is not for dogs, Miwa.',
      'Stop licking your lips.',
      'The chef cuts well. You noticed.',
      'You counted the prawns. So did I.',
    ],
    ramen: [
      'You cannot slurp noodles, Miwa.',
      'They all loved you in there.',
      'A hot broth warms the heart.',
      'Steam hides many secrets.',
      'You bowed to the pot. Correct.',
    ],
    books: [
      'We are not buying the cat book.',
      'Silence. You do it well.',
      'You sniffed the wisdom of ages.',
      'The cat book watched us leave.',
      'You slept beside philosophy. It is enough.',
    ],
    flowers: [
      'Smell the flowers, not the florist.',
      'Even you walked softly in there.',
      'You sneezed only once. Discipline.',
      'A petal chose you as its horse.',
    ],
    stationery: [
      'Paper. No threat to us.',
      'You sat like a scribe. Good.',
      'The stapler did not frighten you.',
      'A quiet army of pencils.',
    ],
    garden: [
      'No digging. True restraint.',
      'You left the pots in peace.',
      'A garden calms the mind.',
      'You stared at the gnome. He looked away.',
      'The ferns salute you.',
    ],
    pet: [
      'You inspected every shelf.',
      'A well stocked armoury.',
      'The parrot surrendered at once.',
      'You chose no toy. I saw the struggle.',
    ],
    greengrocer: [
      'You inspected every crate. Thorough.',
      'The carrots are safe. For now.',
      'The cabbage held its ground.',
      'You bowed to the radish. Good manners.',
    ],
    gelato: [
      'You stared at the gelato. I saw.',
      'A sweet shop. A test of will.',
      'Seventeen colours. One iron will.',
      'Your tongue betrayed you. Briefly.',
    ],
    toys: [
      'A stuffed dog is not an enemy.',
      'So many toys. You were strong.',
      'The tin soldiers saluted.',
      'You defeated the robot with one look.',
    ],
    records: [
      'Music and dog. A fine pair.',
      'You listened well, Miwa.',
      'Your tail knows the rhythm.',
      'The bass shook the floor. Not you.',
    ],
    cheese: [
      'Your nose led the whole way.',
      'You stood guard by the gouda.',
      'Strong smells build strong dogs.',
      'We entered as two. We left as legends of brie.',
    ],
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
  fedAny: [
    'Somebody spoiled you in there.',
    'Tribute, freely given.',
    'Your legend feeds you, Miwa.',
  ],
  finds: {
    puppy: [
      'A child calls her name, back there. What do we do, Miwa?',
      'You are under our protection, Kinako.',
      'The road home is behind us. She may also walk with us.',
      'Dry your eyes, apprentice. Miwa is here.',
    ],
    wallet: [
      'A purse, and a portrait. We seek this face.',
      'Someone has lost their coin. Study the likeness.',
      'A quest, Miwa! Find the one in the picture.',
    ],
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
  walletBack: [
    'Honour, returned with every coin.',
    'An ally is worth more than gold.',
    'You read faces like a master, Miwa.',
    'The purse is home. So is their smile.',
  ],
  walletKept: [
    'The coin is ours. The honour is not.',
    'A heavy purse. Heavier than it looks.',
    'We shall not write a poem of this.',
  ],
  walletNot: [
    'Not this one. Study the likeness.',
    'A false trail. We go on.',
    'The face does not match, Miwa.',
  ],
  friend: [
    'An ally pays a debt with grace.',
    'One good deed has walked home to us.',
    'They bow to you, Miwa. I bow to them.',
    'A gift freely given. We are honoured.',
  ],
  robbed: [
    'They remember. So do I.',
    'Lower your eyes, Miwa. We earned that.',
    'Dishonour has a long shadow.',
  ],
  gloveBack: [
    'A debt of honour, repaid.',
    'Well done. The hand is warm again.',
    'Kindness is the greater victory.',
    'One glove. Two warm hands. Good.',
    'The street will remember this.',
  ],
  gloveKept: [
    'So be it. The glove is yours.',
    'A trophy. We shall not speak of it.',
    'You have chosen, little one.',
    'Every general keeps one souvenir.',
    'One glove. The hand it needs is a paw.',
  ],
  shy: [
    'Someone hides behind the lavender.',
    'A small heart, beating fast. Softly, Miwa.',
    'Do not advance. Let it see we are kind.',
    'Two eyes in the flowers. They are afraid.',
    'Fear is only a long night. Sit with it, Miwa.',
    'No sudden moves. Not even noble ones.',
    'I too once hid behind a pot.',
  ],
  shared: [
    'Take this. No debt.',
    'For you, small one.',
    'A gift asks for nothing.',
    'Eat. No one will hurry you.',
    'From my hand to your courage.',
  ],
  shyOut: [
    'Courage. I have seen no greater.',
    'The gate opens from within.',
    'Kindness: the key to every fortress.',
    'It stands. I bow to it.',
    'One step. The longest of any journey.',
    'A new ally. Won without a sword.',
  ],
  lastTreat: [
    'The last one. It was never truly ours.',
    'An empty pocket walks lighter.',
    'You gave up your ration, Miwa. That is honour.',
    'He who gives his last is rich.',
    'No supplies remain. I regret nothing.',
    'You did not even sigh. I am proud, Miwa.',
  ],
  pupLost: [
    'Kinako? Alone? Quickly, Miwa.',
    'The apprentice has lost her way.',
    'A small soldier, far from her camp.',
    'She weeps. We do not walk past that.',
    'Young Kinako. Who stands guard over you?',
    'Go to her, Miwa. Gently.',
  ],
  pupHome: [
    'The lost one is home. That is victory.',
    'Guard her well, young one.',
    'No battle I have won was worth more.',
    'See how they hold her. Remember it, Miwa.',
    'A rescue. Let the poets write of this.',
    'Something is in my eye. Both eyes.',
    'Rest, apprentice. Your march is done.',
  ],
  pupKept: [
    'I have sent word. Today she marches with us.',
    'Her house agrees. Fall in, Kinako.',
    'Our army has doubled.',
    'Teach her all you know, Miwa. Leave out the cheese.',
    'An apprentice! Walk tall. She copies you.',
    'Keep to the rear, small one. It is the post of trust.',
  ],
  kittenStart: {
    prints: [
      'A kitten is missing. We march, noses down.',
      'The mission stands: tea, cheese, one kitten.',
      'Miwa. Your nose has been called upon.',
    ],
    witness: [
      'Someone has seen the small one. We shall ask.',
      'White. One black ear. We question the town. Politely.',
      'A good scout asks. Lead on, Miwa.',
    ],
    hiding: [
      'Behind a planter. We approach like mist.',
      'Today, no war cries, Miwa.',
      'Listen for the mew. Then: stillness.',
    ],
    basket: [
      'I carry a kitten into town. My ancestors approve.',
      'Lady Mame rides in the basket. We escort her home.',
      'She slept in my helmet. We shall not speak of it.',
    ],
    home: [
      'The bandana is straight. We may go.',
      'Let us inspect young Mame’s progress.',
      'I wonder what Mame has learned since we last met.',
    ],
  },
  kitten: {
    poster: [
      'A small one, lost. This is now our quest, Miwa.',
      'Drawn by a child. No scroll ever moved me more.',
      'Mame. We give our word: you will be found.',
    ],
    prints: [
      'The tracks of a very small tiger.',
      'She passed here. Light of foot. Well read, Miwa.',
      'Four toes. One kitten. Excellent work.',
    ],
    told: [
      'By the planters. We are in your debt.',
      'Valuable intelligence. Softly now, Miwa.',
      'So she hides among flowers. A poet.',
    ],
    found: [
      'Patience has won. Come aboard, Lady Mame.',
      'She trusts us. I must sit down. No. Onward!',
      'The basket is yours, small one. Mind the cheese.',
    ],
    home: [
      'You wear the green of heroes, Miwa.',
      'The quest is done. Something is in my eye. Both eyes.',
      'Home. There is no finer word.',
    ],
    scared: [
      'She has fled. A whisper would have served, Miwa.',
      'A retreat. We return another day, on softer paws.',
      'Too loud for one so small. Next time: silence.',
    ],
  },
  romp: [
    'Discipline has left us.',
    'The apprentice challenges the master!',
    'A drill. Of some kind.',
    'I am surrounded.',
    'Let them run. War is long. Puppies are brief.',
    'I stand still. The storm is round me.',
    'Who taught her this? …Miwa.',
  ],
  paw: [
    'She offers her paw. A treaty is signed.',
    'Every stranger is a friend she has not met.',
    'An honourable greeting. Well done, Miwa.',
    'She knows no enemies. Only hands.',
    'One paw. A thousand allies.',
    'She bows with her foot. I approve.',
    'Peace, sealed on the pavement.',
  ],
  pawMe: [
    'Your paw. My oath.',
    'We need no words, you and I.',
    'I accept, Miwa. I always accept.',
    'The hand of my truest friend.',
    'Is this loyalty, or hunger? Both are honourable.',
    'Together, then. To the last shop.',
  ],
  pet: [
    'The softest armour in the land.',
    'My hand has held a sword. This is better.',
    'Be still, heart. She has closed her eyes.',
    'Here is the peace the monks speak of.',
    'You lean on me. I shall not move.',
    'Your ears surrender. I accept.',
    'A warrior rests. So does his shiba.',
    'The errands wait. This does not.',
    'One stroke for each battle won.',
    'If I am weeping, it is the wind.',
    'So fierce. So very fluffy.',
  ],
  petDuck: [
    'She evades! Perfect footwork.',
    'I did not even see her move.',
    'A master of distance. I bow to you.',
    'The cherry blossom is not for touching.',
    'My hand meets only air. Well fought.',
    'You owe me nothing, Miwa. Not even this.',
    'Denied. With great elegance.',
  ],
  wishAsk: [
    'Your eyes hold a question, Miwa.',
    'Something weighs on you, small one. What?',
    'A warrior reads the face. Yours says: something.',
    'You wish for a thing. I shall discover it.',
    'Speak, Miwa. Or look at me like that again.',
    'What is it you desire? Not my biscuits, surely.',
    'The stillest pond hides the largest fish. Tell me.',
  ],
  wishClues: {
    stroke: {
      some: [
        'You march very close to me today.',
        'You lean on my leg like a wall. Why?',
        'Again your head finds my hand.',
      ],
      plain: [
        'My hand. It is my hand you want.',
        'Even the fierce wish to be stroked.',
        'Shall we halt? I have a hand to spare.',
      ],
    },
    howl: {
      some: [
        'You drew breath, and then thought better of it.',
        'A war cry, swallowed. Interesting.',
        'Something is caught in your throat, Miwa.',
      ],
      plain: [
        'There is a battle cry in you. Release it.',
        'Do not hold it in. Let the street tremble.',
        'You wish to scream. I respect this.',
      ],
    },
    sit: {
      some: [
        'We sit? In the middle of the campaign?',
        'What do you see out there, small sage?',
        'You are in no haste. Hm.',
      ],
      plain: [
        'You wish us to be still. To watch.',
        'Stop here, and do nothing? A hard discipline.',
        'The errands rush. You do not. Teach me.',
      ],
    },
    stick: {
      some: [
        'You look back. What did we pass?',
        'Eyes front, Miwa. Or is it something good?',
        'You have left your heart behind us somewhere.',
      ],
      plain: [
        'The stick. You are thinking of the stick.',
        'It was a fine stick. A retreat, perhaps?',
        'No one should abandon a stick like that.',
      ],
    },
  },
  wishYes: {
    stroke: [
      'So that was it. Such a small thing. Here.',
      'The fiercest hearts want only this.',
      'My hand is yours, Miwa. It always was.',
      'I have solved you. It was a cuddle.',
    ],
    howl: [
      'Yes! A cry to wake the ancestors!',
      'Magnificent. The enemy has fled. So have the cats.',
      'So this is what you carried all morning!',
      'I felt that in my sword. Well screamed.',
    ],
    sit: [
      'To sit. To look. You are wiser than I am.',
      'A thousand errands, and this is the best of them.',
      'The street passes. We remain. Thank you, Miwa.',
      'You wished for nothing. We did it together.',
    ],
    stick: [
      'A blade worthy of you, Miwa.',
      'We retreated for a stick. A great victory.',
      'Balanced. Straight. You have chosen well.',
      'Carry it proudly. It is taller than you.',
    ],
  },
  wishNo: {
    treat: [
      'Eaten, and yet not the answer.',
      'Not biscuits. This is a deeper matter.',
      'You accept the bribe. The mystery remains.',
    ],
    scream: [
      'A fine cry. Not what you meant.',
      'Glorious. But no.',
      'The street has heard. I am no wiser.',
    ],
    pet: [
      'Pleasant, your ears say. But not it.',
      'Not my hand, then. I shall think again.',
      'You enjoyed that. It answers nothing.',
    ],
  },
  away: [
    'A swift retreat. Tell no one.',
    'We fled. The poets will be kind.',
    'Today we are bandits, Miwa.',
    'The wind took us. That is my story.',
    'Run now. Meditate later.',
  ],
  asks: {
    photo: [
      'Two minutes of stillness. Two treats. Balance.',
      'She sat like a mountain. A fluffy one.',
      'I had my chin ready. They wanted hers.',
      'A portrait worthy of a castle wall.',
    ],
    swap: [
      'A fair trade between honourable folk.',
      'He feared the shop. We did not, Miwa.',
      'One less door to face. Thank you, Miwa.',
      'A favour given, a favour returned.',
    ],
    gossip: [
      'A long tale. At the end of it, a shop.',
      'Patience is a map, Miwa.',
      'I have listened. I have aged. I know the way.',
      'The wise ask the way. The lucky are told it.',
    ],
    shooed: [
      'One cry. The field is ours.',
      'Forgive her, madam. She is very direct.',
      'Miwa has ended the council.',
      'Brief. Loud. Effective.',
    ],
    left: [
      'Forgive me, duty calls!',
      'I bow while walking. It is a skill.',
      'A strategic farewell.',
      'My ears apologise. My feet do not.',
    ],
  },
  police: {
    ticket: [
      'The law is the law. We bow.',
      'An honest ticket, honestly earned.',
      'I shall frame it beside my sword.',
      'We were wrong. The cap was right.',
    ],
    bribed: [
      'A gift between warriors. Nothing more.',
      'Even the law gets hungry.',
      'Wisdom looks the other way.',
      'He who has biscuits has friends.',
    ],
    ran: [
      'Forgive me, officer! I am late!',
      'A tactical withdrawal. Again.',
      'Now we are truly ronin, Miwa.',
      'Swiftly! The law has four legs!',
    ],
  },
  paid: [
    'The debt is settled.',
    'Honour restored. Eat in peace.',
    'We walk with heads high.',
    'We bow. We pay. We walk on.',
    'A debt is heavier than cheese.',
  ],
  barred: [
    'That door is closed to bandits.',
    'We may not return there today.',
    'The gate remembers our faces.',
    'Eyes forward, Miwa. We are ghosts.',
  ],
  startOwed: [
    'We owe the {keeper} a debt, Miwa.',
    'The {keeper} remembers. So do I.',
    'A debt walks behind us. It smells of the {shop}.',
    'Today we may face the {keeper} with honour.',
    'I slept badly. The {keeper} was in my dream.',
    'The {keeper} waits. Hold your tail with humility.',
    'Pass the {shop} swiftly, or pay. Both take courage.',
    'A warrior settles his bill at the {shop}.',
  ],
  startFond: [
    'The {keeper} speaks well of us, Miwa.',
    'Honour opens doors. Try the {shop}.',
    'The {keeper} is our ally.',
    'The {keeper} will remember you, Miwa.',
    'A good name arrives before we do. Ask the {keeper}.',
    'The {keeper} keeps a gift for honest paws.',
    'Go gently today. We have friends at the {shop}.',
  ],
  settled: [
    'The scales are level once more.',
    'My sword feels lighter. So does my purse.',
    'Forgiveness. The rarest dish.',
    'We bowed. They bowed. You wagged.',
    'The debt is dust, Miwa.',
    'Honour returns, a day late.',
    'They could not resist you. No one can.',
    'Let the poets strike out that verse.',
  ],
  saved: [
    'A gift, kept with patience.',
    'Honesty tastes of this, Miwa.',
    'They set it aside for you. We bow.',
    'An honest name fills the bowl.',
    'Loyal friends. Loyal snacks.',
    'You are honoured in this house.',
    'One for you. One for the road.',
    'Remember this flavour. It is respect.',
  ],
  metAgain: [
    'Kindness has a long memory.',
    'A glove returned. A biscuit earned.',
    'An ally, met again on the road.',
    'You caught it like an arrow, Miwa.',
    'They waited for you. Naturally.',
    'A good deed walks home on its own.',
    'They bow to you with a biscuit.',
    'This is how legends are fed.',
  ],
  snubbed: [
    'Our name goes before us, Miwa.',
    'No gifts for bandits.',
    'They guard their shelves from us.',
    'The price of glory is no biscuits.',
    'A cold welcome. A fair one.',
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
      'Two masters meet. Neither blinks.',
      'The cat has the high ground. Leave it.',
      'She wants you to run, Miwa. Do not give it.',
    ],
    catIgnored: [
      'To win without fighting: supreme skill.',
      'The cat is beneath us. Good.',
      'Fine discipline, Miwa.',
      'You saw the cat, and chose peace.',
      'Not one whisker moved. Mastery.',
    ],
    birds: [
      'Pigeons. A feint. Hold, Miwa!',
      'Do not chase what flies.',
      'Leave the birds, little hunter.',
      'A flock is an army. Do not provoke it.',
      'Grey soldiers, at breakfast. Let them eat.',
    ],
    birdsIgnored: [
      'Still as the mountain. Good.',
      'At ease, pigeons. We pass.',
      'The pigeons salute. Return it.',
      'They did not even rise. True calm.',
    ],
    greet: [
      'Make allies, Miwa. Greet with respect.',
      'Go on. Say hello.',
      'A worthy companion!',
      'Greet nicely, Miwa.',
      'Bow first. Then sniff.',
      'A stranger is an ally not yet sniffed.',
      'Greet with respect, Miwa.',
    ],
    bigDog: [
      'When he is stronger, avoid him.',
      'Stand tall, Miwa. I am here.',
      'A giant. With a gentle eye.',
      'Large is not the same as fierce.',
    ],
    dogIgnored: [
      'The best battle is the one never fought.',
      'To win without fighting. Wise.',
      'Walk on, then.',
      'She keeps her own counsel.',
      'Not every meeting is a meeting.',
    ],
    yappy: [
      'Loud drums, small army.',
      'The noisy one has already lost.',
      'Calm, Miwa. Calm.',
      'The empty drum is loudest.',
      'Let the small thunder pass.',
    ],
  },
};

export const VOICES: Readonly<Record<OwnerId, Voice>> = { woman: WOMAN, samurai: SAMURAI };
