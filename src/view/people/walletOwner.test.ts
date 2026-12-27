import { expect, it } from 'vitest';
import { walletOwnerAt } from './cast';

it('whose wallet it is, is the same person in the photo, on the street and on the next walk', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { look, role } = walletOwnerAt(seed, 0);
    expect(walletOwnerAt(seed, 31.4, -1)).toMatchObject({ look, role });
    // (Nobody who’s out there asking for something looks like that.)
    expect(['photographer', 'dandy', 'granny', 'keeper']).not.toContain(role);
  }
});
