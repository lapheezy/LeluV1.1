const PATHS = {
  back: "M15 5l-7 7 7 7",
  add: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  look: "M12 3a9 9 0 1 0 0 18c1.6 0 2-1 2-2 0-1.700-1-2 0-3s5 .5 7-3c1.200-5-3-10-9-10zM8 9h.01M13 7h.01M7.500 14h.01",
  edit: "M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3",
  expand: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
  shrink: "M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7",
  reload: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
  window: "M9 4h11v11H9zM15 15v5H4V9h5",
  minimize: "M6 15h12",
  open: "M6 9l6 6 6-6",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
} as const;

/** Drawn here, so every phone and desktop shows the same signs whatever fonts it has. */
export default function WidgetIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
