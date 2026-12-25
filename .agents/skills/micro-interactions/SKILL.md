---
name: "micro-interactions"
description: "Use when building or polishing any UI in Jayant's projects: the 13 standard micro-animations (press, tabs, counters, layout, drag, undo, etc.) with React/Motion and vanilla code."
---

# Micro-interactions

The standard set of micro-animations for every project. They exist to make state changes readable, not to decorate. If an animation doesn't help the user track what changed, drop it.

## Step 0: Before writing anything

1. **Check the stack.** Read `package.json`.
   - React/Next.js: use Motion. If `motion` is installed, import from `motion/react`. If only `framer-motion` is installed, import from `framer-motion` (same API). If neither, install `motion`.
   - Plain HTML/CSS/JS sites (Netlify static sites etc.): use the **Vanilla** section at the bottom. Don't pull in React for animations.
2. **If the project has a DESIGN.md**, read it. Motion tokens there override the defaults below.
3. **Only add what the screen needs.** Not every page gets all 13. Patterns 5 and 6 (magnetic, spotlight) are opt-in decoration, never on by default.

## Global rules (apply to all 13)

- **Animate only `transform` and `opacity`** (and `filter: blur` sparingly). Never animate width/height/top/left directly; use Motion's `layout` instead, which turns size/position changes into transforms.
- **Springs over fixed durations** for anything the user triggers. Springs pick up from the current velocity when interrupted; fixed tweens snap or wait.
- **Fast.** Feedback: under 150ms to respond. Most transitions: 200–350ms feel. Nothing the user waits on over 400ms.
- **Reduced motion.** Wrap the app once: `<MotionConfig reducedMotion="user">`. In CSS, gate movement behind `@media (prefers-reduced-motion: no-preference)`. Reduced motion means opacity fades only, no sliding/scaling.
- **Touch devices.** Hover-only effects (magnetic, spotlight, hover-to-expand) must be disabled under `@media (hover: none)` or `matchMedia('(hover: hover) and (pointer: fine)')`.
- **Accessibility.** Every effect must also work on keyboard focus (`:focus-visible` / `onFocus`). Never hide information that is only reachable via hover.
- **Stable keys.** Any list animation (sorting, drag, undo) requires keys from data IDs, never array index.

### Shared tokens

Put these in `lib/motion.ts` (or the DESIGN.md) and import them; don't scatter magic numbers.

```ts
export const spring = {
  snappy: { type: "spring", stiffness: 500, damping: 30, mass: 0.8 }, // press, toggles
  smooth: { type: "spring", stiffness: 300, damping: 30 },            // layout, tabs, cards
  gentle: { type: "spring", stiffness: 180, damping: 24 },            // counters, page slides
} as const;
export const fade = { duration: 0.15, ease: [0.2, 0, 0, 1] } as const;
```

---

## 1. Button press: shrink, then spring back

```tsx
<motion.button whileTap={{ scale: 0.97 }} transition={spring.snappy}>Save</motion.button>
```
- 0.95–0.98 range. Smaller buttons can go to 0.95; big cards no lower than 0.98.
- Applies to buttons, icon buttons, clickable cards. Not to text links.
- Disabled buttons don't animate.

## 2. Tab indicator: slide the highlight to the new tab

```tsx
{tabs.map(t => (
  <button key={t.id} onClick={() => setActive(t.id)} className="relative px-3 py-1.5">
    {active === t.id && (
      <motion.span layoutId="tab-indicator" transition={spring.smooth}
        className="absolute inset-0 rounded-md bg-neutral-900/5" />
    )}
    <span className="relative z-10">{t.label}</span>
  </button>
))}
```
- `layoutId` must be unique per tab group on the page (`tab-indicator-${groupId}` if there are several).
- Same pattern for segmented controls, nav underlines, selected list rows.

## 3. Number counter: count up to the new value

```tsx
function Counter({ value, format = (n: number) => Math.round(n).toLocaleString("en-IN") }) {
  const mv = useSpring(value, { stiffness: 120, damping: 20 });
  const text = useTransform(mv, format);
  useEffect(() => { mv.set(value); }, [value, mv]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}
```
- Always `tabular-nums` so digits don't jitter width.
- Animates from the old value to the new one, not from 0, unless it's the first reveal on scroll.
- Use for stats, prices, cart totals, scores. Not for IDs, phone numbers, dates.

## 4. Expanding cards: grow from where it already is

```tsx
<motion.div layoutId={`card-${item.id}`} onClick={() => setOpen(item.id)}
  className="rounded-xl" transition={spring.smooth}>
  <motion.h3 layoutId={`title-${item.id}`}>{item.title}</motion.h3>
</motion.div>

<AnimatePresence>
  {open && (
    <motion.div layoutId={`card-${open}`} className="fixed inset-x-4 top-20 rounded-xl" transition={spring.smooth}>
      <motion.h3 layoutId={`title-${open}`}>…</motion.h3>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>…details</motion.div>
    </motion.div>
  )}
</AnimatePresence>
```
- Shared elements (image, title) use matching `layoutId`s so they travel; new content fades in after.
- Set `borderRadius` via style/className on both states so corners don't distort.
- Close on Escape and backdrop click; return focus to the original card.
- For an inline accordion-style expand (no overlay), just put `layout` on the card and siblings.

## 5. Magnetic buttons (opt-in): lean toward the mouse

```tsx
function Magnetic({ children, strength = 0.25, max = 8 }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useSpring(0, spring.snappy), y = useSpring(0, spring.snappy);
  const fine = typeof window !== "undefined" && matchMedia("(hover: hover) and (pointer: fine)").matches;
  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const clamp = (v: number) => Math.max(-max, Math.min(max, v));
    x.set(clamp((e.clientX - (r.left + r.width / 2)) * strength));
    y.set(clamp((e.clientY - (r.top + r.height / 2)) * strength));
  };
  if (!fine) return <>{children}</>;
  return <motion.div ref={ref} style={{ x, y }} onPointerMove={move}
    onPointerLeave={() => { x.set(0); y.set(0); }} className="inline-block">{children}</motion.div>;
}
```
- Cap the offset (≤ 8px). A button that runs away from the cursor is a bug.
- One or two per page max (primary CTA). Never on form controls or dense UI.

## 6. Mouse spotlight (opt-in): light up the spot under the cursor

Use CSS variables, not React state (no re-render per mousemove).

```tsx
<div onPointerMove={e => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
  }}
  className="spotlight relative overflow-hidden rounded-xl">…</div>
```
```css
.spotlight::before {
  content: ""; position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: radial-gradient(240px circle at var(--x) var(--y), rgb(255 255 255 / 0.08), transparent 70%);
  transition: opacity .2s;
}
.spotlight:hover::before { opacity: 1; }
@media (hover: none) { .spotlight::before { display: none; } }
```
- Subtle: 5–10% opacity. If you notice it at a glance, it's too strong.
- Good for card grids and feature sections. Not for text-heavy content.

## 7. Icon morphing: one icon becomes the next

Default: crossfade with scale + blur (works with any icon set, e.g. lucide).

```tsx
<AnimatePresence mode="popLayout" initial={false}>
  <motion.span key={copied ? "check" : "copy"}
    initial={{ opacity: 0, scale: 0.6, filter: "blur(4px)" }}
    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
    exit={{ opacity: 0, scale: 0.6, filter: "blur(4px)" }}
    transition={spring.snappy}>
    {copied ? <Check size={16} /> : <Copy size={16} />}
  </motion.span>
</AnimatePresence>
```
- Use for copy→check, play→pause, menu→close, like→liked.
- True path morphing (e.g. hamburger lines rotating into an X) only when you own the SVG: animate the individual `<motion.line>`/`<motion.path>` elements (rotate/translate, or `d` between paths with the same number of points). Don't add a path-interpolation library for one icon.
- Keep the `aria-label` in sync with the state.

## 8. Expanding buttons: show the label only when needed

```tsx
const [show, setShow] = useState(false);
<motion.button layout aria-label="New project" transition={spring.smooth}
  onHoverStart={() => setShow(true)} onHoverEnd={() => setShow(false)}
  onFocus={() => setShow(true)} onBlur={() => setShow(false)}
  className="flex items-center gap-2 rounded-full px-3 h-10 overflow-hidden">
  <motion.span layout><Plus size={18} /></motion.span>
  <AnimatePresence initial={false}>
    {show && (
      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={fade} className="whitespace-nowrap">New project</motion.span>
    )}
  </AnimatePresence>
</motion.button>
```
- `aria-label` always present; the visual label is a bonus.
- On touch devices (`hover: none`) show the label permanently or use a plain icon button with a tooltip. Hover can't be the only way to learn what a button does.
- Also good for: FABs that collapse on scroll down and expand on scroll up.

## 9. Slide direction: forward from the right, back from the left

```tsx
const variants = {
  enter: (d: number) => ({ x: d > 0 ? 40 : -40, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (d: number) => ({ x: d > 0 ? -40 : 40, opacity: 0 }),
};
// direction = +1 when going to a later step, -1 when going back
<AnimatePresence mode="popLayout" custom={direction} initial={false}>
  <motion.div key={step} custom={direction} variants={variants}
    initial="enter" animate="center" exit="exit" transition={spring.gentle}>
    {renderStep(step)}
  </motion.div>
</AnimatePresence>
```
- Compute direction from the index change (`next > current ? 1 : -1`), store it alongside the step in the same state update.
- Offset 20–60px with fade. Full-width slides feel slow and cause horizontal scroll; set `overflow-hidden` on the container.
- Use for wizards, onboarding, carousels, date pickers, tab content.

## 10. Animated sorting: watch each row move

```tsx
<ul>
  {sorted.map(row => (
    <motion.li key={row.id} layout="position" transition={spring.smooth}>…</motion.li>
  ))}
</ul>
```
- `layout="position"` avoids text stretching. Keys must be `row.id`.
- For tables, apply `layout` to `<motion.tr>`; keep column widths fixed (`table-layout: fixed`) so cells don't jump.
- Skip animation above ~100 visible rows (perf); just re-render.

## 11. Drag and drop: others move out of the way during the drag

Simple single list: Motion `Reorder`.

```tsx
<Reorder.Group axis="y" values={items} onReorder={setItems}>
  {items.map(item => (
    <Reorder.Item key={item.id} value={item}
      whileDrag={{ scale: 1.02, boxShadow: "0 8px 24px rgb(0 0 0 / 0.12)" }}>
      {item.label}
    </Reorder.Item>
  ))}
</Reorder.Group>
```
- Items reflow live while dragging; dropped item springs into its slot.
- Use `useDragControls` + a handle if the row has other interactive content.
- **Use dnd-kit instead** when you need: multiple lists/kanban columns, grids, keyboard reordering, touch-heavy use, or virtualised lists. Motion's `Reorder` is single-axis, single-list.
- Persist the order on drop (`onDragEnd`), not on every `onReorder` call.

## 12. Interruptible animations: react instantly to a change of mind

This is a rule for all the others, not a component.
- Use springs (they inherit current velocity when retargeted). Avoid fixed-duration keyframe sequences for user-triggered state.
- Never block input while animating: no `disabled` during transitions, no `await animation` before handling the next click, no `setTimeout` to sequence state.
- Drive animations from state (`animate={open ? "open" : "closed"}`); toggling state mid-animation reverses from where it is.
- In CSS: `transition` is interruptible, `@keyframes` animations are not. Use transitions for state changes.
- Test it: click a toggle twice quickly, open-then-close a menu fast, switch tabs rapidly. Nothing should jump, queue, or finish the old animation first.

## 13. Animated undo: show it leave, show it come back to the same spot

```tsx
const [items, setItems] = useState(initial);
const lastDeleted = useRef<{ item: Item; index: number } | null>(null);

function remove(id: string) {
  const index = items.findIndex(i => i.id === id);
  lastDeleted.current = { item: items[index], index };
  setItems(prev => prev.filter(i => i.id !== id));
  showToast({ message: "Deleted", action: { label: "Undo", onClick: undo }, duration: 5000 });
}
function undo() {
  const d = lastDeleted.current; if (!d) return;
  setItems(prev => [...prev.slice(0, d.index), d.item, ...prev.slice(d.index)]);
  lastDeleted.current = null;
}

<AnimatePresence initial={false}>
  {items.map(item => (
    <motion.li key={item.id} layout transition={spring.smooth}
      initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}>
      …
    </motion.li>
  ))}
</AnimatePresence>
```
- Same `key` on restore, so it animates back into its original index and siblings make room.
- Server side: soft-delete or delay the real delete until the toast expires. Don't hard-delete then re-create (new ID, lost relations).
- Undo for reversible destructive actions; keep a confirm dialog only for irreversible ones.

---

## Vanilla (no React) equivalents

```css
/* 1. Press */
.btn { transition: transform .15s cubic-bezier(.2,0,0,1); }
.btn:active { transform: scale(.97); }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: .01ms !important; animation-duration: .01ms !important; }
}
```
- **Tabs, sorting, expanding cards, undo:** View Transitions API. Give each moving element a unique `view-transition-name`, then wrap the DOM update: `document.startViewTransition ? document.startViewTransition(update) : update()`. Always keep the fallback.
- **Tab indicator (simple):** one absolutely positioned indicator; on click set its `transform: translateX()` and `width` from the target tab's `offsetLeft/offsetWidth` with a CSS transition.
- **Counter:** `requestAnimationFrame` loop with ease-out from old to new value; skip straight to the end under reduced motion.
- **Spotlight:** same CSS as pattern 6, set `--x/--y` in a `pointermove` listener.
- **Slide direction:** toggle `data-dir="forward|back"` on the container and use CSS transitions keyed off it, or View Transitions with `::view-transition-old/new` keyframes per direction.
- **Drag and drop:** SortableJS (`animation: 150`) rather than hand-rolling.
- **Interruptible:** use the Web Animations API (`el.animate(...)`), cancel the previous animation and start from `getComputedStyle` values; or stick to CSS transitions.

## Done checklist

- [ ] Every animation works with keyboard focus, not just hover
- [ ] Reduced motion tested (OS setting on): no sliding or scaling, only fades
- [ ] Touch tested: no hover-only effects, no stuck hover states
- [ ] Rapid-input test passed (double clicks, fast toggles, fast tab switching)
- [ ] Only transform/opacity animated; no layout jank in DevTools Performance
- [ ] List keys are data IDs
- [ ] No animation over 400ms on something the user waits for
