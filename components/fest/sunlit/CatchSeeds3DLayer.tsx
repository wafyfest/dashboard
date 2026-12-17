'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface SeedRenderState {
  id: number;
  x: number; // 0..100%
  y: number; // 0..100%
  isGolden: boolean;
  scale: number;
  phase: number;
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

function bezier(a: number, b: number, c: number, t: number) {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}

function buildSeedPrototype(isGolden: boolean): {
  group: THREE.Group;
  dispose: () => void;
} {
  const rnd = createPrng(isGolden ? 424242 : 987654);
  const group = new THREE.Group();

  // Teardrop seed body centered slightly below origin so whole seed + coma sits around (0,0,0)
  const RX = 0.62;
  const RZ = 0.22;
  const stretchY = (y0: number) => (y0 > 0.55 ? 0.55 + (y0 - 0.55) * 1.45 : y0);
  const taper = (y0: number) => {
    const t = Math.max(0, y0);
    const up = 1 - 0.62 * Math.pow(t, 1.4);
    const low = y0 < 0 ? 1 + 0.1 * -y0 : 1;
    return up * low;
  };

  const seedGeo = new THREE.SphereGeometry(1, 14, 10);
  const posAttr = seedGeo.attributes.position;
  let apexY = 0;
  for (let k = 0; k < posAttr.count; k++) {
    const x0 = posAttr.getX(k);
    const y0 = posAttr.getY(k);
    const z0 = posAttr.getZ(k);
    const tp = taper(y0);
    const nx = x0 * RX * tp;
    const ny = stretchY(y0);
    const zz = Math.sign(z0) * Math.pow(Math.abs(z0), 0.85) * RZ * (0.5 + 0.5 * tp);
    posAttr.setXYZ(k, nx, ny, zz);
    if (ny > apexY) apexY = ny;
  }
  seedGeo.computeVertexNormals();

  const seedMat = new THREE.MeshStandardMaterial({
    color: isGolden ? 0xdc2626 : 0x6e3616,
    roughness: 0.35,
    metalness: isGolden ? 0.3 : 0.05,
  });
  const seedMesh = new THREE.Mesh(seedGeo, seedMat);
  seedMesh.position.y = -2.2;
  group.add(seedMesh);

  // Lightweight silky coma hairs (95 hairs * 5 segments = fast & smooth)
  const N = 95;
  const SEG = 5;
  const pos = new Float32Array(N * SEG * 2 * 3);
  const col = new Float32Array(N * SEG * 2 * 4);
  const apex = new THREE.Vector3(0, apexY - 2.12, 0);
  let idx = 0;

  for (let h = 0; h < N; h++) {
    const th = 0.08 + 1.2 * Math.pow(rnd(), 0.78);
    const phi = rnd() * Math.PI * 2;
    const len = 3.1 + rnd() * 2.2;
    const sinTh = Math.sin(th);
    const cosTh = Math.cos(th);
    const dir = new THREE.Vector3(sinTh * Math.cos(phi), cosTh, sinTh * Math.sin(phi));

    const p0 = apex.clone();
    const p2 = apex.clone().addScaledVector(dir, len);
    const p1 = apex.clone().addScaledVector(dir, len * 0.45);
    p1.y += 0.32;

    for (let s = 0; s < SEG; s++) {
      const t0 = s / SEG;
      const t1 = (s + 1) / SEG;
      const x0 = bezier(p0.x, p1.x, p2.x, t0);
      const y0 = bezier(p0.y, p1.y, p2.y, t0);
      const z0 = bezier(p0.z, p1.z, p2.z, t0);
      const x1 = bezier(p0.x, p1.x, p2.x, t1);
      const y1 = bezier(p0.y, p1.y, p2.y, t1);
      const z1 = bezier(p0.z, p1.z, p2.z, t1);

      const base = idx * 3;
      pos[base] = x0;
      pos[base + 1] = y0;
      pos[base + 2] = z0;
      pos[base + 3] = x1;
      pos[base + 4] = y1;
      pos[base + 5] = z1;

      const alpha0 = 0.92 * (1 - t0 * 0.32);
      const alpha1 = 0.92 * (1 - t1 * 0.42);
      const cBase = idx * 4;
      if (isGolden) {
        col[cBase] = 1.0;
        col[cBase + 1] = 0.9;
        col[cBase + 2] = 0.45;
        col[cBase + 3] = alpha0;
        col[cBase + 4] = 1.0;
        col[cBase + 5] = 0.82;
        col[cBase + 6] = 0.35;
        col[cBase + 7] = alpha1;
      } else {
        col[cBase] = 1.0;
        col[cBase + 1] = 0.99;
        col[cBase + 2] = 0.95;
        col[cBase + 3] = alpha0;
        col[cBase + 4] = 1.0;
        col[cBase + 5] = 0.98;
        col[cBase + 6] = 0.92;
        col[cBase + 7] = alpha1;
      }
      idx += 2;
    }
  }

  const hairGeo = new THREE.BufferGeometry();
  hairGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  hairGeo.setAttribute('color', new THREE.BufferAttribute(col, 4));

  const hairMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  group.add(new THREE.LineSegments(hairGeo, hairMat));

  return {
    group,
    dispose: () => {
      seedGeo.dispose();
      seedMat.dispose();
      hairGeo.dispose();
      hairMat.dispose();
    },
  };
}

export function CatchSeeds3DLayer({
  seedsRef,
  active,
  onFallback,
}: {
  seedsRef: React.MutableRefObject<SeedRenderState[]>;
  active: boolean;
  onFallback?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFailed(true);
      onFallback?.();
      return;
    }

    let cachedW = Math.max(1, container.clientWidth);
    let cachedH = Math.max(1, container.clientHeight);

    renderer.setPixelRatio(1);
    renderer.setSize(cachedW, cachedH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const frustumH = 24;
    let aspect = cachedW / cachedH;
    const camera = new THREE.OrthographicCamera(
      (-frustumH * aspect) / 2,
      (frustumH * aspect) / 2,
      frustumH / 2,
      -frustumH / 2,
      0.1,
      100
    );
    camera.position.set(0, 0, 30);

    scene.add(new THREE.HemisphereLight(0xfff9e6, 0x8a4b08, 1.15));
    const key = new THREE.DirectionalLight(0xfff5db, 1.35);
    key.position.set(5, 8, 10);
    scene.add(key);

    const regularProto = buildSeedPrototype(false);
    const goldenProto = buildSeedPrototype(true);
    const meshPool = new Map<number, THREE.Group>();
    let rafId = 0;

    const handleResize = () => {
      cachedW = Math.max(1, container.clientWidth);
      cachedH = Math.max(1, container.clientHeight);
      aspect = cachedW / cachedH;
      camera.left = (-frustumH * aspect) / 2;
      camera.right = (frustumH * aspect) / 2;
      camera.top = frustumH / 2;
      camera.bottom = -frustumH / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(cachedW, cachedH);
    };
    window.addEventListener('resize', handleResize);

    const renderLoop = (now: number) => {
      const t = now / 1000;
      const worldW = frustumH * aspect;
      const worldH = frustumH;

      const currentIds = new Set<number>();
      const list = seedsRef.current;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        currentIds.add(s.id);
        let obj = meshPool.get(s.id);
        if (!obj) {
          obj = (s.isGolden ? goldenProto.group : regularProto.group).clone();
          scene.add(obj);
          meshPool.set(s.id, obj);
        }
        const wx = (s.x / 100 - 0.5) * worldW;
        const wy = (0.5 - s.y / 100) * worldH;
        obj.position.set(wx, wy, 0);
        const sc = s.scale * 0.65;
        obj.scale.set(sc, sc, sc);
        obj.rotation.y = t * (s.isGolden ? 2.4 : 1.5) + s.phase;
        obj.rotation.z = Math.sin(t * 2.5 + s.phase) * 0.25;
      }

      for (const [id, obj] of meshPool.entries()) {
        if (!currentIds.has(id)) {
          scene.remove(obj);
          meshPool.delete(id);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      for (const obj of meshPool.values()) {
        scene.remove(obj);
      }
      meshPool.clear();
      regularProto.dispose();
      goldenProto.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [active, seedsRef, onFallback]);

  if (failed) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10"
    />
  );
}
