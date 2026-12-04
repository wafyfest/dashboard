'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronDown } from 'lucide-react';
import { CanyonBackgroundLayers, CanyonForegroundCliffs } from './CanyonWorld';
import { BoyCharacter, BoyRefs } from './BoyCharacter';
import { VintageCar, CarRefs } from './VintageCar';
import { GlowingSeed } from './GlowingSeed';

gsap.registerPlugin(ScrollTrigger);

/**
 * 60fps Scroll-Driven Movie Stage using our custom vector canyon world (1200x3200):
 * - Opens in twilight dusk -> Sun rises behind the mountain & illuminates the canyon
 * - Boy runs in from top-right mountain edge trying to catch the Appuppan Taadi
 * - Crows fly across the sky
 * - Camera tracks the Boy & Appuppan Taadi so both stay cleanly framed while scrolling:
 *   1. Jump 1: Top-Right Cliff -> Upper-Left Cliff (lands & turns right)
 *   2. Jump 2: Upper-Left Cliff -> Mid-Right Cliff (lands & turns left)
 *   3. Vintage Blue Car drives left-to-right across the road & exits; Boy jumps onto the Road
 *   4. Jump 4: Road -> Ground Meadow, catches the Appuppan Taadi & smiles!
 */
export function ScrollMovieStage() {
  const trackRef = useRef<HTMLDivElement>(null);
  const worldCameraRef = useRef<HTMLDivElement>(null);
  const worldSvgRef = useRef<SVGSVGElement>(null);

  const duskOverlayRef = useRef<HTMLDivElement>(null);
  const sunRef = useRef<SVGGElement>(null);
  const haloRef = useRef<SVGGElement>(null);
  const cloudsRef = useRef<SVGGElement>(null);
  const birdsRef = useRef<SVGGElement>(null);
  const heroTitleRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const finaleCardRef = useRef<HTMLDivElement>(null);
  const celebrationGlowRef = useRef<SVGCircleElement>(null);

  const seedRef = useRef<SVGGElement>(null);
  const boyRefs: BoyRefs = {
    rootRef: useRef<SVGGElement>(null),
    flipRef: useRef<SVGGElement>(null),
    leftArmRef: useRef<SVGGElement>(null),
    rightArmRef: useRef<SVGGElement>(null),
    leftLegRef: useRef<SVGGElement>(null),
    rightLegRef: useRef<SVGGElement>(null),
    mouthReachRef: useRef<SVGPathElement>(null),
    mouthSmileRef: useRef<SVGPathElement>(null),
  };

  const carRefs: CarRefs = {
    rootRef: useRef<SVGGElement>(null),
    wheelFrontRef: useRef<SVGGElement>(null),
    wheelRearRef: useRef<SVGGElement>(null),
    dustRef: useRef<SVGGElement>(null),
  };

  useEffect(() => {
    const ctx = gsap.context(() => {
      const updateCameraToBoy = () => {
        const svgEl = worldSvgRef.current;
        const camEl = worldCameraRef.current;
        const boyEl = boyRefs.rootRef.current;
        if (!svgEl || !camEl || !boyEl) return;

        const worldH = svgEl.getBoundingClientRect().height;
        const vh = window.innerHeight;
        const maxPan = Math.max(0, worldH - vh);
        const boySvgY = Number(gsap.getProperty(boyEl, 'y')) || 488;
        const boyPxY = (boySvgY / 3200) * worldH;

        // Lock camera smoothly to keep Boy & Appuppan Taadi comfortably inside viewport
        const targetY = -Math.max(0, Math.min(maxPan, boyPxY - vh * 0.56));
        gsap.set(camEl, { y: targetY });
      };

      // ─── 1. Initial Positions (Twilight before Sunrise) ─────────────────
      gsap.set(duskOverlayRef.current, { opacity: 0.82 });
      gsap.set(sunRef.current, { y: 380, opacity: 0.25, scale: 0.85, svgOrigin: '715 645' });
      gsap.set(haloRef.current, { opacity: 0.15, scale: 0.9, svgOrigin: '430 480' });
      gsap.set(heroTitleRef.current, { opacity: 0, y: 20 });
      gsap.set(finaleCardRef.current, { opacity: 0, y: 24, pointerEvents: 'none' });

      gsap.set(boyRefs.rootRef.current, { x: 1210, y: 488, rotation: 0 });
      gsap.set(boyRefs.flipRef.current, { scaleX: 1, scaleY: 1 });
      gsap.set(seedRef.current, { x: 915, y: 410, rotation: -8 });
      gsap.set(carRefs.rootRef.current, { x: -240, y: 2158, rotation: 2 });

      updateCameraToBoy();

      // ─── 2. Opening Sunrise & Boy Entry (Auto-plays on load) ─────────────
      const introTl = gsap.timeline({ defaults: { ease: 'power3.out' } });

      introTl
        .to(sunRef.current, { y: 0, opacity: 1, scale: 1, duration: 1.85 }, 0)
        .to(haloRef.current, { opacity: 1, scale: 1, duration: 2.0 }, 0.1)
        .to(duskOverlayRef.current, { opacity: 0, duration: 1.75, ease: 'power2.inOut' }, 0.15)
        .to(boyRefs.rootRef.current, { x: 995, y: 488, duration: 1.55, ease: 'power2.out' }, 0.25)
        .fromTo(
          boyRefs.leftLegRef.current,
          { rotation: -26 },
          { rotation: 20, duration: 0.22, repeat: 5, yoyo: true, ease: 'sine.inOut' },
          0.25
        )
        .fromTo(
          boyRefs.rightLegRef.current,
          { rotation: 24 },
          { rotation: -20, duration: 0.22, repeat: 5, yoyo: true, ease: 'sine.inOut' },
          0.25
        )
        .fromTo(
          boyRefs.leftArmRef.current,
          { rotation: -14 },
          { rotation: 16, duration: 0.22, repeat: 5, yoyo: true, ease: 'sine.inOut' },
          0.25
        )
        .fromTo(
          boyRefs.rightArmRef.current,
          { rotation: 16 },
          { rotation: -14, duration: 0.22, repeat: 5, yoyo: true, ease: 'sine.inOut' },
          0.25
        )
        .to(
          [boyRefs.leftLegRef.current, boyRefs.rightLegRef.current, boyRefs.leftArmRef.current, boyRefs.rightArmRef.current],
          { rotation: 0, duration: 0.25 },
          1.6
        )
        .to(heroTitleRef.current, { opacity: 1, y: 0, duration: 1.1 }, 0.75);

      // Crows flying smoothly across the sky
      gsap.to(birdsRef.current, {
        x: -360,
        y: -75,
        duration: 14,
        repeat: -1,
        ease: 'none',
      });

      // ─── 3. Master Scroll-Driven Movie Timeline ──────────────────────────
      const movieTl = gsap.timeline({
        scrollTrigger: {
          trigger: trackRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.5,
          invalidateOnRefresh: true,
          onRefresh: updateCameraToBoy,
        },
        onUpdate: updateCameraToBoy,
      });

      movieTl.to([heroTitleRef.current, scrollHintRef.current], { opacity: 0, y: -20, duration: 6 }, 0);
      movieTl.to(cloudsRef.current, { y: 180, ease: 'none', duration: 100 }, 0);

      // ── ACT 1 (0 -> 24): Seed floats down-left; Boy jumps Cliff 1 -> Cliff 2 ──
      movieTl
        .to(seedRef.current, { x: 700, y: 650, rotation: 14, duration: 12, ease: 'sine.inOut' }, 1)
        .to(seedRef.current, { x: 540, y: 920, rotation: -10, duration: 12, ease: 'sine.inOut' }, 13)

        .to(boyRefs.rootRef.current, { x: 965, y: 492, duration: 2, ease: 'power1.in' }, 3)
        .to(boyRefs.rootRef.current, { x: 620, duration: 10, ease: 'none' }, 5)
        .to(boyRefs.rootRef.current, { y: 490, rotation: -12, duration: 6, ease: 'power2.out' }, 5)
        .to(boyRefs.leftArmRef.current, { rotation: -22, duration: 6 }, 5)
        .to(boyRefs.rightArmRef.current, { rotation: 22, duration: 6 }, 5)
        .to(boyRefs.leftLegRef.current, { rotation: 24, duration: 6 }, 5)
        .to(boyRefs.rightLegRef.current, { rotation: -22, duration: 6 }, 5)
        .to(boyRefs.rootRef.current, { x: 275, duration: 10, ease: 'none' }, 15)
        .to(boyRefs.rootRef.current, { y: 1015, rotation: 0, duration: 13, ease: 'power2.in' }, 11)
        .to(
          [boyRefs.leftArmRef.current, boyRefs.rightArmRef.current, boyRefs.leftLegRef.current, boyRefs.rightLegRef.current],
          { rotation: 0, duration: 4 },
          22
        );

      // ── ACT 2 (25 -> 48): Turn Right on Left Cliff & Jump to Mid-Right Cliff ──
      movieTl
        .to(boyRefs.flipRef.current, { scaleX: -1, duration: 4, ease: 'power2.inOut' }, 25)
        .to(seedRef.current, { x: 690, y: 1410, rotation: 16, duration: 19, ease: 'sine.inOut' }, 28)

        .to(boyRefs.rootRef.current, { x: 590, duration: 9, ease: 'none' }, 30)
        .to(boyRefs.rootRef.current, { y: 980, rotation: 12, duration: 6, ease: 'power2.out' }, 30)
        .to(boyRefs.leftArmRef.current, { rotation: -22, duration: 6 }, 30)
        .to(boyRefs.rightArmRef.current, { rotation: 22, duration: 6 }, 30)
        .to(boyRefs.leftLegRef.current, { rotation: 22, duration: 6 }, 30)
        .to(boyRefs.rightLegRef.current, { rotation: -22, duration: 6 }, 30)
        .to(boyRefs.rootRef.current, { x: 905, duration: 9, ease: 'none' }, 39)
        .to(boyRefs.rootRef.current, { y: 1518, rotation: 0, duration: 12, ease: 'power2.in' }, 36)
        .to(
          [boyRefs.leftArmRef.current, boyRefs.rightArmRef.current, boyRefs.leftLegRef.current, boyRefs.rightLegRef.current],
          { rotation: 0, duration: 4 },
          46
        );

      // ── ACT 3 (48 -> 76): Turn Left, Boy Jumps to Road, Vintage Car Drives Left-to-Right & Exits ──
      movieTl
        .to(boyRefs.flipRef.current, { scaleX: 1, duration: 4, ease: 'power2.inOut' }, 48)
        .to(seedRef.current, { x: 540, y: 2050, rotation: -12, duration: 24, ease: 'sine.inOut' }, 48)

        // Boy jumps from Mid-Right Cliff (905, 1518) down onto the Mountain Road (610, 2165)
        // Camera follows him down so the entire road is centered in view before the car enters!
        .to(boyRefs.rootRef.current, { x: 755, duration: 5, ease: 'none' }, 51)
        .to(boyRefs.rootRef.current, { y: 1475, rotation: -12, duration: 4, ease: 'power2.out' }, 51)
        .to(boyRefs.leftArmRef.current, { rotation: -22, duration: 4 }, 51)
        .to(boyRefs.rightArmRef.current, { rotation: 22, duration: 4 }, 51)
        .to(boyRefs.leftLegRef.current, { rotation: 22, duration: 4 }, 51)
        .to(boyRefs.rightLegRef.current, { rotation: -20, duration: 4 }, 51)
        .to(boyRefs.rootRef.current, { x: 610, duration: 6, ease: 'none' }, 56)
        .to(boyRefs.rootRef.current, { y: 2165, rotation: 0, duration: 7, ease: 'power2.in' }, 55)
        .to(
          [boyRefs.leftArmRef.current, boyRefs.rightArmRef.current, boyRefs.leftLegRef.current, boyRefs.rightLegRef.current],
          { rotation: 0, duration: 3 },
          61
        )

        // Now with the Road centered on screen, Vintage Blue Car drives left (-240) -> right (1460) and exits!
        .to(carRefs.rootRef.current, { x: 1460, y: 2212, rotation: 3.5, duration: 17, ease: 'power1.inOut' }, 59)
        .to(
          [carRefs.wheelFrontRef.current, carRefs.wheelRearRef.current],
          { rotation: 1080, transformOrigin: '50% 50%', duration: 17, ease: 'none' },
          59
        )
        .fromTo(carRefs.dustRef.current, { scale: 0.7, opacity: 0.9 }, { scale: 1.35, opacity: 0, duration: 17 }, 59);

      // ── ACT 4 & 5 (76 -> 100): Jump from Road to Ground Meadow, Catch Seed & Smile! ──
      movieTl
        .to(seedRef.current, { x: 534, y: 2746, rotation: 4, duration: 17, ease: 'power1.inOut' }, 76)

        .to(boyRefs.rootRef.current, { x: 588, duration: 6, ease: 'none' }, 77)
        .to(boyRefs.rootRef.current, { y: 2110, rotation: -10, duration: 5, ease: 'power2.out' }, 77)
        .to(boyRefs.leftArmRef.current, { rotation: -22, duration: 5 }, 77)
        .to(boyRefs.rightArmRef.current, { rotation: 22, duration: 5 }, 77)
        .to(boyRefs.leftLegRef.current, { rotation: 22, duration: 5 }, 77)
        .to(boyRefs.rightLegRef.current, { rotation: -18, duration: 5 }, 77)
        .to(boyRefs.rootRef.current, { x: 565, duration: 8, ease: 'none' }, 83)
        .to(boyRefs.rootRef.current, { y: 2815, rotation: 0, duration: 10, ease: 'power2.in' }, 82)
        .to([boyRefs.leftLegRef.current, boyRefs.rightLegRef.current], { rotation: 0, duration: 3 }, 90)

        .to(boyRefs.leftArmRef.current, { rotation: 10, duration: 4 }, 91)
        .to(boyRefs.rightArmRef.current, { rotation: -14, duration: 4 }, 91)
        .to(boyRefs.mouthReachRef.current, { opacity: 0, duration: 2 }, 92)
        .to(boyRefs.mouthSmileRef.current, { opacity: 1, duration: 3 }, 92)
        .to(celebrationGlowRef.current, { opacity: 0.78, scale: 1.25, svgOrigin: '560 2750', duration: 7 }, 92)
        .to(finaleCardRef.current, { opacity: 1, y: 0, duration: 6 }, 94);
    }, trackRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={trackRef} className="relative h-[520vh] w-full bg-[#091815]">
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <div
          ref={worldCameraRef}
          className="relative w-full will-change-transform"
          style={{ willChange: 'transform' }}
        >
          <svg
            ref={worldSvgRef}
            viewBox="0 0 1200 3200"
            preserveAspectRatio="xMidYMin meet"
            className="relative left-1/2 -translate-x-1/2 w-[142vw] sm:w-[115vw] md:w-full h-auto max-w-none block select-none"
          >
            <CanyonBackgroundLayers
              sunRef={sunRef}
              haloRef={haloRef}
              cloudsRef={cloudsRef}
              birdsRef={birdsRef}
            />
            <CanyonForegroundCliffs
              celebrationGlowRef={celebrationGlowRef}
              carSlot={<VintageCar refs={carRefs} />}
              seedSlot={<GlowingSeed seedRef={seedRef} />}
              boySlot={<BoyCharacter refs={boyRefs} />}
            />
          </svg>
        </div>

        {/* Opening Twilight Dusk Veil */}
        <div
          ref={duskOverlayRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#061216] via-[#0B1D1B] to-[#081512]"
        />

        {/* Hand-Lettered Hero Title */}
        <div
          ref={heroTitleRef}
          className="pointer-events-none absolute top-[20vh] sm:top-[22vh] left-[6vw] sm:left-[12vw] z-20 max-w-md"
        >
          <p className="font-malayalam text-sm sm:text-base font-semibold text-[#FFF8E7]/90 tracking-wide drop-shadow-[0_2px_8px_rgba(12,35,30,0.45)] mb-1">
            ഇസ്ലാം: ലളിതം സുന്ദരം
          </p>
          <h1 className="font-hand text-5xl sm:text-7xl md:text-8xl font-bold text-[#FFFDF5] leading-[0.9] drop-shadow-[0_4px_18px_rgba(14,35,28,0.38)]">
            Wafy Arts
            <span className="block pl-8 sm:pl-14 text-4xl sm:text-6xl text-[#FFE17D]">
              Fest 2026
            </span>
          </h1>
        </div>

        {/* Scroll Cue */}
        <div
          ref={scrollHintRef}
          className="pointer-events-none absolute bottom-7 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 text-[#FFFDF5]/90 drop-shadow"
        >
          <span className="font-hand text-xl sm:text-2xl tracking-wide">
            Scroll to follow the Appuppan Taadi
          </span>
          <ChevronDown className="w-5 h-5 animate-bounce text-[#FFE17D]" />
        </div>

        {/* Poetic Finale Caption */}
        <div
          ref={finaleCardRef}
          className="pointer-events-none absolute bottom-8 left-1/2 -translate-x-1/2 z-20 text-center px-4"
        >
          <p className="font-malayalam text-sm sm:text-base font-semibold text-[#FFE17D] drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
            ഇസ്ലാം: ലളിതം സുന്ദരം
          </p>
          <p className="font-hand text-3xl sm:text-5xl font-bold text-[#FFFDF5] drop-shadow-[0_4px_14px_rgba(0,0,0,0.6)]">
            Wafy State Arts Fest 2026
          </p>
        </div>
      </div>
    </div>
  );
}
