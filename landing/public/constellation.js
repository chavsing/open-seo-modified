// Constellation grid: one page-wide mesh of points on springs that the
// pointer pushes away (harder the faster it moves), with links between near
// points and coordinate readouts beside the closest ones. Adapted from the
// "Constellation Grid" component.
//
// The points belong to the page, not the screen: they are laid out over the
// whole document and scroll with it, like a printed background. Only the
// rows on screen are moved and drawn, onto one screen-sized canvas, so a long
// page costs no more than a short one. Points over the dark hero and closing
// band are white, over the light sections a soft violet ink. Still for
// reduced motion.
/** @type {HTMLCanvasElement | null} */
const meshCanvas = document.querySelector("[data-constellation]");
const meshCtx = meshCanvas?.getContext("2d");
if (meshCanvas && meshCtx) {
  const SPACING = 55;
  const LINK = 75;
  const SPRING = 18;
  const DAMPING = 0.82;
  const MARGIN = 2;
  // Grid neighbours that can come within LINK of a point: the rest of its
  // column below it, and the next two columns, two rows either side. Each
  // pair is visited once.
  const NEIGHBOURS = [
    [0, 1],
    [0, 2],
    ...[1, 2].flatMap((dc) => [-2, -1, 0, 1, 2].map((dr) => [dc, dr])),
  ];
  const LIGHT_INK = "255, 255, 255";
  const LIGHT_ACCENT = "199, 125, 255";
  const DARK_INK = "45, 20, 80";
  const DARK_ACCENT = "123, 44, 191";
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const darkTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const darkBands = [...document.querySelectorAll(".hero, .cta")];
  // Pointer in screen coordinates; its speed is measured on screen too, so
  // scrolling under a still pointer is not a "fast sweep".
  const mouse = { x: -1000, y: -1000, prevX: -1000, prevY: -1000, radius: 220 };
  /** @type {{ x: number, y: number, vx: number, vy: number, baseX: number, baseY: number, radius: number, label: string, pulse: number }[]} */
  let nodes = [];
  let cols = 0;
  let rows = 0;
  let width = 0;
  let height = 0;

  // Text the grid keeps quiet behind, so dots never read as stray marks in a
  // sentence: points there fade to a whisper and never light up, ring or
  // show a readout. Measured in page coordinates when the layout changes,
  // not every frame.
  const QUIET =
    "main h1, main h2, main h3, main p, main li, main summary, main .chip, main .hero-actions, main .text-link";
  const QUIET_PAD = 12;
  /** @type {[number, number, number, number][]} */
  let quietZones = [];
  const measureQuiet = () => {
    const scroll = window.scrollY;
    quietZones = [];
    for (const el of document.querySelectorAll(QUIET)) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      quietZones.push([
        box.left - QUIET_PAD,
        box.top + scroll - QUIET_PAD,
        box.right + QUIET_PAD,
        box.bottom + scroll + QUIET_PAD,
      ]);
    }
  };

  // The canvas matches the screen; the grid of points covers the document.
  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    meshCanvas.width = Math.round(width * dpr);
    meshCanvas.height = Math.round(height * dpr);
    // setTransform, not scale: scale would compound on every resize.
    meshCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pageHeight = document.documentElement.scrollHeight;
    const nextCols = Math.ceil(width / SPACING) + 1;
    const nextRows = Math.ceil(pageHeight / SPACING) + 1;
    measureQuiet();
    if (nextCols === cols && nextRows === rows) return;
    cols = nextCols;
    rows = nextRows;
    nodes = [];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        nodes.push({
          x: i * SPACING,
          y: j * SPACING,
          vx: 0,
          vy: 0,
          baseX: i * SPACING,
          baseY: j * SPACING,
          radius: Math.random() * 1.2 + 1.2,
          label: `${(i * 7).toString(16).toUpperCase()}:${(j * 11).toString(16).toUpperCase()}`,
          pulse: Math.random() * Math.PI * 2,
        });
      }
    }
  };

  // Screen rows covered by a dark band right now; everything else is light
  // unless the whole page is in dark mode.
  const darkSpans = () =>
    darkBands.map((band) => {
      const box = band.getBoundingClientRect();
      return [box.top, box.bottom];
    });

  /** @param {number} dt */
  const draw = (dt) => {
    const scroll = window.scrollY;
    const speed = dt
      ? Math.hypot(mouse.x - mouse.prevX, mouse.y - mouse.prevY) / (dt * 1000)
      : 0;
    mouse.prevX = mouse.x;
    mouse.prevY = mouse.y;
    // The pointer on the page, where the points live.
    const px = mouse.x;
    const py = mouse.y + scroll;
    const allDark = darkTheme.matches;
    const spans = darkSpans();
    /** @param {number} y screen y */
    const onDark = (y) =>
      allDark || spans.some(([top, bottom]) => y >= top && y <= bottom);
    const rowFrom = Math.max(0, Math.floor(scroll / SPACING) - MARGIN);
    const rowTo = Math.min(
      rows - 1,
      Math.ceil((scroll + height) / SPACING) + MARGIN,
    );
    const zones = quietZones.filter(
      ([, top, , bottom]) => bottom >= scroll && top <= scroll + height,
    );
    /** @param {number} x page x @param {number} y page y */
    const quiet = (x, y) =>
      zones.some(
        ([left, top, right, bottom]) =>
          x >= left && x <= right && y >= top && y <= bottom,
      );
    meshCtx.clearRect(0, 0, width, height);

    for (let c = 0; c < cols; c++) {
      for (let r = rowFrom; r <= rowTo; r++) {
        const n = nodes[c * rows + r];
        n.pulse += dt * 3;
        const dx = px - n.x;
        const dy = py - n.y;
        const dist = Math.hypot(dx, dy);
        if (dist < mouse.radius && dist > 0) {
          const force = (1 - dist / mouse.radius) * (1500 + speed * 150);
          n.vx -= (dx / dist) * force * dt;
          n.vy -= (dy / dist) * force * dt;
        }
        n.vx = (n.vx + (n.baseX - n.x) * SPRING * dt) * DAMPING;
        n.vy = (n.vy + (n.baseY - n.y) * SPRING * dt) * DAMPING;
        n.x += n.vx * dt * 60;
        n.y += n.vy * dt * 60;
      }
    }

    // Links: only nearby grid neighbours can come within LINK of each other,
    // so check the next two columns and two rows either side.
    /** @param {typeof nodes[number]} a @param {typeof nodes[number]} b */
    const link = (a, b) => {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d >= LINK) return;
      const dark = onDark((a.y + b.y) / 2 - scroll);
      const hush = quiet((a.x + b.x) / 2, (a.y + b.y) / 2) ? 0.25 : 1;
      const alpha = (1 - d / LINK) * (dark ? 0.16 : 0.09) * hush;
      meshCtx.strokeStyle = `rgba(${dark ? LIGHT_INK : DARK_INK}, ${alpha})`;
      meshCtx.beginPath();
      meshCtx.moveTo(a.x, a.y - scroll);
      meshCtx.lineTo(b.x, b.y - scroll);
      meshCtx.stroke();
    };
    meshCtx.lineWidth = 0.7;
    for (let c = 0; c < cols; c++) {
      for (let r = rowFrom; r <= rowTo; r++) {
        for (const [dc, dr] of NEIGHBOURS) {
          const c2 = c + dc;
          const r2 = r + dr;
          if (c2 < cols && r2 >= rowFrom && r2 <= rowTo) {
            link(nodes[c * rows + r], nodes[c2 * rows + r2]);
          }
        }
      }
    }

    meshCtx.font = "8px ui-monospace, SFMono-Regular, Consolas, monospace";
    for (let c = 0; c < cols; c++) {
      for (let r = rowFrom; r <= rowTo; r++) {
        const n = nodes[c * rows + r];
        const sy = n.y - scroll;
        const dark = onDark(sy);
        const ink = dark ? LIGHT_INK : DARK_INK;
        const accent = dark ? LIGHT_ACCENT : DARK_ACCENT;
        const dist = Math.hypot(px - n.x, py - n.y);
        const hush = quiet(n.x, n.y);
        const lit = dist < mouse.radius && !hush;
        const rest =
          ((dark ? 0.18 : 0.15) + Math.sin(n.pulse) * 0.06) * (hush ? 0.25 : 1);
        meshCtx.fillStyle = `rgba(${lit ? accent : ink}, ${lit ? 0.9 : rest})`;
        const radius = lit ? n.radius * 2.2 : n.radius + Math.sin(n.pulse) * 0.3;
        meshCtx.beginPath();
        meshCtx.arc(n.x, sy, Math.max(0.5, radius), 0, Math.PI * 2);
        meshCtx.fill();
        if (dist < 90 && !hush) {
          const ring = ((n.pulse * 20) % 30) + 4;
          meshCtx.strokeStyle = `rgba(${accent}, ${(1 - ring / 34) * 0.4})`;
          meshCtx.lineWidth = 1;
          meshCtx.beginPath();
          meshCtx.arc(n.x, sy, ring, 0, Math.PI * 2);
          meshCtx.stroke();
          meshCtx.lineWidth = 0.7;
          meshCtx.fillStyle = `rgba(${accent}, 0.85)`;
          meshCtx.fillText(n.label, n.x + 10, sy - 10);
        }
      }
    }
  };

  /** @param {PointerEvent} event */
  const onPointer = (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
  };
  const leave = () => {
    mouse.x = -1000;
    mouse.y = -1000;
    mouse.prevX = -1000;
    mouse.prevY = -1000;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  // A finger has no "left the page" moment: let the grid settle when it lifts.
  for (const type of ["pointerup", "pointercancel"]) {
    window.addEventListener(type, (event) => {
      if (event.pointerType !== "mouse") leave();
    });
  }

  size();
  // The page grows as fonts and images load; regrow the grid to match.
  if ("ResizeObserver" in window) {
    new ResizeObserver(size).observe(document.body);
  }
  window.addEventListener("resize", size);
  // Sections rise into place as they first scroll in, and the hero fades in
  // on load; measure the text again once they have settled.
  window.addEventListener("load", measureQuiet);
  window.setTimeout(measureQuiet, 4000);
  let settle = 0;
  window.addEventListener(
    "scroll",
    () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(measureQuiet, 1200);
    },
    { passive: true },
  );

  if (still) {
    // Redraw only when the view changes.
    let queued = false;
    const redraw = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        draw(0);
      });
    };
    window.addEventListener("resize", redraw);
    window.addEventListener("scroll", redraw, { passive: true });
    darkTheme.addEventListener("change", redraw);
    redraw();
  } else {
    let raf = 0;
    let last = 0;
    /** @param {number} now */
    const frame = (now) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      draw(dt);
      raf = requestAnimationFrame(frame);
    };
    // Pause while the tab is hidden.
    document.addEventListener("visibilitychange", () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden) raf = requestAnimationFrame(frame);
    });
    raf = requestAnimationFrame(frame);
  }
}
