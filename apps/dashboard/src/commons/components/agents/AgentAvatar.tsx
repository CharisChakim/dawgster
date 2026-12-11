import { DogPortrait } from "@/commons/cat/DogPortrait";
import type { Look } from "@/commons/cat/look";
import { cn } from "@/commons/lib/utils";

const AVATAR_SIZES = {
  xxs: "size-6 rounded-[8px]",
  xs: "size-8 rounded-[10px]",
  sm: "size-10 rounded-[12px]",
  md: "size-14 rounded-[16px]",
} as const;

export function AgentAvatar({
  look,
  name,
  size = "md",
  className,
  animate = false,
}: {
  look: Look;
  name: string;
  size?: keyof typeof AVATAR_SIZES;
  className?: string;
  animate?: boolean;
}) {
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden bg-secondary/10", AVATAR_SIZES[size], className)}>
      <DogPortrait look={look} view="face" label={name} animate={animate} />
    </span>
  );
}
