/** One font from the Google Fonts catalog. */
export interface CatalogFont {
  family: string;
  category: string;
  weights: number[];
}

const CATALOG_URL = "https://api.fontsource.org/v1/fonts";

interface FontsourceFont {
  family: string;
  type: string;
  category: string;
  subsets?: string[];
  weights?: number[];
  styles?: string[];
}

/** weights every family in the list below has, or the one weight of a family with only one */
const COMMON = [400, 500, 600, 700];
const ONLY_REGULAR = new Set([
  "Bebas Neue",
  "Anton",
  "Abril Fatface",
  "Lobster",
  "Pacifico",
  "Press Start 2P",
  "DM Serif Display",
  "Major Mono Display",
]);

/** A few well-loved families, for when the full catalog can't be fetched. */
const FALLBACK_FONTS: CatalogFont[] = [
  ["Inter", "sans-serif"],
  ["Roboto", "sans-serif"],
  ["Montserrat", "sans-serif"],
  ["Poppins", "sans-serif"],
  ["Work Sans", "sans-serif"],
  ["Space Grotesk", "sans-serif"],
  ["Raleway", "sans-serif"],
  ["Oswald", "sans-serif"],
  ["Bebas Neue", "display"],
  ["Anton", "sans-serif"],
  ["Playfair Display", "serif"],
  ["Lora", "serif"],
  ["Merriweather", "serif"],
  ["Cormorant Garamond", "serif"],
  ["DM Serif Display", "serif"],
  ["Fraunces", "serif"],
  ["Abril Fatface", "display"],
  ["Lobster", "display"],
  ["Pacifico", "handwriting"],
  ["Caveat", "handwriting"],
  ["Dancing Script", "handwriting"],
  ["Orbitron", "sans-serif"],
  ["Press Start 2P", "display"],
  ["Major Mono Display", "monospace"],
  ["JetBrains Mono", "monospace"],
  ["Space Mono", "monospace"],
].map(([family, category]) => ({
  family: family as string,
  category: category as string,
  weights: ONLY_REGULAR.has(family as string) ? [400] : COMMON,
}));

let catalog: Promise<CatalogFont[]> | undefined;

/** The Google Fonts catalog, fetched once: every Latin family with a normal style, sorted by name. */
export function fetchCatalog(): Promise<CatalogFont[]> {
  catalog ??= fetch(CATALOG_URL)
    .then((response) => {
      if (!response.ok) throw new Error("Font catalog request failed");
      return response.json() as Promise<FontsourceFont[]>;
    })
    .then((fonts) =>
      fonts
        .filter(
          (f) =>
            f.type === "google" &&
            f.subsets?.includes("latin") &&
            f.styles?.includes("normal") &&
            f.weights?.length,
        )
        .map((f) => ({ family: f.family, category: f.category, weights: f.weights ?? [] }))
        .sort((a, b) => a.family.localeCompare(b.family)),
    )
    .catch(() => {
      catalog = undefined; // let the next call try again
      // no network to the catalog (a page that may only reach its own host, say): a short built-in list still lets you pick a font
      return FALLBACK_FONTS;
    });
  return catalog;
}

/** The weight to start from: the preferred one if the font has it, otherwise the nearest it has. */
export function pickWeight(weights: number[], preferred: number): number {
  return weights.reduce(
    (best, w) => (Math.abs(w - preferred) < Math.abs(best - preferred) ? w : best),
    weights[0] ?? 400,
  );
}

/** The Google Fonts CSS URL for one weight of a family, limited to the glyphs of `text` so each switch downloads a few KB. */
export function fontStylesheetUrl(family: string, weight: number, text: string): string {
  const query = new URLSearchParams({
    family: `${family}:wght@${weight}`,
    text,
    display: "swap",
  });
  return `https://fonts.googleapis.com/css2?${query}`;
}

const stylesheets = new Map<string, Promise<void>>();

/** Adds a font's stylesheet once and resolves when it has loaded. Every caller for the same URL shares one promise, so a second caller waits too instead of skipping ahead. */
function loadStylesheet(href: string): Promise<void> {
  let loaded = stylesheets.get(href);
  if (!loaded) {
    loaded = new Promise<void>((resolve) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.onload = () => resolve();
      link.onerror = () => resolve(); // draw with the fallback rather than hang
      document.head.append(link);
    });
    stylesheets.set(href, loaded);
  }
  return loaded;
}

/** Fetches a font for `text` and resolves when it's ready to draw with. Safe to call again for the same font. */
export async function loadFont(family: string, weight: number, text: string): Promise<void> {
  await loadStylesheet(fontStylesheetUrl(family, weight, text));
  await document.fonts.load(`${weight} 1em "${family}"`, text);
}
