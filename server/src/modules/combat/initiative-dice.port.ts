/** One initiative roll as the dice module throws it: one piece, the table formula plus the
 *  modifier, under the label of the entry. */
export type InitiativeDiceRequest = Readonly<{
  campaignId: string;
  label: string;
  parts: { label: null; expression: string }[];
  visibility: 'public' | 'masters';
  aspect: number;
}>;

/** A roll thrown and not out yet: the combat saves `total`, commits, and only then publishes. */
export type PreparedInitiativeRoll = Readonly<{
  total: number;
  publish: () => Promise<void>;
}>;

/** The dice the combat rolls with (the dice module's `DiceService` fulfills it by structure), so
 *  the combat never imports the dice service. */
export interface InitiativeDicePort {
  prepare(userId: string, request: InitiativeDiceRequest): Promise<PreparedInitiativeRoll>;
}
