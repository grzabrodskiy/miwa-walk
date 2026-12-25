import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS, InputManager } from './InputManager';

describe('InputManager', () => {
  it('latches a tap until the next sample', () => {
    const input = new InputManager();
    input.press('praise', 'key:KeyC');
    input.release('praise', 'key:KeyC');
    expect(input.sample().praisePressed).toBe(true);
    expect(input.sample().praisePressed).toBe(false);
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

  it('takes Enter for an enter (the end card’s button says so)', () => {
    expect(DEFAULT_BINDINGS.enter).toContain('Enter');
  });

  it('walks back, and stands still when both directions are held', () => {
    const input = new InputManager();
    input.press('walkBack', 'key:KeyA');
    expect(input.sample().move).toBe(-1);
    input.press('walk', 'key:KeyD');
    expect(input.sample().move).toBe(0);
  });

  it('the space bar gives a treat', () => {
    expect(DEFAULT_BINDINGS.treat[0]).toBe('Space');
    for (const a of ACTIONS) if (a !== 'treat') expect(DEFAULT_BINDINGS[a]).not.toContain('Space');
  });

  it('strokes Miwa for as long as she’s pressed', () => {
    const input = new InputManager();
    input.press('pet', 'pointer:1');
    expect(input.sample()).toMatchObject({ petPressed: true, petHeld: true, move: 0 });
    expect(input.sample()).toMatchObject({ petPressed: false, petHeld: true });
    input.releaseSource('pointer:1');
    expect(input.sample()).toMatchObject({ petPressed: false, petHeld: false });
  });

  it('passes on which door was pressed, once', () => {
    const input = new InputManager();
    input.pressDoor(7, 'pointer:1');
    expect(input.sample()).toMatchObject({ enterPressed: true, enterDoor: 7 });
    input.release('enter', 'pointer:1');
    input.press('enter', 'key:KeyW');
    expect(input.sample().enterDoor).toBeUndefined();
  });
});
