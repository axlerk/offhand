// Grow only when both axes have room. Keep at least 480 × 810 layout
// pixels while scaling, including in split view and resizable windows.
export function uiScale(width = window.innerWidth, height = window.innerHeight) {
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  return 1 + Math.max(0, Math.min(0.45, (short - 480) / 600, (long - 810) / 810));
}

// The shared stage stays in portrait coordinates. Turning the device on
// the table should not change which player faces which hand.
export function layoutStage(stage) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scale = uiScale(vw, vh);
  const style = document.documentElement.style;
  style.setProperty('--screen-gap', Math.max(0, window.screen.height - vh) + 'px');
  style.setProperty('--ui-scale', scale);
  const land = vw > vh;
  const W = Math.min(vw, vh) / scale;
  const H = Math.max(vw, vh) / scale;
  stage.style.width = W + 'px';
  stage.style.height = H + 'px';
  stage.style.left = (vw - W) / 2 + 'px';
  stage.style.top = (vh - H) / 2 + 'px';
  const turn = land ? 'rotate(90deg)' : '';
  stage.style.transform = scale === 1 ? turn : turn + ' scale(' + scale + ')';
  stage.style.setProperty('--W', W + 'px');
  stage.style.setProperty('--H', H + 'px');
  stage.classList.toggle('land', land);
  return { W, H, land };
}
