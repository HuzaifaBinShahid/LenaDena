// @ts-expect-error The app has no Node types; this file only runs in Vitest.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bottomWaves, SPLASH_ART, SPLASH_COLORS, SPLASH_NAME, SPLASH_TIMES } from "./splashScene";

const file = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url)) as Uint8Array;
const text = (data: Uint8Array) => new TextDecoder().decode(data);

/** Length and loop count of an animated WebP, read from its chunks. */
function readAnimation(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let at = 12;
  let length = 0;
  let pictures = 0;
  let loops = -1;
  while (at + 8 <= data.length) {
    const kind = text(data.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    if (kind === "ANIM") loops = view.getUint16(at + 12, true);
    if (kind === "ANMF") {
      pictures += 1;
      length += view.getUint32(at + 8 + 12, true) & 0xffffff;
    }
    at += 8 + size + (size % 2);
  }
  return { length, pictures, loops };
}

describe("launch splash", () => {
  it("starts from the phone's own still: same coin width, same background, in light and dark", () => {
    const config = text(file("app.config.ts"));
    expect(config).toContain(`imageWidth: ${SPLASH_ART.coinWidth}`);
    expect(config.match(new RegExp(`backgroundColor: "${SPLASH_COLORS.background}"`, "g"))?.length).toBeGreaterThanOrEqual(2);
    expect(config).toContain(`name: "${SPLASH_NAME}"`);
  });

  it("plays the scene once, and the still takes over when it ends", () => {
    const scene = readAnimation(file("assets/splash/scene.webp"));
    expect(scene.loops).toBe(1);
    expect(scene.pictures).toBe(81);
    expect(scene.length).toBe(SPLASH_TIMES.sceneEnd);
  });

  it("draws the waves inside their box", () => {
    const values = bottomWaves().flatMap((path) => path.slice(1).split("L").map((point) => Number(point.split(" ")[1])));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(110);
  });
});
