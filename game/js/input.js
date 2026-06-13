// Keyboard + mouse input with pointer lock. Call input.endFrame() once per frame.

class Input {
  constructor() {
    this.keys = {};            // currently held, by KeyboardEvent.code
    this.pressed = {};         // went down this frame
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.mouseDown = false;    // left button held
    this.mouseRight = false;   // right button held
    this.mousePressed = false; // left button went down this frame
    this.locked = false;
    this.lockElement = null;
    this.onLockChange = null;  // callback(locked)

    document.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (!this.keys[e.code]) this.pressed[e.code] = true;
      this.keys[e.code] = true;
    });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouseDown = false; this.mouseRight = false; });

    document.addEventListener('mousemove', (e) => {
      if (this.locked) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) { this.mouseDown = true; this.mousePressed = true; }
      if (e.button === 2) this.mouseRight = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.mouseRight = false;
    });
    document.addEventListener('contextmenu', (e) => {
      if (this.locked || this.lockElement) e.preventDefault();
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.lockElement;
      if (!this.locked) { this.mouseDown = false; this.mouseRight = false; }
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock(el) {
    this.lockElement = el;
    if (document.pointerLockElement !== el) {
      try {
        const p = el.requestPointerLock?.();
        // Browsers enforce a cooldown after Esc; ignore rejected requests.
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* ignore */ }
    }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  justPressed(code) { return !!this.pressed[code]; }
  held(code) { return !!this.keys[code]; }

  consumeMouse() {
    const dx = this.mouseDX, dy = this.mouseDY;
    this.mouseDX = 0; this.mouseDY = 0;
    return { dx, dy };
  }

  endFrame() {
    this.pressed = {};
    this.mousePressed = false;
    this.mouseDX = 0;
    this.mouseDY = 0;
  }
}

export const input = new Input();
