import * as THREE from "three";

function roundedRectShape(w, h, r) {
  const rad = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + rad, -h / 2);
  s.lineTo(w / 2 - rad, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rad);
  s.lineTo(w / 2, h / 2 - rad);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - rad, h / 2);
  s.lineTo(-w / 2 + rad, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rad);
  s.lineTo(-w / 2, -h / 2 + rad);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rad, -h / 2);
  return s;
}

function getHardwareBodyMaterial(hw) {
  const col = hw.color || "#cfd4dc";
  const fin = hw.finish || "anodized_aluminum";
  if (fin === "translucent_poly") {
    return new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.16,
      metalness: 0.05,
      transmission: 0.62,
      transparent: true,
      opacity: 0.68,
      thickness: 0.5,
    });
  }
  if (fin === "matte_ceramic") {
    return new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.05 });
  }
  if (fin === "carbon_fiber" || fin === "matte_black") {
    return new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.3 });
  }
  if (fin === "brushed_titanium") {
    return new THREE.MeshStandardMaterial({ color: col, roughness: 0.34, metalness: 0.88 });
  }
  return new THREE.MeshStandardMaterial({ color: col, roughness: 0.28, metalness: 0.82 });
}

export function buildHardwareAssembly(hw = {}) {
  const root = new THREE.Group();
  root.name = hw.name || "HardwareAssembly";

  // Scale mm -> scene units (100mm = 2.0 units)
  const scale = 0.02;
  const W = (hw.width_mm || 64) * scale;
  const H = (hw.height_mm || 102) * scale;
  const D = (hw.depth_mm || 14) * scale;
  const R = (hw.corner_radius_mm || 9) * scale;

  const bodyMat = getHardwareBodyMaterial(hw);
  const accentMat = new THREE.MeshStandardMaterial({
    color: hw.accent_color || "#e07a38",
    roughness: 0.28,
    metalness: 0.65,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: "#1d2026", roughness: 0.35, metalness: 0.78 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: "#111824",
    emissive: "#1f4f73",
    emissiveIntensity: 0.7,
    roughness: 0.08,
    metalness: 0.2,
  });
  const pcbMat = new THREE.MeshStandardMaterial({ color: "#165c42", roughness: 0.5, metalness: 0.25 });
  const goldMat = new THREE.MeshStandardMaterial({ color: "#e0b354", roughness: 0.25, metalness: 0.9 });

  const shapeKind = hw.body_shape || "rounded_slab";

  // Sub-groups for clean Exploded Assembly animation!
  const rearShell = new THREE.Group();
  rearShell.userData.explodeOffset = new THREE.Vector3(0, 0, -0.75);
  const internals = new THREE.Group();
  internals.userData.explodeOffset = new THREE.Vector3(0, 0, 0.0);
  const frontShell = new THREE.Group();
  frontShell.userData.explodeOffset = new THREE.Vector3(0, 0, 0.72);
  const detailLayer = new THREE.Group();
  detailLayer.userData.explodeOffset = new THREE.Vector3(0, 0, 1.15);

  if (shapeKind === "cylinder") {
    // Acoustic Smart Speaker Pod
    const rad = Math.max(0.65, W * 0.52);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.94, rad, H, 48), bodyMat);
    rearShell.add(body);
    // Top rotary brass ring + LED halo
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.72, 0.055, 16, 48), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = H / 2 + 0.02;
    frontShell.add(ring);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(rad * 0.56, 0.02, 12, 48),
      new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#38bdf8", emissiveIntensity: 1.8 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = H / 2 + 0.03;
    detailLayer.add(halo);
    // Acoustic perforated speaker driver inside
    const woofer = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.62, rad * 0.45, H * 0.55, 32), darkMetal);
    internals.add(woofer);
    // Vertical acoustic rib accents
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, H * 0.68, 0.04), darkMetal);
      slat.position.set(Math.cos(a) * (rad * 0.98), -H * 0.05, Math.sin(a) * (rad * 0.98));
      slat.rotation.y = -a;
      frontShell.add(slat);
    }
    rearShell.userData.explodeOffset.set(0, -0.75, 0);
    frontShell.userData.explodeOffset.set(0, 0.65, 0);
    detailLayer.userData.explodeOffset.set(0, 1.25, 0);
  } else {
    // Precision CNC Extruded Rounded Enclosure (AI Recorder / Watch / Camera / Controller)
    const outerShape = roundedRectShape(W, H, R);
    const rearGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: D * 0.55,
      bevelEnabled: true,
      bevelThickness: Math.min(0.06, D * 0.16),
      bevelSize: Math.min(0.06, R * 0.25),
      bevelSegments: 4,
    });
    rearGeo.center();
    const rearMesh = new THREE.Mesh(rearGeo, bodyMat);
    rearMesh.position.z = -D * 0.22;
    rearShell.add(rearMesh);

    const frontGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: D * 0.34,
      bevelEnabled: true,
      bevelThickness: Math.min(0.045, D * 0.14),
      bevelSize: Math.min(0.045, R * 0.2),
      bevelSegments: 4,
    });
    frontGeo.center();
    const frontMesh = new THREE.Mesh(frontGeo, bodyMat);
    frontMesh.position.z = D * 0.26;
    frontShell.add(frontMesh);

    // Internal PCB + SoC + Gold Pads + Lithium Battery Pack (visible when exploded or translucent!)
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, H * 0.48, 0.04), pcbMat);
    pcb.position.set(0, H * 0.18, 0);
    internals.add(pcb);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.28, W * 0.28, 0.06), darkMetal);
    chip.position.set(0, H * 0.18, 0.04);
    internals.add(chip);
    const battery = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, H * 0.34, D * 0.32), darkMetal);
    battery.position.set(0, -H * 0.24, -0.02);
    internals.add(battery);
    for (let p = 0; p < 6; p++) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.05), goldMat);
      pad.position.set(-W * 0.28 + p * (W * 0.11), H * 0.36, 0.03);
      internals.add(pad);
    }

    // Recessed OLED Screen
    if (hw.has_screen !== false) {
      const sw = shapeKind === "controller" ? W * 0.44 : W * 0.78;
      const sh = shapeKind === "watch" ? H * 0.76 : shapeKind === "camera" ? H * 0.58 : H * 0.42;
      const sy = shapeKind === "watch" || shapeKind === "controller" ? 0 : H * 0.2;
      const screen = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.035), screenMat);
      screen.position.set(shapeKind === "camera" ? -W * 0.12 : 0, sy, D * 0.48);
      detailLayer.add(screen);
      // Waveform UI accent bar on OLED
      for (let b = 0; b < 7; b++) {
        const bh = 0.06 + Math.abs(Math.sin(b * 1.1)) * (sh * 0.42);
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(sw * 0.055, bh, 0.01),
          new THREE.MeshStandardMaterial({ color: hw.accent_color || "#e07a38", emissive: hw.accent_color || "#e07a38", emissiveIntensity: 1.5 })
        );
        bar.position.set((shapeKind === "camera" ? -W * 0.12 : 0) + (b - 3) * (sw * 0.1), sy, D * 0.505);
        detailLayer.add(bar);
      }
    }

    // Knurled Brass / Accent Rotary Dial
    if (hw.has_dial !== false) {
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 24), accentMat);
      dial.rotation.z = Math.PI / 2;
      dial.position.set(W / 2 + 0.06, H * 0.14, 0.04);
      frontShell.add(dial);
    }

    // Tactile Action Button & Mic/Speaker Grille Matrix
    if (hw.has_buttons !== false) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 24), accentMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(shapeKind === "controller" ? W * 0.34 : 0, shapeKind === "watch" ? 0 : -H * 0.14, D * 0.48);
      if (shapeKind !== "watch") detailLayer.add(btn);
    }

    if (hw.has_grille && shapeKind !== "watch") {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), darkMetal);
          hole.rotation.x = Math.PI / 2;
          hole.position.set((c - 2.5) * 0.11, -H * 0.34 + r * 0.09, D * 0.48);
          detailLayer.add(hole);
        }
      }
    }

    // Cinema Camera Multi-Element Lens Barrel
    if (hw.has_camera || shapeKind === "camera") {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.58, 36), darkMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(W * 0.14, 0, D * 0.55 + 0.22);
      detailLayer.add(barrel);
      const focusRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.03, 12, 36), accentMat);
      focusRing.position.set(W * 0.14, 0, D * 0.55 + 0.34);
      detailLayer.add(focusRing);
      const glass = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: "#1d3557", roughness: 0.05, metalness: 0.1, reflectivity: 1 })
      );
      glass.rotation.x = Math.PI / 2;
      glass.position.set(W * 0.14, 0, D * 0.55 + 0.38);
      detailLayer.add(glass);
    }

    // Watch Straps
    if (shapeKind === "watch") {
      const strapMat = new THREE.MeshStandardMaterial({ color: "#272b33", roughness: 0.82 });
      const topStrap = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, H * 0.85, 0.08), strapMat);
      topStrap.position.set(0, H * 0.85, -0.04);
      rearShell.add(topStrap);
      const botStrap = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, H * 0.85, 0.08), strapMat);
      botStrap.position.set(0, -H * 0.85, -0.04);
      rearShell.add(botStrap);
    }

    // Drone Controller Twin Gimbals
    if (shapeKind === "controller") {
      [-W * 0.32, W * 0.32].forEach((gx) => {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.09, 24), darkMetal);
        base.rotation.x = Math.PI / 2;
        base.position.set(gx, 0, D * 0.48);
        detailLayer.add(base);
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.32, 16), accentMat);
        stick.rotation.x = Math.PI / 2;
        stick.position.set(gx, 0, D * 0.48 + 0.18);
        detailLayer.add(stick);
      });
    }

    // USB-C Port Cutout on Bottom
    if (hw.has_usbc !== false) {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.1), darkMetal);
      port.position.set(0, -H / 2 - 0.01, 0);
      rearShell.add(port);
    }
  }

  root.add(rearShell, internals, frontShell, detailLayer);
  root.userData.explodeParts = [rearShell, internals, frontShell, detailLayer];

  root.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return root;
}

// ============================================================================
// AUTOMOTIVE & CONCEPT VEHICLE 3D BUILDER
// ============================================================================

export function buildVehicleAssembly(car = {}) {
  const root = new THREE.Group();
  root.name = car.name || "ConceptVehicle";

  const L = Number(car.length || 4.65);
  const W = Number(car.width || 1.98);
  const H = Number(car.height || 1.28);
  const ride = Number(car.ride_height || 0.16);
  const style = car.body_style || "coupe";

  const fin = car.paint_finish || "metallic";
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: car.paint_color || "#1e4b45",
    metalness: fin === "brushed_steel" ? 0.92 : fin === "matte" ? 0.18 : 0.72,
    roughness: fin === "matte" ? 0.62 : fin === "brushed_steel" ? 0.32 : 0.18,
    clearcoat: fin === "matte" ? 0.05 : 1.0,
    clearcoatRoughness: 0.08,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: "#111924",
    metalness: 0.15,
    roughness: 0.06,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#191c22", roughness: 0.45, metalness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: "#181a1f", roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: car.wheel_color || "#cfd5de", roughness: 0.24, metalness: 0.9 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: car.caliper_color || "#e5a94c", roughness: 0.3, metalness: 0.5 });

  // Build sculpted side silhouette profile and extrude across vehicle width
  const profile = new THREE.Shape();
  const hl = L / 2;
  if (style === "suv") {
    profile.moveTo(-hl, ride + 0.12);
    profile.lineTo(hl, ride + 0.12);
    profile.lineTo(hl, ride + H * 0.56);
    profile.lineTo(hl * 0.52, ride + H * 0.62);
    profile.lineTo(hl * 0.28, ride + H);
    profile.lineTo(-hl * 0.84, ride + H);
    profile.lineTo(-hl, ride + H * 0.68);
    profile.closePath();
  } else if (style === "wedge_truck") {
    profile.moveTo(-hl, ride + 0.15);
    profile.lineTo(hl, ride + 0.15);
    profile.lineTo(hl, ride + H * 0.52);
    profile.lineTo(hl * 0.05, ride + H);
    profile.lineTo(-hl, ride + H * 0.62);
    profile.closePath();
  } else if (style === "hypercar") {
    profile.moveTo(-hl, ride + 0.08);
    profile.lineTo(hl, ride + 0.06);
    profile.lineTo(hl * 0.92, ride + H * 0.42);
    profile.lineTo(hl * 0.34, ride + H * 0.62);
    profile.lineTo(hl * 0.02, ride + H);
    profile.lineTo(-hl * 0.46, ride + H * 0.92);
    profile.lineTo(-hl * 0.95, ride + H * 0.56);
    profile.lineTo(-hl, ride + H * 0.32);
    profile.closePath();
  } else {
    // Sleek Electric GT Coupe
    profile.moveTo(-hl, ride + 0.1);
    profile.lineTo(hl, ride + 0.08);
    profile.lineTo(hl * 0.95, ride + H * 0.46);
    profile.lineTo(hl * 0.38, ride + H * 0.62);
    profile.lineTo(hl * 0.06, ride + H);
    profile.lineTo(-hl * 0.42, ride + H * 0.95);
    profile.lineTo(-hl * 0.92, ride + H * 0.62);
    profile.lineTo(-hl, ride + H * 0.4);
    profile.closePath();
  }

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: W * 0.84,
    bevelEnabled: true,
    bevelThickness: W * 0.08,
    bevelSize: 0.07,
    bevelSegments: 5,
  });
  bodyGeo.translate(0, 0, -(W * 0.84) / 2);
  // Rotate so vehicle faces +Z (front is +X in shape -> rotateY(-PI/2) puts front along +Z)
  const body = new THREE.Mesh(bodyGeo, paintMat);
  body.rotation.y = -Math.PI / 2;
  root.add(body);

  // Underbody carbon aero splitter & side skirts
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.1, L * 0.98), trimMat);
  underbody.position.set(0, ride + 0.07, 0);
  root.add(underbody);

  // Smoked Glass Greenhouse / Panoramic Canopy
  const cabinW = W * 0.74;
  const cabinL = style === "suv" ? L * 0.56 : L * 0.48;
  const cabinH = H * 0.42;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinL), glassMat);
  cabin.position.set(0, ride + H * 0.74, style === "suv" ? -L * 0.08 : -L * 0.04);
  root.add(cabin);

  // Front LED DRL Lightbar
  const drlMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    emissive: "#d9f0ff",
    emissiveIntensity: 2.6,
  });
  const frontBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.065, 0.08), drlMat);
  frontBar.position.set(0, ride + H * 0.44, hl + 0.02);
  root.add(frontBar);

  // Full-width Crimson Rear LED Taillight Signature
  const tailCol = car.lightbar_color || "#ff384c";
  const tailMat = new THREE.MeshStandardMaterial({
    color: tailCol,
    emissive: tailCol,
    emissiveIntensity: 2.8,
  });
  const rearBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.075, 0.08), tailMat);
  rearBar.position.set(0, ride + H * 0.52, -hl - 0.02);
  root.add(rearBar);

  // Active Aero Rear Spoiler
  if (car.has_spoiler) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.05, 0.28), trimMat);
    wing.position.set(0, ride + H * 0.74, -hl + 0.18);
    wing.rotation.x = 0.12;
    root.add(wing);
    [-W * 0.28, W * 0.28].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.16), trimMat);
      strut.position.set(sx, ride + H * 0.63, -hl + 0.22);
      root.add(strut);
    });
  }

  // Side Mirrors
  [-W * 0.53, W * 0.53].forEach((mx) => {
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.2), paintMat);
    mir.position.set(mx, ride + H * 0.64, L * 0.14);
    root.add(mir);
  });

  // 4 Sculpted Alloy Wheels + Tires + Brake Calipers
  const wheelR = style === "suv" || style === "wedge_truck" ? 0.43 : 0.36;
  const wheelW = 0.28;
  const zFront = L * 0.3;
  const zRear = -L * 0.31;
  const xWheel = W * 0.47;

  [
    [-xWheel, zFront],
    [xWheel, zFront],
    [-xWheel, zRear],
    [xWheel, zRear],
  ].forEach(([wx, wz]) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wheelR, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 28), tireMat);
    tire.rotation.z = Math.PI / 2;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.68, wheelR * 0.68, wheelW + 0.02, 24), rimMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, wheelW + 0.04, 16), trimMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(wheelW * 0.5, wheelR * 0.42, wheelR * 0.26), caliperMat);
    cal.position.set(0, 0.04, -wheelR * 0.36);
    wg.add(cal);
    root.add(wg);
  });

  root.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return root;
}
