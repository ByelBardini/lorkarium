/** Answers kept before the oldest is forgotten: far more than a retry, seconds later, needs. */
export const ANSWERED_ACTIONS_MAX = 1000;

/** What tells a command sent twice from two commands: the `actionId` counts per person, table and
 *  event, so nobody reads the answer given to someone else. */
export type SentAction = Readonly<{
  userId: string;
  campaignId: string;
  event: string;
  actionId: string;
}>;

/** The answers already given, in memory, for the commands where a second run would undo the first
 *  (a crossing sent again would bring the token back). Only what succeeded is kept: a refusal had
 *  no effect and may be tried again. Call it inside the table's queue, so a repeat only looks after
 *  the first one ended. One server instance only (spec §5.7).
 *
 *  Example: `await answered.once({ userId, campaignId, event, actionId }, () => run(command))` */
export class AnsweredActions<Answer> {
  private readonly answers = new Map<string, Answer>();

  constructor(private readonly limit: number = ANSWERED_ACTIONS_MAX) {}

  async once(action: SentAction, work: () => Promise<Answer>): Promise<Answer> {
    const key = [action.userId, action.campaignId, action.event, action.actionId].join(':');
    const given = this.answers.get(key);
    if (given !== undefined) return given;
    const answer = await work();
    this.answers.set(key, answer);
    if (this.answers.size > this.limit) this.forgetOldest();
    return answer;
  }

  private forgetOldest(): void {
    const [oldest] = this.answers.keys();
    if (oldest !== undefined) this.answers.delete(oldest);
  }
}
