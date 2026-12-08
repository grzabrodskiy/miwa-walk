# Shiba Walk

A cozy side-scrolling game about walking a spirited, stubborn shiba inu
through town. You don't control the dog; you negotiate with her.

**Play it:** https://grzabrodskiy.github.io/shiba-walk/

Each walk starts with a shopping list. Find the shops, get Miwa through their
doors, fill the basket, and keep her in a good mood: a happy shiba goes along
with things, a grumpy one digs in.

```sh
pnpm install
pnpm dev          # http://localhost:5173  (add ?debug for the overlay, ?seed=42 to replay)
pnpm check        # typecheck + lint + tests
pnpm build
```

**Controls:** hold → / D (or hold the screen) to walk · W / ↑ go into a shop ·
Space tug, hold to brace · C call / praise · T treat · S scream.

Docs: [Game design](docs/GDD.md) · [Technical design](docs/TECH.md) · [Roadmap](docs/ROADMAP.md)
