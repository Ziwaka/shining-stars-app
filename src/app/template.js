// Route transition wrapper (v1.00.15): Next.js remounts template.js
// on every navigation, so the enter animation replays per page.
// Transform/opacity only — no layout shift, no blank flash; the
// animation fills backwards only, ending at the natural state so
// fixed elements (FAB, dock, modals) are never trapped afterwards.
// prefers-reduced-motion is honoured by the global rule in
// globals.css, which crushes the duration to instant.
export default function Template({ children }) {
  return <div className="ss-page-enter">{children}</div>;
}
