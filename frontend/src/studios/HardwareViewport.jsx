import React, { useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { buildHardwareAssembly } from "./mini3d.js";

const HardwareViewport = React.forwardRef(function HardwareViewport({ hardware }, ref) {
  const mountRef = useRef(null);
  const stateRef = useRef({ root: null, assembly: null, exploded: false, turntable: true });

  stateRef.current.exploded = Boolean(hardware?.exploded);
  stateRef.current.turntable = hardware?.turntable !== false;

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
          a.download = `${(hardware?.name || "hardware").toLowerCase().replace(/\s+/g, "-")}.glb`;
          a.click();
          URL.revokeObjectURL(url);
        },
        (err) => console.error(err),
        { binary: true }
      );
    },
    exportSTL: () => {
      if (!stateRef.current.root) return;
      const exporter = new STLExporter();
      const stl = exporter.parse(stateRef.current.root, { binary: true });
      const url = URL.createObjectURL(new Blob([stl], { type: "application/octet-stream" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(hardware?.name || "hardware").toLowerCase().replace(/\s+/g, "-")}-3dprint.stl`;
      a.click();
      URL.revokeObjectURL(url);
    },
  }));

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#10141c");

    const camera = new THREE.PerspectiveCamera(40, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 100);
    camera.position.set(3.2, 2.2, 4.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.2, 0);

    // Industrial Design Studio Softbox Lighting
    scene.add(new THREE.HemisphereLight("#d9e8ff", "#252933", 0.95));
    const key = new THREE.DirectionalLight("#fff6eb", 2.4);
    key.position.set(5, 7, 6);
    key.castShadow = true;
    scene.add(key);

    const rim = new THREE.DirectionalLight("#60a5fa", 1.3);
    rim.position.set(-6, 4, -5);
    scene.add(rim);

    const warmRim = new THREE.PointLight("#f59e0b", 1.8, 12);
    warmRim.position.set(4, -1, -3);
    scene.add(warmRim);

    // CAD Millimeter Reference Grid & Pedestal Shadow Catcher
    const grid = new THREE.GridHelper(12, 24, "#334155", "#1e293b");
    grid.position.y = -1.65;
    scene.add(grid);

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.2, 0.08, 48),
      new THREE.MeshStandardMaterial({ color: "#151a24", roughness: 0.4, metalness: 0.5 })
    );
    ped.position.y = -1.7;
    ped.receiveShadow = true;
    scene.add(ped);

    const root = new THREE.Group();
    root.position.y = 0.2;
    scene.add(root);
    stateRef.current.root = root;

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
        root.rotation.y += dt * 0.28;
      }

      // Smooth Exploded Assembly interpolation
      const parts = stateRef.current.assembly?.userData?.explodeParts || [];
      const targetFactor = stateRef.current.exploded ? 1.0 : 0.0;
      parts.forEach((p) => {
        const off = p.userData.explodeOffset || new THREE.Vector3();
        p.position.lerp(off.clone().multiplyScalar(targetFactor), Math.min(1, dt * 6));
      });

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
    const root = stateRef.current.root;
    if (!root || !hardware) return;
    root.clear();

    if (hardware.custom_glb_url) {
      const loader = new GLTFLoader();
      loader.load(
        hardware.custom_glb_url,
        (gltf) => {
          const obj = gltf.scene;
          const box = new THREE.Box3().setFromObject(obj);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const s = 2.4 / Math.max(size.x, size.y, size.z, 0.001);
          obj.scale.multiplyScalar(s);
          obj.position.sub(center.multiplyScalar(s));
          root.clear();
          root.add(obj);
          stateRef.current.assembly = obj;
        },
        undefined,
        () => {
          const asm = buildHardwareAssembly(hardware);
          root.add(asm);
          stateRef.current.assembly = asm;
        }
      );
    } else {
      const asm = buildHardwareAssembly(hardware);
      root.add(asm);
      stateRef.current.assembly = asm;
    }
  }, [hardware]);

  return <div ref={mountRef} className="viewport-canvas" />;
});

export default HardwareViewport;
