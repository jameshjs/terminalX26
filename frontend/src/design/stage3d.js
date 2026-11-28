// The stage shown while a 3D model is being made: a wireframe "build" animation that stands in
// for a new mug, a scan sweep over a mug that is being rebuilt, and a wipe that transforms the
// mug on stage into the new one. Used by GenerateStage.jsx.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const FLOOR = -.82;
const BLANK_TOP = .98;
const WIPE_MS = 1300;

// A rough stand-in mug, about two units across, drawn while the real mesh is being generated.
function mugGeometries() {
  const profile = [[0,-.8],[.62,-.8],[.66,-.74],[.66,.8],[.6,.8],[.6,-.7],[0,-.7]]
    .map(([x,y]) => new THREE.Vector2(x,y));
  const handle = new THREE.TorusGeometry(.4,.085,8,18,Math.PI);
  handle.rotateZ(-Math.PI/2);
  handle.translate(.66,.02,0);
  return [new THREE.LatheGeometry(profile,28),handle].map(geometry => geometry.translate(-.16,0,0));
}

function ring(radius, color, opacity) {
  const points = [];
  for (let step = 0; step < 96; step++) {
    const angle = step/96*Math.PI*2;
    points.push(new THREE.Vector3(Math.cos(angle)*radius,0,Math.sin(angle)*radius));
  }
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({color,transparent:true,opacity}),
  );
}

function materialsOf(object) {
  const found = new Set();
  object.traverse(node => {
    (Array.isArray(node.material) ? node.material : [node.material]).forEach(material => material && found.add(material));
  });
  return [...found];
}

function release(object) {
  object.traverse(node => node.geometry?.dispose());
  materialsOf(object).forEach(material => {
    Object.values(material).forEach(value => value?.isTexture && value.dispose());
    material.dispose();
  });
}

function clip(object, plane) {
  materialsOf(object).forEach(material => {
    material.clippingPlanes = plane ? [plane] : null;
    material.needsUpdate = true;
  });
}

const smooth = progress => (progress < .5 ? 2*progress*progress : 1 - (-2*progress+2)**2/2);

/** accent and ghost are the colours of the lit and unlit wireframe. */
export function createStage(frame, canvas, { accent: ACID = "#7c8cff", ghost: GHOST = "#8f96b3" } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33,1,.1,100);
  const home = new THREE.Vector3(1.1,.72,1.45).normalize().multiplyScalar(5.4);
  camera.position.copy(home);
  const controls = new OrbitControls(camera,canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = .09;
  controls.minDistance = 2.4;
  controls.maxDistance = 10;
  scene.add(new THREE.HemisphereLight('#eef5db','#5f5241',2.15));
  const key = new THREE.DirectionalLight('#ffecd1',3.2);
  key.position.set(-5,8,6);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#cfdfb4',1.25);
  fill.position.set(7,3,-6);
  scene.add(fill);

  // Turntable drawn under whatever is on the stage.
  const table = new THREE.Group();
  [[.95,.34],[1.35,.2],[1.75,.11]].forEach(([radius,opacity]) => table.add(ring(radius,GHOST,opacity)));
  const ticks = [];
  for (let step = 0; step < 36; step++) {
    const angle = step/36*Math.PI*2;
    const inner = step % 3 ? 1.69 : 1.6;
    ticks.push(new THREE.Vector3(Math.cos(angle)*inner,0,Math.sin(angle)*inner));
    ticks.push(new THREE.Vector3(Math.cos(angle)*1.75,0,Math.sin(angle)*1.75));
  }
  table.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(ticks),
    new THREE.LineBasicMaterial({color:GHOST,transparent:true,opacity:.3}),
  ));
  table.position.y = FLOOR;
  scene.add(table);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // Keeps what is below the scan height (the wireframe being built, or the incoming mug in a wipe).
  const below = new THREE.Plane(new THREE.Vector3(0,-1,0),FLOOR);
  // Keeps what is above the scan height (the outgoing mug in a wipe).
  const above = new THREE.Plane(new THREE.Vector3(0,1,0),-FLOOR);
  const scanDisc = new THREE.MeshBasicMaterial({color:ACID,transparent:true,opacity:.07,side:THREE.DoubleSide,depthWrite:false});
  const scan = new THREE.Group();
  scan.add(ring(1.32,ACID,.95),ring(1.36,ACID,.3));
  scan.add(new THREE.Mesh(new THREE.CircleGeometry(1.32,64).rotateX(-Math.PI/2),scanDisc));
  scan.visible = false;
  scene.add(scan);

  let blank;              // wireframe stand-in, while a new mug is generated
  let litMaterials = [];
  let level = 0;          // 0 designing, 1 drawing the reference, 2 meshing
  let model;              // the GLB on stage
  let modelUrl;
  let sweeping = false;   // scan sweep over the model on stage, while its edit is generated
  let wipe;               // {old, start, from, to} while one mug transforms into another
  let loadVersion = 0;
  let spinStart = 0;
  let frameRequest = 0;
  let lost = false;
  let gone = false;
  const clock = new THREE.Clock();

  function buildBlank() {
    const group = new THREE.Group();
    const ghost = new THREE.LineBasicMaterial({color:GHOST,transparent:true,opacity:.4});
    const lit = new THREE.LineBasicMaterial({color:ACID,transparent:true,opacity:1,clippingPlanes:[below]});
    const dots = new THREE.PointsMaterial({color:ACID,size:.035,transparent:true,opacity:1,clippingPlanes:[below]});
    litMaterials = [lit,dots];
    mugGeometries().forEach(geometry => {
      const lines = new THREE.WireframeGeometry(geometry);
      group.add(new THREE.LineSegments(lines,ghost),new THREE.LineSegments(lines,lit),new THREE.Points(geometry,dots));
    });
    return group;
  }

  // Where the scan ring sits between the floor and top, by stage of the run.
  function scanHeight(time, top, building) {
    if (reducedMotion.matches) return [FLOOR,FLOOR+(top-FLOOR)*.5,top][level];
    if (level === 0) return FLOOR + .05 + .04*Math.sin(time*2.6);
    if (level === 1 || !building) return FLOOR + (top-FLOOR)*(.5-.5*Math.cos(time*(level === 2 ? 2.3 : 1.15)));
    return FLOOR + (top-FLOOR)*smooth(Math.min(1,(time % 5.2)/4.1));
  }

  function animating() {
    return ((blank || sweeping) && !reducedMotion.matches) || spinStart || wipe;
  }

  function schedule() {
    if (!frameRequest && !lost && !gone) frameRequest = requestAnimationFrame(draw);
  }

  function endWipe() {
    if (!wipe) return;
    scene.remove(wipe.old);
    release(wipe.old);
    clip(model,null);
    wipe = null;
    scanDisc.opacity = .07;
    scan.visible = sweeping || Boolean(blank);
  }

  function draw(now) {
    frameRequest = 0;
    const time = clock.getElapsedTime();
    if (blank) {
      const height = scanHeight(time,BLANK_TOP,true);
      below.constant = height;
      scan.position.y = height;
      litMaterials.forEach(material => { material.opacity = level === 2 ? 1 : level === 1 ? .3 : 0; });
      blank.rotation.y = reducedMotion.matches ? .6 : time*.42;
      table.rotation.y = reducedMotion.matches ? 0 : -time*.08;
    } else if (wipe) {
      const progress = Math.min(1,(now-wipe.start)/WIPE_MS);
      const height = wipe.from + (wipe.to-wipe.from)*smooth(progress);
      below.constant = height;
      above.constant = -height;
      scan.position.y = height;
      if (progress === 1) endWipe();
    } else if (sweeping && model) {
      scan.position.y = scanHeight(time,FLOOR+model.userData.height,false);
    }
    if (spinStart && model) {
      const progress = Math.min(1,(now-spinStart)/1100);
      const eased = 1 - (1-progress)**3;
      model.rotation.y = (1-eased)*-1.4;
      model.scale.setScalar(model.userData.fit*(.86+.14*eased));
      if (progress === 1) spinStart = 0;
    }
    controls.update();
    renderer.render(scene,camera);
    if (animating()) schedule();
  }

  function resize() {
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.fov = camera.aspect > 1.15 ? 33 : 42;
    camera.updateProjectionMatrix();
    schedule();
  }

  function clearBlank() {
    if (!blank) return;
    scene.remove(blank);
    release(blank);
    blank = null;
  }

  function clearModel() {
    endWipe();
    if (!model) return;
    scene.remove(model);
    release(model);
    model = null;
    modelUrl = null;
  }

  const observer = new ResizeObserver(resize);
  observer.observe(frame);
  controls.addEventListener('change',schedule);
  reducedMotion.addEventListener('change',schedule);
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault();
    lost = true;
    frameRequest = 0;
  });
  canvas.addEventListener('webglcontextrestored',() => {
    lost = false;
    schedule();
  });
  // The canvas is a tab stop, so the arrow keys orbit it.
  canvas.addEventListener('keydown',event => {
    const turn = {ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[event.key];
    if (!turn) return;
    event.preventDefault();
    const orbit = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    orbit.theta += turn[0];
    orbit.phi = THREE.MathUtils.clamp(orbit.phi+turn[1],.08,Math.PI-.08);
    camera.position.setFromSpherical(orbit).add(controls.target);
    schedule();
  });
  resize();

  return {
    // True while a GLB is on stage (so an edit can be animated over it).
    hasModel() {
      return Boolean(model) && !blank;
    },
    // Show that a mesh is being generated. stage is 0 (designing), 1 (drawing) or 2 (meshing).
    // With over, the mug already on stage stays and the scan ring sweeps over it (an edit);
    // otherwise a wireframe stand-in is built up from the floor (a new mug).
    build(stage, {over = false} = {}) {
      if (lost) return;
      loadVersion++;
      spinStart = 0;
      endWipe();
      level = stage;
      if (over && model) {
        clearBlank();
        sweeping = true;
      } else {
        sweeping = false;
        clearModel();
        if (!blank) {
          blank = buildBlank();
          scene.add(blank);
          camera.position.copy(home);
          controls.target.set(0,0,0);
        }
      }
      scan.visible = true;
      schedule();
    },
    // Put a finished GLB on stage. keepView holds the camera; wipe transforms the mug already
    // on stage into this one from the floor up instead of swapping it at once.
    async load(url, {keepView = false, wipe: wanted = false} = {}) {
      if (lost) return false;
      const version = ++loadVersion;
      if (url === modelUrl && !blank) {
        sweeping = false;
        scan.visible = Boolean(wipe);
        schedule();
        return true;
      }
      try {
        const gltf = await new GLTFLoader().loadAsync(url);
        if (version !== loadVersion || lost || gone) { release(gltf.scene); return false; }
        const box = new THREE.Box3().setFromObject(gltf.scene);
        if (box.isEmpty()) throw new Error('GLB has no renderable bounds');
        const extent = box.getSize(new THREE.Vector3());
        const fit = 2/Math.max(extent.x,extent.y,extent.z);
        const center = box.getCenter(new THREE.Vector3());
        gltf.scene.position.set(-center.x,-box.min.y,-center.z);
        const next = new THREE.Group();
        next.add(gltf.scene);
        next.userData.fit = fit;
        next.userData.height = extent.y*fit;
        next.scale.setScalar(fit);
        next.position.y = FLOOR;

        endWipe();
        sweeping = false;
        spinStart = 0;
        const first = !model;
        if (wanted && model && !blank && !reducedMotion.matches) {
          // Outgoing mug shows above the scan height, incoming mug below it.
          const old = model;
          old.rotation.y = 0;
          old.scale.setScalar(old.userData.fit);
          clip(old,above);
          clip(next,below);
          const from = FLOOR - .04;
          below.constant = from;
          above.constant = -from;
          scan.position.y = from;
          scanDisc.opacity = .22;
          scan.visible = true;
          wipe = {old,start:performance.now(),from,to:FLOOR + Math.max(old.userData.height,next.userData.height) + .04};
          model = next;
        } else {
          clearBlank();
          clearModel();
          model = next;
          scan.visible = false;
          if (!keepView || first) {
            camera.position.copy(home);
            controls.target.set(0,FLOOR + next.userData.height/2,0);
          }
          if (!keepView && !reducedMotion.matches) spinStart = performance.now();
        }
        scene.add(next);
        modelUrl = url;
        table.rotation.y = 0;
        resize();
        return true;
      } catch (error) {
        if (version === loadVersion) console.warn('Could not display the GLB',error);
        return false;
      }
    },
    // Stop a sweep that was shown over the model without changing the model (a run that failed).
    settle() {
      sweeping = false;
      scan.visible = Boolean(wipe) || Boolean(blank);
      schedule();
    },
    clear() {
      loadVersion++;
      sweeping = false;
      clearBlank();
      clearModel();
      scan.visible = false;
      schedule();
    },
    dispose() {
      gone = true;
      loadVersion++;
      if (frameRequest) cancelAnimationFrame(frameRequest);
      observer.disconnect();
      controls.dispose();
      clearBlank();
      clearModel();
      renderer.dispose();
    },
  };
}
