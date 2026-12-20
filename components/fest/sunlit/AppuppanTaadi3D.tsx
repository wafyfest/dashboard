'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

interface AppuppanTaadi3DProps {
  className?: string;
  interactive?: boolean;
  hairCount?: number;
  cameraDistance?: number;
  autoRotateSpeed?: number;
  onReady?: () => void;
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

/**
 * Procedural 3D Calotropis procera (Appuppan Taadi) seed with silky coma hairs.
 * Pauses rendering when off-screen or when the tab is hidden, and respects prefers-reduced-motion.
 */
export function AppuppanTaadi3D({
  className = 'w-full h-full',
  interactive = false,
  hairCount = 3200,
  cameraDistance = 30,
  autoRotateSpeed = 0.005,
  onReady,
}: AppuppanTaadi3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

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
      onReadyRef.current?.();
      return;
    }

    const getW = () => Math.max(1, container.clientWidth);
    const getH = () => Math.max(1, container.clientHeight);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(getW(), getH());
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, getW() / getH(), 0.1, 300);
    const root = new THREE.Group();
    scene.add(root);

    const rnd = createPrng(987654);

    // Warm sunlit lighting
    scene.add(new THREE.HemisphereLight(0xfff9e6, 0x8a4b08, 0.9));
    const key = new THREE.DirectionalLight(0xfff5db, 1.45);
    key.position.set(5, 8, 7);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffd23f, 0.45);
    fill.position.set(-6, 1, 5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xfffdf5, 1.0);
    rim.position.set(-4, 3, -8);
    scene.add(rim);

    // Procedural mottled seed coat texture
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 256;
    const cx = cv.getContext('2d');
    if (cx) {
      cx.fillStyle = '#5a2a12';
      cx.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 160; i++) {
        const mx = rnd() * 512;
        const my = rnd() * 256;
        const mr = 16 + rnd() * 48;
        const gr = cx.createRadialGradient(mx, my, 0, mx, my, mr);
        const dk = rnd() < 0.5;
        gr.addColorStop(0, dk ? 'rgba(40,18,6,0.22)' : 'rgba(170,110,60,0.16)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        cx.fillStyle = gr;
        cx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
      }
      for (let i = 0; i < 1200; i++) {
        const fx = rnd() * 512;
        const fw = 0.5 + rnd() * 1.4;
        const fl = 20 + rnd() * 110;
        const fy = rnd() * 256;
        const fv = Math.floor(60 + rnd() * 110);
        cx.fillStyle = `rgba(${fv + 50},${fv},${Math.max(0, fv - 40)},${0.05 + rnd() * 0.15})`;
        cx.fillRect(fx, fy, fw, fl);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;

    // Bump map
    const bc = document.createElement('canvas');
    bc.width = 512;
    bc.height = 256;
    const bx = bc.getContext('2d');
    if (bx) {
      bx.fillStyle = '#808080';
      bx.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 900; i++) {
        const bxp = rnd() * 512;
        const byp = rnd() * 256;
        const bl = 10 + rnd() * 60;
        const bw = 1 + rnd() * 2;
        bx.save();
        bx.translate(bxp, byp);
        bx.rotate(Math.PI / 2 + (rnd() - 0.5) * 0.6);
        bx.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.08 + rnd() * 0.16})`;
        bx.fillRect(0, 0, bl, bw);
        bx.restore();
      }
    }
    const bump = new THREE.CanvasTexture(bc);
    bump.wrapS = THREE.RepeatWrapping;

    // Seed geometry — fuller glossy chestnut-brown teardrop
    const RX = 0.72;
    const RZ = 0.25;
    const stretchY = (y0: number) => (y0 > 0.55 ? 0.55 + (y0 - 0.55) * 1.45 : y0);
    const taper = (y0: number) => {
      const t = Math.max(0, y0);
      const up = 1 - 0.62 * Math.pow(t, 1.4);
      const low = y0 < 0 ? 1 + 0.1 * -y0 : 1;
      return up * low;
    };

    const seedGroup = new THREE.Group();
    root.add(seedGroup);
    root.rotation.z = -0.22;
    root.rotation.x = 0.1;

    const seedGeo = new THREE.SphereGeometry(1, 72, 54);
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
      zz += Math.sign(z0) * 0.012 * Math.sin(x0 * 17 + y0 * 6) * Math.sin(y0 * 21 - x0 * 7);
      zz += Math.sign(z0) * 0.012 * Math.exp(-x0 * x0 * 30) * (1 - Math.abs(y0));
      posAttr.setXYZ(k, nx, ny, zz);
      if (ny > apexY) apexY = ny;
    }
    seedGeo.computeVertexNormals();

    const seedMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      bumpMap: bump,
      bumpScale: 1.2,
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.26,
    });
    seedGroup.add(new THREE.Mesh(seedGeo, seedMat));

    // Pale membranous margin
    const outline: THREE.Vector2[] = [];
    for (let a = 0; a < 96; a++) {
      const an = (a / 96) * Math.PI * 2;
      const yy0 = Math.sin(an);
      const xx0 = Math.cos(an);
      outline.push(new THREE.Vector2(xx0 * RX * taper(yy0) * 1.07, stretchY(yy0)));
    }
    const marginGeo = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 1,
    });
    marginGeo.translate(0, 0, -0.01);
    const marginMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8c488,
      roughness: 0.55,
      metalness: 0,
      bumpMap: bump,
      bumpScale: 0.6,
    });
    seedGroup.add(new THREE.Mesh(marginGeo, marginMat));

    // Beak & scar
    const beakGeo = new THREE.ConeGeometry(0.075, 0.16, 16);
    const beakMat = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.7 });
    const beak = new THREE.Mesh(beakGeo, beakMat);
    beak.position.set(0, apexY - 0.02, 0);
    seedGroup.add(beak);

    const scarGeo = new THREE.SphereGeometry(0.062, 14, 10);
    const scarMat = new THREE.MeshStandardMaterial({ color: 0xeee2ca, roughness: 0.88 });
    const scar = new THREE.Mesh(scarGeo, scarMat);
    scar.position.set(0, apexY + 0.07, 0);
    scar.scale.set(1, 0.8, 1);
    seedGroup.add(scar);

    // Silky coma hairs
    const N = hairCount;
    const SEG = 22;
    const pos = new Float32Array(N * SEG * 2 * 3);
    const col = new Float32Array(N * SEG * 2 * 4);
    const apex = new THREE.Vector3(0, apexY + 0.08, 0);
    let idx = 0;

    for (let h = 0; h < N; h++) {
      const outlier = rnd() < 0.16;
      const th = 0.05 + 1.28 * Math.pow(rnd(), 0.75);
      const ph = rnd() * Math.PI * 2;
      const dir = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
      const rad = new THREE.Vector3(Math.cos(ph), 0, Math.sin(ph));
      const L = (5.4 + rnd() * 3.8) * (1 - 0.12 * th) * (outlier ? 1.32 : 1);
      const r0 = rnd() * 0.085;
      const P0 = apex.clone().add(new THREE.Vector3(rad.x * r0, 0, rad.z * r0));
      const P1 = P0.clone().addScaledVector(dir, L * 0.52);
      const P2 = P0.clone()
        .addScaledVector(dir, L * 0.92)
        .addScaledVector(rad, L * 0.22 * (0.35 + rnd()))
        .add(new THREE.Vector3(0, L * (0.08 - 0.18 * th) * (0.4 + rnd() * 0.6), 0));

      const perp = new THREE.Vector3().crossVectors(dir, rad);
      if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0);
      perp.normalize();

      const wA = (0.05 + rnd() * 0.14) * L * 0.25 * (outlier ? 2.2 : 1);
      const wF = 0.9 + rnd() * 2.4;
      const wP = rnd() * 6.283;
      const shade = 0.6 + 0.4 * rnd();
      const tint = rnd();
      const cr = 0.99;
      const cg = 0.97 + 0.02 * tint;
      const cb = 0.92 + 0.06 * (1 - tint);

      let prev: { v: THREE.Vector3; c: [number, number, number, number] } | null = null;
      for (let q = 0; q <= SEG; q++) {
        const t = q / SEG;
        const v = new THREE.Vector3(
          bezier(P0.x, P1.x, P2.x, t),
          bezier(P0.y, P1.y, P2.y, t),
          bezier(P0.z, P1.z, P2.z, t)
        );
        v.addScaledVector(perp, wA * Math.sin(wF * t * 6.283 + wP) * Math.sin(t * Math.PI));
        const alpha = (0.08 + 0.48 * smoothstep(0, 0.22, t)) * Math.pow(1 - t, 0.72) * shade;
        const c: [number, number, number, number] = [cr, cg, cb, alpha];
        if (prev) {
          pos[idx * 3] = prev.v.x;
          pos[idx * 3 + 1] = prev.v.y;
          pos[idx * 3 + 2] = prev.v.z;
          col[idx * 4] = prev.c[0];
          col[idx * 4 + 1] = prev.c[1];
          col[idx * 4 + 2] = prev.c[2];
          col[idx * 4 + 3] = prev.c[3];
          idx++;
          pos[idx * 3] = v.x;
          pos[idx * 3 + 1] = v.y;
          pos[idx * 3 + 2] = v.z;
          col[idx * 4] = c[0];
          col[idx * 4 + 1] = c[1];
          col[idx * 4 + 2] = c[2];
          col[idx * 4 + 3] = c[3];
          idx++;
        }
        prev = { v, c };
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
    const hairs = new THREE.LineSegments(hairGeo, hairMat);
    hairs.frustumCulled = false;
    root.add(hairs);

    // Soft sunlit halo around the coma
    const hc = document.createElement('canvas');
    hc.width = 128;
    hc.height = 128;
    const hx = hc.getContext('2d');
    if (hx) {
      const hgr = hx.createRadialGradient(64, 64, 0, 64, 64, 64);
      hgr.addColorStop(0, 'rgba(255,253,245,0.65)');
      hgr.addColorStop(0.45, 'rgba(255,243,196,0.22)');
      hgr.addColorStop(1, 'rgba(255,243,196,0)');
      hx.fillStyle = hgr;
      hx.fillRect(0, 0, 128, 128);
    }
    const haloTex = new THREE.CanvasTexture(hc);
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.28,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(10, 10, 1);
    halo.position.set(0, apexY + 2.4, 0);
    root.add(halo);

    // Camera & optional drag orbit
    const target = new THREE.Vector3(0, 3.2, 0);
    let az = 0.6;
    let el = 0.14;
    let dragging = false;
    let lastPtr = { x: 0, y: 0 };

    const placeCam = () => {
      camera.position.set(
        target.x + cameraDistance * Math.cos(el) * Math.sin(az),
        target.y + cameraDistance * Math.sin(el),
        target.z + cameraDistance * Math.cos(el) * Math.cos(az)
      );
      camera.lookAt(target);
    };

    const cvs = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
      dragging = true;
      lastPtr = { x: e.clientX, y: e.clientY };
      cvs.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!interactive || !dragging) return;
      az -= (e.clientX - lastPtr.x) * 0.007;
      el = Math.max(-1.1, Math.min(1.1, el + (e.clientY - lastPtr.y) * 0.007));
      lastPtr = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      dragging = false;
    };

    if (interactive) {
      cvs.addEventListener('pointerdown', onPointerDown);
      cvs.addEventListener('pointermove', onPointerMove);
      cvs.addEventListener('pointerup', onPointerUp);
      cvs.addEventListener('pointercancel', onPointerUp);
    }

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      placeCam();
      renderer.render(scene, camera);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', onResize);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastTimeMs = performance.now();
    let tAcc = 0;
    let rafId = 0;
    let isInView = true;

    const renderFrame = () => {
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      lastTimeMs = nowMs;
      if (!prefersReducedMotion) {
        tAcc += dt;
        hairMat.uniforms.time.value = tAcc;
        if (!dragging) az += autoRotateSpeed;
      }
      placeCam();
      renderer.render(scene, camera);
    };

    const loop = () => {
      if (!isInView || document.visibilityState !== 'visible') {
        rafId = 0;
        return;
      }
      renderFrame();
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(loop);
      }
    };

    const syncLoop = () => {
      if (isInView && document.visibilityState === 'visible') {
        lastTimeMs = performance.now();
        if (prefersReducedMotion) {
          renderFrame();
        } else if (!rafId) {
          rafId = requestAnimationFrame(loop);
        }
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

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setWebglFailed(true);
    };
    cvs.addEventListener('webglcontextlost', onContextLost);

    placeCam();
    renderFrame();
    onReadyRef.current?.();
    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
      cvs.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
      if (interactive) {
        cvs.removeEventListener('pointerdown', onPointerDown);
        cvs.removeEventListener('pointermove', onPointerMove);
        cvs.removeEventListener('pointerup', onPointerUp);
        cvs.removeEventListener('pointercancel', onPointerUp);
      }
      if (rafId) cancelAnimationFrame(rafId);
      tex.dispose();
      bump.dispose();
      haloTex.dispose();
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
      haloMat.dispose();
      renderer.dispose();
      if (cvs.parentNode === container) {
        container.removeChild(cvs);
      }
    };
  }, [interactive, hairCount, cameraDistance, autoRotateSpeed]);

  if (webglFailed) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <AppuppanTaadiSeedSVG className="w-20 h-24" glow idSuffix="3d-fallback" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`${interactive ? 'cursor-grab active:cursor-grabbing touch-none' : 'pointer-events-none'} ${className}`}
    />
  );
}
