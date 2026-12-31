# Miwa Walk

A cozy side-scrolling game about walking a spirited, stubborn shiba inu
through town. You don't control the dog; you negotiate with her.

Miwa is a lovely Shiba Inu with a mind of her own. She is sweet, curious and
completely sure of what she wants: the lamp post that smells of yesterday, the
cat on the wall, the café that once gave her a biscuit. Some days she trots
beside you like a dream. Other days she plants all four paws and won't budge,
flops over in the middle of the sidewalk, or lets out the famous shiba scream.

**Play it:** https://grzabrodskiy.github.io/miwa-walk/

Each walk starts with a shopping list. Find the shops, get Miwa through their
doors, fill the basket, and keep her in a good mood: a happy shiba goes along
with things, a grumpy one digs in.

```sh
pnpm install
pnpm dev          # http://localhost:5173  (add ?debug for the overlay, ?seed=42 to replay)
pnpm check        # typecheck + lint + tests
pnpm build
```

**Controls:** hold → / D (on a phone: the arrows bottom left), or hold the street on either side, to walk · ↑ / W or press its door to go into a shop ·
↓ / C or press Miwa to pet her · E to say hi, help or fetch · Space treat · S scream. Stand still to hold her when she bolts.

Docs: [Game design](docs/GDD.md) · [Technical design](docs/TECH.md) · [Roadmap](docs/ROADMAP.md)
