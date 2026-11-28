import React, { useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { buildVehicleAssembly } from "./mini3d.js";

const AUTO_ENVS = {
  tokyo_dusk: { bg: "#101424", floor: "#141926", key: "#ffdfb8", rim1: "#38bdf8", rim2: "#f43f5e" },
  studio_dark: { bg: "#0d0f13", floor: "#14171d", key: "#ffffff", rim1: "#cbd5e1", rim2: "#e5a94c" },
  desert_sun: { bg: "#d99b6c", floor: "#786652", key: "#fff0d6", rim1: "#fbbf24", rim2: "#60a5fa" },
};

const AutomotiveViewport = React.forwardRef(function AutomotiveViewport({ automotive }, ref) {
  const mountRef = useRef(null);
  const stateRef = useRef({
    scene: null,
    floor: null,
    keyLight: null,
    rim1: null,
    rim2: null,
    root: null,
    turntable: true,
  });

  stateRef.current.turntable = automotive?.turntable !== false;

  useImperativeHandle(ref, () => ({
    exportGLB: () => {
      if (!stateRef.current.root) return;
      const exporter = new GLTFExporter();
      exporter.parse(
        stateRef.current.root,
        (bin) => {
          const url = URL.createObjectURL(new Blob([bin], { type: "model/gltf-binary" }));
          const a = document.createElement("a");
          a.href = url;
          a.download = `${(automotive?.name || "vehicle").toLowerCase().replace(/\s+/g, "-")}.glb`;
          a.click();
          URL.revokeObjectURL(url);
        },
        (err) => console.error(err),
        { binary: true }
      );
    },
  }));

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#101424");
    scene.fog = new THREE.FogExp2("#101424", 0.025);

    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 120);
    camera.position.set(5.6, 2.3, 6.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 0.75, 0);

    scene.add(new THREE.HemisphereLight("#d8e8ff", "#1a1f2b", 0.85));
    const keyLight = new THREE.DirectionalLight("#ffdfb8", 2.8);
    keyLight.position.set(6, 9, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    scene.add(keyLight);

    const rim1 = new THREE.PointLight("#38bdf8", 6, 18);
    rim1.position.set(-5, 3, -5);
    scene.add(rim1);

    const rim2 = new THREE.PointLight("#f43f5e", 5, 18);
    rim2.position.set(5, 2.5, -5);
    scene.add(rim2);

    // Reflective Studio Cyclorama Turntable Floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(36, 64),
      new THREE.MeshStandardMaterial({ color: "#141926", roughness: 0.22, metalness: 0.55 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.35, 3.44, 64),
      new THREE.MeshBasicMaterial({ color: "#38bdf8", side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    const root = new THREE.Group();
    scene.add(root);

    Object.assign(stateRef.current, { scene, floor, keyLight, rim1, rim2, root });

    const onResize = () => {
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (stateRef.current.turntable) {
        root.rotation.y += dt * 0.24;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.root || !automotive) return;

    const env = AUTO_ENVS[automotive.environment] || AUTO_ENVS.tokyo_dusk;
    st.scene.background.set(env.bg);
    st.scene.fog.color.set(env.bg);
    st.floor.material.color.set(env.floor);
    st.keyLight.color.set(env.key);
    st.rim1.color.set(env.rim1);
    st.rim2.color.set(env.rim2);

    st.root.clear();
    if (automotive.custom_glb_url) {
      const loader = new GLTFLoader();
      loader.load(
        automotive.custom_glb_url,
        (gltf) => {
          const obj = gltf.scene;
          const box = new THREE.Box3().setFromObject(obj);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const s = 4.6 / Math.max(size.x, size.y, size.z, 0.001);
          obj.scale.multiplyScalar(s);
          obj.position.set(-center.x * s, -box.min.y * s, -center.z * s);
          st.root.clear();
          st.root.add(obj);
        },
        undefined,
        () => st.root.add(buildVehicleAssembly(automotive))
      );
    } else {
      st.root.add(buildVehicleAssembly(automotive));
    }
  }, [automotive]);

  return <div ref={mountRef} className="viewport-canvas" />;
});

export default AutomotiveViewport;
