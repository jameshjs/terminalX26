// A 3D model you can turn and zoom, with quick changes applied in the browser:
// recolor and adjust repaint the model's colour texture, finish sets the gloss,
// scale stretches it. Loaded lazily so three.js stays out of the first page load.
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { applyPixelOps, hasPixelOps, paletteOf } from "./pixels.js";

function createViewer(frame, canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); }
  catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.09;
  controls.minDistance = 2.2; controls.maxDistance = 9;
  scene.add(new THREE.HemisphereLight("#ffffff", "#6b665d", 2.1));
  const key = new THREE.DirectionalLight("#fff4e4", 3); key.position.set(-5, 8, 6); scene.add(key);
  const fill = new THREE.DirectionalLight("#dfe6f0", 1.2); fill.position.set(7, 3, -6); scene.add(fill);

  let current = null, pending = 0, version = 0, gone = false;
  let surface = null; // the colour texture and finish as loaded, so changes can be recomputed or undone
  let fit = 1;        // the uniform scale that fits the model in view

  const draw = () => { pending = 0; if (gone) return; controls.update(); renderer.render(scene, camera); };
  const schedule = () => { if (!pending && !gone) pending = requestAnimationFrame(draw); };
  const resize = () => {
    const w = frame.clientWidth, h = frame.clientHeight;
    if (!w || !h || gone) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); schedule();
  };
  const release = (object) => object.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      for (const value of Object.values(material)) if (value && value.isTexture) value.dispose();
      material.dispose();
    }
  });
  const clear = () => {
    if (!current) return;
    if (surface) { surface.material.map = surface.map; if (surface.generated) surface.generated.dispose(); }
    scene.remove(current); release(current); current = null; surface = null;
  };
  // Read the colour texture's pixels once. If that fails, colour changes are unavailable.
  function capture(root) {
    surface = null;
    root.traverse((node) => {
      if (surface || !node.isMesh) return;
      const material = Array.isArray(node.material) ? node.material[0] : node.material;
      const image = material && material.map && material.map.image;
      if (!image || !image.width) return;
      try {
        const c = document.createElement("canvas");
        c.width = image.width; c.height = image.height;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        surface = { material, map: material.map, canvas: c, ctx, pixels: ctx.getImageData(0, 0, c.width, c.height), generated: null,
          roughness: material.roughness, metalness: material.metalness, roughnessMap: material.roughnessMap, metalnessMap: material.metalnessMap };
      } catch { surface = null; }
    });
  }

  const observer = new ResizeObserver(resize);
  observer.observe(frame);
  controls.addEventListener("change", schedule);

  return {
    /** Show the model at this address. Resolves to { triangles } or false if it could not be shown. */
    async load(url) {
      const mine = ++version;
      try {
        const model = await new GLTFLoader().loadAsync(url);
        if (mine !== version || gone) { release(model.scene); return false; }
        const box = new THREE.Box3().setFromObject(model.scene);
        if (box.isEmpty()) throw new Error("The model has nothing to show.");
        const extent = box.getSize(new THREE.Vector3());
        clear();
        current = new THREE.Group();
        model.scene.position.sub(box.getCenter(new THREE.Vector3()));
        current.add(model.scene);
        fit = 2 / Math.max(extent.x, extent.y, extent.z);
        current.scale.setScalar(fit);
        scene.add(current);
        capture(model.scene);
        camera.position.set(1.1, 0.77, 1.45).normalize().multiplyScalar(4.6);
        controls.target.set(0, 0, 0);
        let triangles = 0;
        current.traverse((n) => { if (n.isMesh) triangles += (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3; });
        resize();
        return { triangles: Math.round(triangles) };
      } catch (error) {
        if (mine === version) console.warn("Could not display the 3D model", error);
        return false;
      }
    },
    /** The model's main colours after the given changes: [{ hex, share }]. Empty if unreadable. */
    palette(ops = []) {
      if (!surface) return [];
      const pixelOps = ops.filter((op) => op.op === "recolor" || op.op === "adjust");
      return paletteOf(pixelOps.length ? applyPixelOps(surface.pixels.data, pixelOps) : surface.pixels.data);
    },
    /** Show the model with these quick changes. Always recomputed from the model as loaded. */
    applyOps(ops = []) {
      if (!current) return false;
      const stretch = ops.filter((op) => op.op === "scale").reduce((a, op) => [a[0] * op.x, a[1] * op.y, a[2] * op.z], [1, 1, 1]);
      current.scale.set(fit * stretch[0], fit * stretch[1], fit * stretch[2]);
      if (surface) {
        const m = surface.material;
        if (hasPixelOps(ops)) {
          const data = new ImageData(applyPixelOps(surface.pixels.data, ops), surface.pixels.width, surface.pixels.height);
          surface.ctx.putImageData(data, 0, 0);
          if (!surface.generated) {
            const t = new THREE.CanvasTexture(surface.canvas);
            for (const name of ["flipY", "colorSpace", "wrapS", "wrapT", "channel", "anisotropy", "minFilter", "magFilter", "generateMipmaps"]) t[name] = surface.map[name];
            surface.generated = t;
          }
          surface.generated.needsUpdate = true;
          m.map = surface.generated;
        } else m.map = surface.map;
        const finish = [...ops].reverse().find((op) => op.op === "finish");
        if (finish) { m.roughnessMap = null; m.metalnessMap = null; m.roughness = finish.roughness; m.metalness = finish.metalness; }
        else { m.roughnessMap = surface.roughnessMap; m.metalnessMap = surface.metalnessMap; m.roughness = surface.roughness; m.metalness = surface.metalness; }
        m.needsUpdate = true;
      }
      schedule();
      return true;
    },
    /** A PNG data URL of the current view, for saving to Assets. */
    snapshot() {
      if (gone || !current) return "";
      controls.update(); renderer.render(scene, camera);
      // Scale down to 480 px so the picture is small enough to keep in the browser's storage.
      const side = 480, small = document.createElement("canvas");
      small.width = side; small.height = Math.round(side * canvas.height / canvas.width);
      small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
      return small.toDataURL("image/png");
    },
    dispose() {
      gone = true; version++;
      if (pending) cancelAnimationFrame(pending);
      observer.disconnect(); controls.dispose(); clear(); renderer.dispose();
    },
  };
}

/**
 * <Viewer3D url ops onReady onState />: shows the model at `url` with `ops` applied.
 * The ref exposes palette(ops) and snapshot(). onState("loading" | "ready" | "failed" | "unsupported").
 */
const Viewer3D = forwardRef(function Viewer3D({ url, ops, onState, label = "3D model" }, ref) {
  const frame = useRef(null), canvas = useRef(null), viewer = useRef(null);
  const [loaded, setLoaded] = useState("");
  const report = useRef(onState);
  report.current = onState;

  useEffect(() => {
    viewer.current = createViewer(frame.current, canvas.current);
    if (!viewer.current) report.current?.("unsupported");
    return () => { viewer.current?.dispose(); viewer.current = null; };
  }, []);

  useEffect(() => {
    let live = true;
    setLoaded("");
    if (!url || !viewer.current) return undefined;
    report.current?.("loading");
    viewer.current.load(url).then((result) => {
      if (!live) return;
      if (result) { setLoaded(url); report.current?.("ready", result); } else report.current?.("failed");
    });
    return () => { live = false; };
  }, [url]);

  useEffect(() => {
    if (loaded && loaded === url) viewer.current?.applyOps(ops || []);
  }, [loaded, url, ops]);

  useImperativeHandle(ref, () => ({
    palette: (list) => viewer.current?.palette(list) || [],
    snapshot: () => viewer.current?.snapshot() || "",
  }), []);

  return (
    <div ref={frame} className="vfd-viewer">
      <canvas ref={canvas} aria-label={`${label}. Drag to turn, scroll to zoom.`} />
    </div>
  );
});

export default Viewer3D;
