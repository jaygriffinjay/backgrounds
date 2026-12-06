/** hsl (h in degrees, s and l in percent) to a #rrggbb string, which is what <input type="color"> needs */
export function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const channel = (n: number) => {
    const value = light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

export interface Background {
  from: string;
  to: string;
  /** gradient direction in degrees, as in CSS linear-gradient */
  angle: number;
}

/** The CSS background for a Background: a flat color when both ends match, a linear gradient otherwise. */
export function backgroundCss({ from, to, angle }: Background): string {
  return from === to ? from : `linear-gradient(${angle}deg, ${from}, ${to})`;
}

/** A random dark, slightly colored gradient: dark enough that the white artwork keeps its contrast. */
export function randomBackground(random: () => number = Math.random): Background {
  const hue = Math.floor(random() * 360);
  return {
    from: hslToHex(hue, 45 + random() * 25, 4 + random() * 4),
    to: hslToHex((hue + 25 + random() * 50) % 360, 50 + random() * 25, 10 + random() * 10),
    angle: Math.floor(120 + random() * 120),
  };
}
