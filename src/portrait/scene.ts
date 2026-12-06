import { gsap } from 'gsap';
import {
  BufferGeometry,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { marbleFragment, marbleVertex, screenFragment, screenVertex } from './shaders';

export async function mountPortrait(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  controller: AbortController,
) {
  const { signal } = controller;
  const cover = canvas.closest<HTMLElement>('.cover')!;
  const copy = cover.querySelector<HTMLElement>('.cover-copy')!;
  const response = await fetch('/david.glb', { signal });
  if (!response.ok) throw new Error('Sculpture unavailable');
  const { scene } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  if (signal.aborted) return;
  const model = scene.children[0] as Mesh<BufferGeometry>;
  model.geometry.computeVertexNormals();
  // Keep the transparent parts of the offscreen pass separate from the dark stone.
  const renderer = new WebGLRenderer({ canvas, context, alpha: false });
  renderer.setClearColor(0, 0);
  // Three reports shader link failures through this hook without throwing.
  let shaderFailed = false;
  renderer.debug.onShaderError = () => {
    shaderFailed = true;
  };
  const target = new WebGLRenderTarget(1, 1);
  const stone = new ShaderMaterial({ vertexShader: marbleVertex, fragmentShader: marbleFragment });
  model.material = stone;
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 10000);
  camera.position.z = 4000;
  const size = new Vector2();
  const centre = new Vector2();
  const uniforms = {
    portrait: { value: target.texture },
    size: { value: size },
    centre: { value: centre },
    radius: { value: 1 },
    scroll: { value: 0 },
  };
  const screen = new Scene();
  const film = new ShaderMaterial({
    uniforms,
    vertexShader: screenVertex,
    fragmentShader: screenFragment,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), film);
  quad.frustumCulled = false;
  screen.add(quad);
  const pose = { x: 0, y: 0, yaw: 0, pitch: 0, scroll: 0, arrival: 1 };
  let visible = true;
  let stacked = false;
  let restX = 0,
    restY = 0,
    baseY = 0;
  let frame = 0;
  function render() {
    frame = 0;
    if (!visible || signal.aborted || document.hidden) return;
    model.rotation.set(
      -0.79 + pose.pitch + 0.09 * pose.scroll,
      -1.78 + pose.yaw + 0.16 * pose.arrival + 0.22 * pose.scroll,
      0.015,
      'XYZ',
    );
    model.position.y = baseY + size.y * (0.09 * pose.scroll - 0.05 * pose.arrival);
    centre.set(restX + pose.x, restY + pose.y);
    uniforms.scroll.value = pose.scroll;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(screen, camera);
    if (shaderFailed) {
      controller.abort();
      return;
    }
    if (!canvas.dataset.ready) canvas.dataset.ready = 'true';
  }
  function invalidate() {
    if (visible && !frame) frame = requestAnimationFrame(render);
  }
  function resize() {
    const { width: w, height: h, top } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    stacked = getComputedStyle(cover).display === 'grid';
    if (w !== size.x || h !== size.y) {
      gsap.killTweensOf(pose, 'x,y,yaw,pitch');
      Object.assign(pose, { x: 0, y: 0, yaw: 0, pitch: 0 });
    }
    size.set(w, h);
    const scale = Math.min(window.devicePixelRatio || 1, 1.6, 2000 / w, 1600 / h);
    const width = Math.max(1, Math.round(w * scale)),
      height = Math.max(1, Math.round(h * scale));
    renderer.setSize(width, height, false);
    target.setSize(width, height);
    camera.left = 0;
    camera.right = w;
    camera.top = h;
    camera.bottom = 0;
    camera.updateProjectionMatrix();
    const span = stacked ? Math.min(w * 1.57, 1700) : Math.min(h * 1.15, w * 0.83);
    const topEdge = stacked
      ? copy.getBoundingClientRect().bottom - top + 3
      : Math.max(45, (h - span * 0.85) / 2);
    // Mirror the cast to face the question. Its quantized mesh is 1.83 units tall.
    const unit = span / 1.83;
    model.scale.set(-unit, unit, unit);
    model.position.x = w * (stacked ? 0.835 : 0.808);
    baseY = h - topEdge - span * 0.48;
    restX = model.position.x - span * 0.07;
    restY = h - topEdge - span * 0.277;
    uniforms.radius.value = stacked ? Math.min(w * 0.155, 168) : Math.min(w * 0.104, h * 0.175);
    invalidate();
  }
  function move(x: number, y: number) {
    gsap.to(pose, {
      x,
      y,
      yaw: (x / size.x) * 0.38,
      pitch: (-y / size.y) * 0.21,
      duration: 0.52,
      ease: 'power3.out',
      overwrite: 'auto',
      onUpdate: invalidate,
    });
  }
  function pointer(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left,
      y = rect.bottom - e.clientY;
    const overCopy = stacked ? e.clientY < copy.getBoundingClientRect().bottom : x < size.x * 0.5;
    if (overCopy) {
      move(0, 0);
      return;
    }
    move(x - restX, y - restY);
  }
  function scroll() {
    const progress = Math.max(0, Math.min(1, -cover.getBoundingClientRect().top / size.y));
    if (progress === pose.scroll) return;
    pose.scroll = progress;
    invalidate();
  }
  const bounds = new ResizeObserver(resize);
  bounds.observe(canvas);
  bounds.observe(copy);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) invalidate();
  });
  visibility.observe(canvas);
  cover.addEventListener('pointermove', pointer, { signal, passive: true });
  cover.addEventListener('pointerdown', pointer, { signal, passive: true });
  cover.addEventListener(
    'pointerleave',
    (e) => {
      if (e.pointerType !== 'touch') move(0, 0);
    },
    { signal },
  );
  window.addEventListener('scroll', scroll, { signal, passive: true });
  document.addEventListener('visibilitychange', invalidate, { signal });
  signal.addEventListener(
    'abort',
    () => {
      bounds.disconnect();
      visibility.disconnect();
      cancelAnimationFrame(frame);
      gsap.killTweensOf(pose);
      target.dispose();
      model.geometry.dispose();
      stone.dispose();
      quad.geometry.dispose();
      film.dispose();
      renderer.dispose();
      delete canvas.dataset.ready;
    },
    { once: true },
  );
  resize();
  scroll();
  gsap.to(pose, { arrival: 0, duration: 1.25, ease: 'power3.out', onUpdate: invalidate });
}
