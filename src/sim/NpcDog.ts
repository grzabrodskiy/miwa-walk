import type { FriendId } from './Friend';
import { TUNING } from './tuning';

export type Temperament = 'friendly' | 'yappy';
export type Breed = keyof typeof TUNING.dogs.breeds;

/** What a dog makes of the shiba scream: joins in (her friends), howls, yaps back, or jumps. */
export type DogReply = 'join' | 'howl' | 'yap' | 'startle';

/**
 * A dog tied up outside a shop while its owner is inside. Friendly dogs are a
 * greet-or-snub moment for Miwa (she likes small dogs, is wary of big ones);
 * yappy ones bark at her as she passes.
 */
export class NpcDog {
  noticed = false;
  /** One of her shiba friends: not tied up, not whatever breed was rolled, and knows her. */
  friend: FriendId | null = null;
  /** Already reacted to this dog's barking (yappy). */
  answered = false;
  barkCooldown = 0;
  /** She's screamed: when it answers (walk time, s), if it's still to. */
  answersAt: number | null = null;
  /** Relative size (1 = a medium dog like a collie). */
  readonly size: number;

  constructor(
    readonly id: number,
    readonly x: number,
    readonly temperament: Temperament,
    readonly breed: Breed,
  ) {
    this.size = TUNING.dogs.breeds[breed];
  }

  get reply(): DogReply {
    if (this.friend) return 'join';
    if (this.temperament === 'yappy') return 'yap';
    return TUNING.dogs.howlers.includes(this.breed) ? 'howl' : 'startle';
  }

  get big(): boolean {
    return !this.friend && this.size >= TUNING.dogs.bigAt;
  }

  /** World x where Miwa's nose meets this dog's nose, approaching from `fromX`. */
  noseSpot(fromX: number): number {
    const D = TUNING.dogs;
    const side = fromX <= this.x ? -1 : 1;
    const his = this.friend
      ? D.shibaNoseReach * TUNING.finds.friends[this.friend].size
      : D.noseReachPerSize * this.size;
    return this.x + side * (D.shibaNoseReach + his);
  }
}
