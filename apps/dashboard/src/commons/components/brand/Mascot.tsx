import {
  BadgeCheck, BookOpen, Box, CalendarDays, CircleHelp, Clock3, Coffee, Dog, Laptop, MapPinOff, Moon,
  PackageCheck, PlugZap, Search, Send, ShieldCheck, Star, ThumbsUp, Trophy, WifiOff, Wrench, Zap,
} from "lucide-react";
import { cn } from "@/commons/lib/utils";
import { DAWGSTER_LOOK } from "@/commons/cat/character";
import { DogPortrait } from "@/commons/cat/DogPortrait";

const markers = {
  waving: null,
  goodNight: Moon,
  pointing: CircleHelp,
  waiting: Clock3,
  sleeping: Moon,
  ready: null,
  lost: MapPinOff,
  confused: CircleHelp,
  offline: PlugZap,
  noSignal: WifiOff,
  thumbsUp: ThumbsUp,
  trophy: Trophy,
  stuck: Wrench,
  approved: BadgeCheck,
  searching: Search,
  inspecting: Search,
  knowledge: BookOpen,
  security: ShieldCheck,
  update: Wrench,
  schedule: CalendarDays,
  star: Star,
  sent: Send,
  box: Box,
  delivery: PackageCheck,
  coding: Laptop,
  working: Laptop,
  speeding: Zap,
  meditating: null,
  coffee: Coffee,
  coffeeBreak: Coffee,
  head: null,
} as const;

export type Pose = keyof typeof markers;

/** Dashboard mascot. The illustration stays consistent and the marker follows the surrounding state. */
export function Mascot({
  pose, className, decorative = false, variant = "portrait",
}: {
  pose: Pose;
  className?: string;
  decorative?: boolean;
  variant?: "portrait" | "marker";
}) {
  const Marker = markers[pose];
  const head = pose === "head";
  const resting = pose === "sleeping" || pose === "goodNight" || pose === "meditating";

  if (variant === "marker") {
    const Icon = Marker ?? Dog;
    return (
      <span
        className={cn("grid aspect-square shrink-0 place-items-center rounded-2xl bg-primary/14 text-base-content", className)}
        data-mascot-pose={pose}
        aria-hidden="true"
      >
        <Icon className="size-[46%]" strokeWidth={1.8} />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "pointer-events-none relative inline-grid aspect-square h-auto shrink-0 select-none place-items-center",
        head && "overflow-hidden rounded-[28%] bg-primary/20",
        className,
      )}
      data-mascot-pose={pose}
      aria-hidden={decorative || undefined}
    >
      <DogPortrait
        look={DAWGSTER_LOOK}
        view={head || resting ? "face" : "body"}
        pose={resting ? "sleep" : pose === "waving" || pose === "thumbsUp" ? "wave" : pose === "speeding" ? "step" : "stand"}
        label={decorative ? "" : "Dawgster mascot"}
        animate={pose === "waving"}
      />
      {Marker && (
        <span
          aria-hidden="true"
          className="absolute right-0 bottom-[9%] grid aspect-square w-[31%] place-items-center rounded-full border border-primary/30 bg-base-100 text-base-content shadow-sm"
        >
          <Marker className="size-[55%]" strokeWidth={1.9} />
        </span>
      )}
    </span>
  );
}
