import { useEffect, useLayoutEffect, useRef } from "react";
import type { Pose } from "./character";
import type { Look } from "./look";
import { paintPortrait, paintPortraitEyes, PORTRAIT_FRAME } from "./sprite";

const FACE = { x: 8, y: 2, edge: 80 };
const BODY = { x: 0, y: 0, edge: PORTRAIT_FRAME };

export function DogPortrait({
  look,
  pose = "stand",
  view = "body",
  size,
  label,
  animate = false,
}: {
  look: Look;
  pose?: Pose;
  view?: "body" | "face";
  size?: number;
  label?: string;
  animate?: boolean;
}) {
  const portrait = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const eyes = useRef<HTMLCanvasElement>(null);
  const crop = view === "face" ? FACE : BODY;
  const drawnPose = view === "face" && pose === "stand" ? "sit" : pose;
  const moves = animate && pose !== "sleep" && look.accessory !== "sunglasses";
  const density = view === "body" && (size === undefined || size > PORTRAIT_FRAME) ? 2 : 1;
  const resolution = density * crop.edge;
  useLayoutEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    paintPortrait(context, look, drawnPose, crop, density, moves);
    const eyeContext = eyes.current?.getContext("2d");
    if (moves && eyeContext) paintPortraitEyes(eyeContext, look, crop, density);
  }, [look, drawnPose, moves, crop, density]);

  useEffect(() => {
    const element = portrait.current;
    if (!moves || !element) return;
    let inView = typeof IntersectionObserver === "undefined";
    const sync = () => element.toggleAttribute("data-portrait-visible", inView && !document.hidden);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting === true;
      sync();
    });
    sync();
    observer?.observe(element);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      element.removeAttribute("data-portrait-visible");
    };
  }, [moves]);

  return (
    <span ref={portrait} data-dog-portrait={view} className="relative block aspect-square shrink-0" style={size === undefined ? { width: "100%" } : { width: size, height: size }}>
      <canvas
        ref={canvas}
        width={resolution}
        height={resolution}
        role={label === "" ? undefined : "img"}
        aria-label={label === "" ? undefined : label ?? `${pose} pose`}
        aria-hidden={label === "" || undefined}
        className="block size-full"
      />
      {moves && <canvas ref={eyes} width={resolution} height={resolution} data-dog-eyes="" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />}
    </span>
  );
}
