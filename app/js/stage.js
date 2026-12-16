// The stage is always laid out in portrait coordinates (width = the shorter
// side of the viewport). Lying flat on a table the phone may turn by itself;
// then the stage is rotated a quarter turn so the layout stays the same.
export function layoutStage(stage) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  document.documentElement.style.setProperty('--screen-gap', Math.max(0, window.screen.height - vh) + 'px');
  const land = vw > vh;
  const W = Math.min(vw, vh);
  const H = Math.max(vw, vh);
  stage.style.width = W + 'px';
  stage.style.height = H + 'px';
  stage.style.left = (vw - W) / 2 + 'px';
  stage.style.top = (vh - H) / 2 + 'px';
  stage.style.transform = land ? 'rotate(90deg)' : '';
  stage.style.setProperty('--W', W + 'px');
  stage.style.setProperty('--H', H + 'px');
  stage.classList.toggle('land', land);
  return { W, H, land };
}
