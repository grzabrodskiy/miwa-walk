import { describe, expect, it } from 'vitest';
import { WalkSim } from '@/sim/WalkSim';
import { type WalkFacts, WalkDiary, writeStory } from './walkDiary';

const facts = (over: Partial<WalkFacts> = {}): WalkFacts => ({
  won: true,
  got: 6,
  of: 6,
  spare: 8,
  minutes: 40,
  reason: "Miwa's playdate",
  moodState: 'okay',
  owner: 'woman',
  ...over,
});
const fresh = () => new WalkDiary(new WalkSim({ seed: 3 }));

describe('the walk diary and its story', () => {
  it('tallies the walk from the sim events', () => {
    const sim = new WalkSim({ seed: 3 });
    const d = new WalkDiary(sim);
    d.record({ type: 'behaviorStart', behavior: 'chase' }, sim);
    d.record({ type: 'heldFirm' }, sim);
    d.record({ type: 'call', success: false, chance: 0.4, why: 'late' }, sim);
    d.record({ type: 'praise', bondGain: 2 }, sim);
    d.record(
      { type: 'shopExit', chunk: 1, kind: 'cafe', gift: 'coffee', fed: true, gag: null },
      sim,
    );
    d.record({ type: 'soldOut', kind: 'books' }, sim);
    expect([d.chases, d.held, d.calls, d.callsAnswered]).toEqual([1, 1, 2, 1]);
    expect(d.fedAt).toEqual(['cafe']);
    expect(d.soldOut).toEqual(['books']);
  });

  it('tells of the puppy and the shy dog, and how you were with them', () => {
    const story = (...events: Parameters<WalkDiary['record']>[0][]) => {
      const sim = new WalkSim({ seed: 3 });
      const d = new WalkDiary(sim);
      for (const e of events) d.record(e, sim);
      return JSON.stringify(writeStory(d, facts()));
    };
    const found = { type: 'find', kind: 'puppy', x: 9 } as const;
    expect(story(found, { type: 'findEnd', kind: 'puppy', how: 'returned' })).toContain('home');
    expect(story(found, { type: 'findEnd', kind: 'puppy', how: 'kept' })).toContain('big sister');
    expect(story({ type: 'treatShared', id: 1, last: true })).toContain('very last treat');
    expect(story({ type: 'treatShared', id: 1, last: false })).toContain('one of your treats');
  });

  it('samples her mood as the walk goes, and stops when it is over', () => {
    const sim = new WalkSim({ seed: 3 });
    const d = new WalkDiary(sim);
    for (let i = 0; i < 600; i++) d.tick(sim, 1 / 60);
    expect(d.mood.length).toBe(5); // (10 s, every 2 s)
    sim.timeUp = true;
    for (let i = 0; i < 600; i++) d.tick(sim, 1 / 60);
    expect(d.mood.length).toBe(5);
  });

  it('tells who played with whom', () => {
    const sim = new WalkSim({ seed: 3 });
    const d = new WalkDiary(sim);
    d.record({ type: 'friendsMeet', guest: 'kuro', host: 'mochi' }, sim);
    expect(writeStory(d, facts()).story).toMatch(/Kuro and Mochi played chase/);
  });

  it('a quiet walk still gets a line, and a good stamp', () => {
    const s = writeStory(fresh(), facts());
    expect(s.story).toMatch(/quiet walk/);
    expect(s.verdict).toBe('A good walk');
    expect(s.subtitle).toBe("Home with 8 minutes to spare before Miwa's playdate.");
  });

  it('a wild walk tells its three biggest moments, in words not digits', () => {
    const d = fresh();
    d.chases = 3;
    d.held = 1;
    d.flops = 2;
    d.fedAt = ['cafe'];
    d.showers = 1;
    d.umbrella = 1;
    d.calls = 4;
    d.callsAnswered = 2;
    const s = writeStory(d, facts({ spare: 0 }));
    expect(s.story).toMatch(/gave chase three times, and you held her once/);
    expect(s.story).toMatch(/flopped flat on the pavement twice/);
    expect(s.story).toMatch(/slipped Miwa a little something/);
    expect(s.story).not.toMatch(/shower|called/); // (only the top three)
    expect(s.story).not.toMatch(/\d/);
    expect(s.subtitle).toBe("Home just in time for Miwa's playdate.");
    expect(s.verdict).toBe('A lively walk');
  });

  it('out of time: how far you got, kindly', () => {
    expect(writeStory(fresh(), facts({ won: false, got: 0 })).subtitle).toBe(
      "Out of time for Miwa's playdate: none of the six things bought. The rest can wait.",
    );
    const close = writeStory(fresh(), facts({ won: false, got: 5 }));
    expect(close.subtitle).toMatch(/five of six things bought/);
    expect(close.verdict).toBe('So close');
  });

  it('a happy, unhurried walk is a model one (a flawless march for the samurai)', () => {
    expect(writeStory(fresh(), facts({ moodState: 'happy' })).verdict).toBe('A model walk');
    expect(writeStory(fresh(), facts({ moodState: 'happy', owner: 'samurai' })).verdict).toBe(
      'A flawless march',
    );
  });
});
