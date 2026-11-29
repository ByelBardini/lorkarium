/** Acusa os três pontos no texto; cala a reticência tipográfica e o spread.
 *
 *  Example: `<Reticencias title="Mesa" />` */
export function Reticencias(props: { title: string }): JSX.Element {
  return (
    <div>
      <p>Carregando...</p>
      <p>Carregando…</p>
      <Reticencias {...props} />
    </div>
  );
}
