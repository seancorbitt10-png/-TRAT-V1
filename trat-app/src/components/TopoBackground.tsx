import bg from '../assets/bg.webp';

/**
 * The topographic map behind the app, as a still image. It used to lift and glow the layer under the cursor;
 * that effect was removed on Dec 17, 2026 at Sean's request, so nothing here moves or reacts to the pointer.
 */
export function TopoBackground() {
  return (
    <>
      <div className="app-bg" aria-hidden style={{ backgroundImage: `url(${bg})` }} />
      <div className="app-shade" aria-hidden />
    </>
  );
}
