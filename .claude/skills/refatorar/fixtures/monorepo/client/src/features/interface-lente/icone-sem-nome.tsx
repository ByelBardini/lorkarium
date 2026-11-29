declare const Button: (props: Record<string, unknown>) => JSX.Element;
declare const XIcon: () => JSX.Element;

/** Um botão de ícone sem nome acessível e três com nome.
 *
 *  Example: `<IconeSemNome />` */
export function IconeSemNome(): JSX.Element {
  return (
    <div>
      <Button size="icon">
        <XIcon />
      </Button>
      <Button size="icon" aria-label="Fechar">
        <XIcon />
      </Button>
      <Button size="icon-sm" aria-labelledby="titulo-do-painel" />
      <Button size="icon">
        <XIcon />
        <span className="sr-only">Fechar</span>
      </Button>
    </div>
  );
}
