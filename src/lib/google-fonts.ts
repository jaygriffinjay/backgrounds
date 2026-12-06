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
    .catch((error) => {
      catalog = undefined; // let the next call try again
      throw error;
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
