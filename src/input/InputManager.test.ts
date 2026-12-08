import { describe, expect, it } from 'vitest';
import { InputManager } from './InputManager';

describe('InputManager', () => {
  it('latches a tap until the next sample', () => {
    const input = new InputManager();
    input.press('call', 'key:KeyC');
    input.release('call', 'key:KeyC');
    expect(input.sample().callPressed).toBe(true);
    expect(input.sample().callPressed).toBe(false);
  });

  it('keeps an action held while any source holds it', () => {
    const input = new InputManager();
    input.press('walk', 'key:KeyD');
    input.press('walk', 'pointer:1');
    input.release('walk', 'key:KeyD');
    expect(input.sample().move).toBe(1);
    input.releaseSource('pointer:1');
    expect(input.sample().move).toBe(0);
  });

  it('walks back, and stands still when both directions are held', () => {
    const input = new InputManager();
    input.press('walkBack', 'key:KeyA');
    expect(input.sample().move).toBe(-1);
    input.press('walk', 'key:KeyD');
    expect(input.sample().move).toBe(0);
  });
});
