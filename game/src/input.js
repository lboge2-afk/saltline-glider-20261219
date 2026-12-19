// Keyboard + mouse steering for the glider.
export function makeInput(canvas) {
  const keys = new Set();
  const state = { bank: 0, pitch: 0, brake: false, dump: false, board: false, cockpit: false, restart: false };
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyM') state.board = !state.board;
    if (e.code === 'KeyC') state.cockpit = !state.cockpit;
    if (e.code === 'KeyR') state.restart = true;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  let mouseBank = 0, mousePitch = 0, mouseOn = false;
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouseBank = ((e.clientX - r.left) / r.width - 0.5) * 2;
    mousePitch = ((e.clientY - r.top) / r.height - 0.5) * 2;
    mouseOn = true;
  });
  canvas.addEventListener('pointerleave', () => { mouseOn = false; });
  return {
    state,
    read() {
      const kb = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)
        - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      const kp = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0)
        - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
      state.bank = kb || (mouseOn ? Math.max(-1, Math.min(1, mouseBank * 1.4)) : 0);
      state.pitch = kp || (mouseOn ? Math.max(-1, Math.min(1, mousePitch)) : 0);
      state.brake = keys.has('Space');
      state.dump = keys.has('KeyB');
      return state;
    },
  };
}
