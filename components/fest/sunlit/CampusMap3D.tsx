'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

export interface CampusMapNode {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  kind: 'stage' | 'facility';
  x: number; // 0..100 map %
  y: number; // 0..100 map %
  walkInfo: string;
  description: string;
  accent: string;
  stageNumber?: number;
}

interface CampusMap3DProps {
  nodes: CampusMapNode[];
  selectedId: string;
  onSelect: (id: string) => void;
}

// Convert 0..100 map percentages to 3D world XZ coordinates (-14..14, -10..10)
function toWorldXZ(xPct: number, yPct: number): [number, number] {
  return [(xPct - 50) * 0.28, (yPct - 50) * 0.2];
}

export function CampusMap3D({ nodes, selectedId, onSelect }: CampusMap3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const selectedIdRef = useRef(selectedId);

  const camControlRef = useRef<{
    zoomBy: (factor: number) => void;
    reset: () => void;
    focusNode: (id: string) => void;
  } | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    camControlRef.current?.focusNode(selectedId);
  }, [selectedId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const getW = () => Math.max(1, container.clientWidth);
    const getH = () => Math.max(1, container.clientHeight);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(getW(), getH());
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, getW() / getH(), 0.5, 200);

    // Warm sunlit lighting
    scene.add(new THREE.HemisphereLight(0xfff9e6, 0xd4a853, 0.95));
    const sun = new THREE.DirectionalLight(0xfff5db, 1.35);
    sun.position.set(16, 24, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 70;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    scene.add(sun);

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Campus ground plinth (sandstone cream)
    const groundGeo = track(new THREE.BoxGeometry(33, 0.8, 25));
    const groundMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf3e2a9, roughness: 0.92 })
    );
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.45;
    ground.receiveShadow = true;
    scene.add(ground);

    // ─── Athavanad Main Road (Asphalt + Curbs + Dashed Lane Markings) ───
    const roadMat = track(new THREE.MeshStandardMaterial({ color: 0x4b463f, roughness: 0.9 }));
    const curbMat = track(new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.8 }));
    const stripeMat = track(new THREE.MeshBasicMaterial({ color: 0xfffdf5, transparent: true, opacity: 0.78 }));

    // Horizontal Athavanad Road along top edge
    const mainRoad = new THREE.Mesh(track(new THREE.BoxGeometry(33, 0.08, 2.4)), roadMat);
    mainRoad.position.set(0, 0.01, -9.8);
    mainRoad.receiveShadow = true;
    scene.add(mainRoad);

    // Road curbs
    for (const cz of [-11.05, -8.55]) {
      const curb = new THREE.Mesh(track(new THREE.BoxGeometry(33, 0.14, 0.16)), curbMat);
      curb.position.set(0, 0.04, cz);
      scene.add(curb);
    }

    // Dashed white center lane markings
    for (let dx = -14.5; dx <= 14.5; dx += 2.2) {
      const dash = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.02, 0.12)), stripeMat);
      dash.position.set(dx, 0.06, -9.8);
      scene.add(dash);
    }

    // Campus Entrance Driveway connecting Main Road to Gate / Help Desk
    const [gateWx, gateWz] = toWorldXZ(nodes[4].x, nodes[4].y);
    const entryDrive = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 0.07, 4.6)), roadMat);
    entryDrive.position.set(gateWx, 0.01, -7.2);
    entryDrive.receiveShadow = true;
    scene.add(entryDrive);

    // Visitor Parking Bay near entrance
    const parkingPad = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 0.06, 2.6)), roadMat);
    parkingPad.position.set(gateWx - 3.6, 0.01, -6.9);
    parkingPad.receiveShadow = true;
    scene.add(parkingPad);
    for (let px = -1.6; px <= 1.6; px += 0.8) {
      const stall = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.02, 1.4)), stripeMat);
      stall.position.set(gateWx - 3.6 + px, 0.05, -6.9);
      scene.add(stall);
    }

    // Iconic Markaz Athavanad Twin-Arch Entrance Gate + Flanking Compound Walls
    const gateWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    const gateTrimMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 }));
    const archGroup = new THREE.Group();

    // 3 main columns (left, center divider, right) + left pedestrian doorway pillar
    for (const px of [-2.15, -1.5, 0, 1.5]) {
      const colW = px === 0 ? 0.24 : 0.28;
      const colH = px === -2.15 ? 1.55 : 2.15;
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(colW, colH, 0.34)), gateWhiteMat);
      col.position.set(px, colH / 2, 0);
      col.castShadow = true;
      archGroup.add(col);
    }

    // Left pedestrian lintel
    const sideLintel = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.26, 0.32)), gateWhiteMat);
    sideLintel.position.set(-1.82, 1.55, 0);
    sideLintel.castShadow = true;
    archGroup.add(sideLintel);

    // Twin cusped arch spandrels + flared central crown crest
    const gateShape = new THREE.Shape();
    gateShape.moveTo(-1.62, 1.55);
    gateShape.lineTo(-1.62, 2.35);
    gateShape.quadraticCurveTo(-0.95, 2.75, -0.52, 2.88);
    gateShape.lineTo(-0.78, 2.98);
    gateShape.quadraticCurveTo(0, 3.55, 0.78, 2.98);
    gateShape.lineTo(0.52, 2.88);
    gateShape.quadraticCurveTo(0.95, 2.75, 1.62, 2.35);
    gateShape.lineTo(1.62, 1.55);
    // Right cusped arch cutout
    gateShape.quadraticCurveTo(1.15, 2.25, 0.75, 2.28);
    gateShape.quadraticCurveTo(0.35, 2.25, 0.1, 1.55);
    gateShape.lineTo(-0.1, 1.55);
    // Left cusped arch cutout
    gateShape.quadraticCurveTo(-0.35, 2.25, -0.75, 2.28);
    gateShape.quadraticCurveTo(-1.15, 2.25, -1.62, 1.55);

    const gateExtrude = track(
      new THREE.ExtrudeGeometry(gateShape, {
        depth: 0.32,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      })
    );
    gateExtrude.translate(0, 0, -0.16);
    const gateCrown = new THREE.Mesh(gateExtrude, gateWhiteMat);
    gateCrown.castShadow = true;
    archGroup.add(gateCrown);

    // Subtle grey lattice accent diamond in center spandrel
    const latticeBadge = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.35, 0.38)), gateTrimMat);
    latticeBadge.position.set(0, 2.45, 0);
    latticeBadge.rotation.z = Math.PI / 4;
    archGroup.add(latticeBadge);

    // Flanking white compound walls with grey horizontal stripes
    for (const [wxSide, wLen] of [
      [-4.6, 4.6],
      [4.2, 5.2],
    ] as [number, number][]) {
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(wLen, 1.05, 0.24)), gateWhiteMat);
      wall.position.set(wxSide, 0.525, 0.05);
      wall.castShadow = true;
      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(wLen + 0.02, 0.14, 0.27)), gateTrimMat);
      stripe.position.set(wxSide, 0.65, 0.05);
      archGroup.add(wall, stripe);
    }

    archGroup.position.set(gateWx, 0, -8.35);
    scene.add(archGroup);

    // Central Sunlit Plaza in front of Main Pandal (S1)
    const [s1x, s1z] = toWorldXZ(nodes[0].x, nodes[0].y);
    const plaza = new THREE.Mesh(
      track(new THREE.CylinderGeometry(3.1, 3.2, 0.07, 36)),
      track(new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.86 }))
    );
    plaza.position.set(s1x, 0.01, s1z);
    plaza.receiveShadow = true;
    scene.add(plaza);

    const plazaRing = new THREE.Mesh(
      track(new THREE.RingGeometry(2.4, 2.65, 36)),
      track(new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.32 }))
    );
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.set(s1x, 0.055, s1z);
    scene.add(plazaRing);

    // Subtle recessed grass courtyard zones
    const lawnMat = track(
      new THREE.MeshStandardMaterial({ color: 0x7cb342, roughness: 0.88 })
    );
    const lawnCoords: [number, number, number][] = [
      [-7.5, 0.5, 3.8],
      [6.5, 4.5, 3.5],
      [-1.5, -2.8, 3.6],
    ];
    for (const [lx, lz, lr] of lawnCoords) {
      const lawnGeo = track(new THREE.CylinderGeometry(lr, lr * 1.04, 0.08, 32));
      const lawn = new THREE.Mesh(lawnGeo, lawnMat);
      lawn.position.set(lx, 0, lz);
      lawn.receiveShadow = true;
      scene.add(lawn);
    }

    // Defined Paved Campus Walkways with Sandstone Curbs
    const pathMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.85 })
    );
    const pathEdgeMat = track(
      new THREE.MeshStandardMaterial({ color: 0xd9b384, roughness: 0.9 })
    );
    const pathSegments: [number, number, number, number][] = [
      [nodes[4].x, nodes[4].y, nodes[0].x, nodes[0].y], // Gate -> S1
      [nodes[0].x, nodes[0].y, nodes[1].x, nodes[1].y], // S1 -> S2
      [nodes[0].x, nodes[0].y, nodes[2].x, nodes[2].y], // S1 -> S3
      [nodes[2].x, nodes[2].y, nodes[3].x, nodes[3].y], // S3 -> S4
      [nodes[0].x, nodes[0].y, nodes[5].x, nodes[5].y], // S1 -> Masjid
      [nodes[4].x, nodes[4].y, nodes[6].x, nodes[6].y], // Gate -> Food
      [nodes[1].x, nodes[1].y, nodes[5].x, nodes[5].y], // S2 -> Masjid
    ];
    for (const [x1, y1, x2, y2] of pathSegments) {
      const [wx1, wz1] = toWorldXZ(x1, y1);
      const [wx2, wz2] = toWorldXZ(x2, y2);
      const len = Math.hypot(wx2 - wx1, wz2 - wz1);
      const angle = -Math.atan2(wz2 - wz1, wx2 - wx1);

      const edgeMesh = new THREE.Mesh(track(new THREE.BoxGeometry(len, 0.05, 0.96)), pathEdgeMat);
      edgeMesh.position.set((wx1 + wx2) / 2, 0.005, (wz1 + wz2) / 2);
      edgeMesh.rotation.y = angle;
      edgeMesh.receiveShadow = true;
      scene.add(edgeMesh);

      const pMesh = new THREE.Mesh(track(new THREE.BoxGeometry(len, 0.07, 0.72)), pathMat);
      pMesh.position.set((wx1 + wx2) / 2, 0.015, (wz1 + wz2) / 2);
      pMesh.rotation.y = angle;
      pMesh.receiveShadow = true;
      scene.add(pMesh);
    }

    // Perimeter Green Hedges along road & Campus Streetlamps
    const hedgeMat = track(new THREE.MeshStandardMaterial({ color: 0x3f7d18, roughness: 0.85 }));
    for (const [hx, hz, hw] of [
      [-12.8, -8.2, 4.8],
      [-1.5, -8.2, 9.2],
      [10.2, -8.2, 10.5],
    ] as [number, number, number][]) {
      const hedge = new THREE.Mesh(track(new THREE.BoxGeometry(hw, 0.38, 0.35)), hedgeMat);
      hedge.position.set(hx, 0.19, hz);
      hedge.castShadow = true;
      scene.add(hedge);
    }

    const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x3d2409, roughness: 0.6 }));
    const bulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    const poleGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 6));
    const bulbGeo = track(new THREE.SphereGeometry(0.11, 8, 8));
    for (const [lx, lz] of [
      [-5.5, -4.5], [-1.5, -3.8], [3.5, -1.8], [5.8, 1.2], [-4.2, 1.8], [-3.2, 4.2], [4.2, 3.8],
    ]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(lx, 0.55, lz);
      pole.castShadow = true;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(lx, 1.15, lz);
      scene.add(pole, bulb);
    }

    // Stylized botanical trees & Kerala coconut palms around Markaz campus
    const trunkGeo = track(new THREE.CylinderGeometry(0.1, 0.14, 0.8, 8));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x78440e, roughness: 0.9 }));
    const canopyGeo = track(new THREE.DodecahedronGeometry(0.65, 1));
    const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x569e26, roughness: 0.8 }));
    const treePositions: [number, number][] = [
      [-11.5, -5.5], [-12, 2], [-9, 7], [-3, 7.5], [3, -6.5],
      [11, -5.8], [12, 2.5], [10.5, 7.2], [1.5, 3.8], [-5.2, -3.5],
    ];
    for (const [tx, tz] of treePositions) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.4;
      trunk.castShadow = true;
      const canopy = new THREE.Mesh(canopyGeo, canopyMat);
      canopy.position.y = 1.05;
      canopy.castShadow = true;
      tree.add(trunk, canopy);
      tree.position.set(tx, 0, tz);
      scene.add(tree);
    }

    // Kerala Coconut Palms framing the Athavanad campus
    const palmTrunkGeo = track(new THREE.CylinderGeometry(0.06, 0.11, 2.1, 7));
    const frondGeo = track(new THREE.ConeGeometry(0.24, 1.25, 4));
    const palmPositions: [number, number, number][] = [
      [-13.0, -7.2, 0.12],
      [-10.2, 6.2, -0.1],
      [9.4, -6.6, -0.12],
      [12.4, 5.4, 0.1],
      [5.0, 7.6, -0.08],
    ];
    for (const [px, pz, lean] of palmPositions) {
      const palm = new THREE.Group();
      const pTrunk = new THREE.Mesh(palmTrunkGeo, trunkMat);
      pTrunk.position.y = 1.05;
      pTrunk.rotation.z = lean;
      pTrunk.castShadow = true;
      palm.add(pTrunk);

      const crown = new THREE.Group();
      crown.position.set(-Math.sin(lean) * 1.0, 2.08, 0);
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(frondGeo, canopyMat);
        const ang = (f / 5) * Math.PI * 2;
        frond.rotation.order = 'YXZ';
        frond.rotation.y = ang;
        frond.rotation.x = Math.PI * 0.62;
        frond.position.set(Math.sin(ang) * 0.5, -0.08, Math.cos(ang) * 0.5);
        frond.castShadow = true;
        crown.add(frond);
      }
      palm.add(crown);
      palm.position.set(px, 0, pz);
      scene.add(palm);
    }

    // Markaz Main Academic Complex (3-story white building behind the entrance gate)
    const academicGroup = new THREE.Group();
    const acadWallMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 }));
    const acadBandMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 }));
    const acadRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }));
    const acadWinMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 }));

    const acadBody = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 2.05, 1.75)), acadWallMat);
    acadBody.position.y = 1.025;
    acadBody.castShadow = true;
    acadBody.receiveShadow = true;
    academicGroup.add(acadBody);

    // Pitched hipped roof + horizontal floor bands
    const acadRoof = new THREE.Mesh(track(new THREE.BoxGeometry(5.9, 0.2, 2.0)), acadRoofMat);
    acadRoof.position.y = 2.14;
    acadRoof.castShadow = true;
    academicGroup.add(acadRoof);
    for (const by of [0.72, 1.38]) {
      const band = new THREE.Mesh(track(new THREE.BoxGeometry(5.66, 0.08, 1.8)), acadBandMat);
      band.position.y = by;
      academicGroup.add(band);
    }

    // 3-story window bays across front facade
    const winGeo = track(new THREE.BoxGeometry(0.4, 0.32, 0.08));
    for (const wxPos of [-2.1, -1.3, -0.5, 0.5, 1.3, 2.1]) {
      for (const wyPos of [0.42, 1.06, 1.7]) {
        const win = new THREE.Mesh(winGeo, acadWinMat);
        win.position.set(wxPos, wyPos, 0.89);
        academicGroup.add(win);
      }
    }
    academicGroup.position.set(-2.2, 0, -5.85);
    scene.add(academicGroup);

    // Build 3D stage & facility pavilions + selection beacon rings
    const ringGeo = track(new THREE.RingGeometry(1.15, 1.45, 32));
    const beaconMap = new Map<string, { mesh: THREE.Mesh; worldPos: THREE.Vector3; height: number }>();

    for (const node of nodes) {
      const [wx, wz] = toWorldXZ(node.x, node.y);
      const accentColor = new THREE.Color(node.accent);
      const building = new THREE.Group();
      building.position.set(wx, 0, wz);

      let topHeight = 1.6;
      if (node.kind === 'stage') {
        // Stage platform + arched canopy roof
        const baseGeo = track(new THREE.CylinderGeometry(1.25, 1.4, 0.35, 6));
        const baseMat = track(new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.7 }));
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.position.y = 0.18;
        base.castShadow = true;
        base.receiveShadow = true;

        const roofGeo = track(new THREE.ConeGeometry(1.35, 1.15, 6));
        const roofMat = track(new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55 }));
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.y = 1.25;
        roof.castShadow = true;

        // Pillars
        const pilGeo = track(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8));
        for (let p = 0; p < 4; p++) {
          const ang = (p / 4) * Math.PI * 2 + Math.PI / 4;
          const pil = new THREE.Mesh(pilGeo, baseMat);
          pil.position.set(Math.cos(ang) * 0.85, 0.65, Math.sin(ang) * 0.85);
          building.add(pil);
        }
        building.add(base, roof);
        topHeight = 2.2;
      } else if (node.id === 'masjid') {
        // Markaz Masjid dome + spire + slender minaret
        const bodyGeo = track(new THREE.BoxGeometry(2.2, 1.05, 1.9));
        const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.7 }));
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.525;
        body.castShadow = true;

        const domeGeo = track(new THREE.SphereGeometry(0.78, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2));
        const domeMat = track(new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 }));
        const dome = new THREE.Mesh(domeGeo, domeMat);
        dome.position.y = 1.05;
        dome.castShadow = true;

        const finialMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.4 }));
        const spire = new THREE.Mesh(track(new THREE.ConeGeometry(0.07, 0.38, 8)), finialMat);
        spire.position.y = 1.98;

        // Slender corner minaret
        const minaretTower = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.22, 2.5, 10)), bodyMat);
        minaretTower.position.set(1.22, 1.25, -0.75);
        minaretTower.castShadow = true;
        const minaretDome = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
          domeMat
        );
        minaretDome.position.set(1.22, 2.5, -0.75);
        const minaretSpire = new THREE.Mesh(track(new THREE.ConeGeometry(0.04, 0.24, 8)), finialMat);
        minaretSpire.position.set(1.22, 2.78, -0.75);

        building.add(body, dome, spire, minaretTower, minaretDome, minaretSpire);
        topHeight = 2.95;
      } else {
        // Facility pavilion
        const boxGeo = track(new THREE.BoxGeometry(1.7, 0.85, 1.3));
        const boxMat = track(new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.75 }));
        const box = new THREE.Mesh(boxGeo, boxMat);
        box.position.y = 0.42;
        box.castShadow = true;

        const capGeo = track(new THREE.BoxGeometry(1.85, 0.16, 1.45));
        const capMat = track(new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.6 }));
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = 0.92;
        building.add(box, cap);
        topHeight = 1.45;
      }

      // Ground highlight ring
      const ringMat = track(
        new THREE.MeshBasicMaterial({
          color: accentColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.25,
        })
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      building.add(ring);

      scene.add(building);
      beaconMap.set(node.id, {
        mesh: ring,
        worldPos: new THREE.Vector3(wx, topHeight, wz),
        height: topHeight,
      });
    }

    // Orbit & smooth focus camera state
    const HOME_TARGET = new THREE.Vector3(0, 0.5, 0);
    const HOME_DIST = 28;
    const HOME_AZ = 0.35;
    const HOME_EL = 0.62;

    const target = HOME_TARGET.clone();
    const goalTarget = HOME_TARGET.clone();
    let dist = HOME_DIST;
    let goalDist = HOME_DIST;
    let az = HOME_AZ;
    let el = HOME_EL;

    const placeCam = () => {
      camera.position.set(
        target.x + dist * Math.cos(el) * Math.sin(az),
        target.y + dist * Math.sin(el),
        target.z + dist * Math.cos(el) * Math.cos(az)
      );
      camera.lookAt(target);
    };

    camControlRef.current = {
      zoomBy: (factor) => {
        goalDist = Math.max(14, Math.min(40, goalDist * factor));
      },
      reset: () => {
        goalTarget.copy(HOME_TARGET);
        goalDist = HOME_DIST;
        az = HOME_AZ;
        el = HOME_EL;
      },
      focusNode: (id) => {
        const entry = beaconMap.get(id);
        if (!entry) return;
        goalTarget.set(entry.worldPos.x * 0.45, 0.5, entry.worldPos.z * 0.45);
      },
    };

    // Drag to orbit & wheel to zoom
    let dragging = false;
    let lastPtr = { x: 0, y: 0 };
    const cvs = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastPtr = { x: e.clientX, y: e.clientY };
      cvs.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      az -= (e.clientX - lastPtr.x) * 0.007;
      el = Math.max(0.28, Math.min(1.28, el + (e.clientY - lastPtr.y) * 0.006));
      lastPtr = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      goalDist = Math.max(14, Math.min(40, goalDist * (1 + e.deltaY * 0.001)));
    };

    cvs.addEventListener('pointerdown', onPointerDown);
    cvs.addEventListener('pointermove', onPointerMove);
    cvs.addEventListener('pointerup', onPointerUp);
    cvs.addEventListener('pointercancel', onPointerUp);
    cvs.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      const w = getW();
      const h = getH();
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const proj = new THREE.Vector3();
    let rafId = 0;
    let isInView = true;
    let t = 0;

    const renderStep = () => {
      t += 0.03;
      target.lerp(goalTarget, 0.08);
      dist += (goalDist - dist) * 0.08;
      if (!prefersReducedMotion && !dragging) {
        az += 0.0008;
      }
      placeCam();

      // Pulse selected ring & project HTML pin overlays
      const w = getW();
      const h = getH();
      beaconMap.forEach((info, id) => {
        const isSel = id === selectedIdRef.current;
        const mat = info.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = isSel ? 0.65 + Math.sin(t * 2) * 0.25 : 0.22;
        const s = isSel ? 1.15 + Math.sin(t * 2) * 0.12 : 1.0;
        info.mesh.scale.setScalar(s);

        const pinEl = pinRefs.current[id];
        if (pinEl) {
          proj.copy(info.worldPos).project(camera);
          const px = (proj.x * 0.5 + 0.5) * w;
          const py = (-proj.y * 0.5 + 0.5) * h;
          pinEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      });

      renderer.render(scene, camera);
    };

    const tick = () => {
      if (!isInView || document.visibilityState !== 'visible') {
        rafId = 0;
        return;
      }
      renderStep();
      rafId = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (isInView && document.visibilityState === 'visible') {
        if (!rafId) rafId = requestAnimationFrame(tick);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isInView = entry.isIntersecting;
        syncLoop();
      },
      { threshold: 0.01 }
    );
    observer.observe(container);
    document.addEventListener('visibilitychange', syncLoop);

    renderStep();
    rafId = requestAnimationFrame(tick);

    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
      cvs.removeEventListener('pointerdown', onPointerDown);
      cvs.removeEventListener('pointermove', onPointerMove);
      cvs.removeEventListener('pointerup', onPointerUp);
      cvs.removeEventListener('pointercancel', onPointerUp);
      cvs.removeEventListener('wheel', onWheel);
      if (rafId) cancelAnimationFrame(rafId);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (cvs.parentNode === container) {
        container.removeChild(cvs);
      }
    };
  }, [nodes]);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center text-xs font-body text-[#78440E] p-6 text-center">
        3D campus view requires WebGL. Use the quick selector chips below to inspect each stage.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-[16/11] rounded-3xl overflow-hidden bg-gradient-to-b from-[#FFE699]/65 via-[#F7E8B8]/80 to-[#EBD48B] border border-[#F59E0B]/25 cursor-grab active:cursor-grabbing touch-none"
    >
      {/* Projected Interactive 3D Pin Overlays */}
      {nodes.map((node) => {
        const isSelected = node.id === selectedId;
        return (
          <button
            key={node.id}
            ref={(el) => {
              pinRefs.current[node.id] = el;
            }}
            type="button"
            onClick={() => onSelect(node.id)}
            aria-label={node.title}
            aria-pressed={isSelected}
            style={{ left: 0, top: 0 }}
            className={`absolute flex items-center gap-1 px-2 py-1 rounded-full border shadow-md transition-colors cursor-pointer ${
              isSelected
                ? 'z-20 bg-[#2D1B06] text-[#FFFDF5] border-[#FFFDF5]'
                : 'z-10 bg-[#FFFDF5]/92 text-[#2D1B06] border-[#F59E0B]/40 hover:bg-[#FFF8E7]'
            }`}
          >
            <span
              className="w-4 h-4 rounded-full text-[9px] font-body font-extrabold text-[#FFFDF5] flex items-center justify-center shrink-0"
              style={{ backgroundColor: node.accent }}
            >
              {node.code}
            </span>
            <span className="hidden sm:inline text-[10px] font-body font-bold whitespace-nowrap">
              {node.title.split(' (')[0]}
            </span>
          </button>
        );
      })}

      {/* 3D Orbit Controls Overlay */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => camControlRef.current?.zoomBy(0.85)}
          aria-label="Zoom in 3D map"
          className="p-1.5 rounded-full bg-[#FFFDF5]/85 hover:bg-[#FFFDF5] border border-[#F59E0B]/30 text-[#3D2409] shadow-sm cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => camControlRef.current?.zoomBy(1.18)}
          aria-label="Zoom out 3D map"
          className="p-1.5 rounded-full bg-[#FFFDF5]/85 hover:bg-[#FFFDF5] border border-[#F59E0B]/30 text-[#3D2409] shadow-sm cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => camControlRef.current?.reset()}
          aria-label="Reset 3D map camera"
          className="p-1.5 rounded-full bg-[#FFFDF5]/85 hover:bg-[#FFFDF5] border border-[#F59E0B]/30 text-[#3D2409] shadow-sm cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Hint & Road Legend Badges */}
      <div className="pointer-events-none absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-[#2D1B06]/80 backdrop-blur-sm text-[10px] font-body font-bold text-[#FFFDF5]">
        Athavanad Rd  •  Markaz Main Gate ↑
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 px-3 py-1 rounded-full bg-[#FFFDF5]/85 backdrop-blur-sm border border-[#F59E0B]/25 text-[10px] font-body font-bold text-[#5C3811]">
        Drag to orbit 3D • Scroll to zoom • ~180m campus
      </div>
    </div>
  );
}
