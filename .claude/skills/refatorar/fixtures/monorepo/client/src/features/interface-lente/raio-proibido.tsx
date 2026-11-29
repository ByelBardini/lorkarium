declare function cn(...classes: unknown[]): string;

/** Acusa a pílula e o raio grande fora das exceções do design system.
 *
 *  Example: `<RaioProibido ativo />` */
export function RaioProibido({ ativo }: { ativo: boolean }): JSX.Element {
  return (
    <div className={cn('rounded-sm border', ativo && 'rounded-full')}>
      <span className="rounded-2xl" />
    </div>
  );
}
