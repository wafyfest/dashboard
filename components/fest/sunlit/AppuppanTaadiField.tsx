'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useWindPhysics } from '@/hooks/useWindPhysics';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

type DepthLayer = 'far' | 'mid' | 'near';

interface EditorialSeedConfig {
  layer: DepthLayer;
  startX: number;
  startY: number;
  laneX: number;
  laneY: number;
  scale: number;
  speed: number;
  swayAmp: number;
  swayFreq: number;
  drag: number;
  zDepth: number;
  rotSpeedY: number;
}

/**
 * Curated 3-depth-plane 3D seed choreography (interleaved far / mid / near so all sizes appear at every viewport):
 * - Far: tiny atmospheric motes (0.8–1.25)
 * - Mid: medium framing seeds (1.6–2.45)
 * - Near: large foreground accents (2.8–4.1)
 */
const EDITORIAL_SEEDS: EditorialSeedConfig[] = [
  // Interleaved mix of far, mid, and near so slicing activeCount always includes small, medium, and large seeds
  { layer: 'far', startX: 8, startY: 84, laneX: 18, laneY: 22, scale: 0.9, speed: 0.22, swayAmp: 10, swayFreq: 0.55, drag: 0.96, zDepth: -60, rotSpeedY: 0.006 },
  { layer: 'mid', startX: 10, startY: 85, laneX: 10, laneY: 36, scale: 1.85, speed: 0.34, swayAmp: 16, swayFreq: 0.72, drag: 0.95, zDepth: -15, rotSpeedY: 0.008 },
  { layer: 'near', startX: 11, startY: 86, laneX: 16, laneY: 76, scale: 3.4, speed: 0.44, swayAmp: 20, swayFreq: 0.85, drag: 0.945, zDepth: 25, rotSpeedY: 0.01 },
  { layer: 'far', startX: 11, startY: 86, laneX: 76, laneY: 16, scale: 1.15, speed: 0.24, swayAmp: 12, swayFreq: 0.5, drag: 0.96, zDepth: -55, rotSpeedY: -0.007 },
  { layer: 'mid', startX: 13, startY: 87, laneX: 88, laneY: 34, scale: 2.3, speed: 0.36, swayAmp: 18, swayFreq: 0.68, drag: 0.95, zDepth: -10, rotSpeedY: -0.009 },
  { layer: 'near', startX: 14, startY: 84, laneX: 90, laneY: 20, scale: 3.9, speed: 0.42, swayAmp: 22, swayFreq: 0.8, drag: 0.945, zDepth: 32, rotSpeedY: -0.011 },
  { layer: 'far', startX: 14, startY: 88, laneX: 84, laneY: 62, scale: 0.85, speed: 0.2, swayAmp: 9, swayFreq: 0.6, drag: 0.96, zDepth: -65, rotSpeedY: 0.005 },
  { layer: 'mid', startX: 8, startY: 83, laneX: 20, laneY: 72, scale: 1.65, speed: 0.32, swayAmp: 15, swayFreq: 0.75, drag: 0.95, zDepth: -20, rotSpeedY: 0.007 },
  { layer: 'near', startX: 9, startY: 87, laneX: 24, laneY: 28, scale: 2.85, speed: 0.4, swayAmp: 19, swayFreq: 0.82, drag: 0.945, zDepth: 22, rotSpeedY: 0.009 },
  { layer: 'far', startX: 9, startY: 85, laneX: 14, laneY: 54, scale: 1.2, speed: 0.23, swayAmp: 11, swayFreq: 0.52, drag: 0.96, zDepth: -50, rotSpeedY: -0.006 },
  { layer: 'mid', startX: 15, startY: 89, laneX: 82, laneY: 78, scale: 2.15, speed: 0.35, swayAmp: 17, swayFreq: 0.7, drag: 0.95, zDepth: -12, rotSpeedY: -0.008 },
  { layer: 'near', startX: 13, startY: 85, laneX: 74, laneY: 56, scale: 3.6, speed: 0.45, swayAmp: 21, swayFreq: 0.78, drag: 0.945, zDepth: 28, rotSpeedY: -0.01 },
  { layer: 'far', startX: 10, startY: 87, laneX: 34, laneY: 14, scale: 0.95, speed: 0.21, swayAmp: 10, swayFreq: 0.58, drag: 0.96, zDepth: -62, rotSpeedY: 0.007 },
  { layer: 'mid', startX: 9, startY: 84, laneX: 26, laneY: 44, scale: 1.75, speed: 0.31, swayAmp: 14, swayFreq: 0.78, drag: 0.95, zDepth: -18, rotSpeedY: 0.009 },
  { layer: 'far', startX: 12, startY: 83, laneX: 62, laneY: 32, scale: 1.25, speed: 0.25, swayAmp: 11, swayFreq: 0.48, drag: 0.96, zDepth: -58, rotSpeedY: -0.005 },
  { layer: 'mid', startX: 12, startY: 88, laneX: 92, laneY: 50, scale: 2.05, speed: 0.33, swayAmp: 16, swayFreq: 0.66, drag: 0.95, zDepth: -8, rotSpeedY: -0.007 },
  { layer: 'near', startX: 7, startY: 86, laneX: 48, laneY: 18, scale: 3.1, speed: 0.41, swayAmp: 20, swayFreq: 0.84, drag: 0.945, zDepth: 24, rotSpeedY: 0.01 },
  { layer: 'far', startX: 7, startY: 86, laneX: 46, laneY: 78, scale: 0.8, speed: 0.19, swayAmp: 9, swayFreq: 0.62, drag: 0.96, zDepth: -68, rotSpeedY: 0.006 },
  { layer: 'mid', startX: 14, startY: 85, laneX: 54, laneY: 22, scale: 1.95, speed: 0.35, swayAmp: 15, swayFreq: 0.74, drag: 0.95, zDepth: -14, rotSpeedY: 0.008 },
  { layer: 'near', startX: 15, startY: 88, laneX: 66, laneY: 82, scale: 4.1, speed: 0.46, swayAmp: 22, swayFreq: 0.76, drag: 0.945, zDepth: 35, rotSpeedY: -0.011 },
  { layer: 'far', startX: 15, startY: 85, laneX: 68, laneY: 86, scale: 1.1, speed: 0.22, swayAmp: 12, swayFreq: 0.54, drag: 0.96, zDepth: -54, rotSpeedY: -0.006 },
  { layer: 'mid', startX: 11, startY: 86, laneX: 38, laneY: 64, scale: 2.45, speed: 0.37, swayAmp: 18, swayFreq: 0.69, drag: 0.95, zDepth: -5, rotSpeedY: -0.009 },
  { layer: 'near', startX: 10, startY: 84, laneX: 8, laneY: 48, scale: 3.25, speed: 0.43, swayAmp: 19, swayFreq: 0.81, drag: 0.945, zDepth: 26, rotSpeedY: 0.009 },
  { layer: 'mid', startX: 13, startY: 86, laneX: 70, laneY: 42, scale: 1.6, speed: 0.33, swayAmp: 15, swayFreq: 0.71, drag: 0.95, zDepth: -16, rotSpeedY: 0.007 },
];

interface SeedState3D {
  cfg: EditorialSeedConfig;
  group: THREE.Group;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotY: number;
  age: number;
}

function createPrng(seedInit: number) {
  let s = seedInit;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function bezier(a: number, b: number, c: number, t: number) {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}

export function AppuppanTaadiField() {
  const windRef = useWindPhysics();
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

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

    let vw = Math.max(1, window.innerWidth);
    let vh = Math.max(1, window.innerHeight);
    const isMobileInit = vw < 640;
    const isTabletInit = vw >= 640 && vw < 1024;
    const lowPower =
      isMobileInit ||
      (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4) ||
      (typeof (navigator as { deviceMemory?: number }).deviceMemory === 'number' &&
        ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);

    const activeCount = lowPower ? 12 : isTabletInit ? 18 : 24;
    const hairsPerSeed = lowPower ? 140 : isTabletInit ? 220 : 280;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(vw, vh);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fov = 35;
    const camera = new THREE.PerspectiveCamera(fov, vw / vh, 10, 4000);
    const updateCamera = () => {
      vw = Math.max(1, window.innerWidth);
      vh = Math.max(1, window.innerHeight);
      const camZ = (vh / 2) / Math.tan(((fov * Math.PI) / 180) / 2);
      camera.aspect = vw / vh;
      camera.position.set(vw / 2, vh / 2, camZ);
      camera.lookAt(vw / 2, vh / 2, 0);
      camera.updateProjectionMatrix();
    };
    updateCamera();

    // Warm sunlit lighting
    scene.add(new THREE.HemisphereLight(0xfff9e6, 0x8a4b08, 0.95));
    const key = new THREE.DirectionalLight(0xfff5db, 1.4);
    key.position.set(400, 600, 700);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xfffdf5, 1.0);
    rim.position.set(-400, 300, -500);
    scene.add(rim);

    // Shared procedural seed textures & geometries
    const rnd = createPrng(987654);
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const cx = cv.getContext('2d');
    if (cx) {
      cx.fillStyle = '#74401f';
      cx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 80; i++) {
        const mx = rnd() * 256;
        const my = rnd() * 128;
        const mr = 10 + rnd() * 26;
        const gr = cx.createRadialGradient(mx, my, 0, mx, my, mr);
        gr.addColorStop(0, rnd() < 0.5 ? 'rgba(40,18,6,0.22)' : 'rgba(170,110,60,0.16)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        cx.fillStyle = gr;
        cx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;

    const RX = 0.64;
    const RZ = 0.2;
    const stretchY = (y0: number) => (y0 > 0.55 ? 0.55 + (y0 - 0.55) * 1.45 : y0);
    const taper = (y0: number) => {
      const t = Math.max(0, y0);
      const up = 1 - 0.62 * Math.pow(t, 1.4);
      const low = y0 < 0 ? 1 + 0.1 * -y0 : 1;
      return up * low;
    };

    const seedGeo = new THREE.SphereGeometry(1, 32, 24);
    const posAttr = seedGeo.attributes.position;
    let apexY = 0;
    for (let k = 0; k < posAttr.count; k++) {
      const x0 = posAttr.getX(k);
      const y0 = posAttr.getY(k);
      const z0 = posAttr.getZ(k);
      const tp = taper(y0);
      const nx = x0 * RX * tp;
      const ny = stretchY(y0);
      let zz = Math.sign(z0) * Math.pow(Math.abs(z0), 0.85) * RZ * (0.5 + 0.5 * tp);
      const dimple = 1 - 0.42 * Math.exp(-(x0 * x0 * 2.4 + (y0 - 0.05) * (y0 - 0.05) * 1.4) * 2.6);
      zz *= dimple;
      posAttr.setXYZ(k, nx, ny, zz);
      if (ny > apexY) apexY = ny;
    }
    seedGeo.computeVertexNormals();

    // Softened low-contrast seed coat
    const seedMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      color: 0xd9b384,
      roughness: 0.75,
      metalness: 0,
      transparent: true,
      opacity: 0.65,
    });

    const outline: THREE.Vector2[] = [];
    for (let a = 0; a < 48; a++) {
      const an = (a / 48) * Math.PI * 2;
      const yy0 = Math.sin(an);
      const xx0 = Math.cos(an);
      outline.push(new THREE.Vector2(xx0 * RX * taper(yy0) * 1.07, stretchY(yy0)));
    }
    const marginGeo = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.018,
      bevelSegments: 1,
      curveSegments: 1,
    });
    marginGeo.translate(0, 0, -0.01);
    const marginMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8b88a,
      roughness: 0.78,
      transparent: true,
      opacity: 0.6,
    });

    const beakGeo = new THREE.ConeGeometry(0.075, 0.16, 12);
    const beakMat = new THREE.MeshStandardMaterial({
      color: 0xc29a6b,
      roughness: 0.75,
      transparent: true,
      opacity: 0.6,
    });
    const scarGeo = new THREE.SphereGeometry(0.062, 10, 8);
    const scarMat = new THREE.MeshStandardMaterial({
      color: 0xf7ecd6,
      roughness: 0.88,
      transparent: true,
      opacity: 0.6,
    });

    // Shared silky coma hair geometry
    const SEG = isMobileInit ? 10 : 14;
    const pos = new Float32Array(hairsPerSeed * SEG * 2 * 3);
    const col = new Float32Array(hairsPerSeed * SEG * 2 * 4);
    const apex = new THREE.Vector3(0, apexY + 0.08, 0);
    let idx = 0;

    for (let h = 0; h < hairsPerSeed; h++) {
      const outlier = rnd() < 0.12;
      const th = 0.03 + 1.38 * Math.pow(rnd(), 0.78);
      const ph = rnd() * Math.PI * 2;
      const dir = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
      const rad = new THREE.Vector3(Math.cos(ph), 0, Math.sin(ph));
      const L = (5.0 + rnd() * 3.4) * (1 - 0.15 * th) * (outlier ? 1.35 : 1);
      const r0 = rnd() * 0.09;
      const P0 = apex.clone().add(new THREE.Vector3(rad.x * r0, 0, rad.z * r0));
      const P1 = P0.clone().addScaledVector(dir, L * 0.55);
      const P2 = P0.clone()
        .addScaledVector(dir, L * 0.95)
        .addScaledVector(rad, L * 0.13 * (0.3 + rnd()))
        .add(new THREE.Vector3(0, -L * 0.22 * (0.15 + th * 0.55) * (0.3 + rnd()), 0));

      const perp = new THREE.Vector3().crossVectors(dir, rad);
      if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0);
      perp.normalize();

      const wA = (0.04 + rnd() * 0.12) * L * 0.25 * (outlier ? 2.4 : 1);
      const wF = 1.0 + rnd() * 2.6;
      const wP = rnd() * 6.283;
      const shade = 0.55 + 0.45 * rnd();

      let prev: { v: THREE.Vector3; alpha: number } | null = null;
      for (let q = 0; q <= SEG; q++) {
        const t = q / SEG;
        const v = new THREE.Vector3(
          bezier(P0.x, P1.x, P2.x, t),
          bezier(P0.y, P1.y, P2.y, t),
          bezier(P0.z, P1.z, P2.z, t)
        );
        v.addScaledVector(perp, wA * Math.sin(wF * t * 6.283 + wP) * Math.sin(t * Math.PI));
        const alpha = (0.02 + 0.18 * smoothstep(0, 0.28, t)) * Math.pow(1 - t, 0.85) * shade;
        if (prev) {
          pos[idx * 3] = prev.v.x;
          pos[idx * 3 + 1] = prev.v.y;
          pos[idx * 3 + 2] = prev.v.z;
          col[idx * 4] = 1.0;
          col[idx * 4 + 1] = 0.96;
          col[idx * 4 + 2] = 0.86;
          col[idx * 4 + 3] = prev.alpha;
          idx++;
          pos[idx * 3] = v.x;
          pos[idx * 3 + 1] = v.y;
          pos[idx * 3 + 2] = v.z;
          col[idx * 4] = 1.0;
          col[idx * 4 + 1] = 0.96;
          col[idx * 4 + 2] = 0.86;
          col[idx * 4 + 3] = alpha;
          idx++;
        }
        prev = { v, alpha };
      }
    }

    const hairGeo = new THREE.BufferGeometry();
    hairGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    hairGeo.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
    const hairMat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        base: { value: new THREE.Vector3(0, apexY, 0) },
      },
      vertexShader: [
        'attribute vec4 aCol; varying vec4 vC; uniform float time; uniform vec3 base;',
        'void main(){',
        '  vC = aCol;',
        '  float d = length(position - base);',
        '  float w = smoothstep(0.5, 9.0, d); w = w * w;',
        '  vec3 p = position;',
        '  p.x += sin(time * 0.9 + position.y * 0.9 + position.z * 0.5) * 0.18 * w;',
        '  p.z += cos(time * 0.8 + position.x * 0.8 + position.y * 0.6) * 0.18 * w;',
        '  p.y += sin(time * 1.15 + position.x * 0.7 + position.z * 0.4) * 0.08 * w;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vC; }',
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    // Build 3-layer editorial 3D seed groups
    const createSeedGroup = () => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(seedGeo, seedMat));
      group.add(new THREE.Mesh(marginGeo, marginMat));
      const beak = new THREE.Mesh(beakGeo, beakMat);
      beak.position.set(0, apexY - 0.02, 0);
      group.add(beak);
      const scar = new THREE.Mesh(scarGeo, scarMat);
      scar.position.set(0, apexY + 0.07, 0);
      scar.scale.set(1, 0.8, 1);
      group.add(scar);
      const hairs = new THREE.LineSegments(hairGeo, hairMat);
      hairs.frustumCulled = false;
      group.add(hairs);
      scene.add(group);
      return group;
    };

    const states: SeedState3D[] = EDITORIAL_SEEDS.slice(0, activeCount).map((cfg, i) => {
      const group = createSeedGroup();

      return {
        cfg,
        group,
        x: (cfg.laneX / 100) * vw,
        y: (cfg.laneY / 100) * vh,
        vx: cfg.speed * 0.85,
        vy: -cfg.speed * 0.48,
        rotY: i * 0.7,
        age: 3 + i * 1.4,
      };
    });

    interface BurstSeed3D {
      group: THREE.Group;
      x: number;
      y: number;
      vx: number;
      vy: number;
      scale: number;
      zDepth: number;
      rotY: number;
      rotSpeedY: number;
      swayPhase: number;
      age: number;
      maxAge: number;
    }

    const burstSeeds: BurstSeed3D[] = [];
    const MAX_BURST_SEEDS = 28;

    const onBurst = (ev: Event) => {
      const detail = (ev as CustomEvent<{ x?: number; y?: number; count?: number }>).detail || {};
      const originX = typeof detail.x === 'number' ? detail.x : vw * 0.9;
      const originY = typeof detail.y === 'number' ? detail.y : vh * 0.14;
      const count = Math.min(12, Math.max(1, detail.count ?? 7));

      for (let k = 0; k < count; k++) {
        if (burstSeeds.length >= MAX_BURST_SEEDS) {
          const oldest = burstSeeds.shift();
          if (oldest) scene.remove(oldest.group);
        }
        const angle = (Math.PI * 0.68) + (Math.random() - 0.5) * 1.1; // Fan out left & downward-left
        const speed = 1.6 + Math.random() * 2.4;
        burstSeeds.push({
          group: createSeedGroup(),
          x: originX + (Math.random() - 0.5) * 18,
          y: originY + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed + 0.5,
          scale: 1.5 + Math.random() * 1.7,
          zDepth: -5 + Math.random() * 35,
          rotY: Math.random() * Math.PI * 2,
          rotSpeedY: (Math.random() > 0.5 ? 1 : -1) * (0.008 + Math.random() * 0.01),
          swayPhase: Math.random() * Math.PI * 2,
          age: 0,
          maxAge: 5.5 + Math.random() * 2.0,
        });
      }
    };
    window.addEventListener('appuppan:burst', onBurst);

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w <= 0 || h <= 0) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 640 ? 1.5 : 2));
      renderer.setSize(w, h);
      updateCamera();
      for (const s of states) {
        s.x = Math.min(w + 60, Math.max(-60, s.x));
        s.y = Math.min(h + 60, Math.max(-60, s.y));
      }
    };
    window.addEventListener('resize', onResize, { passive: true });

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastTimeMs = performance.now();
    let tAcc = 0;
    let rafId = 0;

    const respawnAtPlant = (s: SeedState3D) => {
      s.x = (s.cfg.startX / 100) * vw;
      s.y = (s.cfg.startY / 100) * vh;
      s.vx = s.cfg.speed * 0.9;
      s.vy = -s.cfg.speed * 0.55;
      s.age = 0;
    };

    const renderStep = () => {
      const nowMs = performance.now();
      const rawDt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      const dt = prefersReducedMotion ? rawDt * 0.45 : rawDt;
      lastTimeMs = nowMs;
      tAcc += dt;
      hairMat.uniforms.time.value = tAcc;

      const w = windRef.current;
      const rScale = vw < 640 ? 0.82 : vw < 1024 ? 0.92 : 1;
      const motionScale = prefersReducedMotion ? 0.45 : 1;

      for (let i = 0; i < states.length; i++) {
        const s = states[i];
        s.age += dt;
        if (s.x > vw + 70 || s.y < -70 || s.x < -90 || s.y > vh + 90) {
          respawnAtPlant(s);
        }

        // Unified calm morning breeze (bottom-left -> top-right) + gentle sine sway
        const waveX = Math.cos(tAcc * s.cfg.swayFreq + i) * (s.cfg.swayAmp * 0.0012);
        const waveY = Math.sin(tAcc * s.cfg.swayFreq + i * 1.3) * (s.cfg.swayAmp * 0.0012);
        s.vx += (s.cfg.speed * 0.055 + w.baseVx * 0.018 + waveX) * motionScale;
        s.vy += (-s.cfg.speed * 0.032 + w.baseVy * 0.012 + waveY) * motionScale;

        // Cursor air-current deflection on near/mid layers
        if (w.active && s.cfg.layer !== 'far') {
          const dx = s.x - w.px;
          const dy = s.y - w.py;
          const distSq = dx * dx + dy * dy;
          const radius = 190;
          if (distSq < radius * radius && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / radius) * 0.65;
            s.vx += ((dx / dist) * force + w.vx * 0.03) * motionScale;
            s.vy += ((dy / dist) * force + w.vy * 0.03) * motionScale;
          }
        }

        s.vx += w.tiltX * 0.06 * motionScale;
        s.vy += w.tiltY * 0.04 * motionScale;
        s.vx *= s.cfg.drag;
        s.vy *= s.cfg.drag;
        s.x += s.vx;
        s.y += s.vy;
        s.rotY += s.cfg.rotSpeedY * motionScale;

        const popT = Math.min(1, s.age / 0.9);
        const popScale = 0.2 + 0.8 * (1 - Math.pow(1 - popT, 3));
        const finalScale = s.cfg.scale * popScale * rScale;

        s.group.position.set(s.x, vh - s.y, s.cfg.zDepth);
        s.group.scale.setScalar(finalScale);
        s.group.rotation.set(
          Math.sin(tAcc * 0.7 + i) * 0.2,
          s.rotY,
          Math.max(-0.4, Math.min(0.4, -s.vx * 0.2))
        );
      }

      // Animate burst seeds spawned from clicking the Calotropis pod
      for (let b = burstSeeds.length - 1; b >= 0; b--) {
        const bs = burstSeeds[b];
        bs.age += dt;
        if (bs.age >= bs.maxAge || bs.x < -120 || bs.x > vw + 120 || bs.y < -120 || bs.y > vh + 120) {
          scene.remove(bs.group);
          burstSeeds.splice(b, 1);
          continue;
        }

        const swayX = Math.cos(tAcc * 0.9 + bs.swayPhase) * 0.028;
        const swayY = Math.sin(tAcc * 0.8 + bs.swayPhase) * 0.022;
        bs.vx += (-0.012 + w.baseVx * 0.015 + swayX) * motionScale;
        bs.vy += (0.014 + w.baseVy * 0.01 + swayY) * motionScale;
        bs.vx *= 0.975;
        bs.vy *= 0.975;
        bs.x += bs.vx;
        bs.y += bs.vy;
        bs.rotY += bs.rotSpeedY * motionScale;

        const popIn = Math.min(1, bs.age / 0.45);
        const fadeOut = bs.age > bs.maxAge - 1.1 ? Math.max(0, (bs.maxAge - bs.age) / 1.1) : 1;
        const bsScale = bs.scale * (0.25 + 0.75 * (1 - Math.pow(1 - popIn, 3))) * fadeOut * rScale;

        bs.group.position.set(bs.x, vh - bs.y, bs.zDepth);
        bs.group.scale.setScalar(bsScale);
        bs.group.rotation.set(
          Math.sin(tAcc * 0.9 + bs.swayPhase) * 0.25,
          bs.rotY,
          Math.max(-0.45, Math.min(0.45, -bs.vx * 0.22))
        );
      }

      renderer.render(scene, camera);
    };

    let lastDrawMs = 0;
    const tick = (now: number) => {
      if (document.visibilityState !== 'visible') {
        rafId = 0;
        return;
      }
      if (!lowPower || now - lastDrawMs >= 32) {
        lastDrawMs = now;
        renderStep();
      }
      rafId = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (document.visibilityState === 'visible') {
        lastTimeMs = performance.now();
        if (!rafId) {
          rafId = requestAnimationFrame(tick);
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    document.addEventListener('visibilitychange', syncLoop);
    renderStep();
    rafId = requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('visibilitychange', syncLoop);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('appuppan:burst', onBurst);
      if (rafId) cancelAnimationFrame(rafId);
      tex.dispose();
      seedGeo.dispose();
      seedMat.dispose();
      marginGeo.dispose();
      marginMat.dispose();
      beakGeo.dispose();
      beakMat.dispose();
      scarGeo.dispose();
      scarMat.dispose();
      hairGeo.dispose();
      hairMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [windRef]);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-[1] opacity-50"
      >
        <div className="absolute left-[14%] bottom-[16%]">
          <AppuppanTaadiSeedSVG className="w-12 h-14" glow idSuffix="flow-fallback" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-[1] opacity-70"
    />
  );
}
