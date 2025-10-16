"use client";

import { useEffect, useRef, useState } from "react";

type GameState = "idle" | "running" | "gameover";

type Pipe = {
  x: number;
  gapY: number;
  width: number;
  gapHeight: number;
  passed: boolean;
};

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const requestRef = useRef<number | null>(null);
  const lastSpawnRef = useRef<number>(0);
  const [state, setState] = useState<GameState>("idle");
  const [score, setScore] = useState<number>(0);
  const [best, setBest] = useState<number>(0);

  // Bird physics
  const birdYRef = useRef<number>(0);
  const birdVYRef = useRef<number>(0);

  // Pipes
  const pipesRef = useRef<Pipe[]>([]);

  // Timing
  const lastTimeRef = useRef<number>(0);

  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

  const resetGame = (canvas: HTMLCanvasElement) => {
    const height = canvas.height / dpr;
    birdYRef.current = height * 0.5;
    birdVYRef.current = 0;
    pipesRef.current = [];
    setScore(0);
    setState("idle");
  };

  const flap = () => {
    birdVYRef.current = -8; // flap impulse
  };

  // Input handlers
  useEffect(() => {
    const handlePointer = () => {
      if (state === "idle") {
        setState("running");
      }
      if (state !== "gameover") flap();
      if (state === "gameover") setState("idle");
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        handlePointer();
      }
      if (state === "gameover" && (e.code === "Enter" || e.code === "KeyR")) {
        setState("idle");
      }
    };
    window.addEventListener("pointerdown", handlePointer);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("pointerdown", handlePointer);
      window.removeEventListener("keydown", handleKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Load best score
  useEffect(() => {
    try {
      const b = Number(localStorage.getItem("best") || "0");
      if (!Number.isNaN(b)) setBest(b);
    } catch {}
  }, []);

  // Resize canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const width = Math.min(window.innerWidth, 700);
      const height = Math.min(window.innerHeight, 1000);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      resetGame(canvas);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dpr]);

  // Game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    const gravity = 0.45 * dpr;
    const pipeSpeed = 2.2 * dpr;
    const pipeWidth = 80 * dpr;
    const baseGap = 160 * dpr;
    const minGap = 130 * dpr;
    const spawnInterval = 1500; // ms

    const birdX = Math.floor((canvas.width / dpr) * 0.25) * dpr;
    const birdRadius = 14 * dpr;

    const drawBackground = () => {
      // Sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, "#7ec8ff");
      skyGrad.addColorStop(1, "#d0f4ff");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Ground
      const groundHeight = 100 * dpr;
      ctx.fillStyle = "#DEB887";
      ctx.fillRect(0, height - groundHeight, width, groundHeight);

      // Grass
      ctx.fillStyle = "#6ab04c";
      ctx.fillRect(0, height - groundHeight, width, 16 * dpr);
    };

    const drawText = (text: string, y: number, size = 28, color = "#222") => {
      ctx.fillStyle = color;
      ctx.font = `${Math.round(size * dpr)}px system-ui, -apple-system, Segoe UI, Roboto`;
      ctx.textAlign = "center";
      ctx.fillText(text, width / 2, y * dpr);
    };

    const collide = (pipe: Pipe) => {
      const bx = birdX;
      const by = birdYRef.current * dpr;
      const r = birdRadius;
      const topPipeBottom = pipe.gapY * dpr - pipe.gapHeight / 2;
      const bottomPipeTop = pipe.gapY * dpr + pipe.gapHeight / 2;

      // Pipe rectangles
      const inX = bx + r > pipe.x && bx - r < pipe.x + pipe.width;
      const hitTop = inX && by - r < topPipeBottom;
      const hitBottom = inX && by + r > bottomPipeTop;
      return hitTop || hitBottom || by + r >= height - 100 * dpr || by - r <= 0;
    };

    const loop = (time: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = time;
      const dt = Math.min(32, time - lastTimeRef.current);
      lastTimeRef.current = time;

      drawBackground();

      // Update when running
      if (state === "running") {
        // Bird physics
        birdVYRef.current += gravity * (dt / 16.67);
        birdYRef.current += (birdVYRef.current / dpr) * (dt / 16.67);

        // Spawn pipes
        if (time - lastSpawnRef.current > spawnInterval) {
          lastSpawnRef.current = time;
          const variance = Math.random() * 120 * dpr - 60 * dpr;
          const gapHeight = Math.max(minGap, baseGap - Math.min(60 * dpr, score * 2 * dpr));
          const gapY = height / (2 * dpr) + variance / dpr; // store in CSS px units
          pipesRef.current.push({
            x: width + pipeWidth,
            gapY,
            width: pipeWidth,
            gapHeight,
            passed: false,
          });
        }

        // Move pipes and score
        pipesRef.current.forEach((p) => (p.x -= pipeSpeed * (dt / 16.67)));
        // Remove off-screen
        pipesRef.current = pipesRef.current.filter((p) => p.x + p.width > -10 * dpr);

        // Scoring
        pipesRef.current.forEach((p) => {
          if (!p.passed && p.x + p.width < birdX) {
            p.passed = true;
            setScore((s) => s + 1);
          }
        });

        // Collisions
        for (const p of pipesRef.current) {
          if (collide(p)) {
            setState("gameover");
            try {
              setBest((prev) => {
                const next = Math.max(prev, score);
                localStorage.setItem("best", String(next));
                return next;
              });
            } catch {}
            break;
          }
        }
      } else if (state === "idle") {
        // gentle bobbing
        birdYRef.current += Math.sin(time / 500) * 0.15;
      }

      // Draw pipes
      ctx.fillStyle = "#2ecc71";
      pipesRef.current.forEach((p) => {
        const gapCenter = p.gapY * dpr;
        const topBottom = gapCenter - p.gapHeight / 2;
        const bottomTop = gapCenter + p.gapHeight / 2;

        // Top pipe
        ctx.fillRect(p.x, 0, p.width, Math.max(0, topBottom));
        // Bottom pipe
        ctx.fillRect(p.x, bottomTop, p.width, Math.max(0, height - bottomTop - 100 * dpr));

        // Pipe lips
        ctx.fillStyle = "#27ae60";
        ctx.fillRect(p.x - 6 * dpr, Math.max(0, topBottom) - 18 * dpr, p.width + 12 * dpr, 18 * dpr);
        ctx.fillRect(p.x - 6 * dpr, bottomTop, p.width + 12 * dpr, 18 * dpr);
        ctx.fillStyle = "#2ecc71";
      });

      // Draw bird
      const by = birdYRef.current * dpr;
      ctx.save();
      ctx.translate(birdX, by);
      const angle = Math.max(-0.35, Math.min(0.8, birdVYRef.current / (12 * dpr)));
      ctx.rotate(angle);
      ctx.fillStyle = "#f1c40f";
      ctx.beginPath();
      ctx.arc(0, 0, birdRadius, 0, Math.PI * 2);
      ctx.fill();
      // Eye
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(4 * dpr, -4 * dpr, 5 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2c3e50";
      ctx.beginPath();
      ctx.arc(5.5 * dpr, -4 * dpr, 2 * dpr, 0, Math.PI * 2);
      ctx.fill();
      // Beak
      ctx.fillStyle = "#e67e22";
      ctx.beginPath();
      ctx.moveTo(birdRadius, 0);
      ctx.lineTo(birdRadius + 10 * dpr, 4 * dpr);
      ctx.lineTo(birdRadius, 8 * dpr);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // UI
      drawText(`${score}`, 56, 36, "#111");
      drawText(`Best ${best}`, 88, 16, "#333");

      if (state === "idle") {
        drawText("Flappy Bird", (canvas.height / dpr) * 0.32, 34, "#1b1b1b");
        drawText("Tap or press Space to start", (canvas.height / dpr) * 0.38, 18, "#222");
      }
      if (state === "gameover") {
        drawText("Game Over", (canvas.height / dpr) * 0.35, 34, "#c0392b");
        drawText("Tap to retry", (canvas.height / dpr) * 0.40, 18, "#222");
      }

      requestRef.current = requestAnimationFrame(loop);
    };

    requestRef.current = requestAnimationFrame(loop);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, dpr, score]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <canvas ref={canvasRef} className="rounded-xl shadow-2xl bg-cyan-100 touch-none select-none" />
    </div>
  );
}
