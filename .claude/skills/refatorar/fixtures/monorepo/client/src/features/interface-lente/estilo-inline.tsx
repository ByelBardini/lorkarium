/** Acusa o `style` com literal fixo; cala o valor calculado.
 *
 *  Example: `<EstiloInline x={4} />` */
export function EstiloInline({ x }: { x: number }): JSX.Element {
  return (
    <div style={{ marginTop: 8 }}>
      <span style={{ left: x }} />
    </div>
  );
}
