import { useState } from 'react';
import type { PortalAttempt } from './use-portal-pair-actions';

type Draft = Readonly<{ text: string; confirmed: string; sent: boolean }>;

export type ConfirmedDraft = Readonly<{
  /** What was typed and not confirmed yet, or the confirmed value. */
  text: string;
  /** Typed and not sent: what leaving the field has to deal with. */
  pending: boolean;
  /** Why the server refused the last one sent. */
  refusal: string | null;
  type: (text: string) => void;
  /** Back to the confirmed value. */
  drop: () => void;
  /** Keeps what was typed in sight until the confirmed value changes; refused, drops it. */
  send: (request: () => Promise<PortalAttempt>) => Promise<void>;
}>;

/** A text field over a value only the server changes: it shows what is typed until the confirmed
 *  value catches up, and goes back to the confirmed one when refused.
 *
 *  Example: `const name = useConfirmedDraft(portal.name ?? ''); <Input value={name.text} />` */
export function useConfirmedDraft(confirmed: string): ConfirmedDraft {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  // A new confirmed value answers what was sent; what is still being typed goes on over it.
  if (draft && draft.confirmed !== confirmed) setDraft(draft.sent ? null : { ...draft, confirmed });
  const text = draft?.text ?? confirmed;
  return {
    text,
    pending: draft !== null && !draft.sent,
    refusal,
    type: (typed) => {
      setRefusal(null);
      setDraft({ text: typed, confirmed, sent: false });
    },
    drop: () => setDraft(null),
    send: async (request) => {
      const sent: Draft = { text, confirmed, sent: true };
      setDraft(sent);
      const attempt = await request();
      setRefusal(attempt.refusal);
      if (!attempt.done) setDraft((current) => (current === sent ? null : current));
    },
  };
}
