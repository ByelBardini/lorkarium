declare const user: { color: string };

/** Acusa a cor escrita no código; cala o token e a cor que vem de dado.
 *
 *  Example: `<CorCrua />` */
export function CorCrua(): JSX.Element {
  return (
    <div>
      <span className="bg-[#C5A46D]" />
      <span style={{ color: '#fff' }} />
      <span className="bg-primary" />
      <span style={{ color: user.color }} />
    </div>
  );
}
