/** Acusa o tamanho e o espaço fora da escala; cala a variável e a grade.
 *
 *  Example: `<ValorArbitrario />` */
export function ValorArbitrario(): JSX.Element {
  return (
    <div className="grid-cols-[1fr_auto] w-[var(--x)]">
      <span className="text-[13px] p-[7px]" />
    </div>
  );
}
