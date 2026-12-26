// Numbers of the launch splash. No React here, so Vitest can check them against app.config.ts and the pictures.

export const SPLASH_NAME = "Fairvault";
export const SPLASH_TAGLINE = "Everyone pays their share.";

/** The pre-rendered scene in screen points, and where its coin sits in the first picture. */
export const SPLASH_ART = {
  background: "#C9F2E2",
  width: 390,
  height: 536,
  coinX: 194.9,
  coinY: 309.1,
  /** Width of the phone's still coin (`imageWidth` in app.config.ts). */
  coinWidth: 123,
  copyBelowCoin: 190,
} as const;

/** Milliseconds on the splash clock. `sceneEnd` is the length of assets/splash/scene.webp (81 pictures, 30 a second). */
export const SPLASH_TIMES = {
  waves: 600,
  name: 1750,
  letterStep: 35,
  letter: 450,
  tagline: 2100,
  sceneEnd: 2700,
} as const;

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
