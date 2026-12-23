"use client";

import React, { useRef, useEffect, useSyncExternalStore } from "react";

interface ParticleTextProps {
  text: string;
}

class Particle {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  size: number;
  density: number;
  color: string;

  constructor(x: number, y: number, color: string, size = Math.random() * 1.35 + 0.5) {
    this.x = x;
    this.y = y;
    this.baseX = x;
    this.baseY = y;
    this.size = size;
    this.density = Math.random() * 24 + 4;
    this.color = color;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  }

  update(mouse: { x: number; y: number; radius: number }) {
    const dx = mouse.x - this.x;
    const dy = mouse.y - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance === 0) return;

    if (distance < mouse.radius) {
      const forceDirectionX = dx / distance;
      const forceDirectionY = dy / distance;
      const force = (mouse.radius - distance) / mouse.radius;
      this.x -= forceDirectionX * force * this.density;
      this.y -= forceDirectionY * force * this.density;
    } else {
      if (this.x !== this.baseX) {
        this.x -= (this.x - this.baseX) / 10;
      }
      if (this.y !== this.baseY) {
        this.y -= (this.y - this.baseY) / 10;
      }
    }
  }
}

function resolveColorRgb(el: HTMLElement, cssVar: string, fallback: [number, number, number]): [number, number, number] {
  const probe = document.createElement("span");
  probe.style.color = `var(${cssVar})`;
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  el.appendChild(probe);
  const raw = getComputedStyle(probe).color;
  el.removeChild(probe);

  // Use a 1x1 canvas so oklch()/color()/hsl() all convert cleanly to sRGB bytes
  const conv = document.createElement("canvas");
  conv.width = 1;
  conv.height = 1;
  const cctx = conv.getContext("2d");
  if (!cctx) return fallback;
  cctx.fillStyle = raw;
  cctx.fillRect(0, 0, 1, 1);
  const data = cctx.getImageData(0, 0, 1, 1).data;
  if (data[3] === 0) return fallback;
  return [data[0], data[1], data[2]];
}

export function ParticleText({ text }: ParticleTextProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isMobile = useSyncExternalStore(
    (onStoreChange) => {
      const mql = window.matchMedia("(max-width: 767px)");
      mql.addEventListener("change", onStoreChange);
      return () => mql.removeEventListener("change", onStoreChange);
    },
    () => window.innerWidth < 768,
    () => false
  );

  useEffect(() => {
    if (isMobile) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    let cancelled = false;
    let inView = true;
    let particlesArray: Particle[] = [];
    let animationFrameId = 0;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const mouse = {
      x: -1000,
      y: -1000,
      radius: 110,
    };

    const drawFrame = () => {
      const width = canvas.width / 2;
      const height = canvas.height / 2;
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < particlesArray.length; i++) {
        particlesArray[i].draw(ctx);
        if (!reducedMotion) {
          particlesArray[i].update(mouse);
        }
      }
    };

    const init = () => {
      particlesArray = [];
      const width = canvas.width / 2;
      const height = canvas.height / 2;
      if (width <= 0 || height <= 0) return;

      const isDark = document.documentElement.classList.contains("dark");
      const fg = resolveColorRgb(container, "--foreground", isDark ? [237, 242, 250] : [15, 30, 54]);
      const primary = resolveColorRgb(container, "--primary", isDark ? [90, 140, 224] : [27, 69, 140]);
      const muted = resolveColorRgb(container, "--muted-foreground", isDark ? [142, 163, 193] : [82, 100, 127]);

      ctx.clearRect(0, 0, width, height);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      let fontSize = 200;
      const padding = width * 0.08;
      const maxTextWidth = width - padding * 2;
      const maxTextHeight = height * 0.78;

      const computedFont = getComputedStyle(document.body).fontFamily;
      const fontFamily = computedFont || "Plus Jakarta Sans, system-ui, sans-serif";

      ctx.font = `800 ${fontSize}px ${fontFamily}`;
      let textMetrics = ctx.measureText(text);
      let textHeight = textMetrics.actualBoundingBoxAscent + textMetrics.actualBoundingBoxDescent;

      while ((textMetrics.width > maxTextWidth || textHeight > maxTextHeight) && fontSize > 12) {
        fontSize -= 2;
        ctx.font = `800 ${fontSize}px ${fontFamily}`;
        textMetrics = ctx.measureText(text);
        textHeight = textMetrics.actualBoundingBoxAscent + textMetrics.actualBoundingBoxDescent;
      }

      // Subtle brand-harmonized tonal sweep (theme-aware, calm monochrome feel)
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, `rgb(${fg[0]}, ${fg[1]}, ${fg[2]})`);
      gradient.addColorStop(0.5, `rgb(${primary[0]}, ${primary[1]}, ${primary[2]})`);
      gradient.addColorStop(1, `rgb(${fg[0]}, ${fg[1]}, ${fg[2]})`);

      ctx.fillStyle = gradient;
      ctx.fillText(text, width / 2, height / 2);

      const textCoordinates = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const step = 8;

      for (let y = 0, y2 = textCoordinates.height; y < y2; y += step) {
        for (let x = 0, x2 = textCoordinates.width; x < x2; x += step) {
          const idx = y * 4 * textCoordinates.width + x * 4;
          if (textCoordinates.data[idx + 3] > 128) {
            const r = textCoordinates.data[idx];
            const g = textCoordinates.data[idx + 1];
            const b = textCoordinates.data[idx + 2];
            const alpha = isDark ? 0.72 : 0.78;
            particlesArray.push(new Particle(x / 2, y / 2, `rgba(${r},${g},${b},${alpha})`));
          }
        }
      }

      // Restrained monochrome ambient dust for subtle depth
      const numDust = 80;
      const dustAlpha = isDark ? 0.1 : 0.09;
      for (let i = 0; i < numDust; i++) {
        const px = Math.random() * width;
        const py = Math.random() * height;
        particlesArray.push(
          new Particle(
            px,
            py,
            `rgba(${muted[0]},${muted[1]},${muted[2]},${dustAlpha})`,
            Math.random() * 1.1 + 0.4
          )
        );
      }

      drawFrame();
    };

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      canvas.width = Math.round(rect.width * 2);
      canvas.height = Math.round(rect.height * 2);
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.scale(2, 2);
      init();
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };

    const handleMouseLeave = () => {
      mouse.x = -1000;
      mouse.y = -1000;
    };

    const loop = () => {
      if (cancelled || reducedMotion) return;
      if (inView) {
        drawFrame();
      }
      animationFrameId = requestAnimationFrame(loop);
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    const themeObserver = new MutationObserver(() => {
      if (!cancelled) init();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme-preset"],
    });

    document.fonts.ready.then(() => {
      if (cancelled) return;
      handleResize();
      if (!reducedMotion) {
        loop();
      }
    });

    window.addEventListener("resize", handleResize);
    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      cancelled = true;
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      canvas.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("mouseleave", handleMouseLeave);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [text, isMobile]);

  if (isMobile) {
    return (
      <h2
        className="font-extrabold leading-none tracking-tighter bg-gradient-to-r from-foreground via-primary to-foreground bg-clip-text text-transparent"
        style={{ fontSize: "clamp(3.25rem, 13vw, 7rem)" }}
      >
        {text}
      </h2>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full max-w-[1200px] h-[150px] md:h-[220px] lg:h-[300px] mx-auto relative flex items-center justify-center"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full cursor-default z-10"
        style={{ touchAction: "none" }}
      />
      <span className="sr-only">{text}</span>
    </div>
  );
}
