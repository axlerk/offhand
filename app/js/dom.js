// Small DOM helpers. Text always goes in through textContent.
export function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

// Pointer-first activation so several people can touch at once; a click with
// detail 0 is the keyboard (or assistive technology).
export function bind(el, fn) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || el.disabled) return;
    e.preventDefault();
    fn(e);
  });
  el.addEventListener('click', (e) => {
    if (e.detail === 0 && !el.disabled) fn(e);
  });
}

export function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Decorative animation: skipped under prefers-reduced-motion.
export function anim(el, frames, opts) {
  if (reducedMotion() || !el.animate) return null;
  return el.animate(frames, opts);
}

export function button(cls, text) {
  const el = h('button', cls, text);
  el.type = 'button';
  return el;
}

export function isLocalHost() {
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1';
}
