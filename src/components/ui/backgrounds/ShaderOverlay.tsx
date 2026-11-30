// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { Color, Mesh, Program, Renderer, Triangle } from "ogl";
import { useEffect, useRef } from "react";
import { OVERLAY_SHADERS, type OverlayShaderId } from "./overlayShaders";
import { runRafLoopWhileVisible } from "./rafLoop";

const VERT = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

type Props = {
  effect: OverlayShaderId;
  /** Three colours (any CSS hex), dark to light works best. */
  colors: [string, string, string];
  opacity: number;
  speed?: number;
};

/**
 * One full-window overlay effect drawn by a fragment shader from
 * `overlayShaders.ts`. Same contract as Aurora/Particles/Threads: a fixed,
 * click-through layer at the top of the stack, premultiplied alpha, a rAF
 * loop that stops while the window is hidden (`rafLoop`). Soft effects
 * render at a fraction of the window's resolution, which is invisible in a
 * blurred cloud and a large saving on a 4K screen.
 */
export function ShaderOverlay({ effect, colors, opacity, speed = 1 }: Props) {
  const ctnRef = useRef<HTMLDivElement>(null);
  // Latest colours/speed for the loop, which is built once per effect.
  // Written after commit: render can be discarded.
  const liveRef = useRef({ colors, speed });
  useEffect(() => {
    liveRef.current = { colors, speed };
  }, [colors, speed]);

  useEffect(() => {
    const ctn = ctnRef.current;
    if (!ctn) return;
    const shader = OVERLAY_SHADERS[effect];

    const renderer = new Renderer({
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      dpr: shader.resolution,
    });
    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    Object.assign((gl.canvas as HTMLCanvasElement).style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
      backgroundColor: "transparent",
    });

    const geometry = new Triangle(gl);
    if ((geometry.attributes as Record<string, unknown>).uv) {
      delete (geometry.attributes as Record<string, unknown>).uv;
    }
    const toRgb = (hex: string) => {
      const c = new Color(hex);
      return [c.r, c.g, c.b];
    };
    const program = new Program(gl, {
      vertex: VERT,
      fragment: shader.frag,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: [1, 1] },
        uColors: { value: colors.map(toRgb) },
      },
    });
    const uniforms = program.uniforms as Record<string, { value: unknown }>;
    const mesh = new Mesh(gl, { geometry, program });
    ctn.appendChild(gl.canvas);

    const resize = () => {
      const w = ctn.offsetWidth;
      const h = ctn.offsetHeight;
      renderer.setSize(w, h);
      // The shader works in drawing-buffer pixels (gl_FragCoord).
      uniforms.uResolution.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    };
    window.addEventListener("resize", resize);
    resize();

    const stopLoop = runRafLoopWhileVisible((t) => {
      const live = liveRef.current;
      uniforms.uTime.value = t * 0.001 * live.speed;
      uniforms.uColors.value = live.colors.map(toRgb);
      renderer.render({ scene: mesh });
    });

    return () => {
      stopLoop();
      window.removeEventListener("resize", resize);
      if (gl.canvas.parentNode === ctn) ctn.removeChild(gl.canvas);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
    // Colours and speed flow through liveRef; only a new effect rebuilds.
    // react-doctor-disable-next-line react-doctor/exhaustive-deps -- colors/speed are read live from liveRef
  }, [effect]);

  return (
    <div
      aria-hidden
      ref={ctnRef}
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        opacity,
        transition: "opacity 200ms ease-out",
        zIndex: 2147483646,
      }}
    />
  );
}
