import React, { useState, useEffect, useRef, useImperativeHandle, forwardRef } from "react";

interface GalacticStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  baseAlpha: number;
  armAngle: number;
  distFromCore: number;
  orbitSpeed: number;
  isBrightBeacon: boolean;
}

interface ClickShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  opacity: number;
  color: string;
}

interface StardustSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
}

export interface SpaceCanvasHandle {
  triggerCosmicBurst: (x: number, y: number) => void;
}

const SpaceCanvasBackground = forwardRef<SpaceCanvasHandle>((_, ref) => {
  const [isMounted, setIsMounted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shockwavesRef = useRef<ClickShockwave[]>([]);
  const sparksRef = useRef<StardustSpark[]>([]);

  // Expose cosmic burst method to parent click events
  useImperativeHandle(ref, () => ({
    triggerCosmicBurst: (x: number, y: number) => {
      // 1. Concentric shockwave rings
      shockwavesRef.current.push(
        {
          x,
          y,
          radius: 0,
          maxRadius: 140,
          opacity: 0.9,
          color: "rgba(0, 245, 255, ",
        },
        {
          x,
          y,
          radius: 0,
          maxRadius: 190,
          opacity: 0.65,
          color: "rgba(236, 72, 153, ",
        }
      );

      // 2. Radiant spark burst
      const sparkCount = 22;
      const palette = ["#00F5FF", "#67E8F9", "#C4B5FD", "#F472B6", "#FDE047", "#FFFFFF"];
      for (let i = 0; i < sparkCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = Math.random() * 4.8 + 1.6;
        sparksRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity,
          size: Math.random() * 2.2 + 0.8,
          alpha: 1.0,
          decay: Math.random() * 0.03 + 0.015,
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }
    },
  }));

  useEffect(() => {
    setIsMounted(true);
    if (typeof window === "undefined") return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    // Invisible Gravitational Singularity (Natural default cursor physics)
    const gravity = {
      x: width / 2,
      y: height / 2,
      targetX: width / 2,
      targetY: height / 2,
      pullRadius: 260,
      absorptionRadius: 16,
    };

    const handleMouseMove = (e: MouseEvent) => {
      gravity.targetX = e.clientX;
      gravity.targetY = e.clientY;
    };

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("resize", handleResize);

    // 850+ Stars structured along the Milky Way galactic belt
    const starCount = 850;
    const stars: GalacticStar[] = [];
    const galaxyPalette = [
      "#FFFFFF", // Pure Stellar White
      "#A5F3FC", // Cyan Spark
      "#67E8F9", // Bright Cyan
      "#C4B5FD", // Lavender Glow
      "#F472B6", // Rose Starlight
      "#FDE047", // Solar Gold
      "#E0E7FF", // Prism Blue
    ];

    for (let i = 0; i < starCount; i++) {
      const armAngle = Math.random() * Math.PI * 2;
      // Exponential distribution toward central diagonal galactic plane
      const distFromCore = Math.pow(Math.random(), 1.5) * (Math.max(width, height) * 0.75);
      const spread = (Math.random() - 0.5) * 180;

      // Diagonal Milky Way spine: Y = X * 0.7 + spread
      const px = width / 2 + Math.cos(armAngle) * distFromCore + spread;
      const py = height / 2 + Math.sin(armAngle) * (distFromCore * 0.45) + spread * 0.6;
      const isBrightBeacon = Math.random() < 0.08;

      stars.push({
        x: px,
        y: py,
        vx: 0,
        vy: 0,
        size: isBrightBeacon ? Math.random() * 2.8 + 1.8 : Math.random() * 1.6 + 0.4,
        color: galaxyPalette[Math.floor(Math.random() * galaxyPalette.length)],
        alpha: Math.random() * 0.7 + 0.3,
        baseAlpha: Math.random() * 0.7 + 0.3,
        armAngle,
        distFromCore,
        orbitSpeed: (0.0004 + Math.random() * 0.0008) * (Math.random() > 0.5 ? 1 : -1),
        isBrightBeacon,
      });
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Smooth mouse follow interpolation
      gravity.x += (gravity.targetX - gravity.x) * 0.12;
      gravity.y += (gravity.targetY - gravity.y) * 0.12;

      // 1. BASE BACKGROUND: Illuminated Deep Cosmic Navy (Luminous celestial vista)
      const baseGrad = ctx.createLinearGradient(0, 0, width, height);
      baseGrad.addColorStop(0, "#0a0f29");
      baseGrad.addColorStop(0.3, "#0d1538");
      baseGrad.addColorStop(0.7, "#14113c");
      baseGrad.addColorStop(1, "#080c21");
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. EXPANSIVE MILKY WAY GALACTIC BAND & NEBULA GAS CLOUDS
      // Layer A: Vibrant Electric Cyan Core Rift
      const cyanRift = ctx.createLinearGradient(0, height * 0.8, width, height * 0.2);
      cyanRift.addColorStop(0, "transparent");
      cyanRift.addColorStop(0.35, "rgba(0, 245, 255, 0.36)");
      cyanRift.addColorStop(0.5, "rgba(103, 232, 249, 0.42)");
      cyanRift.addColorStop(0.65, "rgba(6, 182, 212, 0.32)");
      cyanRift.addColorStop(1, "transparent");
      ctx.fillStyle = cyanRift;
      ctx.fillRect(0, 0, width, height);

      // Layer B: Luminous Violet & Royal Indigo Spiral Cloud
      const violetCloud = ctx.createRadialGradient(
        width * 0.35,
        height * 0.45,
        40,
        width * 0.35,
        height * 0.45,
        width * 0.55
      );
      violetCloud.addColorStop(0, "rgba(139, 92, 246, 0.40)");
      violetCloud.addColorStop(0.45, "rgba(99, 102, 241, 0.28)");
      violetCloud.addColorStop(0.85, "rgba(79, 70, 229, 0.12)");
      violetCloud.addColorStop(1, "transparent");
      ctx.fillStyle = violetCloud;
      ctx.fillRect(0, 0, width, height);

      // Layer C: Ethereal Magenta & Cosmic Rose Interstellar Dust
      const magentaNebula = ctx.createRadialGradient(
        width * 0.72,
        height * 0.58,
        30,
        width * 0.72,
        height * 0.58,
        width * 0.5
      );
      magentaNebula.addColorStop(0, "rgba(236, 72, 153, 0.34)");
      magentaNebula.addColorStop(0.5, "rgba(192, 38, 211, 0.22)");
      magentaNebula.addColorStop(1, "transparent");
      ctx.fillStyle = magentaNebula;
      ctx.fillRect(0, 0, width, height);

      // Layer D: Top-Left Celestial Starlight Radiance
      const starlightRadiance = ctx.createRadialGradient(
        width * 0.15,
        height * 0.2,
        20,
        width * 0.15,
        height * 0.2,
        width * 0.4
      );
      starlightRadiance.addColorStop(0, "rgba(56, 189, 248, 0.35)");
      starlightRadiance.addColorStop(0.6, "rgba(129, 140, 248, 0.18)");
      starlightRadiance.addColorStop(1, "transparent");
      ctx.fillStyle = starlightRadiance;
      ctx.fillRect(0, 0, width, height);

      // 3. Central Portal Soft Vignette (Preserves high-contrast readability of login card)
      const centerPortal = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        0,
        width * 0.5,
        height * 0.5,
        width * 0.54
      );
      centerPortal.addColorStop(0, "rgba(5, 8, 22, 0.28)");
      centerPortal.addColorStop(0.6, "transparent");
      centerPortal.addColorStop(1, "rgba(3, 5, 15, 0.55)");
      ctx.fillStyle = centerPortal;
      ctx.fillRect(0, 0, width, height);

      // 4. Render Stars with Invisible Gravitational Singularity Physics
      const now = Date.now();

      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];

        // Invisible Gravitational Pull & Vortex Swirl
        const dx = gravity.x - star.x;
        const dy = gravity.y - star.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < gravity.pullRadius && dist > 1) {
          const force = (1 - dist / gravity.pullRadius) * 2.8;
          const normX = dx / dist;
          const normY = dy / dist;

          // Inward gravitational suction
          star.vx += normX * force * 0.65;
          star.vy += normY * force * 0.65;

          // Accretion vortex swirl
          star.vx += -normY * force * 0.95;
          star.vy += normX * force * 0.95;

          // Absorption at core: slingshot back to galactic perimeter
          if (dist < gravity.absorptionRadius) {
            star.distFromCore = Math.max(width, height) * 0.55;
            star.armAngle = Math.random() * Math.PI * 2;
            star.x = width / 2 + Math.cos(star.armAngle) * star.distFromCore;
            star.y = height / 2 + Math.sin(star.armAngle) * (star.distFromCore * 0.45);
            star.vx = 0;
            star.vy = 0;
          }
        }

        // Natural cosmic orbit around center
        star.armAngle += star.orbitSpeed;
        const targetX = width / 2 + Math.cos(star.armAngle) * star.distFromCore;
        const targetY = height / 2 + Math.sin(star.armAngle) * (star.distFromCore * 0.45);
        star.vx += (targetX - star.x) * 0.005;
        star.vy += (targetY - star.y) * 0.005;

        // Damping and translation
        star.vx *= 0.93;
        star.vy *= 0.93;
        star.x += star.vx;
        star.y += star.vy;

        // Twinkle
        const twinkle = Math.sin(now * 0.0025 + i) * 0.28;
        const currentAlpha = Math.max(0.2, Math.min(1.0, star.baseAlpha + twinkle));

        // Draw Star / Stellar Beacon
        if (star.isBrightBeacon) {
          // --- BRIGHT STELLAR BEACON (Multi-layer Glow Rings & Cross Flares) ---
          ctx.save();

          // 1. Luminous Radial Glow Ring
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size * 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = star.color;
          ctx.globalAlpha = currentAlpha * 0.32;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // 2. 4-Point Diffraction Cross-Flares
          ctx.beginPath();
          const flareLen = star.size * 3.8;
          ctx.moveTo(star.x - flareLen, star.y);
          ctx.lineTo(star.x + flareLen, star.y);
          ctx.moveTo(star.x, star.y - flareLen);
          ctx.lineTo(star.x, star.y + flareLen);
          ctx.strokeStyle = star.color;
          ctx.globalAlpha = currentAlpha * 0.5;
          ctx.lineWidth = 1.0;
          ctx.stroke();

          // 3. Brilliant Core
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
          ctx.fillStyle = "#FFFFFF";
          ctx.globalAlpha = 1.0;
          ctx.shadowColor = star.color;
          ctx.shadowBlur = 14;
          ctx.fill();

          ctx.restore();
        } else {
          // --- STANDARD STELLAR PARTICLE ---
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
          ctx.fillStyle = star.color;
          ctx.globalAlpha = currentAlpha;
          if (star.size > 1.3) {
            ctx.shadowColor = star.color;
            ctx.shadowBlur = 6;
          }
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1.0;
        }
      }

      // --- RENDER DYNAMIC CLICK SHOCKWAVES ---
      for (let i = shockwavesRef.current.length - 1; i >= 0; i--) {
        const wave = shockwavesRef.current[i];
        wave.radius += 3.8;
        wave.opacity *= 0.95;

        ctx.save();
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `${wave.color}${wave.opacity})`;
        ctx.lineWidth = Math.max(0.6, 2.5 * (1 - wave.radius / wave.maxRadius));
        ctx.stroke();
        ctx.restore();

        if (wave.opacity <= 0.02 || wave.radius >= wave.maxRadius) {
          shockwavesRef.current.splice(i, 1);
        }
      }

      // --- RENDER DYNAMIC CLICK STARDUST SPARKS ---
      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const spark = sparksRef.current[i];
        spark.x += spark.vx;
        spark.y += spark.vy;
        spark.vx *= 0.97;
        spark.vy *= 0.97;
        spark.alpha -= spark.decay;

        ctx.save();
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
        ctx.fillStyle = spark.color;
        ctx.globalAlpha = Math.max(0, spark.alpha);
        ctx.shadowColor = spark.color;
        ctx.shadowBlur = 6;
        ctx.fill();
        ctx.restore();

        if (spark.alpha <= 0) {
          sparksRef.current.splice(i, 1);
        }
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full -z-10 pointer-events-none"
    />
  );
});

export default SpaceCanvasBackground;
