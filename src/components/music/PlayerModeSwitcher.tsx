import { PanelBottom, PanelTop, PictureInPicture2 } from "lucide-react";
import { usePlayer, type PlayerMode } from "./player-context";
import { cn } from "@/lib/utils";

const MODES: { id: PlayerMode; label: string; icon: typeof PanelBottom }[] = [
  { id: "bar", label: "Bottom bar player", icon: PanelBottom },
  { id: "top", label: "Top header player", icon: PanelTop },
  { id: "floating", label: "Floating player", icon: PictureInPicture2 },
];

export function PlayerModeSwitcher({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { mode, setMode } = usePlayer();

  return (
    <div
      role="group"
      aria-label="Player layout mode"
      className={cn(
        "inline-flex items-center rounded-full border border-border bg-background/60 p-0.5 backdrop-blur",
        className
      )}
    >
      {MODES.map(({ id, label, icon: Icon }) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            aria-label={label}
            aria-pressed={active}
            title={label}
            className={cn(
              "grid place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              compact ? "size-7" : "size-8",
              active
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <Icon className={compact ? "size-3.5" : "size-4"} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
