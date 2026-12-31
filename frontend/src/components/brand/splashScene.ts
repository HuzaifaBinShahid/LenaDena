// Numbers and motion of the launch screen. No React here, so Vitest can check them against app.config.ts and the pictures.
// Times are milliseconds on the launch clock (useSplashClock), places are screen points measured from the coin's first place.

export const SPLASH_NAME = "Fairvault";
export const SPLASH_TAGLINE = "Everyone pays their share.";

/** The app's own dark shell, violet and lavender. `background` is also the phone's still launch screen (app.config.ts). */
export const SPLASH_COLORS = {
  background: "#1A1037",
  sky: ["#1A1037", "#1F1248", "#2C1662", "#3A1C77"],
  skyStops: [0, 0.38, 0.72, 1],
  glow: "#7657F6",
  name: "#FFFFFF",
  tagline: "#B5A5FF",
  waves: ["#B5A5FF", "#7657F6"],
  track: "rgba(255,255,255,0.08)",
  trackEdge: "rgba(181,165,255,0.24)",
  trail: ["#4B2AA4", "#7657F6", "#B5A5FF"],
  knob: "#FFFFFF",
  mark: "#4B2AA4",
} as const;

/** [start, length] of each movement. The scene stands still from `still` on; the launch screen may leave from `leave` on. */
export const SPLASH_TIMES = {
  sky: [0, 520],
  /** The whole scene moves up to make room for the name and the slider. */
  glide: [0, 620],
  lift: [0, 380],
  drop: [380, 300],
  turn: [40, 600],
  printer: [110, 430],
  slider: [260, 340],
  /** The knob slides across and the receipt comes out with it. */
  slide: [780, 920],
  tick: [1680, 260],
  coinBack: [1640, 600],
  name: [1480, 420],
  letterStep: 30,
  tagline: [1840, 380],
  /** Reduced motion starts here: the finished picture fades in over the coin, and only the slider still moves. */
  calm: [500, 420],
  still: 2260,
  leave: 2720,
} as const;

/** The longest step one frame may move the clock. A busy phone slows the animation down, it never skips to the end. */
export const SPLASH_MAX_STEP = 40;

/** Pictures in assets/splash, all cut from one 3D scene: where each lies, from the middle of the coin at the start. */
export const SPLASH_ART = {
  printer: { x: -122.9, y: 16.3, width: 246, height: 132 },
  receipt: { x: -80.9, y: -173.7, width: 156, height: 262 },
  ground: { x: -154.9, y: 56.3, width: 320, height: 120 },
  coinShade: { x: 1.1, y: -57.7, width: 160, height: 170 },
  rosette: { x: -239, y: -271, width: 480, height: 480 },
} as const;

/** Below this line everything that comes out of the slot is hidden inside the printer. */
export const SLOT_LINE = 92;
/** How far the receipt travels to come out completely. */
const RECEIPT_TRAVEL = 229;

/** assets/splash/coins.webp: 36 pictures of half a turn, 6 in a row; a coin looks the same after half a turn. */
export const SPLASH_COIN = {
  /** Width of the phone's still coin (`imageWidth` in app.config.ts): ours is the same size, in the same place. */
  width: 123,
  cell: 128,
  columns: 6,
  turns: [
    0, 0.038, 0.076, 0.114, 0.152, 0.19, 0.228, 0.266, 0.304, 0.342, 0.38, 0.44, 0.52, 0.62, 0.74, 0.88, 1.03, 1.18,
    1.32, 1.45, 1.571, 1.69, 1.82, 1.96, 2.1, 2.24, 2.38, 2.52, 2.64, 2.75, 2.84, 2.92, 2.98, 3.03, 3.07, 3.11,
  ],
} as const;

/** The printer stands at this angle, so the coin turns to it before it drops in and when it comes back. */
const PRINTER_TURN = 0.38;

export const SPLASH_SLIDER = { width: 216, height: 56, knob: 46, inset: 5 } as const;
export const KNOB_TRAVEL = SPLASH_SLIDER.width - SPLASH_SLIDER.knob - 2 * SPLASH_SLIDER.inset;

/** The scene with the name under it, from the top of the receipt to the tagline. */
const GROUP = { top: -168, bottom: 276 };
export const COPY_TOP = 172;

/** Where everything ends up: how far the scene moves up from the middle of the screen, its size, and the slider's place. */
export function splashLayout(height: number, topInset: number, bottomInset: number) {
  const sliderBottom = Math.max(bottomInset, 16) + (height < 700 ? 18 : 44);
  const top = topInset + 12;
  const room = height - sliderBottom - SPLASH_SLIDER.height - 24 - top;
  const tall = GROUP.bottom - GROUP.top;
  const scale = Math.max(0.4, Math.min(1, room / tall));
  const lift = top + (room - tall * scale) / 2 - GROUP.top * scale - height / 2;
  return { scale, lift, sliderBottom };
}

/** 0 before a movement, 1 after it. */
export function phase(clock: number, [start, length]: readonly [number, number]) {
  "worklet";
  return Math.min(1, Math.max(0, (clock - start) / length));
}

export function easeOut(part: number) {
  "worklet";
  const rest = 1 - part;
  return 1 - rest * rest * rest;
}

export function easeInOut(part: number) {
  "worklet";
  return 0.5 - Math.cos(Math.PI * part) / 2;
}

/** Goes a little too far and comes back. */
export function settle(part: number, amount = 1.7) {
  "worklet";
  const rest = part - 1;
  return 1 + (amount + 1) * rest * rest * rest + amount * rest * rest;
}

/** The clock after one more drawn frame. */
export function nextSplashTime(clock: number, sinceLastFrame: number) {
  "worklet";
  return Math.min(SPLASH_TIMES.leave, clock + Math.min(SPLASH_MAX_STEP, Math.max(0, sinceLastFrame)));
}

/**
 * Whether the animation may start. While the phone is still busy putting the launch screen up its frames are slow, so it
 * waits for a few quick ones in a row (or for long enough). The coin stands still meanwhile, just as on the phone's own screen.
 */
export function maySplashStart(quickFrames: number, waited: number) {
  "worklet";
  return (quickFrames >= 6 && waited >= 150) || waited >= 1200;
}

/** How far the knob has gone, and the receipt with it. */
export function slideAt(clock: number) {
  "worklet";
  return easeInOut(phase(clock, SPLASH_TIMES.slide));
}

/** The receipt comes out as far as the knob has gone. Before that it isn't drawn: the printer isn't there yet to hide it. */
export function receiptAt(clock: number) {
  "worklet";
  const out = slideAt(clock);
  return { y: RECEIPT_TRAVEL * (1 - out), opacity: out > 0 ? 1 : 0 };
}

/** Which picture of the sheet shows the coin at this angle. */
export function coinPicture(turn: number) {
  "worklet";
  const { turns } = SPLASH_COIN;
  const angle = ((turn % Math.PI) + Math.PI) % Math.PI;
  let best = 0;
  // Just before a half turn the first picture is the nearest one again.
  let distance = Math.PI - angle;
  for (let index = 0; index < turns.length; index += 1) {
    const away = Math.abs((turns[index] ?? 0) - angle);
    if (away < distance) {
      distance = away;
      best = index;
    }
  }
  return best;
}

export type CoinPose = { x: number; y: number; scale: number; turn: number; tilt: number; opacity: number };

/** The coin lifts from its first place, turns towards the slot and drops in. */
export function droppingCoin(clock: number): CoinPose {
  "worklet";
  const drop = phase(clock, SPLASH_TIMES.drop);
  const y = -30 * easeOut(phase(clock, SPLASH_TIMES.lift)) + 118 * drop * drop;
  return {
    x: 0,
    y,
    scale: 1 - 0.3 * easeInOut(phase(clock, SPLASH_TIMES.turn)),
    turn: (Math.PI + PRINTER_TURN) * easeInOut(phase(clock, SPLASH_TIMES.turn)),
    tilt: 0,
    opacity: drop >= 1 ? 0 : 1,
  };
}

/** The coin springs back out and leans against the finished receipt. */
export function returningCoin(clock: number): CoinPose {
  "worklet";
  const part = phase(clock, SPLASH_TIMES.coinBack);
  const out = settle(part, 1.5);
  return {
    x: 46 + 23.9 * easeOut(part),
    y: 34 - 36 * out,
    scale: 0.75 * out,
    turn: PRINTER_TURN - Math.PI * (1 - easeOut(part)),
    tilt: -9,
    opacity: part > 0 ? 1 : 0,
  };
}

/** The printer gives a little when the coin lands in it. */
export function printerSquash(clock: number) {
  "worklet";
  const since = (clock - SPLASH_TIMES.drop[0] - SPLASH_TIMES.drop[1] + 40) / 1000;
  return since <= 0 ? 1 : 1 - 0.09 * Math.exp(-8 * since) * Math.cos(17 * since);
}

/** Fine banknote lines along the bottom edge, in a 400 x 110 box. */
export function bottomWaves(lines = 14): string[] {
  return Array.from({ length: lines }, (_, line) => {
    const points = Array.from({ length: 41 }, (_unused, step) => {
      const across = step / 40;
      const y = 30 + line * 3.2 + Math.sin(across * 7 + line * 0.17) * (24 - line * 0.9);
      return `${Math.round(across * 4000) / 10} ${Math.round(y * 10) / 10}`;
    });
    return `M${points.join("L")}`;
  });
}
