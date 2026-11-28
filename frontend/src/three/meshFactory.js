import * as THREE from "three";
import { getFloorTexture, getMarbleTexture, getWallTexture } from "./textures.js";

function enableShadows(group) {
  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return group;
}

function stdMat(color, roughness = 0.7, metalness = 0.05, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addCyl(parent, rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// ============================================================================
// HOUSE & INTERIOR ARCHITECTURE BUILDER
// ============================================================================

export function buildHouseGroup(house, rooms = [], cameraMode = "exterior", isNight = false) {
  const group = new THREE.Group();
  group.name = "HouseArchitecture";

  const stories = Number(house.stories ?? 2);
  const W = Number(house.width ?? 14);
  const D = Number(house.depth ?? 10);
  const H = Number(house.wall_height ?? 3.3);
  const wallT = 0.28;
  const slabH = 0.18;
  const cutaway = cameraMode === "dollhouse" || cameraMode === "blueprint";

  const foundationMat = stdMat("#8d8b85", 0.9, 0.04);
  const wallTex = getWallTexture(house.wall_material || "stucco", house.wall_color || "#f2ede4");
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: house.wall_material === "wood" || house.wall_material === "cedar" ? 0.72 : 0.85,
    metalness: 0.04,
  });
  const interiorWallMat = stdMat("#f3efe7", 0.85, 0.02);
  const trimMat = stdMat(house.trim_color || "#2c3138", 0.45, 0.25);
  const accentMat = stdMat(house.accent_color || "#a87449", 0.68, 0.08);
  const roofMat = stdMat(house.roof_color || "#2f343a", 0.72, 0.12);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isNight ? "#ffdfaa" : "#c7e2f0",
    emissive: isNight ? "#ffba66" : "#000000",
    emissiveIntensity: isNight ? 0.28 : 0.0,
    transparent: true,
    opacity: cutaway ? 0.22 : 0.38,
    roughness: 0.08,
    metalness: 0.1,
    reflectivity: 0.9,
  });

  // Architectural site pad & entry walkway
  const padMat = stdMat("#d8d3c9", 0.92, 0.02);
  addBox(group, W + 2.6, 0.14, D + 2.6, padMat, 0, -0.07, 0);
  addBox(group, 2.4, 0.08, 6.5, stdMat("#c8c2b7", 0.9, 0.03), 0, -0.03, D / 2 + 3.4);

  if (stories <= 0) {
    // Empty architectural plot with corner site markers
    const markerMat = stdMat("#e5a54b", 0.5, 0.2);
    [
      [-W / 2, -D / 2],
      [W / 2, -D / 2],
      [-W / 2, D / 2],
      [W / 2, D / 2],
    ].forEach(([mx, mz]) => addCyl(group, 0.08, 0.08, 0.65, markerMat, mx, 0.32, mz, 8));
    return enableShadows(group);
  }

  // Main raised foundation plinth
  addBox(group, W + 0.3, 0.24, D + 0.3, foundationMat, 0, -0.12, 0);

  // Build each floor story
  for (let s = 0; s < stories; s++) {
    const baseY = s * (H + slabH);

    // Structural floor slab with hardwood texture
    const floorTex = getFloorTexture(house.floor_material || "oak");
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.04 });
    const slab = addBox(group, W - 0.08, slabH, D - 0.08, floorMat, 0, baseY - slabH / 2 + 0.01, 0);
    slab.receiveShadow = true;

    // Floor edge trim band
    if (s > 0) {
      addBox(group, W + 0.24, slabH + 0.06, D + 0.24, trimMat, 0, baseY - slabH / 2, 0);
    }

    // Room-specific floor inlays (tile in kitchen, marble in bathroom, etc.)
    const floorRooms = rooms.filter((r) => (r.floor || 1) === s + 1);
    floorRooms.forEach((r) => {
      const rTex = getFloorTexture(r.floor_material || house.floor_material || "oak");
      const rMat = new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.55, metalness: 0.04 });
      const inlay = addBox(
        group,
        Math.min(r.width, W - 0.6),
        0.025,
        Math.min(r.depth, D - 0.6),
        rMat,
        r.x,
        baseY + 0.014,
        r.z
      );
      inlay.receiveShadow = true;

      // Subtle warm interior ceiling light on every room
      if (r.ceiling_light !== false) {
        const lightFixture = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16),
          stdMat("#fff6e3", 0.3, 0.1, { emissive: "#ffd599", emissiveIntensity: isNight ? 1.5 : 0.45 })
        );
        lightFixture.position.set(r.x, baseY + H - 0.06, r.z);
        if (!cutaway) group.add(lightFixture);

        const pt = new THREE.PointLight("#ffdfb0", isNight ? 4.2 : 1.1, 9.5, 1.8);
        pt.position.set(r.x, baseY + H - 0.55, r.z);
        group.add(pt);
      }
    });

    // Interior architectural partition wall separating left & right wings (with wide arched/open doorway!)
    const partH = cutaway ? H * 0.72 : H - 0.05;
    addBox(group, 0.16, partH, D * 0.34, interiorWallMat, 0.0, baseY + partH / 2, -D * 0.32);
    addBox(group, 0.16, partH, D * 0.22, interiorWallMat, 0.0, baseY + partH / 2, D * 0.36);
    if (!cutaway) {
      // Doorway lintel header
      addBox(group, 0.18, 0.65, D * 0.44, interiorWallMat, 0.0, baseY + H - 0.32, D * 0.04);
    }

    // Back interior cross-partition on right wing (separating Kitchen / Dining or Office / Bath)
    addBox(group, W * 0.26, partH, 0.14, interiorWallMat, W * 0.35, baseY + partH / 2, D * 0.1);

    // ---- EXTERIOR WALLS ----
    // Back wall (-Z) with wide architectural window
    buildWindowWall(group, W, H, wallT, wallMat, trimMat, glassMat, 0, baseY, -D / 2, 0, {
      windowWidth: W * 0.48,
      windowHeight: H * 0.62,
      sillHeight: H * 0.2,
      cutaway: false,
    });

    // Left wall (-X) with architectural window
    buildWindowWall(group, D, H, wallT, wallMat, trimMat, glassMat, -W / 2, baseY, 0, Math.PI / 2, {
      windowWidth: D * 0.42,
      windowHeight: H * 0.55,
      sillHeight: H * 0.25,
      cutaway: false,
    });

    // Right wall (+X) with architectural window
    buildWindowWall(group, D, H, wallT, wallMat, trimMat, glassMat, W / 2, baseY, 0, -Math.PI / 2, {
      windowWidth: D * 0.46,
      windowHeight: H * 0.58,
      sillHeight: H * 0.22,
      cutaway: cutaway && s === stories - 1,
    });

    // Front wall (+Z): hidden to low cutaway stub in dollhouse/blueprint mode so inside architecture shines!
    if (cutaway) {
      addBox(group, W, 0.34, wallT, wallMat, 0, baseY + 0.17, D / 2);
      addBox(group, W + 0.04, 0.06, wallT + 0.04, trimMat, 0, baseY + 0.36, D / 2);
    } else if (house.glass_front) {
      // Floor-to-ceiling architectural curtain glass facade with mullions + cedar accent entry
      const glassW = W - 1.2;
      addBox(group, 0.6, H, wallT, wallMat, -W / 2 + 0.3, baseY + H / 2, D / 2);
      addBox(group, 0.6, H, wallT, wallMat, W / 2 - 0.3, baseY + H / 2, D / 2);
      addBox(group, W, 0.26, wallT + 0.04, trimMat, 0, baseY + H - 0.13, D / 2);
      const pane = addBox(group, glassW, H - 0.28, 0.06, glassMat, 0, baseY + (H - 0.28) / 2, D / 2);
      pane.castShadow = false;
      // Vertical architectural mullions
      const mullions = 5;
      for (let m = 0; m <= mullions; m++) {
        const mx = -glassW / 2 + (glassW / mullions) * m;
        addBox(group, 0.09, H, 0.14, trimMat, mx, baseY + H / 2, D / 2);
      }
      // Architectural pivot entry door on floor 1
      if (s === 0) {
        addBox(group, 1.35, 2.45, 0.12, accentMat, 0, baseY + 1.23, D / 2 + 0.03);
        addBox(group, 0.06, 0.75, 0.16, stdMat("#d8b25a", 0.3, 0.8), 0.48, baseY + 1.15, D / 2 + 0.08);
      }
    } else {
      // Traditional / cabin front facade with framed entry door & symmetrical windows
      buildFrontFacade(group, W, H, wallT, wallMat, trimMat, accentMat, glassMat, baseY, D / 2, s === 0);
    }

    // Second-floor cantilevered balcony
    if (s === 1 && house.has_balcony && !cutaway) {
      const balW = W * 0.56;
      const balD = 1.9;
      addBox(group, balW, 0.18, balD, trimMat, -W * 0.14, baseY - 0.06, D / 2 + balD / 2);
      const deckTex = getFloorTexture("oak");
      addBox(
        group,
        balW - 0.16,
        0.04,
        balD - 0.16,
        new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.7 }),
        -W * 0.14,
        baseY + 0.04,
        D / 2 + balD / 2
      );
      // Glass railing
      const rail = addBox(group, balW - 0.1, 0.95, 0.05, glassMat, -W * 0.14, baseY + 0.52, D / 2 + balD - 0.08);
      rail.castShadow = false;
      addBox(group, balW, 0.06, 0.08, trimMat, -W * 0.14, baseY + 1.0, D / 2 + balD - 0.08);
      addBox(group, 0.07, 1.0, 0.07, trimMat, -W * 0.14 - balW / 2 + 0.05, baseY + 0.5, D / 2 + balD - 0.08);
      addBox(group, 0.07, 1.0, 0.07, trimMat, -W * 0.14 + balW / 2 - 0.05, baseY + 0.5, D / 2 + balD - 0.08);
    }
  }

  // Front Porch
  if (house.has_porch) {
    const porchD = 2.2;
    const porchW = W * 0.58;
    const deckMat = new THREE.MeshStandardMaterial({ map: getFloorTexture("cedar"), roughness: 0.72 });
    addBox(group, porchW, 0.2, porchD, deckMat, 0, -0.08, D / 2 + porchD / 2);
    // Entry steps
    addBox(group, 2.4, 0.1, 0.55, foundationMat, 0, -0.1, D / 2 + porchD + 0.25);
    if (!cutaway) {
      // Porch overhang canopy + architectural columns
      addBox(group, porchW + 0.3, 0.18, porchD + 0.35, trimMat, 0, H - 0.05, D / 2 + porchD / 2);
      [-porchW / 2 + 0.25, porchW / 2 - 0.25].forEach((cx) => {
        addBox(group, 0.18, H, 0.18, accentMat, cx, H / 2 - 0.05, D / 2 + porchD - 0.22);
      });
    }
  }

  // ---- ROOF (hidden cleanly in cutaway / blueprint modes!) ----
  if (!cutaway) {
    const topY = stories * (H + slabH);
    const roofStyle = house.roof_style || "flat";

    if (roofStyle === "gable") {
      const pitchH = Math.min(3.4, D * 0.32);
      const overhang = 0.7;
      const halfSpan = D / 2 + overhang;
      const slopeLen = Math.hypot(halfSpan, pitchH);
      const angle = Math.atan2(pitchH, halfSpan);

      const leftSlope = new THREE.Mesh(new THREE.BoxGeometry(W + overhang * 2, 0.2, slopeLen), roofMat);
      leftSlope.position.set(0, topY + pitchH / 2 + 0.05, -halfSpan / 2);
      leftSlope.rotation.x = -angle;
      group.add(leftSlope);

      const rightSlope = new THREE.Mesh(new THREE.BoxGeometry(W + overhang * 2, 0.2, slopeLen), roofMat);
      rightSlope.position.set(0, topY + pitchH / 2 + 0.05, halfSpan / 2);
      rightSlope.rotation.x = angle;
      group.add(rightSlope);

      // Triangular gable end walls
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-D / 2, 0);
      gableShape.lineTo(D / 2, 0);
      gableShape.lineTo(0, pitchH);
      gableShape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: wallT, bevelEnabled: false });
      const gLeft = new THREE.Mesh(gableGeo, wallMat);
      gLeft.rotation.y = Math.PI / 2;
      gLeft.position.set(-W / 2, topY, 0);
      group.add(gLeft);
      const gRight = new THREE.Mesh(gableGeo, wallMat);
      gRight.rotation.y = Math.PI / 2;
      gRight.position.set(W / 2 - wallT, topY, 0);
      group.add(gRight);
    } else if (roofStyle === "hip") {
      const hipH = Math.min(3.2, Math.min(W, D) * 0.3);
      const geo = new THREE.ConeGeometry(Math.hypot(W + 1.4, D + 1.4) / 2, hipH, 4);
      geo.rotateY(Math.PI / 4);
      geo.scale((W + 1.4) / Math.hypot(W + 1.4, D + 1.4) * Math.SQRT2, 1, (D + 1.4) / Math.hypot(W + 1.4, D + 1.4) * Math.SQRT2);
      const hip = new THREE.Mesh(geo, roofMat);
      hip.position.set(0, topY + hipH / 2, 0);
      group.add(hip);
    } else if (roofStyle === "shed") {
      const shedH = 1.65;
      const slopeLen = Math.hypot(D + 1.4, shedH);
      const angle = Math.atan2(shedH, D + 1.4);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.24, slopeLen), roofMat);
      roof.position.set(0, topY + shedH / 2 + 0.1, 0);
      roof.rotation.x = angle;
      group.add(roof);
      // Clerestory glass band at high end
      addBox(group, W - 0.4, shedH * 0.78, 0.08, glassMat, 0, topY + shedH * 0.45, -D / 2);
    } else {
      // Modern cantilevered flat roof with parapet fascia & wood soffit accent
      addBox(group, W + 1.4, 0.32, D + 1.4, roofMat, 0, topY + 0.14, 0);
      addBox(group, W + 1.1, 0.08, D + 1.1, accentMat, 0, topY - 0.04, 0);
      if (house.has_skylight) {
        addBox(group, 3.6, 0.24, 2.4, trimMat, 0, topY + 0.36, -0.3);
        const skyGlass = addBox(group, 3.2, 0.06, 2.0, glassMat, 0, topY + 0.46, -0.3);
        skyGlass.castShadow = false;
      }
    }

    // Architectural stone chimney stack
    addBox(group, 1.05, 1.9, 1.05, stdMat("#6b6862", 0.9, 0.04), -W * 0.42, topY + 0.85, 0);
    addBox(group, 1.2, 0.12, 1.2, trimMat, -W * 0.42, topY + 1.82, 0);
  }

  return enableShadows(group);
}

function buildWindowWall(parent, length, height, thick, wallMat, trimMat, glassMat, x, baseY, z, rotY, opts) {
  const wg = new THREE.Group();
  wg.position.set(x, baseY, z);
  wg.rotation.y = rotY;

  if (opts.cutaway) {
    addBox(wg, length, 0.34, thick, wallMat, 0, 0.17, 0);
    parent.add(wg);
    return;
  }

  const winW = Math.min(opts.windowWidth, length - 1.6);
  const winH = Math.min(opts.windowHeight, height - 0.8);
  const sill = opts.sillHeight;
  const sideW = (length - winW) / 2;
  const topH = height - sill - winH;

  // Left & right solid wall piers
  addBox(wg, sideW, height, thick, wallMat, -(winW / 2 + sideW / 2), height / 2, 0);
  addBox(wg, sideW, height, thick, wallMat, winW / 2 + sideW / 2, height / 2, 0);
  // Under-window & above-window spandrels
  addBox(wg, winW, sill, thick, wallMat, 0, sill / 2, 0);
  addBox(wg, winW, topH, thick, wallMat, 0, sill + winH + topH / 2, 0);

  // Window frame + mullion + recessed glass
  addBox(wg, winW + 0.08, 0.09, thick + 0.06, trimMat, 0, sill, 0);
  addBox(wg, winW + 0.08, 0.09, thick + 0.06, trimMat, 0, sill + winH, 0);
  addBox(wg, 0.08, winH, thick + 0.06, trimMat, -winW / 2, sill + winH / 2, 0);
  addBox(wg, 0.08, winH, thick + 0.06, trimMat, winW / 2, sill + winH / 2, 0);
  addBox(wg, 0.06, winH, 0.12, trimMat, 0, sill + winH / 2, 0);

  const pane = addBox(wg, winW - 0.06, winH - 0.06, 0.04, glassMat, 0, sill + winH / 2, 0);
  pane.castShadow = false;

  parent.add(wg);
}

function buildFrontFacade(parent, W, H, thick, wallMat, trimMat, accentMat, glassMat, baseY, z, hasDoor) {
  const fg = new THREE.Group();
  fg.position.set(0, baseY, z);
  const doorW = hasDoor ? 1.5 : 0;
  const doorH = 2.4;

  // Left wing with window
  const wingW = (W - 2.2) / 2;
  buildWindowWall(fg, wingW, H, thick, wallMat, trimMat, glassMat, -(wingW / 2 + 1.1), 0, 0, 0, {
    windowWidth: wingW * 0.52,
    windowHeight: H * 0.54,
    sillHeight: H * 0.24,
    cutaway: false,
  });
  // Right wing with window
  buildWindowWall(fg, wingW, H, thick, wallMat, trimMat, glassMat, wingW / 2 + 1.1, 0, 0, 0, {
    windowWidth: wingW * 0.52,
    windowHeight: H * 0.54,
    sillHeight: H * 0.24,
    cutaway: false,
  });

  if (hasDoor) {
    addBox(fg, 2.2, H - doorH, thick, wallMat, 0, doorH + (H - doorH) / 2, 0);
    addBox(fg, (2.2 - doorW) / 2, doorH, thick, wallMat, -(doorW / 2 + (2.2 - doorW) / 4), doorH / 2, 0);
    addBox(fg, (2.2 - doorW) / 2, doorH, thick, wallMat, doorW / 2 + (2.2 - doorW) / 4, doorH / 2, 0);
    // Entry door panel + handle
    addBox(fg, doorW - 0.08, doorH - 0.06, 0.1, accentMat, 0, doorH / 2, 0.02);
    addBox(fg, doorW + 0.1, 0.1, thick + 0.08, trimMat, 0, doorH, 0);
    addBox(fg, 0.05, 0.42, 0.16, stdMat("#d8b25a", 0.3, 0.8), 0.46, 1.1, 0.07);
  } else {
    buildWindowWall(fg, 2.2, H, thick, wallMat, trimMat, glassMat, 0, 0, 0, 0, {
      windowWidth: 1.3,
      windowHeight: H * 0.54,
      sillHeight: H * 0.24,
      cutaway: false,
    });
  }
  parent.add(fg);
}

// ============================================================================
// PROCEDURAL 3D ARCHITECTURAL & FURNITURE OBJECT LIBRARY
// ============================================================================

export function buildProceduralObject(obj) {
  const g = new THREE.Group();
  g.name = obj.name || obj.mesh_type;
  const col = obj.color || "#7c867f";
  const woodDark = stdMat("#5a3b24", 0.65, 0.06);
  const woodOak = stdMat("#b98e5e", 0.65, 0.05);
  const brass = stdMat("#cda24c", 0.3, 0.82);
  const chrome = stdMat("#cfd4db", 0.25, 0.88);
  const fabric = stdMat(col, 0.88, 0.02);
  const darkMetal = stdMat("#2b2f35", 0.42, 0.72);
  const marble = new THREE.MeshStandardMaterial({ map: getMarbleTexture(), roughness: 0.28, metalness: 0.05 });

  switch (obj.mesh_type) {
    case "sectional_sofa":
    case "sofa": {
      const isSec = obj.mesh_type === "sectional_sofa";
      const w = isSec ? 2.9 : 2.25;
      addBox(g, w, 0.22, 0.95, fabric, 0, 0.27, 0);
      addBox(g, w, 0.52, 0.22, fabric, 0, 0.58, -0.37);
      addBox(g, 0.22, 0.44, 0.95, fabric, -w / 2 + 0.11, 0.48, 0);
      addBox(g, 0.22, 0.44, 0.95, fabric, w / 2 - 0.11, 0.48, 0);
      // Segmented plush cushions
      const n = isSec ? 3 : 2;
      const cw = (w - 0.5) / n;
      for (let i = 0; i < n; i++) {
        const cx = -((w - 0.5) / 2) + cw * (i + 0.5);
        addBox(g, cw - 0.04, 0.15, 0.72, fabric, cx, 0.45, 0.06);
        addBox(g, cw - 0.08, 0.34, 0.18, stdMat(col, 0.92, 0.01), cx, 0.66, -0.22);
      }
      // Chaise extension for sectional
      if (isSec) {
        addBox(g, 0.95, 0.22, 1.05, fabric, -w / 2 + 0.48, 0.27, 0.95);
        addBox(g, 0.86, 0.15, 0.98, fabric, -w / 2 + 0.48, 0.45, 0.95);
        addCyl(g, 0.03, 0.02, 0.16, woodDark, -w / 2 + 0.12, 0.08, 1.38, 8);
        addCyl(g, 0.03, 0.02, 0.16, woodDark, -w / 2 + 0.84, 0.08, 1.38, 8);
      }
      // Accent throw pillows
      addBox(g, 0.36, 0.32, 0.12, stdMat("#d7b58b", 0.9, 0.01), w / 2 - 0.42, 0.64, -0.05).rotation.z = -0.18;
      // Tapered wood legs
      [
        [-w / 2 + 0.14, -0.36],
        [w / 2 - 0.14, -0.36],
        [-w / 2 + 0.14, 0.36],
        [w / 2 - 0.14, 0.36],
      ].forEach(([lx, lz]) => addCyl(g, 0.032, 0.02, 0.16, woodDark, lx, 0.08, lz, 8));
      break;
    }

    case "armchair": {
      addBox(g, 0.86, 0.18, 0.82, fabric, 0, 0.36, 0);
      addBox(g, 0.82, 0.48, 0.18, fabric, 0, 0.65, -0.32).rotation.x = -0.14;
      addBox(g, 0.14, 0.32, 0.78, fabric, -0.38, 0.52, 0);
      addBox(g, 0.14, 0.32, 0.78, fabric, 0.38, 0.52, 0);
      [
        [-0.34, -0.3],
        [0.34, -0.3],
        [-0.34, 0.3],
        [0.34, 0.3],
      ].forEach(([lx, lz]) => addCyl(g, 0.026, 0.018, 0.28, woodDark, lx, 0.14, lz, 8));
      break;
    }

    case "coffee_table": {
      const topMat = stdMat(col, 0.5, 0.08);
      addBox(g, 1.35, 0.07, 0.76, topMat, 0, 0.42, 0);
      addBox(g, 1.18, 0.04, 0.6, topMat, 0, 0.18, 0);
      [
        [-0.58, -0.3],
        [0.58, -0.3],
        [-0.58, 0.3],
        [0.58, 0.3],
      ].forEach(([lx, lz]) => addCyl(g, 0.025, 0.02, 0.4, brass, lx, 0.2, lz, 10));
      // Decorative art book & ceramic bowl
      addBox(g, 0.3, 0.04, 0.22, stdMat("#e8e1d5", 0.7), -0.25, 0.475, 0.04);
      addCyl(g, 0.12, 0.07, 0.08, stdMat("#c98a5b", 0.5), 0.28, 0.49, -0.05, 16);
      break;
    }

    case "dining_table": {
      const topMat = stdMat(col, 0.55, 0.06);
      addBox(g, 2.2, 0.08, 1.05, topMat, 0, 0.76, 0);
      [
        [-0.92, -0.4],
        [0.92, -0.4],
        [-0.92, 0.4],
        [0.92, 0.4],
      ].forEach(([lx, lz]) => addCyl(g, 0.038, 0.028, 0.74, topMat, lx, 0.37, lz, 10));
      // 4 sculpted dining chairs
      [
        [-0.58, -0.68, 0],
        [0.58, -0.68, 0],
        [-0.58, 0.68, Math.PI],
        [0.58, 0.68, Math.PI],
      ].forEach(([cx, cz, ry]) => {
        const ch = new THREE.Group();
        ch.position.set(cx, 0, cz);
        ch.rotation.y = ry;
        addBox(ch, 0.44, 0.05, 0.42, stdMat("#dcd4c8", 0.8), 0, 0.45, 0);
        addBox(ch, 0.44, 0.42, 0.05, woodDark, 0, 0.68, -0.19);
        [
          [-0.18, -0.17],
          [0.18, -0.17],
          [-0.18, 0.17],
          [0.18, 0.17],
        ].forEach(([lx, lz]) => addCyl(ch, 0.018, 0.014, 0.44, woodDark, lx, 0.22, lz, 8));
        g.add(ch);
      });
      // Centerpiece vase
      addCyl(g, 0.07, 0.1, 0.24, stdMat("#e5dfd6", 0.45), 0, 0.92, 0, 14);
      break;
    }

    case "kitchen_island": {
      addBox(g, 2.5, 0.88, 1.05, stdMat("#3a4247", 0.68, 0.08), 0, 0.44, 0);
      addBox(g, 2.66, 0.08, 1.24, marble, 0, 0.92, 0);
      // Waterfall marble sides
      addBox(g, 0.07, 0.94, 1.24, marble, -1.3, 0.47, 0);
      addBox(g, 0.07, 0.94, 1.24, marble, 1.3, 0.47, 0);
      // Sink basin + brass faucet
      addBox(g, 0.62, 0.04, 0.42, darkMetal, -0.45, 0.96, -0.05);
      addCyl(g, 0.018, 0.022, 0.34, brass, -0.45, 1.13, -0.32, 10);
      addBox(g, 0.03, 0.03, 0.2, brass, -0.45, 1.29, -0.23);
      // 3 counter barstools
      [-0.75, 0, 0.75].forEach((sx) => {
        addCyl(g, 0.18, 0.16, 0.06, woodOak, sx, 0.66, 0.78, 14);
        addCyl(g, 0.02, 0.02, 0.64, darkMetal, sx, 0.32, 0.78, 8);
        addCyl(g, 0.15, 0.15, 0.02, darkMetal, sx, 0.01, 0.78, 12);
      });
      break;
    }

    case "kitchen_counters": {
      const cabMat = stdMat(col, 0.65, 0.08);
      addBox(g, 3.8, 0.88, 0.72, cabMat, 0, 0.44, 0);
      addBox(g, 3.84, 0.06, 0.76, marble, 0, 0.91, 0);
      // Upper wall cabinets
      addBox(g, 3.8, 0.78, 0.4, cabMat, 0, 2.05, -0.16);
      // Cooktop & stainless hood
      addBox(g, 0.85, 0.03, 0.56, darkMetal, 0, 0.95, 0);
      addBox(g, 0.92, 0.45, 0.48, chrome, 0, 1.88, -0.06);
      // Tall integrated refrigerator on right
      addBox(g, 0.88, 2.15, 0.74, chrome, 2.35, 1.075, 0);
      break;
    }

    case "fireplace": {
      const stoneMat = stdMat(col, 0.88, 0.04);
      addBox(g, 1.85, 3.15, 0.72, stoneMat, 0, 1.575, 0);
      // Hearth ledge
      addBox(g, 2.05, 0.14, 0.94, stdMat("#4e4c49", 0.8), 0, 0.07, 0.08);
      // Dark firebox recess
      addBox(g, 1.15, 0.78, 0.32, stdMat("#181615", 0.95), 0, 0.56, 0.25);
      // Timber mantel shelf
      addBox(g, 1.98, 0.1, 0.84, woodDark, 0, 1.24, 0.05);
      // Glowing embers & stylized flame
      const fire = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.42, 7),
        stdMat("#ff7a22", 0.2, 0.0, { emissive: "#ff6600", emissiveIntensity: 2.2 })
      );
      fire.position.set(0, 0.42, 0.32);
      fire.userData.animatedFlame = true;
      g.add(fire);
      const embers = new THREE.PointLight("#ff8533", 2.4, 5.5, 2.0);
      embers.position.set(0, 0.52, 0.55);
      g.add(embers);
      break;
    }

    case "staircase": {
      const steps = 13;
      const stepH = 3.48 / steps;
      const stepD = 0.27;
      for (let i = 0; i < steps; i++) {
        addBox(g, 1.12, 0.07, stepD + 0.04, woodOak, 0, (i + 1) * stepH - 0.04, i * stepD);
      }
      // Central steel stringer beam
      const len = Math.hypot(steps * stepD, 3.48);
      const beam = addBox(g, 0.14, 0.16, len, darkMetal, 0, 1.65, (steps * stepD) / 2);
      beam.rotation.x = -Math.atan2(3.48, steps * stepD);
      // Sleek handrail + posts
      const rail = addBox(g, 0.05, 0.05, len, darkMetal, 0.54, 2.55, (steps * stepD) / 2);
      rail.rotation.x = -Math.atan2(3.48, steps * stepD);
      for (let p = 0; p <= 4; p++) {
        const t = p / 4;
        addCyl(g, 0.018, 0.018, 0.92, darkMetal, 0.54, t * 3.48 + 0.46, t * steps * stepD, 8);
      }
      break;
    }

    case "bed": {
      // Platform timber frame
      addBox(g, 2.15, 0.24, 2.25, woodDark, 0, 0.18, 0);
      // Tall upholstered headboard
      addBox(g, 2.25, 1.15, 0.14, stdMat("#69625a", 0.9), 0, 0.68, -1.08);
      // Mattress + duvet
      addBox(g, 1.98, 0.26, 2.05, stdMat("#f5f3ee", 0.92), 0, 0.42, 0.02);
      addBox(g, 2.02, 0.14, 1.4, fabric, 0, 0.5, 0.35);
      // Pillows
      addBox(g, 0.72, 0.16, 0.42, stdMat("#f8f6f2", 0.95), -0.44, 0.6, -0.74);
      addBox(g, 0.72, 0.16, 0.42, stdMat("#f8f6f2", 0.95), 0.44, 0.6, -0.74);
      // Twin nightstands + glowing bedside lamps
      [-1.42, 1.42].forEach((nx) => {
        addBox(g, 0.52, 0.48, 0.46, woodDark, nx, 0.24, -0.82);
        addCyl(g, 0.08, 0.11, 0.22, stdMat("#f7ebd2", 0.5, 0, { emissive: "#ffd58c", emissiveIntensity: 0.7 }), nx, 0.64, -0.82, 12);
      });
      break;
    }

    case "desk": {
      addBox(g, 1.65, 0.06, 0.78, stdMat(col, 0.58), 0, 0.75, 0);
      addBox(g, 0.44, 0.72, 0.7, woodDark, -0.58, 0.36, 0);
      addBox(g, 0.06, 0.72, 0.7, darkMetal, 0.76, 0.36, 0);
      // Ultrawide studio monitor
      addBox(g, 0.82, 0.38, 0.04, darkMetal, 0, 1.08, -0.2);
      addBox(g, 0.76, 0.33, 0.01, stdMat("#2b4b6b", 0.2, 0.1, { emissive: "#3b6ea5", emissiveIntensity: 0.55 }), 0, 1.08, -0.175);
      addCyl(g, 0.03, 0.04, 0.18, chrome, 0, 0.84, -0.22, 8);
      // Task chair
      addBox(g, 0.48, 0.07, 0.46, stdMat("#3a3e44", 0.8), 0, 0.46, 0.56);
      addBox(g, 0.46, 0.48, 0.06, stdMat("#3a3e44", 0.8), 0, 0.72, 0.76);
      addCyl(g, 0.03, 0.03, 0.42, darkMetal, 0, 0.22, 0.56, 8);
      break;
    }

    case "bookshelf": {
      const frame = stdMat(col, 0.65);
      addBox(g, 1.5, 2.25, 0.38, frame, 0, 1.125, -0.17);
      addBox(g, 0.06, 2.25, 0.38, frame, -0.72, 1.125, 0);
      addBox(g, 0.06, 2.25, 0.38, frame, 0.72, 1.125, 0);
      const bookCols = ["#8c3d32", "#3a5a73", "#c99b49", "#4f6d58", "#dfd7ca", "#6b4d6e"];
      for (let r = 0; r < 5; r++) {
        const sy = 0.22 + r * 0.45;
        addBox(g, 1.44, 0.04, 0.36, frame, 0, sy, 0);
        for (let b = 0; b < 7; b++) {
          const bh = 0.22 + ((r * 3 + b * 7) % 10) * 0.012;
          addBox(g, 0.07, bh, 0.22, stdMat(bookCols[(r + b) % bookCols.length], 0.78), -0.52 + b * 0.16, sy + bh / 2 + 0.02, 0.02);
        }
      }
      break;
    }

    case "rug": {
      addBox(g, 3.4, 0.025, 2.5, stdMat(col, 0.96, 0.0), 0, 0.012, 0);
      addBox(g, 3.05, 0.028, 2.15, stdMat("#dfd6c7", 0.96, 0.0), 0, 0.014, 0);
      break;
    }

    case "chandelier": {
      addCyl(g, 0.02, 0.02, 0.55, brass, 0, -0.27, 0, 8);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 12, 32), brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.55;
      g.add(ring);
      const bulbMat = stdMat("#fff8e6", 0.2, 0, { emissive: "#ffd58e", emissiveIntensity: 1.5 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), bulbMat);
        bulb.position.set(Math.cos(a) * 0.55, -0.52, Math.sin(a) * 0.55);
        g.add(bulb);
      }
      const light = new THREE.PointLight("#ffdfa8", 2.2, 7.5, 2);
      light.position.set(0, -0.68, 0);
      g.add(light);
      break;
    }

    case "floor_lamp": {
      addCyl(g, 0.18, 0.2, 0.05, marble, 0, 0.025, 0, 16);
      addCyl(g, 0.02, 0.022, 1.52, brass, 0, 0.78, 0, 10);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.24, 0.34, 18, 1, true),
        stdMat("#f7efe0", 0.7, 0, { emissive: "#ffd48d", emissiveIntensity: 0.75, side: THREE.DoubleSide })
      );
      shade.position.y = 1.62;
      g.add(shade);
      const lp = new THREE.PointLight("#ffda9c", 1.5, 5.5, 2);
      lp.position.set(0, 1.55, 0);
      g.add(lp);
      break;
    }

    case "tv_console": {
      addBox(g, 2.2, 0.52, 0.46, stdMat(col, 0.6), 0, 0.32, 0);
      [-0.95, 0.95].forEach((lx) => addCyl(g, 0.02, 0.02, 0.14, brass, lx, 0.07, 0, 8));
      addBox(g, 1.58, 0.9, 0.05, darkMetal, 0, 1.15, -0.06);
      addBox(g, 1.5, 0.82, 0.01, stdMat("#1c2430", 0.2, 0.2, { emissive: "#23364f", emissiveIntensity: 0.35 }), 0, 1.15, -0.03);
      break;
    }

    case "indoor_plant": {
      addCyl(g, 0.24, 0.18, 0.42, stdMat("#d9cfc1", 0.75), 0, 0.21, 0, 16);
      addCyl(g, 0.21, 0.21, 0.05, stdMat("#403126", 0.95), 0, 0.41, 0, 14);
      addCyl(g, 0.028, 0.04, 0.85, woodDark, 0, 0.8, 0, 8);
      const leafMat = stdMat(col, 0.7, 0.02);
      [
        [0, 1.28, 0, 0.34],
        [-0.22, 1.08, 0.14, 0.26],
        [0.24, 1.12, -0.1, 0.28],
        [0.05, 0.98, -0.22, 0.24],
        [-0.14, 1.24, -0.16, 0.24],
      ].forEach(([lx, ly, lz, r]) => {
        const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
        lf.position.set(lx, ly, lz);
        g.add(lf);
      });
      break;
    }

    case "wall_art": {
      addBox(g, 1.35, 0.95, 0.06, woodDark, 0, 1.55, 0);
      addBox(g, 1.22, 0.82, 0.07, stdMat(col, 0.8), 0, 1.55, 0.01);
      addCyl(g, 0.22, 0.22, 0.08, stdMat("#f0dfc8", 0.8), -0.18, 1.58, 0.02, 20).rotation.x = Math.PI / 2;
      break;
    }

    case "bathtub": {
      const tubMat = stdMat(col, 0.22, 0.06);
      const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.4, 0.62, 24), tubMat);
      outer.scale.set(1.85, 1, 1);
      outer.position.y = 0.31;
      g.add(outer);
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(0.41, 0.41, 0.04, 24),
        stdMat("#8ed4e6", 0.1, 0.1, { transparent: true, opacity: 0.78 })
      );
      water.scale.set(1.75, 1, 1);
      water.position.y = 0.52;
      g.add(water);
      addCyl(g, 0.025, 0.03, 0.85, brass, 0.98, 0.42, 0, 10);
      addBox(g, 0.2, 0.03, 0.03, brass, 0.88, 0.83, 0);
      break;
    }

    case "piano": {
      const lac = stdMat(col, 0.18, 0.25);
      addBox(g, 1.55, 0.32, 1.75, lac, 0, 0.86, 0);
      const lid = addBox(g, 1.52, 0.04, 1.65, lac, 0, 1.32, -0.12);
      lid.rotation.z = 0.32;
      addBox(g, 1.36, 0.06, 0.26, stdMat("#f8f7f3", 0.3), 0, 0.76, 0.82);
      [
        [-0.65, 0.65],
        [0.65, 0.65],
        [0, -0.72],
      ].forEach(([lx, lz]) => addCyl(g, 0.045, 0.035, 0.72, lac, lx, 0.36, lz, 10));
      // Bench
      addBox(g, 0.82, 0.08, 0.36, lac, 0, 0.48, 1.25);
      [-0.34, 0.34].forEach((bx) => addBox(g, 0.06, 0.46, 0.3, lac, bx, 0.23, 1.25));
      break;
    }

    case "interior_wall": {
      addBox(g, 3.2, 2.85, 0.18, stdMat(col, 0.85), 0, 1.425, 0);
      addBox(g, 3.24, 0.12, 0.22, woodDark, 0, 0.06, 0);
      break;
    }

    case "column": {
      addBox(g, 0.52, 0.16, 0.52, stdMat(col, 0.75), 0, 0.08, 0);
      addCyl(g, 0.19, 0.21, 2.95, stdMat(col, 0.72), 0, 1.62, 0, 20);
      addBox(g, 0.54, 0.16, 0.54, stdMat(col, 0.75), 0, 3.16, 0);
      break;
    }

    case "pool": {
      // Coping stone rim
      addBox(g, 6.2, 0.14, 3.8, stdMat("#ded9cf", 0.85), 0, 0.07, 0);
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 0.12, 3.1),
        new THREE.MeshPhysicalMaterial({
          color: col || "#2da9ca",
          emissive: "#0c4f69",
          emissiveIntensity: 0.28,
          roughness: 0.12,
          metalness: 0.05,
          transparent: true,
          opacity: 0.86,
        })
      );
      water.position.y = 0.09;
      water.userData.animatedWater = true;
      g.add(water);
      // Poolside lounger
      addBox(g, 1.75, 0.12, 0.65, stdMat("#f2ede3", 0.85), -1.6, 0.26, 2.45);
      addBox(g, 0.55, 0.1, 0.64, stdMat("#f2ede3", 0.85), -2.25, 0.45, 2.45).rotation.z = -0.5;
      break;
    }

    case "tree": {
      addCyl(g, 0.14, 0.24, 2.1, woodDark, 0, 1.05, 0, 10);
      const canopyMat = stdMat(col || "#3e7043", 0.82);
      [
        [0, 2.9, 0, 1.25],
        [-0.75, 2.45, 0.45, 0.88],
        [0.72, 2.55, -0.38, 0.92],
        [0.18, 2.6, 0.68, 0.78],
      ].forEach(([cx, cy, cz, r]) => {
        const s = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), canopyMat);
        s.position.set(cx, cy, cz);
        g.add(s);
      });
      break;
    }

    case "pine_tree": {
      addCyl(g, 0.12, 0.2, 1.6, woodDark, 0, 0.8, 0, 10);
      const pMat = stdMat(col || "#2b593c", 0.85);
      [
        [1.9, 1.4, 1.85],
        [2.9, 1.1, 1.65],
        [3.8, 0.78, 1.4],
      ].forEach(([cy, r, h]) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), pMat);
        c.position.y = cy;
        g.add(c);
      });
      break;
    }

    case "patio_set": {
      addBox(g, 1.4, 0.08, 0.9, woodOak, 0, 0.56, 0);
      [
        [-0.6, -0.35],
        [0.6, -0.35],
        [-0.6, 0.35],
        [0.6, 0.35],
      ].forEach(([lx, lz]) => addCyl(g, 0.03, 0.03, 0.54, woodOak, lx, 0.27, lz, 8));
      // Patio umbrella
      addCyl(g, 0.03, 0.03, 2.35, darkMetal, 0, 1.18, 0, 10);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.48, 8), stdMat("#ebe3d3", 0.85));
      umb.position.y = 2.38;
      g.add(umb);
      break;
    }

    case "car": {
      const bodyMat = stdMat(col || "#38495c", 0.24, 0.65);
      addBox(g, 1.9, 0.56, 4.35, bodyMat, 0, 0.56, 0);
      addBox(g, 1.62, 0.5, 2.05, stdMat("#1f2833", 0.15, 0.5), 0, 1.05, -0.15);
      [
        [-0.95, 1.35],
        [0.95, 1.35],
        [-0.95, -1.35],
        [0.95, -1.35],
      ].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 18), darkMetal);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.35, wz);
        g.add(w);
      });
      break;
    }

    case "fountain": {
      const stone = stdMat(col || "#c7c2b8", 0.82);
      addCyl(g, 1.25, 1.35, 0.36, stone, 0, 0.18, 0, 24);
      addCyl(g, 1.1, 1.1, 0.08, stdMat("#48b9d4", 0.12, 0.1, { transparent: true, opacity: 0.82 }), 0, 0.32, 0, 24);
      addCyl(g, 0.22, 0.32, 0.9, stone, 0, 0.65, 0, 16);
      addCyl(g, 0.62, 0.2, 0.26, stone, 0, 1.12, 0, 20);
      addCyl(g, 0.12, 0.18, 0.45, stone, 0, 1.42, 0, 14);
      break;
    }

    case "gazebo": {
      const cedar = stdMat(col || "#8d603d", 0.72);
      addBox(g, 3.6, 0.14, 3.6, woodOak, 0, 0.07, 0);
      [
        [-1.6, -1.6],
        [1.6, -1.6],
        [-1.6, 1.6],
        [1.6, 1.6],
      ].forEach(([px, pz]) => addBox(g, 0.18, 2.6, 0.18, cedar, px, 1.35, pz));
      for (let i = -3; i <= 3; i++) {
        addBox(g, 3.8, 0.12, 0.1, cedar, 0, 2.7, i * 0.5);
      }
      break;
    }

    case "sculpture":
    default: {
      // Museum-grade architectural pedestal + sculptural knot
      addBox(g, 0.58, 0.82, 0.58, marble, 0, 0.41, 0);
      const knot = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.32, 0.095, 72, 14),
        stdMat(col || "#c79e54", 0.28, 0.72)
      );
      knot.position.y = 1.26;
      knot.userData.slowSpin = true;
      g.add(knot);
      break;
    }
  }

  // If AI pipeline is actively generating this object, add a pulsing holographic beacon ring
  if (obj.status === "generating") {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.035, 10, 40),
      stdMat("#38bdf8", 0.2, 0.2, { emissive: "#38bdf8", emissiveIntensity: 1.8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    ring.userData.generatingPulse = true;
    g.add(ring);
  }

  return enableShadows(g);
}
