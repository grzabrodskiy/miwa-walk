/** A clickable debug action (label is re-read each refresh so it can show state). */
export interface DebugAction {
  label: () => string;
  run: () => void;
}

/**
 * DOM debug overlay (cheap text, zero GPU cost). Toggle with ` (backquote).
 * Shows sim internals so designers can see *why* the shiba did something —
 * the AI debugger grows from here (utility scores, perception, timelines) —
 * plus buttons for the scripted stimuli (rain, cats, dogs).
 */
export class DebugOverlay {
  private readonly root = document.createElement('div');
  private readonly text = document.createElement('pre');
  private readonly buttons: { el: HTMLButtonElement; action: DebugAction }[] = [];
  private accumulator = 0;
  private frames = 0;
  private fps = 0;

  constructor(visible: boolean, actions: readonly DebugAction[] = []) {
    Object.assign(this.root.style, {
      position: 'fixed',
      top: '12px',
      right: '12px',
      padding: '10px 12px',
      background: 'rgba(15,17,20,0.78)',
      color: '#e9f1e7',
      font: '12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace',
      borderRadius: '8px',
      zIndex: '5',
    } satisfies Partial<CSSStyleDeclaration>);
    Object.assign(this.text.style, {
      margin: '0',
      whiteSpace: 'pre',
      font: 'inherit',
      pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    const bar = document.createElement('div');
    Object.assign(bar.style, {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '6px',
      marginTop: actions.length ? '8px' : '0',
    } satisfies Partial<CSSStyleDeclaration>);
    for (const action of actions) {
      const el = document.createElement('button');
      el.type = 'button';
      Object.assign(el.style, {
        font: 'inherit',
        color: '#e9f1e7',
        background: 'rgba(255,255,255,0.1)',
        border: '1px solid rgba(255,255,255,0.25)',
        borderRadius: '6px',
        padding: '3px 8px',
        cursor: 'pointer',
      } satisfies Partial<CSSStyleDeclaration>);
      el.textContent = action.label();
      // Don't steal keyboard focus from the game (Space would re-click the button).
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.addEventListener('click', () => {
        action.run();
        el.textContent = action.label();
      });
      bar.appendChild(el);
      this.buttons.push({ el, action });
    }
    this.root.append(this.text, bar);
    this.root.hidden = !visible;
    document.body.appendChild(this.root);
  }

  toggle(): void {
    this.root.hidden = !this.root.hidden;
  }

  update(frameDt: number, info: () => Record<string, string | number>): void {
    this.frames++;
    this.accumulator += frameDt;
    if (this.accumulator < 0.1) return;
    this.fps = this.frames / this.accumulator;
    this.frames = 0;
    this.accumulator = 0;
    if (this.root.hidden) return;
    const rows = { fps: this.fps.toFixed(0), ...info() };
    const width = Math.max(...Object.keys(rows).map((k) => k.length));
    this.text.textContent =
      Object.entries(rows)
        .map(([k, v]) => `${k.padEnd(width)}  ${v}`)
        .join('\n') +
      '\n\n` overlay  [ ] speed  \\ pause  . step\n1 pullAhead 2 sniff 3 plant 4 pullBack 0 trot\n5 cat  6 friendly dog  7 yappy dog  8 rain on/off\nP passer-by  N light\n= win the walk  - time up (end card)';
    for (const { el, action } of this.buttons) {
      const label = action.label();
      if (el.textContent !== label) el.textContent = label;
    }
  }

  destroy(): void {
    this.root.remove();
  }
}
