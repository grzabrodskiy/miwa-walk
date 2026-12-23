import type { Friend } from './Friend';
import { TUNING } from './tuning';
import type { SimEvent } from './types';

const P = TUNING.finds.play;

type Phase = 'meet' | 'sniff' | 'bow' | 'chase';

/**
 * Two of Miwa's friends meet: one runs up to the other, they sniff noses, one bows
 * ("play?") and races off with the other behind, then the other way about. Usually that's
 * off up the street ahead of Miwa and back past her, home; met too far off to be seen, it's
 * back to her first. Never in her way: if she gets close, whatever they're standing about
 * for is over sooner. Afterwards the visitor goes back to what they were doing.
 */
export class Play {
  private phase: Phase = 'meet';
  private t = 0;
  /** Races run (two make a game), and who's bowing for the next one, or running it. */
  private races = 0;
  private lead: Friend;
  /** Where the race ends, or a bower backs off to. */
  private goal = 0;
  private readonly cameAlong: boolean;

  constructor(
    /** Ran up to say hello. */
    readonly guest: Friend,
    /** Was sitting outside their shop. */
    readonly host: Friend,
    /** From the guest to the host: the way everybody's walking. */
    private readonly way: 1 | -1,
  ) {
    this.cameAlong = guest.state === 'along';
    this.lead = host;
    for (const [f, mate] of [
      [guest, host],
      [host, guest],
    ] as const) {
      f.state = 'playing';
      f.played = true;
      f.mate = mate;
      f.move = 'run';
    }
  }

  /** False once it's over. */
  step(dt: number, miwaX: number, emit: (e: SimEvent) => void): boolean {
    const { guest, host, way, lead } = this;
    this.t += dt;
    // (The guest's always on the near side: the host's the one further up the street.)
    const other = lead === host ? guest : host;
    const faceOther = (f: Friend) => (f === guest ? way : -way) as 1 | -1;
    const off = way * (host.x - miwaX);
    const crowded = Math.min(...[guest, host].map((f) => Math.abs(f.x - miwaX))) < P.crowd;

    switch (this.phase) {
      case 'meet': {
        const S = TUNING.finds.friends;
        const noses = TUNING.dogs.shibaNoseReach * (S[guest.id].size + S[host.id].size);
        const to = host.x - way * noses;
        guest.play(dt, 'run', to, P.dash, way);
        host.play(dt, 'watch', null, 0, faceOther(host));
        if (Math.abs(to - guest.x) < 0.04) this.next('sniff');
        break;
      }
      case 'sniff': {
        guest.play(dt, 'sniff', null, 0, faceOther(guest));
        host.play(dt, 'sniff', null, 0, faceOther(host));
        // (Still sniffing as she comes into view, if she's coming.)
        const seen = off < P.inView;
        if (this.races === 0 && (seen || this.t >= P.sniffAtMost)) {
          emit({ type: 'friendsMeet', guest: guest.id, host: host.id });
          this.races = 1;
          this.t = Math.min(this.t, P.sniff - P.sniffSeen);
        }
        if (this.races && (this.t >= P.sniff || crowded)) this.bow(seen ? host : guest, emit);
        break;
      }
      case 'bow':
        lead.play(dt, 'bow', this.goal, P.backOff, faceOther(lead));
        other.play(dt, 'watch', null, 0, faceOther(other));
        if (this.t >= P.bow || (crowded && this.t >= P.bowAtLeast)) {
          this.goal = way * this.finish(way * miwaX);
          this.next('chase');
        }
        break;
      case 'chase': {
        const ahead = -faceOther(lead) as 1 | -1;
        // (Round first, then off; and the other one after them.)
        const go = (after: number, to: number) => (this.t < after ? null : to);
        lead.play(dt, 'run', go(P.turn, this.goal), P.runner, ahead);
        const after = go(P.turn + P.headStart, this.goal - ahead * P.tail);
        other.play(dt, 'run', after, P.chaser, ahead);
        if (Math.abs(this.goal - lead.x) >= 0.15) break;
        if (this.races === 2) return false;
        this.races = 2;
        this.bow(other, emit);
        break;
      }
    }
    return true;
  }

  /** Over (or broken up): everybody back to what they were doing. */
  end(alongStill: boolean): void {
    const { guest, host } = this;
    for (const f of [guest, host]) {
      if (f.state === 'playing') f.state = 'home';
      f.move = null;
      f.mate = null;
    }
    if (this.cameAlong && alongStill) guest.state = 'along';
  }

  /** Where this race ends (measured the way they're walking, like `miwa`). */
  private finish(miwa: number): number {
    const { way, lead, host, races } = this;
    const from = way * lead.x;
    const home = way * host.dog.x;
    if (lead === host) return Math.max(races === 1 ? miwa + P.lead : home, from + P.dashAtLeast);
    return Math.min(races === 1 ? miwa + P.upTo : home - P.pastHome, from - P.dashAtLeast);
  }

  /** `who` backs off a step, and bows. */
  private bow(who: Friend, emit: (e: SimEvent) => void): void {
    this.lead = who;
    this.goal = who.x + (who === this.host ? this.way : -this.way) * P.bowRoom;
    this.next('bow');
    emit({ type: 'playBow', id: who.dog.id });
  }

  private next(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
  }
}
