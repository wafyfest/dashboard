'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

interface AppuppanTaadiLoaderProps {
  className?: string;
  hairCount?: number;
  background?: string;
  loop?: boolean;
}

const LOOP_SEC = 3.6;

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

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => x * x * (3 - 2 * x);
const easeOutBack = (x: number) => {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const smoothstep = (a: number, b: number, x: number) => easeInOut(clamp01((x - a) / (b - a)));
const bezier = (a: number, b: number, c: number, t: number) => {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
};

/**
 * 3D Calotropis procera (Appuppan Taadi) pod-splitting and seed-release animation (~3.6s).
 * Tuned for the sunlit fest palette with SVG fallback and full WebGL cleanup.
 */
export function AppuppanTaadiLoader({
  className = 'w-full h-full',
  hairCount = 1800,
  background = 'transparent',
  loop = false,
}: AppuppanTaadiLoaderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const getW = () => Math.max(1, container.clientWidth);
    const getH = () => Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(getW(), getH());
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;position:absolute;inset:0';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const FOV = 35;
    const CAM_Z = 14;
    const camera = new THREE.PerspectiveCamera(FOV, getW() / getH(), 0.1, 100);
    camera.position.set(0, 1.6, CAM_Z);
    camera.lookAt(0.5, 1.4, 0);

    // Warm sunlit lighting
    scene.add(new THREE.HemisphereLight(0xfff9e6, 0x8a4b08, 0.95));
    const key = new THREE.DirectionalLight(0xfff5db, 1.5);
    key.position.set(5, 8, 7);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xfffdf5, 1.05);
    rim.position.set(-4, 3, -8);
    scene.add(rim);

    const rnd = createPrng(987654);
    const mk = (color: number, rough = 0.6) =>
      new THREE.MeshStandardMaterial({ color, roughness: rough, transparent: true, side: THREE.DoubleSide });

    // Branch + leaves
    const podMat = mk(0x7cb342, 0.5);
    const branchMat = mk(0x5d6b34, 0.8);
    const leafMat = mk(0x569e26, 0.68);
    const seedMat = mk(0x74401f, 0.68);
    const mats = [podMat, branchMat, leafMat, seedMat];

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-7, 3.8, -0.5),
      new THREE.Vector3(-4, 4.1, -0.3),
      new THREE.Vector3(-1.6, 3.6, -0.1),
      new THREE.Vector3(0.2, 2.9, 0),
      new THREE.Vector3(0.8, 2.15, 0),
    ]);
    const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.09, 8, false), branchMat);
    scene.add(branch);

    const leafGeo = new THREE.SphereGeometry(1, 16, 12);
    const addLeaf = (x: number, y: number, z: number, rz: number, ry: number, s: number) => {
      const l = new THREE.Mesh(leafGeo, leafMat);
      l.scale.set(1.3 * s, 0.05 * s, 0.6 * s);
      l.position.set(x, y, z);
      l.rotation.set(0, ry, rz);
      scene.add(l);
    };
    addLeaf(-2.4, 3.1, 0.3, -0.5, 0.3, 1);
    addLeaf(-4.2, 3.4, -0.3, 0.4, -0.4, 1.1);
    addLeaf(-1.0, 3.0, -0.3, 0.9, 0.6, 0.8);

    // Hinged two-half seed pod
    const POD_H = 1.35;
    const makeHalf = (phiStart: number) => {
      const g = new THREE.SphereGeometry(1, 40, 28, phiStart, Math.PI);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const w = 0.85 * (1 - 0.35 * smoothstep(0, -1, y));
        p.setX(i, p.getX(i) * w);
        p.setZ(i, p.getZ(i) * w);
        p.setY(i, y * POD_H);
      }
      g.computeVertexNormals();
      return g;
    };

    const podGroup = new THREE.Group();
    podGroup.position.set(0.8, 2.1, 0);
    podGroup.rotation.y = Math.PI / 2;
    scene.add(podGroup);

    const pivotA = new THREE.Group();
    const pivotB = new THREE.Group();
    podGroup.add(pivotA, pivotB);
    const halfA = new THREE.Mesh(makeHalf(0), podMat);
    const halfB = new THREE.Mesh(makeHalf(Math.PI), podMat);
    halfA.position.y = -POD_H;
    halfB.position.y = -POD_H;
    pivotA.add(halfA);
    pivotB.add(halfB);

    // Seed + silky coma
    const seedRoot = new THREE.Group();
    scene.add(seedRoot);
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), seedMat);
    body.scale.set(0.2, 0.36, 0.05);
    seedRoot.add(body);

    const pappus = new THREE.Group();
    pappus.position.y = 0.3;
    seedRoot.add(pappus);

    const SEG = 7;
    const pos = new Float32Array(hairCount * SEG * 2 * 3);
    let o = 0;
    for (let i = 0; i < hairCount; i++) {
      const cosT = 1 - Math.pow(rnd(), 0.8) * 1.35;
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
      const ph = rnd() * Math.PI * 2;
      const dx = sinT * Math.cos(ph);
      const dy = cosT;
      const dz = sinT * Math.sin(ph);
      const L = 1.5 + rnd() * 1.0;
      const wob = (rnd() - 0.5) * 0.5;
      const p1 = [dx * L * 0.55, dy * L * 0.55, dz * L * 0.55];
      const p2 = [dx * L + wob, dy * L - 0.25 * L, dz * L + wob];
      let px = 0;
      let py = 0;
      let pz = 0;
      for (let s = 1; s <= SEG; s++) {
        const t = s / SEG;
        const cx = bezier(0, p1[0], p2[0], t);
        const cy = bezier(0, p1[1], p2[1], t);
        const cz = bezier(0, p1[2], p2[2], t);
        pos[o++] = px;
        pos[o++] = py;
        pos[o++] = pz;
        pos[o++] = cx;
        pos[o++] = cy;
        pos[o++] = cz;
        px = cx;
        py = cy;
        pz = cz;
      }
    }
    const hairGeo = new THREE.BufferGeometry();
    hairGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const hairMat = new THREE.LineBasicMaterial({
      color: 0xfffdf5,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    pappus.add(new THREE.LineSegments(hairGeo, hairMat));

    // Compressed 3.6s timeline
    const S0 = new THREE.Vector3(0.8, 2.1 - POD_H, 0);
    const MID = new THREE.Vector3(1.15, 2.3, 1.6);
    let driftX = 3.8;
    const driftY = 1.9;

    const updateDrift = () => {
      const halfW = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAM_Z * camera.aspect;
      driftX = Math.max(1.4, halfW * 0.78 - MID.x);
    };
    updateDrift();

    const frame = (t: number) => {
      const fadeIn = seg(t, 0, 0.35);
      const fadeOut = loop ? 1 - seg(t, 3.1, 3.55) : 1;
      const podA = fadeIn * fadeOut;
      podMat.opacity = podA;
      branchMat.opacity = podA;
      leafMat.opacity = podA;
      podGroup.scale.setScalar(0.92 + 0.08 * easeOutCubic(fadeIn));

      const sway = Math.sin(t * 2.2) * 0.04 * (1 - seg(t, 0.75, 1.1));
      const jiggle = Math.sin(t * 62) * 0.03 * seg(t, 0.45, 0.65) * (1 - seg(t, 0.7, 0.85));
      podGroup.rotation.z = sway + jiggle;

      const theta = easeOutCubic(seg(t, 0.75, 1.45)) * 0.82;
      pivotA.rotation.x = -theta;
      pivotB.rotation.x = theta;

      const emerge = seg(t, 1.05, 1.85);
      const u = seg(t, 1.65, 3.55);
      const rise = easeOutCubic(emerge);
      seedRoot.visible = t > 0.9;
      seedRoot.position.set(
        S0.x + (MID.x - S0.x) * rise + driftX * easeInOut(u),
        S0.y + (MID.y - S0.y) * rise + driftY * u + Math.sin(t * 2.1) * 0.16 * emerge,
        S0.z + (MID.z - S0.z) * rise + 0.9 * u + Math.cos(t * 1.6) * 0.14 * emerge
      );
      seedRoot.rotation.set(0, t * 0.9 * emerge, -0.35 * u + Math.sin(t * 1.8) * 0.15 * emerge);
      seedRoot.scale.setScalar(0.2 + 0.8 * rise);

      const bloom = 0.25 + 0.75 * easeOutBack(seg(t, 1.15, 2.05));
      pappus.scale.setScalar(bloom * (1 + 0.025 * Math.sin(t * 3.5)));

      const seedA = loop ? 1 - seg(t, 3.05, 3.55) : 1;
      seedMat.opacity = seedA;
      hairMat.opacity = 0.72 * seedA;

      renderer.render(scene, camera);
    };

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      renderer.setSize(getW(), getH());
      camera.aspect = getW() / getH();
      camera.updateProjectionMatrix();
      updateDrift();
      frame(reduced ? 2.1 : tt);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let raf = 0;
    let running = false;
    let last = 0;
    let tt = 0;
    let inView = true;

    const tick = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      tt = loop ? (tt + dt) % LOOP_SEC : Math.min(LOOP_SEC, tt + dt);
      frame(tt);
      if (loop || tt < LOOP_SEC) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    const sync = () => {
      const shouldRun = inView && !document.hidden && !reduced && (loop || tt < LOOP_SEC);
      if (shouldRun && !running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(tick);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    };

    const io = new IntersectionObserver((entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      sync();
    });
    io.observe(container);
    document.addEventListener('visibilitychange', sync);

    if (reduced) frame(2.1);
    else sync();

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
      });
      mats.forEach((m) => m.dispose());
      hairMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [hairCount, loop]);

  if (webglFailed) {
    return (
      <div className={className} style={{ position: 'relative', overflow: 'hidden', background }}>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <AppuppanTaadiSeedSVG className="w-20 h-24" glow idSuffix="pod-loader-fallback" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={className}
      aria-hidden="true"
      style={{ position: 'relative', overflow: 'hidden', background }}
    >
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
    </div>
  );
}
