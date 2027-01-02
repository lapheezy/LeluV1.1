/**
 * LÉLU — how this conversation is shown. One quiet button names the view in
 * use; it opens every view in the registry, grouped by what it is for.
 *
 * The views stay mounted while the menu is closed: LÉLU and the checks reach
 * them by `data-lelu-stage`, open or not.
 */
import { useEffect, useRef, useState } from "react";
import { BookOpen, Box, ChartColumn, ChevronDown, Clapperboard, Code, Columns3, FileText, Images, MessageSquare, MessagesSquare, Mic, Network, Presentation, Search, Workflow, type LucideIcon } from "lucide-react";
import type { StageMode } from "../../../../../core/interface/WorkspaceSteward";
import { ENVIRONMENTS, type EnvironmentDef } from "../../../../../core/interface/Environments";

const ICON: Record<StageMode, LucideIcon> = {
  conversation: MessageSquare, thread: MessagesSquare, research: Search, board: Network, document: FileText,
  diagram: Workflow, data: ChartColumn, code: Code, gallery: Images, spatial: Box, film: Clapperboard,
  voice: Mic, present: Presentation, cinematic: BookOpen, studio: Columns3,
};
const GROUPS: Array<[EnvironmentDef["family"], string]> = [["talk", "Talk"], ["find", "Find"], ["make", "Make"], ["show", "Show"]];

export default function StageSwitcher({ stage, onChange, counts }: { stage: StageMode; onChange: (s: StageMode) => void; counts: { media: number; sections: number; works?: number } }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = ENVIRONMENTS.find((e) => e.id === stage) ?? ENVIRONMENTS[0];
  const Current = ICON[current.id];

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [open]);

  return (
    <div className="lst-switch" ref={root}>
      <button ref={trigger} type="button" className="lst-switch-now" data-lelu-stage-menu aria-haspopup="true" aria-expanded={open} title="Change how this conversation is shown" onClick={() => setOpen((v) => !v)}>
        <Current size={16} aria-hidden />
        <span>{current.label}</span>
        <ChevronDown size={14} aria-hidden data-open={open} />
      </button>
      <div className="lst-switch-menu" data-open={open} role="tablist" aria-label="Environment for this conversation">
        {GROUPS.map(([family, name]) => (
          <div key={family} className="lst-switch-group">
            <span aria-hidden>{name}</span>
            <div>
              {ENVIRONMENTS.filter((e) => e.family === family).map((s) => {
                const Icon = ICON[s.id];
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={stage === s.id}
                    data-on={stage === s.id}
                    data-lelu-stage={s.id}
                    tabIndex={open ? 0 : -1}
                    onClick={() => { setOpen(false); onChange(s.id); }}
                    title={s.id === "gallery" ? `${s.purpose} (${counts.media} image(s))` : s.purpose}
                  >
                    <Icon size={18} aria-hidden />
                    <span className="lst-switch-label">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
