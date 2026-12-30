const CARD_WIDTHS = [640, 960] as const;

export const CARD_IMAGE_SIZES = '(min-width: 62rem) 24vw, (min-width: 34rem) 50vw, 100vw';

/**
 * Derive the deployable card variants without changing the projects schema.
 * Full-size sources remain the canonical images for case-study details.
 */
export function cardImage(src: string): { src: string; srcset?: string } {
  const queryStart = src.indexOf('?');
  const pathname = queryStart === -1 ? src : src.slice(0, queryStart);
  if (!pathname.toLowerCase().endsWith('.webp')) return { src };

  const base = pathname.slice(0, -'.webp'.length);
  const query = queryStart === -1 ? '' : src.slice(queryStart);
  const variant = (width: number) => `${base}-card-${width}.webp${query}`;
  return {
    src: variant(CARD_WIDTHS[0]),
    srcset: CARD_WIDTHS.map((width) => `${variant(width)} ${width}w`).join(', '),
  };
}
