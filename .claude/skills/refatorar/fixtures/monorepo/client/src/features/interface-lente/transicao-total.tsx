declare function cva(base: string, options?: unknown): () => string;

/** Acusa o `transition-all`; cala a transição de uma propriedade só.
 *
 *  Example: `chipVariants()` */
export const chipVariants = cva('transition-all', {
  variants: { tone: { quiet: 'transition-colors' } },
});
