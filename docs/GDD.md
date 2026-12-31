# Miwa Walk — Game Design Document

Status: pre-production (M0 done). Names marked _(placeholder)_ are open.

## 1. Pitch

A cozy, physics-driven side-scroller about walking a spirited, stubborn shiba inu
through a small town to run the day's errands. You never control the dog. You
**negotiate** with her, using a leash, your voice, a few treats and your
patience, while your own strength drains as the walk goes on.

- **Genre:** side-view "treadmill" walker, similar to an auto-runner except the
  player sets the pace. The characters stay near a fixed screen position and
  the street scrolls past them in parallax layers.
- **Platform:** web browser, desktop (keyboard/mouse) and touch (landscape).
  Can later be packaged for desktop (Tauri) and mobile stores (Capacitor).
- **Tone:** warm, funny and observational. There are mistakes but no game over.

### Characters

- **The owner**: a young woman with a short, asymmetric red bob and a teal
  coat. Name _(placeholder: none yet)_. Warm, chatty, a little teasing.
- **The samurai** (the other owner, the player's choice): a big, bald,
  clean-shaven man, broad in the shoulders and narrow at the waist, with browline
  glasses (dark brow bar, dark-blue rims), a white hachimaki, an indigo kimono
  with the sleeves tied back over big bare arms, a charcoal hakama, tabi and
  straw sandals, and a katana through his ochre obi. He talks like The Art of
  War ("The best battle is the one never fought." as a dog goes by; "Swift as
  the wind, Miwa!") and is plainly soft on Miwa: when she's good (praised,
  lets an animal pass) he gives her a slight bow. His walk
  is squeezed in before his training, so the clock counts down to shodo
  practice, kumite, kata training and the like, and the book on his list is
  one of his (The Art of War, Hagakure, Go Rin no Sho…). The rest of the list
  is the same. Same body, gait and strength as hers; only the look, the voice
  and the bow differ. The options screen
  picks who walks Miwa (and how long a walk): it comes up before the first walk, and
  over a paused walk from the gear button (bottom left; on touch screens bottom middle, between the thumbs) or
  O / Esc. Picking the other owner mid-walk hands over the leash: a puff
  of dust covers the swap and the newcomer says hello. Both choices are
  remembered for the next walks; `?owner=samurai` and `?duration=long` force them,
  `?nomenu` skips the screen. On phones (landscape)
  it switches to a two-column layout with large type and thumb-sized buttons.
- **Miwa**: a red shiba inu with cream _urajiro_
  markings. Spirited, proud, affectionate on her own terms. A drama queen.

## 2. Design pillars

1. **Negotiate, don't dominate.** Every system rewards reading and cooperating
   with the shiba over brute force. Force works, but it costs strength, mood
   and bond.
2. **She's a character, not an obstacle.** Behavior is believable, readable
   and every action has a _tell_. Personality shows in idle moments.
3. **The leash is the controller.** You can see, hear and (on mobile) feel
   tension. Most of the game's feel comes from the rope.
4. **A living town.** Streets are designed by hand and have random events on
   top (cats, dogs, rain, people), so no two walks play the same. Even the opening
   varies: where the first cat, dog and pigeons turn up is rolled each walk.

## 3. Core loops

**Moment to moment (seconds):** read her intent from the tell, then respond
with the right verb (wait, treat, scream, or walk on). Spend strength and
treats wisely and keep moving.

**Walk (2–5 min, built as the M1 loop):** a **shopping list** of six things, each
from a different kind of shop on the street (a baguette, a bouquet (tulips, sunflowers, lavender, daisies, peonies, hydrangeas or calla lilies, different each walk), a classic like “Little Women”, lamb kibble…).
Find the shops, get Miwa through their doors, and buy each one: it goes into the
basket on the owner's leash hand and is ticked off the list as they come back out.
Coming out with something,
she's pleased with it ("What a nice fresh basil!", rotating lines per item). Now and
then (20%) a shop is out of it (she takes it in her stride: "Out of sencha tea! No worries, we'll find another tea
house."): find another of that
kind. Each thing can be sold out once at most, and that shop stays out of it (rolled
when the walk starts, so the time limit can allow for it).

**The clock.** There's a time limit: she has to be home for something ("Not long
till your nap, Miwa. Let's go!", the reason and lines vary). A bar at the head of the list
runs down, turning amber near the end and red at the very end. Nobody ever says how many minutes: not the bar, her lines, the cards or the
end card (what something costs is "a moment", "a little time", "some time"). She nudges twice when it's getting late. Each walk's limit is fitted to its own list (the walk to the furthest
shop it needs, the next one along where one is sold out, plus a visit per shop,
plus the same time to spare on every walk, rounded to 5 story minutes), so a decent
walk finishes close to the limit. Target: a typical player wins about half the time, on all three lengths. The bot that
stands in for one (100 walks each: Short 49%, Normal 45%, Long 51%) takes 0.7 to 1.7 s to react, lets her have four in ten
of the things she loves, waits out the rest, gives a treat at a door she refuses, praises her half the time it's due, strokes her about
once a minute and dawdles a little. On Normal, careful play (praise when it's due, treats where they count) wins over 80%,
ignoring her at that same pace (walking on whatever she does) about 14%. In time: "Great
job, Miwa! Right on time for your nap." Out of time: "It's time to go home. We'll
finish the shopping another day." Either way the **end card** fills most of the
screen (the play HUD steps aside):

- A picture of the owner and Miwa at home, doing what they hurried back for (the
  real rigs, posed in a small set: a living room, the garden, or the dojo). The rig can
  sit (sofa, armchair) and kneel in seiza, with the lap drawn over the thighs and the
  hands resting on them. Miwa asleep on the sofa beside her for the nap, begging at
  lunch, a playdate with a ball (an open-handed wave), Grandma's cake and a knitted
  scarf, teatime in the armchair; for the samurai, shodo kneeling at a low desk (犬, with
  Miwa's inky paw prints), bushido, kumite (guard up), kata (both hands on the bokken),
  zazen in seiza (Miwa took the cushion) and kendo. A caption under it,
  with a "late" version when time ran out. Small things move: her tail, sleepy z's,
  steam, incense smoke.
- **Endings** (built): when something you chose had consequences, that's the picture, the
  caption and the stamp instead (home or dojo, both owners). Nine: _Finders keepers_ (she kept
  the glove), _A warm thank-you_ (whoever's glove it was comes to visit, with a scarf to
  match), _Partners in crime_ (you ran: a WANTED poster, and half the loot each), _Paid in
  full_ (the shop sends a hamper of what she took), _Safe and sound_ (Kinako and her child come
  to tea with a crayon portrait, CAPTAIN MIWA, and a rosette), _Sleepover_ (Kinako and Miwa asleep in one
  bed), _The last treat_ (the shy dog visits, with a tin of biscuits), _Full house_ (two friends played, and
  came home with you), _Worth being late_ (out of time, but she smiled along the way: a
  bench and a sunset). A walk that earns several shows one that's new to the album. About nine
  walks in ten on Normal earn at least one (eight on Short); the rest end with what they
  hurried home for, as above.
- A title, a tilted stamp for the walk (on the photo's corner) ("A model walk", "A lively walk", "So close", …),
  and how it went against the clock.
- A short story: the three most telling moments of the walk in plain sentences (a
  titbit at the café, a chase you stopped, a yappy terrier, a shower under the
  umbrella, a flop…). A quiet walk says so.
- The basket: each item on the list, either in the basket, sold out, or left for
  another day.
- **Photos** (built): the walk's three best, as prints; a tap opens one in the album.
- Miwa: her mood across the whole walk as a line through the Smiley, Aloof and
  Stubborn bands, with showers shaded.

Bond (her trust in you) is never shown as a number, in the HUD or on the card. It
resets each walk and only moves a little, so a score would mean nothing; it works
quietly through her mood and how much trouble she makes.

- The walk in numbers: metres walked, friends made, finds, and awards; then a tile for
  each sort of thing collected, with how many.

**Everybody she's met** (built: `view/friends/`, `app/friendsBook.ts`): two more pages in the album, Neighbors (33) and Animals (24), kept on
the device. Whoever you haven't met is a dark shape; press one for where to look. Whoever you have has a portrait, a name, a line about them and on
how many walks you've met. Somebody new says New! under the list, and the end card counts them (press Friends there for the pages).

**Photos and Miwa's album** (built): twelve kinds of moment are photographed by
themselves (in step, a smile, a new friend, street news, a cat, held firm, pigeons,
the scream, a strike, a flop, a shared umbrella, golden hour), at most one of each
per walk, waiting for the pose and without the HUD or bubbles. The camera eases in a
little (not with reduced motion) and a shutter clicks; a print drops in by Miwa's
card only when it fills an empty slot. A walk takes about 4–7. The album (from the
options screen or the end card) keeps the latest of each on the device, says how to
get the missing ones, and shares or saves a print. Its second page collects the nine
endings, each with a hint. Letting her have her way fills it
faster than keeping her in line.

The tallies come from the sim's events (a presentation-side diary; the sim keeps no
history).
Everything ticked off in time wins the walk; then a new walk with a new list. The list only names shops within
the first 200 m. Later: a **stop vignette** per destination (post office, café,
pet shop, park).

**Day (10–20 min):** the morning errand list → choose a route on the town map →
walk the streets → return home → day summary (rating, bond change, coins,
unlocks).

**Meta (weeks):** bond grows, new locations and weather unlock, gear and
cosmetics.

## 4. Controls

One action layer; keyboard and touch from day one, gamepad later.

| Verb                   | Keyboard   | Touch                              | Notes                                                                                                                                                                 |
| ---------------------- | ---------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Walk                   | hold → / D | hold ▶ (◀ back) or the street      | Releasing = stop and wait. Waiting is often the right call, and it holds her when she bolts. Walking on against her pulls her along (§6).                             |
| Scream                 | S          | Scream button                      | Miwa stops dead and does the shiba scream. Scares off cats and pigeons ahead; never costs her mood (she loves it), but it's 15 s till she has the breath for another. |
| Pet                    | ↓ / C      | ▼ (between ◀ and ▶), or press Miwa | You stop, she comes over, and it's a stroke and a "Good girl!" in one (§6). Shines when she's earned it. Hold to go on.                                               |
| Treat                  | Space / T  | Treat button                       | Effect depends on timing (see §6). A second press within 1 s is a double tap and isn't given.                                                                         |
| Go in                  | ↑ / W      | ▲ (above Pet), or tap the door     | Shop doors only. See §8.                                                                                                                                              |
| Say hi / Help / Fetch… | E / Enter  | the blue button, or tap them       | Everything else on the street: the button says which. See "Two buttons" in §6.                                                                                        |
| Options                | O / Esc    | gear button                        | Options screen (pauses): who walks Miwa, and the walk duration.                                                                                                       |

**On phones** information goes along the top and the bottom corners belong to the
thumbs. Left: the arrows, laid out like the keys: ◀ ▼ ▶ with ▲ on top (walk back, pet, walk on, go in; slide across to change direction).
Right: the blue button and Treat under the thumb, Scream above, all
the same size. Computers show the same arrows and buttons, with their keys. Buttons are about 60 real pixels across on every phone, a near miss
never sets her walking, and everything keeps clear of the notch, corners and home bar.
Holding the street works too, with a finger or a mouse: they walk toward it (left of the owner
is back, right is on), and pressing the shop door they're at goes in. Whatever is pressed
lights up its button.

One rule for every control, on every device: it's always there, bright when pressing it would
do something and grey (and dead) when it wouldn't. Go in: a door they can go in now (not one
Miwa's refused, nor while she's busy). Scream: when she's got her breath back. Treat: when
there's one left and she's done with the last. Pet: when she'd come (any time but mid-strike). Walking: unless the owner's out of breath and Miwa leads. In a shop everything's
grey, except Treat and walking at a door Miwa balks at, and walking as they come out.

Every input is buffered so taps are never lost: a press that can't act yet
(▲ just before you reach the door) waits up to 0.18 s and acts as soon as it can. Keys are bound by
physical position, and all controls will be remappable.

On phones that can vibrate (Android), the leash buzzes when it snaps taut, when
you stop her dead, when she gives in and on her scream, short and sparse. There's a
Vibration switch on the options screen.

## 5. The owner: strength and endurance

A two-layer stamina model:

- **Strength** is the meter you spend. It drains while the leash fights you
  (strain). It recovers slowly once the leash has been
  slack for 1.5 s: about half a minute from empty while walking, faster if you
  stop and wait (catching your breath is part of waiting). Below 40% strength
  the owner is **tired and walks slower** (down to 75% pace at empty), so
  keeping your strength up is keeping your pace.
- **Endurance** is the cap on strength, and **it only goes down during a
  walk**. Effort lowers it, and so does plain walking. This makes "her power
  diminishes over time" concrete: a late-walk tug-of-war is weaker than an
  early one.
- **Exhausted** at 0 strength: it isn't the end of anything, but Miwa leads,
  **her way: back the way you came**. You can't hold her back, and the
  walk controls do nothing: the owner follows her at a slack lead (praise and
  treats still work). Going along with her costs no strength, but it costs
  ground and time: you're in charge again once you've caught your breath (at
  least 35 strength back, about ten seconds). Brute force has a price.
- Restoring endurance: a coffee at the café, a bench rest _(M4)_, home.

HUD: a strength bar, with the endurance lost so far shown as a dark tail.

**The top of the screen** has three things and no more: a slim card top left (the owner's face and strength, Miwa's face and mood, the word written in
the bar); a card top right for the errand (the time left, and the list: names as you set off, then folded to its pictures; tap for the names), with **Friends, Finds and Awards** counted in a card of their own right under it, from the first step (a new one's named for a few seconds); and
between them the one place for words. How many treats there are is on the Treat button. Settings are at the bottom.

Long-term, the owner's body shows it instead: posture, breathing, an arm
tremble.

## 6. The shiba

### Walk duration

Picked on the options screen: Short (4 errands), Normal (6) or Long (8). Only the
length of the list changes; the difficulty is the same on all three. The deadline
is fitted to the list with the same time to spare, animals turn up just as often along the
street, and Miwa is the same dog. A duration changed mid-walk starts with the next
walk, or straight away with "New walk now".

### State

- **Bond** (0–100, persists between walks): how much she trusts you. It raises
  her baseline mood, and the more of it there is the less she takes it into her head to wander off.
- **Mood** (0–1, per walk): how you treat her, and it changes how she handles.
  It drifts slowly toward a baseline (set by bond), so the way
  you've handled her lingers. Up: treats, praise, a finished
  sniff, greeting a dog, sharing the umbrella, shop visits (pet shop most, then
  cafés and food places), being fed a titbit in a shop, going in when she asked to.
  Down: **dragging her through a strike** (walking her on while she's dug in),
  pulling her out of one by force, **rain** (fast: about 0.08/s out in a downpour, none under an awning or the
  umbrella), **every yap of a yappy dog** (0.05 a bark), big dogs. Pulling
  against you while you stand doesn't count: waiting is never punished.
  Mood reads as three **states**, each with its own body language on the trot, a
  bubble and an owner line as she enters it, and a toast saying what it means:
  The words are shiba words (breed descriptions call them aloof, cat-like and
  stubborn, with the famous shiba smile):
  - **Smiley** (from 0.7): ears up, head high, tail going. Her own whims come
    ×0.6 as often, strikes last ×0.7 as long and break with ×0.7 the pulling.
  - **Aloof**: as tuned.
  - **Stubborn** (below 0.3): ears back, head low, no wag. Whims ×1.5, strikes
    ×1.4 longer and ×1.5 harder to pull out of. She balks at doors far
    more (×2.2 at mood 0, ×0.25 at mood 1) and rarely asks to go in.
    Leaving a state takes 0.06 more (no flicker). The HUD shows a bar with two
    notches at the thresholds and the state's word; the end screen says how she was.
- **She never walks backward.** Moving under her own steam she turns to face where
  she's going. Only when she's dug in (planting, pulling back, sniffing, screaming) or
  dragged on the leash does she skid backward, and then that's the point.
- **Energy** (0–1): high at the start (pulling, zoomies) and lower later.
- **Drives** _(M1)_: needs for sniffing, socializing and chasing (prey drive),
  plus fear and comfort. These feed the utility AI.
- **Traits** _(M4)_: stubbornness, curiosity, bravery. They could be varied
  per save to give each shiba a personality.

### Behaviors

Each behavior runs as **tell → active → recover**. The tell is a readable
wind-up of 0.5–1.2 s (ears, head turn, body lean, plus an optional emote
glyph). The tell is the time to decide: let her, treat her, or stand firm. The recover is a beat
(about 1 s) where she shows how she took the ending, trotting along: pulled out of it, chin up and away
("hmph"); let her finish a sniff, a greet or a post, a contented "😋"; the cat
or the shop got away, a deflated "…"; up from a plant or a flop, a shake.

**The drill** (`TUNING.drill`). What a shiba does when it's all over: paws planted, eyes shut, and she shakes it off, head first, then shoulders,
then tail, ears flapping, for 1.35 s. Always once the rain has stopped (drops fly), and four times in five after a hello, a chase, a big dog or a
yapper (not twice in 14 s, not with something in her mouth). Walking on, you wait behind her. She's a little happier for it.
Nothing new sets her off during it, so strikes never chain back to back.

**Holding firm.** If you're already standing still when she bolts on a chase and
hits the end of the leash, she's stopped dead: a little strength spent, a little
bond gained, no mood lost, and a deflated "…" as the cat watches. Read the
stalk, then let go of walk. Keep walking and she drags you along after it.

| Behavior                    | What happens                                                                                                                                                                                                                                              | Counterplay                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trot                        | Walks along at her preferred spot ahead of you                                                                                                                                                                                                            | Praise it                                                                                                                                                                                                                                                                                                                                                              |
| Pull ahead                  | Excited. Drags the pair faster than walking pace                                                                                                                                                                                                          | Wait or treat                                                                                                                                                                                                                                                                                                                                                          |
| Sniff                       | Stops dead at a spot for a few seconds                                                                                                                                                                                                                    | Wait (mood ↑) or treat                                                                                                                                                                                                                                                                                                                                                 |
| **Plant** (sit-down strike) | Full stop: she sits down, chin up, ears back. Very heavy; if dragged she skids along on her bottom                                                                                                                                                        | Wait or treat. Dragging works but is very costly                                                                                                                                                                                                                                                                                                                       |
| Pull back / go other way    | Turns around toward something, or toward home                                                                                                                                                                                                             | Wait or treat                                                                                                                                                                                                                                                                                                                                                          |
| Lured                       | Follows a treat eagerly                                                                                                                                                                                                                                   | —                                                                                                                                                                                                                                                                                                                                                                      |
| **Flop**                    | Tired and fed up (late in a walk, worse when grumpy), she sinks (😩) and lies flat on the pavement: belly down, front legs out, hind legs splayed. The heaviest anchor, and pulling barely dents it. The owner reacts                                     | A treat gets her up; or wait her out (4–7 s)                                                                                                                                                                                                                                                                                                                           |
| **Scent spot**              | Some lamp posts and hydrants carry a fresh scent (faint wisps rise off the foot of the post). Coming up to one, her nose goes up (👃) and she trots over to read it, nose down at the post. The owner comments. At most one every 15 s, never in the rain | Let her finish (she has to reach it: keep walking up) for a mood boost; or Call to move on                                                                                                                                                                                                                                                                             |
| Chase                       | Spots a cat ahead: stalks (crouch, "!!"), then sprints all out (3.4 m/s, ×2.3 anchor) until the cat bolts, and keeps straining after it for 3 s once it's gone                                                                                            | Scream before she sees it, stand still, treat                                                                                                                                                                                                                                                                                                                          |
| Greet dog / snub            | Friendly dog: ears up, "♡", pulls over to sniff (mood and bond ↑ if allowed). Or a nose-up "hmph"                                                                                                                                                         | Wait (pays off) or walk on                                                                                                                                                                                                                                                                                                                                             |
| Take cover                  | Rain: "brr!", ears flat, runs for the nearest awning (within 7 m) and sits tight until it stops; shakes off after                                                                                                                                         | Share your umbrella (walk up to her: ♡, bond ↑, she heels under it); treat or walk her out (she retries)                                                                                                                                                                                                                                                               |
| Snow zoomies                | Snowy days only: a play-bow at the snow ("❄!!"), then flat out to and fro on the leash, powder flying. The first comes soon after setting out, then something every 17–30 s (never at a shop door)                                                        | Let her play it out for a happier Miwa (mood, bond ↑); or treat or walk on                                                                                                                                                                                                                                                                                             |
| Snow dive                   | Snowy days only: crouches, ears up, staring at the snow ("❄?"), then pounces in nose first and ploughs along. Comes up with a white nose, and shakes it off later                                                                                         | As above                                                                                                                                                                                                                                                                                                                                                               |
| Wants in                    | Passing a pet shop (70%) or a food place (35%): "♡!", ears up, she pulls for the door and sits there, tail going                                                                                                                                          | Go in (▲): she's delighted (mood, bond ↑); or walk her on. She doesn't ask twice for the same door                                                                                                                                                                                                                                                                     |
| Won't go in                 | At the door of a quieter shop (books, flowers… 35%): plants, turns away from it, "nope"                                                                                                                                                                   | A treat coaxes her in; walk on (or wait 5 s) and the errand's off. Once you've walked on, her mind's made up: that door is a no (the sign says so) until you've been to another shop's door; come back after that and she goes in. Or offer a treat right there: she may reconsider on the spot (about even odds, better when she's happy), or eat it and still say no |
| _Shiba scream (M2)_         | Dragged too much while grumpy. Passers-by stare                                                                                                                                                                                                           | Stop pulling                                                                                                                                                                                                                                                                                                                                                           |
| _Snatch food (M4)_          | Grabs café crumbs                                                                                                                                                                                                                                         | "Leave it!" said at the right time                                                                                                                                                                                                                                                                                                                                     |
| _Zoomies (M4)_              | Chaotic burst of energy                                                                                                                                                                                                                                   | Hold on                                                                                                                                                                                                                                                                                                                                                                |

### How the verbs interact

- **The choices** (`view/choices.ts`, `ChoiceStrip`): what she's up to is in her pose and bubble, and the control that would help glows
  (`answerTo`: stand still, a treat, a scream…). Only the rare either/or moments get cards at the top, side by side, each with what you get (+)
  and what it costs (−), read off the sim: somebody's glove, wallet or puppy, something that isn't paid for, the gentleman's swap.
  **Two cards never give the same thing**: what one gives, the other costs. You see cats and pigeons from 6.6 m, the camera glides 1.6 m up the
  street, and she notices about 3 s later (`TUNING.sight`), so there's time to choose: say hi, scream, a treat, or hold her.
- **Time to read** (`view/reading.ts`): the walk never slows down for you to read (it did, and it looked like a bug). Messages stay up as long as they take to read, and wait for each other.
- **One place for words, one thing to read at a time**: choices, what to do about something special, and messages all come up at the top, in the
  same spot, in the same box with the same print, never two together. Choices win; a message waits its turn (small talk is dropped after 3 s,
  news after 12 s). On the street there's only a small gold arrow over what the button's for, or a no-go sign over a door. While there's
  something to read nobody chats, and while somebody's talking messages wait. (People talk in cream bubbles, by whoever's talking; every
  other box is the dark one with a gold edge, `view/messageBox.ts`.) The owners make small talk every 9 s at most. A message has to say
  something you can't already see: no "just browsing", no "praise!". Cards are plain phrases anybody would say ("uses 1 of your 3 treats", not "1 of your 3"),
  name who it's for, wrap rather than shrink, and pressing one does what it says.
- **Two buttons, one job each.** **▲** is shop doors and nothing else (`WalkSim.doorDeed`: Go in, Pay, Buy). The **blue button**
  (`WalkSim.deed`; E) is everybody and everything else, and says what it'll do: Say hi (people, dogs, cats, her friends), Fetch, Ask, Meet, Help,
  Share, Pose, Give, Listen. Both can be lit at once, and each has its own mark on the street: a gold ▲ over the door, a blue "E" (a finger on phones)
  over whoever it is, with a picture of what they've got for you. There's never more than one of each, and a mark means its button works, now.
  Anything out of the ordinary (the lost puppy, the gentleman, a glove) comes before a plain hello. While you're on an errand for somebody there are no hellos.
  **A door in range and no going in** (she's refused it, they won't have her, or she's busy or digging her heels in): an eight-sided stop sign with her paw
  crossed out on it, in place of the ▲. She never refuses the shop you're going into for the gentleman, once you've said you'll help.
  Nothing starts because you stood still; what Miwa does off her own bat she still does.
- **Everybody's worth stopping for** (`WalkSim.hellos`, numbers `TUNING.hello`). It takes a few seconds, and you see what it's for before you stop.
  Each person outside a shop has one thing: a treat, a sit-down (strength), a tip (which way to something on your list), or a fuss (mood, and she's at heel after).
  A cat you say hi to together doesn't bolt; a yapper you say hi to first stops yapping. People walking by can be greeted too (`sim/Passer.ts`): they stop, Miwa says hello, and they've something for you like anybody else.
- **Her friends each do something for you** while they're along, and only one comes at a time, so it matters who (`TUNING.finds.powers`).
  **Kuro** sees off cats, pigeons and yappers ahead. **Goma** shows the way to the next shop you need. With **Mochi**, Miwa's good as gold.
  **Kinako** cheers you both up: strength and mood. Their face, what they do and how long they'll stay are under Miwa's bar.
- **Friends, finds and awards** (`view/wins.ts`), and no limit to any of them. Friends: everybody you've met, on two legs or four. Finds: what
  turned up along the way (a ball, a glove, a butterfly…). Awards: good deeds, and every third neighbor. The end card shows the basket, what was
  collected and four paw prints: all the shopping, three friends or more, a happy Miwa, her secret wish granted.
- **Shown, not told** (`view/lessons.ts`). Only five things are ever explained, once per device, and only when somebody looks stuck: a door
  she balks at, a chase, rain, a sit-down strike, saying hi. For the rest the button that would help
  glows. Cards are only for real dilemmas (somebody's glove, something not paid for).
- **Something special? Press the button** (`WalkSim.special`): by a surprise, a stick, a lost puppy, the kittens or a shy dog, the button
  is lit for as long as the arrow's up (from 4.6 m). One press is a yes:
  Miwa drops whatever she was up to (not a chase, a door she's set on, or lying down in protest), the owner walks up to it (or back to it) and waits there till
  it's done, even with the walk still held down. Let go and walk on, and that's a no after all. Meanwhile the button stays lit and the words say what's happening. The words at the top say what it is and the very next thing to do
  from where you are: press the button (by name), or with a door in the way, walk up or go back to it. An arrow's over it. Kittens she'll see whoever's with her; for anything else a friend goes home. Walking on is a no. Once she has a glove or a puppy, the arrow is over whoever's missing it, or at the edge of
  the screen, pointing. Nothing you can see may need luck or guesswork to get.
  **Anything new you can do something about goes through `special`**: an arrow, a plain sentence, a word on the button, and it works from either side, whichever
  way you're walking. While you're beside somebody waiting for an answer, the words stay up and Miwa doesn't start on her paw.
- The ring round a button is what's left of what it costs: Treat, a piece for each one you
  have; Scream, her breath; Pet, how much more fuss she can take.
- Every choice is consequential and obvious: each verb has a cost or a limit, an effect of its own, and a sign of both on
  screen. No free, unlimited verb does a scarce one's job.
- **Pet** is praise and a stroke in one (there were two verbs, and they said the same thing). One press, walking or not: you stop, she comes over
  and sits, you stroke her and tell her what a good girl she is. It takes about 3 s, and walking on (let go first) ends it.
  - **Earned**, the button pops and shines: for 5 s after she comes along by herself (you waited, or let her have her fun), lets an animal by or gives her paw
    (while she's giving it, too), or once she's trotted nicely for 12 s. Then she never ducks; she's happier, trusts you more, and proud of it she
    sticks at heel for 12 s after: no whims, and straight past posts and shop doors (cats and dogs still take a treat). Dragged along, she's earned nothing.
  - **Not earned**, it's just nice (a little mood and trust, once every 25 s), and in a bad mood she may duck.
  - Either way she can only take so much: three pieces of ring, one back every 24 s. With none left (the last piece is mauve), it goes to her
    head: nose in the air, "♛", nothing gained, no heel, and for 16 s she's up to something every few steps. So save it for when a few seconds at heel count.
- There is no Call. (There was: a free press that worked by luck, with an attention meter to stop you mashing it. It wasn't
  much of a choice; without it you let her, wait, drag her or spend a treat.) The owners still say "Miwa, come!" when she digs in,
  for all the good it does.
- **Treat** timing matters:
  - _Lure_: given mid-misbehavior. Works immediately, **no bond gained**
    (it's a bribe).
  - _Reward_: given within 2 s after she complies. **Large bond gain**.
  - _Snack_: given while she's behaving. Small bond gain.
  - Any treat buys **12 s of focus**: eyes on your pocket, at heel, no whims, and
    every cat, dog, pigeon, scent and shop door goes ignored. A treat before a cat
    is a plan, not just a rescue.
  - She fills up: each treat takes half her appetite (back in 25 s), and the fuller she is the
    less it holds her: 12 s, then about 8, then 4. The Treat ring dims while she's full.
  - Treats are scarce (start with 3) and the pet shop refills them to 5.
- **Walking on** against her with the leash tight pulls her along and wears down
  her _resolve_ until she gives in. It's slow, it costs strength and mood the
  whole way, and winning by force costs bond too. Waiting never wears her down,
  and is never punished. (There was a Tug button with a hold-to-brace; it did the
  same job as walking on, and walks were won just as often without it.)

## 7. Distractions and events

These are placed by an **event director**, which manages pacing the way
Left 4 Dead's AI director does. It tracks tension (strength, recent events)
and alternates busy and calm stretches. Each street has authored _event slots_
that the director fills based on day, weather and time of day.

- **Cats** (built): sitting by the building line, in varied coats (never
  ginger). Most tempt her into a chase, otherwise she snubs them. A cat bolts
  forward or back past her, and she chases it for as long as it's on screen;
  cats always run off screen rather than vanish. Her scream sends sitting cats
  running from far away, which is a way to clear the road ahead. **Some like dogs** (four in ten): tail straight up, no
  flattened ears, and once Miwa's seen her she walks over to touch noses, unless Miwa's in a grump. A friend made.
- **Pigeons** (built): a flock of 3–5 pecking out on the pavement toward the
  curb, bobbing for crumbs and hopping about. 70% of the time she lunges ("!!",
  the cat chase's crouch tell, same counterplay: scream first, or stand still), otherwise she
  can't be bothered. They take off when she, or the owner, gets within 1.6 m
  (or at a scream), each a beat after the last, and climb away off the top of
  the screen; she gives up half a second after they're airborne, so the cost
  is the yank, not a long detour.
- **People** (built): someone stands outside about one building in four, and one
  passer-by walks along at a time. Each is a character you can tell by their
  outline: every kind of shop has its own keeper with their wares (the baker hugging
  baguettes, the pet shop's parrot on a shoulder…), and among the rest are a dandy in a
  three-piece suit, a lady in a kimono with a paper parasol, a sumo wrestler, a busker,
  a photographer, an agent in a black suit, a graduate in hakama, a cellist and a
  courier behind too many parcels. Some greet her their own way: the dandy lifts his
  bowler, the kimono lady and the wrestler bow, the photographer takes her picture,
  the agent whispers into a sleeve; the others wave. A passer-by minds the shop doors: past
  before the owner steps up if there's time (hurrying a little, and the owner may wait a moment
  for them), else they stop short, smile, and walk on once the two are through. They brighten as she comes near
  and say one short line, always a compliment to Miwa in their own voice (never one you've heard lately, on this walk or the last ones), to suit the moment: her mood, a scream, a flop, a well-held leash, rain
  (when their umbrellas go up). Pure scenery: they stand clear of doors, posts,
  cats and dogs, keep behind the walkers, never talk over the owner, and don't
  affect the walk.
- **How often**: on the first 150 m (where the shopping is) there are about
  5–6 cats, 3 dogs and 3 flocks of pigeons, something every ~10 s of walking.
- **Dogs**: tied up outside shops (M1, built); later also walking the other
  way with their owners. Thirteen breeds in several coats. She likes small
  dogs (mostly greets them) and is a bit wary of big ones (a "grr" snub that
  costs a little mood). A greet ends nose to nose; a big dog bends down to
  her. Small breeds can be yappy: they bark and she may scream back.
  Her scream sets the whole street off, the nearest first: shiba friends scream along (each
  in their own voice), huskies, beagles, dachshunds and shepherds howl, yappy ones yap back,
  and the rest jump, then tilt their heads at her.
- **Reactions**: every distraction gets a feeling bubble over Miwa, decided
  by the sim: ♡ love (small friendly dog), ? curious (a bigger dog to sniff),
  !! excited (a cat to chase), "ignore / whatever / no care / meh / nope"
  (beneath her), grr wary (big dog), ?! startled (a yappy dog's bark).
- **Wildlife**: pigeons (café, post office) and squirrels (park).
- **Food**: crumbs, a dropped ice cream.
- **Surprises**: what saying yes to Miwa can turn up. At most one of each a walk; let her
  have her way every time and you'll meet about two. Luring her off is a little quicker,
  but then you never find out. Each can be seen coming, and at a post her tell sparkles
  (👃 ✨).
  - At the foot of a post she wants to read: a **lost glove** (see Either, or), a **bag of biscuits** (one more
    treat for you), a **tennis ball** (carried like treasure, then dropped in your basket),
    or a **butterfly** (it sits on her nose, then dances along ahead of her).
  - A cat that doesn't run has a **box of kittens**: let her go and look, and up they pop. (Against the wall, never across a doorway: she won't move for you.) A scream sends the kittens down for 10 s; the words at the top say so.
    She walks at heel after, still thinking about them.
  - Let her lunge at the pigeons with the **white one** among them, and it comes back to
    ride on her back.
  - **Miwa's shiba friends**, one of each coat and none of them tied up: **Kuro** (black and tan),
    **Goma** (sesame, indigo bandana), **Mochi** (cream, very fluffy, a gold bell) and **Kinako** (pale
    gold, a puppy with one floppy ear and a plum bow). There's one about on every walk, two on half
    of them, three on one in five and all four on one in twenty, each sitting outside a shop: say hi and that one trots along a length ahead for a while (and waits
    outside the shops), then goes home. The owners know them all by name.
    **Two of them have a game** when Miwa gets near the second: the one who's along runs ahead,
    or the one she passed earlier (who's been tagging along out of sight) gallops up from behind.
    They sniff noses, one drops into a play-bow, they race off up the street, the other bows,
    and they chase each other back past her, home. Meet out of her sight, and they come and play in
    front of her instead. It costs the player nothing (they keep out of her way), cheers Miwa up a
    little, and happens on about four walks in ten. Mochi's bell jingles as she moves.
  - While she's carrying something or has company nothing else tempts her, she has no whims
    and refuses no doors: as good as a treat. A treat or the scream makes her drop what's
    in her mouth; the scream or the rain sends the butterfly and the pigeon off (a
    shiba friend stays, and screams along).
- **The Shiba police** (`sim/Police.ts`, `TUNING.police`). Get away without paying and, more often than not, Officer Kuma (a silver sesame in a
  peaked cap) trots up some 9 to 18 s later, "HALT!", ticket in mouth. Miwa sits down and looks as if it was like that already. Nothing else works
  while they're stopped, but three ways out do, each with its own price: stand still for the ticket (3 min in all; that settles it: every shop's
  friendly again, today and next time), a treat for the officer (no ticket; the shops stay cross), or run for it (a lot of strength; "STOP!", and
  Kuma gives up after 3.5 s). The cards offer the ticket, and the treat if there is one (else running). Holding the walk down as they're
  stopped isn't running off. Never with under 4 minutes left.
- **People with something for you** (`sim/asks.ts`, `TUNING.asks`; each at most once a walk, 26 to 44 m apart, a gold arrow over them). They help, at a
  price, or hold you up. **A photographer**: Pose, and it's about 3 minutes for 2 treats. **A gentleman** holding something from your list, who'd
  swap it for something from the shop he's outside but can't go in himself: Help (or press him, or the card) and he thanks you; it never opens a door. The arrow goes to
  that shop's door: Buy. Then it's back over him: Give. Walk 9 m off without buying and you've left him to it (he'll ask again). It costs the time a visit takes. Never something from your list that's sold right there; that shop has it in stock. **The street gossip** stops you as you pass: Listen (about
  2 minutes) and an arrow leads to the nearest shop with something you need, which will have it; a scream sends her off (also before you get
  there); out of breath, walk off, for some strength. Her line first, then the choices. Never while there's something in Miwa's mouth, a theft or the police.
- **Strange sightings** (`view/sightings/`). Three or four a walk, never the same one twice: something very big with spines behind the skyline, a saucer
  coming up from behind a roof, a tall shaggy somebody strolling past a gap (with the famous glance), big dark eyes round a corner, a tentacle down a
  drain, folded wings on a roof at dusk, enormous bare footprints in the snow. Easy to miss, unmistakable once seen. **Nobody ever mentions them**: no
  words, arrow, sound, photo or diary line, and they change nothing. Don't explain them. **They notice you**, though: scream, and the spines light up
  in answer, the saucer's off, the shaggy one stops and stares, the tentacle ducks for a while; stand still, and big eyes or the tentacle may wave.
- **Every shop's a gamble, the right one or not** (`TUNING.shops.turns`, `sim/shopTurns.test.ts`): something comes of most visits, once a shop,
  and it says what in one line. Good: a treat for Miwa's good looks, your watch was fast (3 more minutes), they had something else on your
  list. Not so good: they keep you talking (3 minutes gone), or Miwa brings a shelf down and you tidy up (strength). Where there's food she may be
  fed, and then: she walks nicely for 14 s; or **she won't leave** (9 s, or a treat); or a little way on **she pulls to go back in** (seconds, and
  then she's an angel; or walk on). The clock jumps, green or red, when minutes come or go.
- **Either, or**: moments with two good answers, and you can't have both. No menus: you
  choose by where you walk, or with a treat. Most walks have at least one, and people
  on the street treat you accordingly for the rest of the walk.
  - **The lost glove** (four walks in ten): first you pass somebody looking
    for it; 13 to 19 m further on Miwa finds it. **Take it back** (some twenty seconds) and
    they give you two treats, Miwa trusts you a lot more, and people greet her as a hero.
    **Walk on** and it's her toy, and you've lost no time; but no treats, and Miwa trusts you a bit less.
  - **Not paid for**: once a walk she may stroll out of a shop with a wedge of cheese, a
    baguette, a fried prawn or a carrot (if nobody fed her in there). Whoever keeps the shop is
    at the door at once, a fist in the air. **Go back in and pay** (another visit) and she
    trusts you more. **Run for it** (you're quicker till you're 4.5 m off) and
    you have what you came for; but that shop won't have you back, no other shop gives her a titbit or
    you treats today, and the shopkeepers have all heard.
  - **The lost wallet** (about one walk in four, never with the glove or the puppy): there's a photo in it, pinned under the list while Miwa carries it.
    Whoever's in it is standing 5 to 38 m further on, usually not the first person you come to. By anybody she might ask, the button's **Ask** (once each). The right
    one: a friend for life, and a lot of Miwa's trust. The wrong one: 2 minutes gone. Walk 7 m on past the right one (or as far off the other way)
    and you've kept it: 2 treats, and Miwa trusts you less.
  - **The lost puppy** (four walks in ten, never with the glove): a child is calling for Kinako; 13 to
    19 m further on there she sits, all alone, mouth turned down. Let Miwa say hello and she comes along.
    **Walk her home** and she tears off to sit by her child: Miwa trusts you far more, you get a
    treat, and the street talks of nothing else. **Walk on** and (once you've rung her people) she's with you for the
    day: no going back, and a puppy who trots behind, waits outside the shops, and every half a minute or so
    bows and gets Miwa tearing about. Let them play it out and she's happier still, or walk on and save the
    time. Change your mind, and going back takes her home after all.
  - **The missing kitten** (built): one story over four or five walks, a bit of it each time (`Past.kitten`).
    A **poster** on a lamp post: Mame, white with one black ear. Next walk, her tiny **paw prints**, for Miwa to sniff. Next,
    **somebody who's seen her** (the kitten's on their mark: Ask); if Miwa's met them before, they know just where, and you can find her that same day.
    Then a mew from **behind a planter**: wait quietly and she dares, bit by bit (a little time), or a treat has her out at once. A **scream** sends her
    running till the next walk; walk off and she ducks down again. She rides in the **basket**, looking out, to the **girl** who drew the poster (that walk or the next):
    Miwa gets a green **bandana**, and keeps it, in the pictures at home too. From then on Mame lives on the street, a friendly cat who's bigger every walk (grown after six).
    None of it's needed for the shopping, and passing it by loses nothing but time.
  - **A dog too shy to come out** (a third of walks): two eyes behind a planter of lavender. Miwa sits down
    a step away and looks at you. **Share a treat** and out it hops, nose to nose, and
    Miwa trusts you more (a treat given while the words are about the shy dog is always the shy dog's, however far Miwa's got); if that was **your last one**, a lot more. Or **walk on** and
    keep it for when Miwa digs her heels in. Nothing in your pocket: it'll still be there later.
  - The end card says which you did, and each way has its own ending (a treat shared, only if it was the last).
  - Whoever's been robbed shouts compliments ("Stop that beautiful thief!", "This noble wolf
    took my cheese!"): nobody can be cross with Miwa for long.
- **You can stroke her** (built). Press Pet, or Miwa herself: you stop, she comes over and sits, you bend down, and
  she shuts her eyes with her ears flat. Hold to go on, up to 9 s. It lifts her mood and her trust, but only once
  every 25 s; after that it's just for the love of it. She's a shiba, so it's up to her: Stubborn, she nearly always
  leans out of reach ("nope"), Aloof now and then, Smiley never. The tell is "♡?" or, ears back, "…?"; a treat,
  before or as she's coming, wins her round. Not while walking or in the rain; in the middle of a strike she just says "nope".
- **Her secret wish** (built). Each walk there's one thing she'd love, and it isn't on the list. She can't say, so she
  shows you, first after a quarter of a minute or so, then every 20 to 30 s, a little plainer each time: a thought bubble ("…", then
  "aw…", then "awoo?"), a pose of its own, and the owner wondering aloud, nearer the mark each time. Four wishes (never the
  same one twice running), each granted with something you can already do:
  - **A stroke**: she walks pressed against your leg, bumping your hand. Stop and pet her (she won't duck).
  - **A good scream**: chin up, a deep breath, and nothing comes out. Press Scream.
  - **To watch the street with you**: she sits down facing the road. Stop, and stay four seconds.
  - **A stick**: there's one on the pavement. It has an arrow like anything else: Fetch (there's another further on).
    She carries it for a while.
    Granted: a big lift in mood and trust, and she walks at heel for 10 s. A wrong guess (a treat, a stroke, a scream)
    gets "…no", a line, and another look soon after; it costs nothing. The end card always tells you what it was. She keeps it to herself in the rain,
    with company or something in her mouth, and mostly while there's something else to look at. Won by the basic bot
    (150 to 300 walks each, measured with an earlier build): 66% never working it out; Normal 76% if it does.
- **She gives people her paw** (built; the real Miwa does, strangers included). Anybody standing outside a shop
  may get it, about three a walk, far oftener when she's happy: ears up and a "🐾", over she goes, sits down in
  front of them and holds up a paw. They crouch down, take it and shake it, and have something to say.
  **Let them** (she won't be dragged off, you wait behind her) and she's happier and trusts you more; or treat
  her along, or go into a shop, and save the few seconds. Stand about for four seconds yourself and you get one too, a pat
  on the knee.
- **A street that remembers** (built): what you chose is still there on the next walk, in how
  people behave, never as a score or a list. It lasts until it's put right or given back, and
  the shops concerned are always within the first 48 m. Setting out, the owner mentions it.
  - _Ran without paying_: the shopkeeper's at the door, fist up, as Miwa comes by. No
    titbits there, and an eye on her (she can't steal). **Go in and settle up** (a visit, on
    the list or not) and it's all forgiven, with a bit of her trust; or walk on, and they'll
    remember next time too.
  - _Went back and paid_: the shopkeeper's at the door, beaming. Something saved for Miwa, and a
    treat for your pocket (not on a day you've robbed somebody else).
  - _Gave the glove back_: the same person's out on the street with a biscuit, and tosses it to
    her as she passes. (No lost glove that day: they've both on.)
  - _Kept the glove_: the same person's lost the other one now. A second chance.
  - _Gave the wallet back_: they're out early on with something off your list, and it goes straight in the basket (never the last thing on it).
  - _Kept the wallet_: they're out there cross, fist in the air, and Miwa's a bit ashamed (mood and trust ↓).
  - Miwa never balks at the door of a shop that knows her.
  - Won by the basic bot (150 streets, the same ones each time): 68% with nothing to remember, 65% owing a shop
    (whether it settles up or not), 73% with a shop that's saved her something (its own streets).
- **Scent spots**: lamp posts, hydrants, bushes. These are already placed in
  the graybox street.
- **Weather**: light and heavy rain (cover seeking, puddles, shaking off; when it starts the owner takes it cheerfully ("Ooh, rain! Umbrella time.") and Miwa pulls a 😖 face, and when it stops she says something bright and Miwa answers 😄),
  thunder (fear), wind (leaves to chase).
- **Snowy days**: about one walk in seven (two in five from December to February) has
  snow on every ledge and falling, winter gardens (snowmen, little firs with lights) and
  no rain. Miwa loves it: zoomies, head-first pounces, and, when you stand about, catching
  flakes. Everyone leaves tracks, which fill in again. Walking is a touch slower.
- **People**: kids who want to pet her, a neighbor with treats, cyclists
  passing along the curb.

## 8. Locations and stops

| Stop        | Errand                                            | Systems                                                                        |
| ----------- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
| Home        | Start and end                                     | Tutorial. She refuses to leave, then refuses to go back in.                    |
| Post office | Post a parcel                                     | Shiba waits tied up outside (pigeons).                                         |
| Café        | Coffee                                            | Restores endurance. Puppuccino gives bond. Crumbs.                             |
| Pet shop    | Restock treats                                    | Spend coins: treats, treat pouch, harness, raincoat, umbrella, leash upgrades. |
| Park        | Play                                              | Off-leash fetch: bond up, energy down. Squirrels.                              |
| Later       | Vet (she _knows_), bakery, station, shrine, beach | —                                                                              |

**Shop pop-ins (built, M1):** any shop on the street can be entered from its door.
The owner walks to the door and turns to face it (a real turn, through three-quarter
views), steps up, opens it by the handle and walks in away from the camera; Miwa
turns and trots in after her on the leash, and the door swings shut behind them.
The shop lights show through the door glass and the shop window, onto an interior
that fits the shop (bread racks, a café counter and chalkboard, walls of books, buckets
of flowers, a bento chiller, tea tins, kibble bags and collars, crates of produce, a
gelato freezer, toy shelves and a rocking horse, LP crates and a turntable, cheese
wheels…). An ordinary visit is brisk: in, over to the near shelves, and out (about 8.9 s to buy, 8.2 s to look). When there's something to see (a gag, a titbit, sold out, somebody who knows them) they take their time (10.3 to 11.8 s). Inside they behave like a shopper and her dog: a glance round from the
door (Miwa's nose up: so many smells), over to the shelves (Miwa nosing the floor),
three-quarters on to the shelf with her eyes running along it. Buying, she reaches
up (a high shelf or a shoulder-height one), brings it down to look at it, puts it in
the basket on her other arm and glances down at Miwa; sold out, she looks along the
shelf, shakes her head and shrugs; just looking, her eyes go along the shelves and back
(her hand only goes out to buy: a reach reads as taking something). Miwa sniffs the foot of the shelves, sits and watches her and
what's in her hand (tail going in food and pet shops), looks round and sits up pretty
when somebody slips her a titbit, and is up first when it's time to go. Nobody talks
through the door: she says nothing going in, inside or coming out (any bubble pops
away at the door; lines wait until they're back on the street). Tied-up dogs never sit
across a doorway. Every shop has its own wall shade, wallpaper (plain, stripes, dots,
panelling), floor (boards, checker, flagstones), lamps (cones, globes, lanterns, bare
bulbs) and may be laid out mirrored. **The street is shuffled every game**: each run
of 17 buildings holds one of each of the 16 kinds plus a second pet shop, in a
seeded order, with no two neighbours alike. Between buildings: hedges, flowering
shrubs, picket fences with climbers, flower beds, rows of pots, bamboo, or a small
tree: they walk over to
the window, browse a moment facing the street, and come back. They come back out
toward the camera: her hand takes the handle and pulls the door open, she steps
aside toward the hinge holding it, Miwa slips past on the open side (heading the
way they're walking), she lets go, it swings shut and she turns back to the street. The umbrella is folded indoors. Inside, perspective is kept (heads
stay level, feet climb toward the horizon as they go deeper).
**Shop moments.** On about half the visits where nobody feeds her, Miwa gets up to
something, and you see it through the window while the owner's at the shelf: she rummages,
sits there with it, the owner looks down, and she looks anywhere else. It comes out onto
the street with her and ends there. In her mouth, and eaten in three bites: a baguette
(bakery), a fried prawn (bento), a carrot (greengrocer), a wedge of cheese; a noodle is
slurped (ramen). In her mouth, and dropped in the basket: a pencil (stationery), a squeaky
duck (pet shop), a stuffed dog (toys). On her nose, and licked off: foam (café), blueberry
cream (patisserie), pistachio gelato, mud with a trail of paw prints (garden); pollen is
sneezed off (flowers). Worn till the next shop: a daisy behind the ear (flowers), reading
glasses (books), a sticky note (stationery). Things she does: nose prints on the glass
(patisserie), a nap (tea house, and a yawn outside), howling along (records). Each at most
once a walk, and they change nothing but the fun (except the four she hasn't paid for: see Either, or). The owner's line on the way out is always
about what you just saw; after an ordinary visit it only mentions what anybody could have
seen (sniffing, staring, sitting nicely). An ordinary visit takes about 12 s all told, one
with a moment about 14.

Pet shop: treats back up to 5. Café or tea house:
strength restored. Sometimes (not every visit: 50% in a pet shop, 40% in a café,
tea house, bakery, patisserie, bento or ramen place, never elsewhere) somebody gives
Miwa a little something: mood and bond ↑, a ♥ from her, and the owner says so on the
way out ("A puppuccino! Lucky girl.", after the shopping line if she bought something).
Anything else: just browsing. Inside counts as shelter from
rain. Miwa won't come in while she's planting, chasing or pulling. She has opinions
about shops too: see "Wants in" and "Won't go in" above.

## 9. Structure and progression

- **Day**: 2–4 errands, a clock (shops have opening hours), a forecast.
- **Town map**: a graph of streets. Routes trade off against each other, for
  example a short busy street with cats versus a long quiet one, or a park
  shortcut full of squirrels.
- **Rating** (1–3 paws per walk): errands done, time taken, _harmony_ (share
  of time the leash was slack and she cooperated), bond change, treat
  efficiency.
- **Cozy, with consequences**: no game over. If you're slow or exhausted,
  shops close (that errand moves to tomorrow), the rating drops, and bond and
  mood suffer. Sometimes she wins and drags you to the park instead, which
  should be funny rather than feel like a failure.
- **Unlocks**: new streets, weather, bond milestones that make commands more
  reliable ("Leave it", a short heel), cosmetics (bandanas, collars, leash
  colors, owner outfits), a **photo mode**.

## 10. UI and feedback

- Diegetic first: posture shows strength, a tag on her collar shows bond, the
  treat pouch shows treats. The HUD fades out when nothing is changing.
- Readability hierarchy: **red is reserved** for the owner's hair and the
  shiba. Interactive props get rim light; background layers are desaturated
  (atmospheric perspective).
- Every important state change gets three channels: animation, sound, and
  UI or haptics.

**About.** An About button on the options screen opens Miwa's story, how to
walk her (worded for keys or touch), and credits.

**Full screen.** A button beside the gear (or F) toggles full screen; on a
phone, tapping Start on the options screen goes full screen too, in landscape.
iPhone Safari can't do full screen for a page, so there the button explains
Add to Home Screen instead: the game then opens full screen from its own icon.
Held upright, a phone shows a "Turn your phone sideways" card (the walk waits
behind it, paused) until it's turned to landscape.

## 11. Accessibility (all planned from the start)

Assist tells (glyphs, on by default; already in M0), a game-speed slider, a
strength-drain multiplier, hold or toggle for walk, remapping, a
one-handed layout, a reduced-motion option (no shake or bob), subtitles for
voice and barks, and a colorblind-safe UI.

In the first release: tells are always on, every action has a key and a
button, and the system's reduce-motion setting is respected (no camera shake;
it's read live, so changing it mid-walk works).

## 12. Art direction

Illustrated vector art: clean shapes, soft gradients, rim light, a light
paper-grain overlay, soft contact shadows. Palette per time of day (warm
morning, neutral noon, golden evening, cool desaturated rain). Characters are
rigged in code with bones plus procedural layers: springs on ears, tail, hair
and leash; look-at; reach toward the leash; breathing. The animation follows
the classic principles: anticipation (the tells), follow-through, overlapping
action, subtle squash.

**The hour.** Nearly half of the walks are in the evening: golden as they set out, dusk
by the time the clock runs out, so the light tells the time. The street lamps come on
part-way, lights go on upstairs and across the way, and the shop windows spill onto the
pavement. Rain brings out the shop lights by day too. The reason to hurry fits the hour
(no lunch at sunset), and so does the sky in the end card's picture. Snow is a pale, close
sky by day, and takes the evening's gold and lilac.

**Shop windows** show the shop's own room, by day behind muted glass (a backdrop to the
walkers, never competing with them), brighter as it gets dark.

Camera: the owner stays at about 36% of screen width, with a slight look
toward the shiba. Planned additions: a gentle zoom-out under strain,
trauma-based shake, a punch-in for big moments, depth-of-field blur on the
foreground (already in M0).

## 13. Audio

Everything is synthesized with the Web Audio API (no audio files): oscillators,
filtered noise and envelopes, through three buses (sound effects, ambience,
music) and a compressor. Code: `src/audio` (engine, recipes, music, and the
event-to-sound mapping). The sim knows nothing about it: sounds come from sim
events, footfalls reported by the rigs, and per-frame weather.

- **Footsteps** in time with the animation: her crisp heels, his soft tabi,
  Miwa's claws ticking on the pavement, all splashier in the rain, and a
  soft creaky crunch in the snow.
- **The leash:** a rope thwap when it snaps taut (harder the faster it
  snaps), a creak and swish when she gives in, a solid thunk plus a
  sparkle when you stop her dead, and her collar tag jingling.
- **Miwa's voice:** a happy yip when she comes, a "boof" when she's content,
  a snort for "hmph", a whine when the cat gets away, a grumble for "nope",
  sniffing, the shake-off, and the shiba scream: raspy, warbling bursts with cracks and a gasp between them (it ducks the music).
- **Owner:** a two-note whistle (lower for him) and a chime on praise,
  breathless puffs when exhausted, the umbrella opening.
- **The street:** cats meow with their bubbles and give a startled "mrrOW!" as they bolt, dogs
  bark (yappy or deep), birds chirp and flutter off, shop doors have a bell,
  the till dings for a buy. No constant background bed: just birds now and then,
  and rain that fades in with the shower (muffled inside a shop).
- **Tells are heard as well as seen:** a tiny rising blip with every wind-up.
- **The clock:** a two-note chime as time runs low, a falling phrase when
  it's out, and a fanfare when the list is done.
- **Music**, generated as it plays: a warm, jazzy F major with a walking bass
  for her; a sparse, koto-like Japanese scale over a drone for him. It thins
  out in the rain.

Sound and music switches are at the top left of the options screen (M mutes
everything). Audio starts on the first tap or key (browsers require it) and
pauses while the tab is hidden.

## 14. Open questions

- The owner's name.
- Miwa's gender: the current UI copy assumes female; confirm.
- Story wrapper: does it have one (moving to a new town, a neighbor
  storyline) or is it purely systemic?
- Monetization or distribution: premium, free on the web, or a store release?
- Whether voice lines for the owner are spoken or written as subtitles.

## Decisions log

- No lane changes: the owner and Miwa walk one line on the sidewalk. The
  projection keeps depth lanes for props and passers-by.
  - Both owners are taller than the average passer-by: the man than the men, the woman than the
    women. Women on the street are a little shorter than men (`heightOf` in `cast.ts`, tested).
