import React, { useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { buildHouseGroup, buildProceduralObject } from "./meshFactory.js";
import { getGrassTexture } from "./textures.js";

const ENV_PRESETS = {
  morning: {
    sky: "#bcd9ee",
    fog: "#cfe2f0",
    sunColor: "#fff0d6",
    sunIntensity: 2.3,
    sunPos: [20, 16, 18],
    hemiSky: "#d7ecff",
    hemiGround: "#6c705d",
    hemiIntensity: 1.0,
    exposure: 1.08,
    isNight: false,
  },
  noon: {
    sky: "#9fcbf0",
    fog: "#c8dff2",
    sunColor: "#ffffff",
    sunIntensity: 2.7,
    sunPos: [14, 28, 12],
    hemiSky: "#e6f2ff",
    hemiGround: "#6e735c",
    hemiIntensity: 1.15,
    exposure: 1.05,
    isNight: false,
  },
  golden_hour: {
    sky: "#df9d74",
    fog: "#e5b694",
    sunColor: "#ffb86c",
    sunIntensity: 2.6,
    sunPos: [-24, 11, 16],
    hemiSky: "#ffd9b5",
    hemiGround: "#594b42",
    hemiIntensity: 0.9,
    exposure: 1.12,
    isNight: false,
  },
  twilight: {
    sky: "#2c3654",
    fog: "#303a59",
    sunColor: "#9eb8e8",
    sunIntensity: 0.85,
    sunPos: [-18, 12, -16],
    hemiSky: "#5a6ea8",
    hemiGround: "#282834",
    hemiIntensity: 0.55,
    exposure: 1.02,
    isNight: true,
  },
  night: {
    sky: "#101626",
    fog: "#131b2e",
    sunColor: "#8ca9d9",
    sunIntensity: 0.45,
    sunPos: [-14, 18, -14],
    hemiSky: "#2a3c63",
    hemiGround: "#151921",
    hemiIntensity: 0.35,
    exposure: 1.0,
    isNight: true,
  },
};

const SceneViewport = React.forwardRef(function SceneViewport(
  { sceneData, selectedId, onSelect, onObjectMove, dragMode },
  ref
) {
  const mountRef = useRef(null);
  const stateRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    sunLight: null,
    hemiLight: null,
    houseRoot: null,
    objectsRoot: null,
    selectionRing: null,
    objectMap: new Map(),
    glbCache: new Map(),
    targetCamPos: null,
    targetLookAt: null,
    keysPressed: new Set(),
    draggingId: null,
    dragPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    dragOffset: new THREE.Vector3(),
    lastCameraMode: null,
    selectedId: null,
    dragMode: false,
    onSelect,
    onObjectMove,
  });

  stateRef.current.selectedId = selectedId;
  stateRef.current.dragMode = dragMode;
  stateRef.current.onSelect = onSelect;
  stateRef.current.onObjectMove = onObjectMove;

  useImperativeHandle(ref, () => ({
    exportGLB: () => {
      const { houseRoot, objectsRoot } = stateRef.current;
      if (!houseRoot || !objectsRoot) return;
      const exportGroup = new THREE.Group();
      exportGroup.add(houseRoot.clone(true));
      exportGroup.add(objectsRoot.clone(true));
      const exporter = new GLTFExporter();
      exporter.parse(
        exportGroup,
        (binary) => {
          const blob = new Blob([binary], { type: "model/gltf-binary" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "voicearchitect-3d-house.glb";
          a.click();
          URL.revokeObjectURL(url);
        },
        (err) => console.error("GLB export failed:", err),
        { binary: true }
      );
    },
    focusCamera: (mode) => applyCameraPreset(mode, sceneData),
  }));

  function applyCameraPreset(mode, data) {
    const st = stateRef.current;
    if (!st.camera || !st.controls) return;
    const h = data?.house || { width: 14, depth: 10, stories: 2, wall_height: 3.3 };
    const topY = Math.max(1, h.stories || 1) * (h.wall_height || 3.3);
    if (mode === "dollhouse") {
      st.targetCamPos = new THREE.Vector3(0.5, topY + 11.5, h.depth * 1.45);
      st.targetLookAt = new THREE.Vector3(0, topY * 0.35, -0.5);
    } else if (mode === "interior") {
      const room = data?.rooms?.find((r) => r.room_type === (data?.camera?.active_room || "living_room"));
      const rx = room ? room.x : -h.width * 0.22;
      const rz = room ? room.z + 2.4 : h.depth * 0.22;
      const ry = room && room.floor >= 2 ? (h.wall_height || 3.3) + 1.85 : 1.72;
      st.targetCamPos = new THREE.Vector3(rx, ry, rz);
      st.targetLookAt = new THREE.Vector3(rx + 1.2, ry - 0.1, rz - 4.0);
    } else if (mode === "blueprint") {
      st.targetCamPos = new THREE.Vector3(0, Math.max(h.width, h.depth) * 1.65, 0.01);
      st.targetLookAt = new THREE.Vector3(0, 0, 0);
    } else {
      st.targetCamPos = new THREE.Vector3(h.width * 1.05, topY + 6.5, h.depth * 1.55);
      st.targetLookAt = new THREE.Vector3(0, topY * 0.42, 0);
    }
  }

  // Initialize Three.js renderer, scene, lights, ground, controls
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#df9d74");
    scene.fog = new THREE.FogExp2("#e5b694", 0.0085);

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      260
    );
    camera.position.set(16, 12.5, 18);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 2.0;
    controls.maxDistance = 68;
    controls.target.set(0, 2.5, 0);

    // Cancel camera lerp if user starts orbiting manually
    controls.addEventListener("start", () => {
      stateRef.current.targetCamPos = null;
      stateRef.current.targetLookAt = null;
    });

    // Lights
    const hemiLight = new THREE.HemisphereLight("#ffd9b5", "#594b42", 0.9);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight("#ffb86c", 2.6);
    sunLight.position.set(-24, 16, 16);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    const d = 24;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // Terrain lawn + subtle architectural reference grid
    const grassMat = new THREE.MeshStandardMaterial({
      map: getGrassTexture(),
      roughness: 0.95,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(95, 64), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.14;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(50, 50, "#99a68b", "#7a896d");
    grid.position.y = -0.125;
    grid.material.opacity = 0.22;
    grid.material.transparent = true;
    scene.add(grid);

    const houseRoot = new THREE.Group();
    const objectsRoot = new THREE.Group();
    scene.add(houseRoot);
    scene.add(objectsRoot);

    // Selection halo ring
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.02, 40),
      new THREE.MeshBasicMaterial({
        color: "#f5b942",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.visible = false;
    scene.add(selectionRing);

    const st = stateRef.current;
    st.scene = scene;
    st.camera = camera;
    st.renderer = renderer;
    st.controls = controls;
    st.sunLight = sunLight;
    st.hemiLight = hemiLight;
    st.houseRoot = houseRoot;
    st.objectsRoot = objectsRoot;
    st.selectionRing = selectionRing;

    // Pointer raycasting for click-to-select & drag-to-move
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const getPointer = (ev) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const findHitObjectId = (ev) => {
      getPointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(objectsRoot.children, true);
      for (const hit of hits) {
        let cur = hit.object;
        while (cur) {
          if (cur.userData?.objectId) return cur.userData.objectId;
          cur = cur.parent;
        }
      }
      return null;
    };

    const onPointerDown = (ev) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      if (ev.button !== 0) return;
      if (st.dragMode || ev.shiftKey) {
        const hitId = findHitObjectId(ev);
        if (hitId) {
          const objGroup = st.objectMap.get(hitId);
          if (objGroup) {
            st.draggingId = hitId;
            controls.enabled = false;
            st.dragPlane.constant = -objGroup.position.y;
            getPointer(ev);
            raycaster.setFromCamera(pointer, camera);
            const pt = new THREE.Vector3();
            raycaster.ray.intersectPlane(st.dragPlane, pt);
            st.dragOffset.copy(objGroup.position).sub(pt);
            st.onSelect?.(hitId);
          }
        }
      }
    };

    const onPointerMove = (ev) => {
      if (!st.draggingId) return;
      const objGroup = st.objectMap.get(st.draggingId);
      if (!objGroup) return;
      getPointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const pt = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(st.dragPlane, pt)) {
        const nx = Math.round((pt.x + st.dragOffset.x) * 4) / 4;
        const nz = Math.round((pt.z + st.dragOffset.z) * 4) / 4;
        objGroup.position.x = nx;
        objGroup.position.z = nz;
      }
    };

    const onPointerUp = (ev) => {
      if (st.draggingId) {
        const id = st.draggingId;
        const objGroup = st.objectMap.get(id);
        st.draggingId = null;
        controls.enabled = true;
        if (objGroup) {
          st.onObjectMove?.(id, [objGroup.position.x, objGroup.position.y, objGroup.position.z]);
        }
        return;
      }
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist < 6 && ev.button === 0) {
        const hitId = findHitObjectId(ev);
        st.onSelect?.(hitId);
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    // WASD keyboard walkthrough navigation
    const onKeyDown = (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      st.keysPressed.add(e.key.toLowerCase());
    };
    const onKeyUp = (e) => st.keysPressed.delete(e.key.toLowerCase());
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let animId = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Smooth camera transition
      if (st.targetCamPos && st.targetLookAt) {
        camera.position.lerp(st.targetCamPos, Math.min(1, dt * 4.5));
        controls.target.lerp(st.targetLookAt, Math.min(1, dt * 4.5));
        if (camera.position.distanceTo(st.targetCamPos) < 0.08) {
          st.targetCamPos = null;
          st.targetLookAt = null;
        }
      }

      // WASD / Arrow walkthrough movement
      if (st.keysPressed.size > 0) {
        const speed = 5.5 * dt;
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
        const move = new THREE.Vector3();
        if (st.keysPressed.has("w") || st.keysPressed.has("arrowup")) move.add(forward);
        if (st.keysPressed.has("s") || st.keysPressed.has("arrowdown")) move.sub(forward);
        if (st.keysPressed.has("d") || st.keysPressed.has("arrowright")) move.add(right);
        if (st.keysPressed.has("a") || st.keysPressed.has("arrowleft")) move.sub(right);
        if (move.lengthSq() > 0) {
          move.normalize().multiplyScalar(speed);
          camera.position.add(move);
          controls.target.add(move);
        }
      }

      // Ambient micro-animations (fireplace flame, sculpture spin, water shimmer, generating halo)
      objectsRoot.traverse((child) => {
        if (child.userData?.animatedFlame) {
          child.scale.y = 0.88 + Math.sin(elapsed * 11) * 0.16;
          child.rotation.y = elapsed * 2.2;
        } else if (child.userData?.slowSpin) {
          child.rotation.y = elapsed * 0.45;
        } else if (child.userData?.animatedWater) {
          child.position.y = 0.09 + Math.sin(elapsed * 2.1) * 0.012;
        } else if (child.userData?.generatingPulse) {
          const s = 0.9 + Math.sin(elapsed * 4.5) * 0.14;
          child.scale.set(s, s, 1);
        }
      });

      // Update selection ring around selected object
      const selObj = st.selectedId ? st.objectMap.get(st.selectedId) : null;
      if (selObj) {
        const box = new THREE.Box3().setFromObject(selObj);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const rad = Math.max(0.65, Math.max(size.x, size.z) * 0.58);
        selectionRing.visible = true;
        selectionRing.position.set(center.x, Math.max(0.03, selObj.position.y + 0.04), center.z);
        selectionRing.scale.set(rad, rad, 1);
      } else {
        selectionRing.visible = false;
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild house, environment & 3D objects whenever sceneData updates
  useEffect(() => {
    const st = stateRef.current;
    if (!sceneData || !st.scene || !st.houseRoot || !st.objectsRoot) return;

    // 1. Environment & time of day
    const tod = sceneData.environment?.time_of_day || "golden_hour";
    const env = ENV_PRESETS[tod] || ENV_PRESETS.golden_hour;
    st.scene.background.set(env.sky);
    st.scene.fog.color.set(env.fog);
    st.sunLight.color.set(env.sunColor);
    st.sunLight.intensity = env.sunIntensity;
    st.sunLight.position.set(...env.sunPos);
    st.hemiLight.color.set(env.hemiSky);
    st.hemiLight.groundColor.set(env.hemiGround);
    st.hemiLight.intensity = env.hemiIntensity;
    st.renderer.toneMappingExposure = env.exposure;

    // 2. Camera mode change
    const camMode = sceneData.camera?.mode || "exterior";
    if (st.lastCameraMode !== camMode) {
      st.lastCameraMode = camMode;
      applyCameraPreset(camMode, sceneData);
    }

    // 3. Rebuild house architecture
    st.houseRoot.clear();
    const houseMesh = buildHouseGroup(sceneData.house || {}, sceneData.rooms || [], camMode, env.isNight);
    st.houseRoot.add(houseMesh);

    // 4. Rebuild 3D objects & load any external/AI GLB meshes
    st.objectsRoot.clear();
    st.objectMap.clear();
    const loader = new GLTFLoader();

    (sceneData.objects || []).forEach((obj) => {
      const wrapper = new THREE.Group();
      wrapper.userData.objectId = obj.id;
      wrapper.position.set(...(obj.position || [0, 0, 0]));
      wrapper.rotation.set(...(obj.rotation || [0, 0, 0]));
      wrapper.scale.set(...(obj.scale || [1, 1, 1]));

      if (obj.glb_url) {
        // Load real GLB mesh (cached by URL)
        const mountGLB = (gltfScene) => {
          const clone = gltfScene.clone(true);
          // Normalize GLB scale so its largest dimension is ~1.6m and bottom sits cleanly on y=0
          const box = new THREE.Box3().setFromObject(clone);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const normScale = 1.6 / maxDim;
          clone.scale.multiplyScalar(normScale);
          clone.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
          clone.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          wrapper.clear();
          wrapper.add(clone);
        };

        if (st.glbCache.has(obj.glb_url)) {
          mountGLB(st.glbCache.get(obj.glb_url));
        } else {
          // Temporary placeholder while GLB fetches
          wrapper.add(buildProceduralObject(obj));
          loader.load(
            obj.glb_url,
            (gltf) => {
              st.glbCache.set(obj.glb_url, gltf.scene);
              mountGLB(gltf.scene);
            },
            undefined,
            (err) => console.warn("Failed loading GLB", obj.glb_url, err)
          );
        }
      } else {
        wrapper.add(buildProceduralObject(obj));
      }

      st.objectsRoot.add(wrapper);
      st.objectMap.set(obj.id, wrapper);
    });
  }, [sceneData]);

  return (
    <div
      ref={mountRef}
      className="viewport-canvas"
      title={dragMode ? "Click & drag any 3D object on the floor" : "Drag to orbit • Scroll to zoom • Shift+Drag to move object • WASD to walk"}
    />
  );
});

export default SceneViewport;
