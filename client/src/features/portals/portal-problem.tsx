/** Why something typed or asked in the portals panel did not go, right under where it was done;
 *  nothing without a `text`.
 *
 *  Example: `<PortalProblem text={attempt.refusal} />` */
export function PortalProblem({
  id,
  text,
}: Readonly<{ id?: string; text: string | null }>): React.JSX.Element | null {
  if (text === null) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive-text">
      {text}
    </p>
  );
}
