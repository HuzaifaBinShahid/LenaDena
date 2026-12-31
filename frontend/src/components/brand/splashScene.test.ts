// @ts-expect-error The app has no Node types; this file only runs in Vitest.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bottomWaves,
  COPY_TOP,
  coinPicture,
  droppingCoin,
  maySplashStart,
  nextSplashTime,
  phase,
  receiptAt,
  returningCoin,
  slideAt,
  SPLASH_ART,
  SPLASH_COIN,
  SPLASH_COLORS,
  SPLASH_MAX_STEP,
  SPLASH_NAME,
  SPLASH_SLIDER,
  SPLASH_TIMES,
  splashLayout,
} from "./splashScene";

const file = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url)) as Uint8Array;
const text = (data: Uint8Array) => new TextDecoder().decode(data);

/** Size of a see-through WebP, read from its header. */
function pictureSize(name: string) {
  const data = file(`assets/splash/${name}.webp`);
  expect(text(data.subarray(12, 16))).toBe("VP8X");
  const read = (at: number) => 1 + (data[at] ?? 0) + (data[at + 1] ?? 0) * 256 + (data[at + 2] ?? 0) * 65536;
  return { width: read(24), height: read(27) };
}

const movements = Object.values(SPLASH_TIMES).filter((time): time is Extract<typeof time, readonly unknown[]> => typeof time !== "number");

describe("launch screen", () => {
  it("starts from the phone's own still: same coin width, same background, in light and dark", () => {
    const config = text(file("app.config.ts"));
    expect(config).toContain(`imageWidth: ${SPLASH_COIN.width}`);
    expect(config.match(new RegExp(`backgroundColor: "${SPLASH_COLORS.background}"`, "g"))?.length).toBeGreaterThanOrEqual(2);
    expect(config).toContain(`name: "${SPLASH_NAME}"`);
    expect(droppingCoin(0)).toMatchObject({ x: 0, y: 0, scale: 1, turn: 0, opacity: 1 });
    expect(coinPicture(0)).toBe(0);
  });

  it("uses the app's own dark shell as its background", () => {
    expect(text(file("src/theme/tokens.ts"))).toContain(`shell: "${SPLASH_COLORS.background}"`);
  });

  it("has a picture for every place, in the right shape", () => {
    const names = { printer: "printer", receipt: "receipt", ground: "ground", coinShade: "coin-shade", rosette: "rosette" } as const;
    for (const key of Object.keys(names) as (keyof typeof names)[]) {
      const picture = pictureSize(names[key]);
      expect(picture.width / picture.height).toBeCloseTo(SPLASH_ART[key].width / SPLASH_ART[key].height, 1);
    }
    expect(pictureSize("front")).toEqual(pictureSize("printer"));
    const sheet = pictureSize("coins");
    const rows = Math.ceil(SPLASH_COIN.turns.length / SPLASH_COIN.columns);
    expect(sheet.width / SPLASH_COIN.columns).toBe(sheet.height / rows);
  });

  it("shows the nearest picture of the coin, and the first one again after half a turn", () => {
    expect(coinPicture(0.38)).toBe(10);
    expect(coinPicture(2 * Math.PI + 0.38)).toBe(10);
    expect(coinPicture(Math.PI - 0.001)).toBe(0);
    expect(coinPicture(0.38 - Math.PI)).toBe(10);
    SPLASH_COIN.turns.forEach((turn, index) => expect(coinPicture(turn)).toBe(index));
  });
});

describe("the slider", () => {
  it("is seen standing on the left before it moves, then slides all the way", () => {
    const [appears, takes] = SPLASH_TIMES.slider;
    const [starts, length] = SPLASH_TIMES.slide;
    expect(starts - (appears + takes)).toBeGreaterThanOrEqual(150);
    expect(slideAt(starts)).toBe(0);
    expect(slideAt(starts + length / 2)).toBeCloseTo(0.5);
    expect(slideAt(starts + length)).toBe(1);
    expect(length).toBeGreaterThanOrEqual(800);
  });

  it("brings the receipt out with it; no paper shows before that", () => {
    expect(receiptAt(0).opacity).toBe(0);
    expect(receiptAt(SPLASH_TIMES.slide[0]).opacity).toBe(0);
    expect(receiptAt(SPLASH_TIMES.slide[0] + 20).opacity).toBe(1);
    expect(receiptAt(SPLASH_TIMES.still)).toEqual({ y: 0, opacity: 1 });
  });

  it("still slides when the phone asks for less motion", () => {
    const [start, length] = SPLASH_TIMES.calm;
    expect(slideAt(start)).toBe(0);
    expect(slideAt(start + length)).toBeLessThan(0.1);
  });

  it("becomes a tick only when it has arrived", () => {
    expect(slideAt(SPLASH_TIMES.tick[0])).toBeGreaterThan(0.99);
  });
});

describe("the launch clock", () => {
  it("moves with the frames that are drawn", () => {
    expect(nextSplashTime(100, 16)).toBe(116);
    expect(nextSplashTime(100, 0)).toBe(100);
  });

  it("never skips: a phone that was busy for seconds goes on where it was", () => {
    expect(nextSplashTime(900, 2500)).toBe(900 + SPLASH_MAX_STEP);
    // Two seconds of nothing in the middle of the slide: the knob has hardly moved.
    const before = 1000;
    expect(slideAt(nextSplashTime(before, 2000)) - slideAt(before)).toBeLessThan(0.08);
  });

  it("stops at the end", () => {
    expect(nextSplashTime(SPLASH_TIMES.leave - 5, 16)).toBe(SPLASH_TIMES.leave);
    expect(nextSplashTime(500, -20)).toBe(500);
  });

  it("starts after a few quick frames, or when it has waited long enough", () => {
    expect(maySplashStart(6, 160)).toBe(true);
    expect(maySplashStart(6, 90)).toBe(false);
    expect(maySplashStart(2, 700)).toBe(false);
    expect(maySplashStart(0, 1200)).toBe(true);
  });
});

describe("the end of the launch", () => {
  it("has nothing left to move once the screens are put up behind it", () => {
    for (const [start, length] of movements) expect(start + length).toBeLessThanOrEqual(SPLASH_TIMES.still);
    const [start, length] = SPLASH_TIMES.name;
    expect(start + (SPLASH_NAME.length - 1) * SPLASH_TIMES.letterStep + length).toBeLessThanOrEqual(SPLASH_TIMES.still);
    expect(SPLASH_TIMES.leave).toBeGreaterThan(SPLASH_TIMES.still);
  });

  it("shows one coin at a time and leaves it leaning against the receipt", () => {
    for (let clock = 0; clock <= SPLASH_TIMES.leave; clock += 10) {
      expect(droppingCoin(clock).opacity + returningCoin(clock).opacity).toBeLessThanOrEqual(1);
    }
    const rest = returningCoin(SPLASH_TIMES.still);
    expect(rest.x).toBeCloseTo(69.9);
    expect(rest.y).toBeCloseTo(-2);
    expect(rest.scale).toBeCloseTo(0.75);
    expect(coinPicture(rest.turn)).toBe(10);
  });

  it("counts a movement from 0 to 1", () => {
    expect(phase(90, [100, 50])).toBe(0);
    expect(phase(125, [100, 50])).toBe(0.5);
    expect(phase(900, [100, 50])).toBe(1);
  });
});

describe("the place of everything", () => {
  it.each([
    [568, 20, 0],
    [667, 20, 0],
    [780, 24, 24],
    [844, 47, 34],
    [915, 40, 24],
    [1180, 24, 20],
    [390, 0, 21],
  ])("fits a screen %i high, name above the slider", (height, top, bottom) => {
    const { scale, lift, sliderBottom } = splashLayout(height, top, bottom);
    const middle = height / 2 + lift;
    const tagline = middle + (COPY_TOP + 104) * scale;
    expect(middle + SPLASH_ART.receipt.y * scale).toBeGreaterThanOrEqual(top);
    expect(tagline).toBeLessThan(height - sliderBottom - SPLASH_SLIDER.height);
    expect(sliderBottom).toBeGreaterThanOrEqual(bottom);
  });

  it("draws the waves inside their box", () => {
    const values = bottomWaves().flatMap((path) => path.slice(1).split("L").map((point) => Number(point.split(" ")[1])));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(110);
  });
});
