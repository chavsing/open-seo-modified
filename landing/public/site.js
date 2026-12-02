// APP_URL: where the app is deployed (the APP_DOMAIN of the app's deploy).
// Every sign-up and sign-in button reads it, so this is the only place to
// change it.
const APP_URL = "https://app.agsmaster.com";

for (const link of document.querySelectorAll("a[data-app-path]")) {
  link.setAttribute("href", APP_URL + link.getAttribute("data-app-path"));
}

for (const year of document.querySelectorAll("[data-year]")) {
  year.textContent = String(new Date().getFullYear());
}

// Home page motion. Everything is visible without it; styles.css hides the
// animated parts only once this has started (.motion-ok).
const reduceMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;
document.documentElement.classList.add("motion-ok");

// The headline types itself letter by letter, each letter fading in from a
// blur, then the rest of the hero follows.
const hero = document.querySelector("[data-hero]");
const title = document.querySelector("[data-type]");
if (hero && title) {
  const lines = [...title.querySelectorAll(".t-line")];
  const spoken = document.createElement("span");
  spoken.className = "sr-only";
  spoken.textContent = lines.map((line) => line.textContent.trim()).join(" ");
  /** @type {HTMLSpanElement[]} */
  const letters = [];
  for (const line of lines) {
    const text = line.textContent.trim();
    line.textContent = "";
    line.setAttribute("aria-hidden", "true");
    for (const char of text) {
      const span = document.createElement("span");
      span.className = "ch";
      span.textContent = char;
      line.append(span);
      letters.push(span);
    }
  }
  title.prepend(spoken);

  const finish = () => hero.classList.add("typed");
  if (reduceMotion) {
    title.classList.add("is-typing");
    for (const letter of letters) letter.classList.add("on");
    finish();
  } else {
    const caret = document.createElement("span");
    caret.className = "caret";
    caret.setAttribute("aria-hidden", "true");
    lines[0].prepend(caret);
    title.classList.add("is-typing");

    let index = 0;
    const typeNext = () => {
      const letter = letters[index];
      letter.classList.add("on");
      letter.after(caret);
      index += 1;
      if (index < letters.length) {
        // A short pause where the second line starts.
        const lineBreak = letters[index].parentElement !== letter.parentElement;
        window.setTimeout(typeNext, lineBreak ? 160 : 48);
      } else {
        finish();
        window.setTimeout(() => caret.classList.add("gone"), 1400);
      }
    };
    window.setTimeout(typeNext, 900);
  }
}

// Sections rise in as they scroll into view, once.
const reveals = document.querySelectorAll("[data-reveal]");
if (reduceMotion || !("IntersectionObserver" in window)) {
  for (const section of reveals) section.classList.add("is-in");
} else {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
  );
  for (const section of reveals) observer.observe(section);
}

// The floating header turns white-on-dark over the hero and the closing band.
const header = document.querySelector("[data-header]");
const darkBands = document.querySelectorAll(".hero, .cta, .bwf");
if (header && darkBands.length > 0) {
  let queued = false;
  const update = () => {
    queued = false;
    const y = header.getBoundingClientRect().top + 28;
    const overDark = [...darkBands].some((band) => {
      const box = band.getBoundingClientRect();
      return box.top <= y && box.bottom >= y;
    });
    header.classList.toggle("on-dark", overDark);
  };
  window.addEventListener(
    "scroll",
    () => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(update);
    },
    { passive: true },
  );
  update();
}

// Beam wordmark footer: fits the wordmark to the column, lines each letter's
// slice of the beam up with the backdrop, drifts the beam (leaning toward the
// pointer), lights letters under the pointer, hops a letter on click, and
// rises everything in the first time the footer is seen.
/** @type {(v: number, lo: number, hi: number) => number} */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The beam's idle sway: two slow, unrelated sines so it never visibly loops. */
/** @type {(t: number) => number} */
const drift = (t) =>
  58 + 9 * (0.7 * Math.sin(t * 0.21) + 0.3 * Math.sin(t * 0.077 + 1.3));

/** Frame-rate independent ease: `k` is the fraction closed per 1/60 s. */
/** @type {(from: number, to: number, k: number, dt: number) => number} */
const approach = (from, to, k, dt) =>
  to + (from - to) * Math.pow(1 - k, clamp(dt, 0, 0.1) * 60);

/** @type {HTMLElement | null} */
const footer = document.querySelector("[data-bwf]");
/** @type {HTMLElement | null} */
const word = footer && footer.querySelector(".bwf-word");
/** @type {HTMLElement | null} */
const wordBox = footer && footer.querySelector(".bwf-word-box");
/** @type {HTMLElement | null} */
const wordIn = footer && footer.querySelector(".bwf-word-in");
if (footer && word && wordBox && wordIn) {
  /** @type {HTMLElement[]} */
  const letters = [...footer.querySelectorAll(".bwf-l")].filter(
    (el) => el instanceof HTMLElement,
  );
  const CUT = 0.14;

  // Staggered reveal delays, in reading order.
  let delay = 0;
  for (const el of footer.querySelectorAll(".bwf-label, .bwf-fade")) {
    if (!(el instanceof HTMLElement)) continue;
    delay += 70;
    el.style.setProperty("--bwf-d", `${delay}ms`);
  }

  // Where the baseline sits in a line-height: 1 box, from the font's metrics.
  const baseline = () => {
    try {
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx) return 0.8;
      ctx.font = `500 100px ${getComputedStyle(wordIn).fontFamily}`;
      const m = ctx.measureText("AGS MASTER");
      const ascent = m.fontBoundingBoxAscent;
      const descent = m.fontBoundingBoxDescent;
      if (!(ascent > 0) || !(descent >= 0)) return 0.8;
      return clamp(((100 - ascent - descent) / 2 + ascent) / 100, 0.5, 1.2);
    } catch {
      return 0.8;
    }
  };

  const place = () => {
    const box = footer.getBoundingClientRect();
    footer.style.setProperty("--bwf-rw", `${box.width}px`);
    footer.style.setProperty("--bwf-rh", `${box.height}px`);
    let top = 0;
    letters.forEach((letter, i) => {
      // offsetLeft/Top ignore the reveal translate, so the beam is aligned
      // even while the letters are still rising.
      let x = 0;
      let y = 0;
      /** @type {HTMLElement | null} */
      let el = letter;
      while (el && el !== footer) {
        x += el.offsetLeft;
        y += el.offsetTop;
        const parent = el.offsetParent;
        el = parent instanceof HTMLElement ? parent : null;
      }
      letter.style.setProperty("--bwf-x", `${x}px`);
      letter.style.setProperty("--bwf-y", `${y}px`);
      if (i === 0) top = y;
    });
    const size = parseFloat(wordIn.style.fontSize) || 0;
    footer.style.setProperty("--bwf-top", `${top}px`);
    footer.style.setProperty("--bwf-bot", `${top + size * 0.92}px`);
  };

  const fit = () => {
    const pad = parseFloat(getComputedStyle(wordBox).paddingLeft) || 0;
    const target = wordBox.clientWidth - pad * 2;
    wordIn.style.fontSize = "100px";
    const measured = wordIn.offsetWidth;
    if (measured > 0 && target > 0) {
      const size = Math.min((100 * target) / measured, target * 0.42);
      wordIn.style.fontSize = `${size}px`;
      word.style.height = `${Math.max(0, size * (baseline() + CUT))}px`;
    }
    place();
  };

  let fitFrame = 0;
  const scheduleFit = () => {
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(fit);
  };
  fit();
  if ("ResizeObserver" in window) new ResizeObserver(scheduleFit).observe(footer);
  void document.fonts?.ready.then(scheduleFit);

  // Pointer state; it reaches the page only as CSS variables.
  const pointer = { u: 0.5, x: 0, y: 0, inside: false };
  /** @param {PointerEvent} event */
  const onPointer = (event) => {
    const box = footer.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    pointer.u = box.width ? pointer.x / box.width : 0.5;
    pointer.inside = event.type !== "pointerleave";
  };
  for (const type of ["pointermove", "pointerenter", "pointerleave"]) {
    footer.addEventListener(type, onPointer);
  }

  /** @type {(beam: number, px: number, py: number, glow: number) => void} */
  const setLight = (beam, px, py, glow) => {
    footer.style.setProperty("--bwf-b", `${beam.toFixed(2)}%`);
    footer.style.setProperty("--bwf-px", `${px.toFixed(1)}px`);
    footer.style.setProperty("--bwf-py", `${py.toFixed(1)}px`);
    footer.style.setProperty("--bwf-g", glow.toFixed(3));
  };

  // Click a letter to make it hop.
  if (!reduceMotion) {
    for (const letter of letters) {
      letter.addEventListener("click", () => {
        letter.classList.remove("is-hop");
        void letter.offsetWidth;
        letter.classList.add("is-hop");
      });
      letter.addEventListener("animationend", () =>
        letter.classList.remove("is-hop"),
      );
    }
  }

  if (reduceMotion) {
    // A still beam; the glow follows the pointer only as it moves.
    footer.addEventListener("pointermove", () =>
      setLight(58, pointer.x, pointer.y, 1),
    );
    footer.addEventListener("pointerleave", () =>
      setLight(58, pointer.x, pointer.y, 0),
    );
  } else {
    // Beam: two slow, unrelated sines so it never visibly loops, eased toward
    // the pointer while it is over the footer. Runs only while on screen.
    let beam = 58;
    let px = 0;
    let py = 0;
    let glow = 0;
    let raf = 0;
    let last = 0;
    let time = 0;
    /** @param {number} now */
    const tick = (now) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      const idle = drift(time);
      const target = pointer.inside
        ? (30 + 52 * clamp(pointer.u, 0, 1)) * 0.75 + idle * 0.25
        : idle;
      beam = approach(beam, target, 0.035, dt);
      px = approach(px, pointer.x, 0.16, dt);
      py = approach(py, pointer.y, 0.16, dt);
      glow = approach(glow, pointer.inside ? 1 : 0, 0.06, dt);
      setLight(beam, px, py, glow);
      raf = requestAnimationFrame(tick);
    };

    // Hidden until first seen; a footer already on screen at load reveals
    // straight away.
    footer.dataset.in = "false";
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            footer.dataset.in = "true";
            last = 0;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(tick);
          } else {
            cancelAnimationFrame(raf);
          }
        },
        { threshold: 0.12 },
      ).observe(footer);
    } else {
      footer.dataset.in = "true";
    }
  }
}
