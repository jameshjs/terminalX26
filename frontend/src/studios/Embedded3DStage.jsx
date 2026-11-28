import React, { useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildHardwareAssembly, buildVehicleAssembly } from "./mini3d.js";
import { buildHouseGroup } from "../three/meshFactory.js";

/** Compact live interactive Three.js canvas embedded inside 2D/3D Posters & Website 3D Heroes. */
const Embedded3DStage = React.forwardRef(function Embedded3DStage(
  { subject = "hardware", workspace, transparent = true, style = {} },
  ref
) {
  const mountRef = useRef(null);
  const canvasRef = useRef(null);
  const stateRef = useRef({ root: null, camera: null });

  useImperativeHandle(ref, () => ({
    captureDataURL: () => canvasRef.current?.toDataURL("image/png") || null,
  }));

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 140);
    camera.position.set(3.2, 2.0, 4.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: transparent, preserveDrawingBuffer: true });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.appendChild(renderer.domElement);
    canvasRef.current = renderer.domElement;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;

    scene.add(new THREE.HemisphereLight("#ffffff", "#303645", 1.1));
    const key = new THREE.DirectionalLight("#fff5e6", 2.4);
    key.position.set(5, 8, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#60a5fa", 1.4);
    rim.position.set(-6, 4, -5);
    scene.add(rim);

    const root = new THREE.Group();
    scene.add(root);
    stateRef.current = { root, camera };

    const ro = new ResizeObserver(() => {
      if (!el) return;
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    });
    ro.observe(el);

    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      root.rotation.y += dt * 0.35;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
  }, [transparent]);

  useEffect(() => {
    const { root, camera } = stateRef.current;
    if (!root || !camera || !workspace) return;
    root.clear();

    if (subject === "automotive") {
      const car = buildVehicleAssembly(workspace.automotive || {});
      car.scale.setScalar(0.65);
      car.position.y = -0.35;
      root.add(car);
      camera.position.set(3.4, 1.5, 4.1);
    } else if (subject === "architecture") {
      const house = buildHouseGroup(workspace.architecture?.house || {}, workspace.architecture?.rooms || [], "exterior", false);
      house.scale.setScalar(0.16);
      house.position.y = -0.45;
      root.add(house);
      camera.position.set(3.6, 2.2, 4.2);
    } else {
      const hw = buildHardwareAssembly(workspace.hardware || {});
      hw.rotation.set(0.12, -0.35, -0.15);
      root.add(hw);
      camera.position.set(2.8, 1.5, 3.8);
    }
  }, [subject, workspace?.hardware, workspace?.automotive, workspace?.architecture?.house]);

  return (
    <div
      ref={mountRef}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        cursor: "grab",
        ...style,
      }}
      title="Drag to rotate live 3D model inside canvas"
    />
  );
});

export default Embedded3DStage;
