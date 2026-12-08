import type {
  InitiativeDicePort,
  InitiativeDiceRequest,
  PreparedInitiativeRoll,
} from '../../src/modules/combat/initiative-dice.port';
import type {
  InitiativeRollDaos,
  InitiativeRollTransactionRunner,
} from '../../src/modules/combat/initiative-roll.service';

/** The dice of the initiative: each `prepare` takes the next total of the queue (1 when it runs
 *  out), keeps the request and writes `prepare` to the shared `journal`; each `publish` writes
 *  `dice:publish` and keeps the request in `published`.
 *
 *  Example: `const dice = new InitiativeDiceFake(scenes.journal, [17, 9]); dice.requests[0]?.label` */
export class InitiativeDiceFake implements InitiativeDicePort {
  readonly requests: InitiativeDiceRequest[] = [];
  readonly published: InitiativeDiceRequest[] = [];
  readonly rollers: string[] = [];

  constructor(
    private readonly journal: string[],
    private readonly totals: number[] = [],
  ) {}

  async prepare(userId: string, request: InitiativeDiceRequest): Promise<PreparedInitiativeRoll> {
    this.journal.push('prepare');
    this.requests.push(request);
    this.rollers.push(userId);
    const total = this.totals.shift() ?? 1;
    const publish = async (): Promise<void> => {
      this.journal.push('dice:publish');
      this.published.push(request);
    };
    return { total, publish };
  }
}

/** Runs the initiative roll on in-memory DAOs and writes `commit` to the scenes' journal once the
 *  work returns (a refusal never commits).
 *
 *  Example: `new InitiativeRollTransactionFake({ scenes, tokens, combat }).run` */
export class InitiativeRollTransactionFake {
  constructor(
    private readonly daos: InitiativeRollDaos & Readonly<{ scenes: { journal: string[] } }>,
  ) {}

  readonly run: InitiativeRollTransactionRunner = async (work) => {
    const result = await work(this.daos);
    this.daos.scenes.journal.push('commit');
    return result;
  };
}
