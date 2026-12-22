/** Commands a connection may send per second, sustained (spec §8.4). */
export const COMMANDS_PER_SECOND = 20;
/** Commands a connection may send at once (a drag that ends, a few quick clicks). */
export const COMMAND_BURST = 40;

/** How many commands a bucket holds and how fast it refills; each gateway family may have its own. */
export type CommandRateLimits = Readonly<{ burst: number; perSecond: number }>;

/** The bucket every board and session command drains. */
export const BOARD_RATE: CommandRateLimits = {
  burst: COMMAND_BURST,
  perSecond: COMMANDS_PER_SECOND,
};

/** The bucket of `dice:roll`, apart from the board's: a roll costs physics CPU on the server. */
export const DICE_RATE: CommandRateLimits = { burst: 6, perSecond: 2 };

/** The bucket of `chat:send`, apart from the board's and the dice's: a message is cheap, but a
 *  flood of them would bury the conversation of everyone at the table. */
export const CHAT_RATE: CommandRateLimits = { burst: 8, perSecond: 2 };

/** The bucket of `dm:send`, apart from every other: the same pace as the table's chat. */
export const DM_RATE: CommandRateLimits = { burst: 8, perSecond: 2 };

/** The bucket of `dm:typing`: the client sends it a few seconds apart while the person types;
 *  more than that is dropped silently. */
export const DM_TYPING_RATE: CommandRateLimits = { burst: 4, perSecond: 1 };

/** The bucket of `portal:cross`, besides the board's: refusing 64 tokens at a walled exit holds the
 *  event loop for up to 180 ms, so one connection takes at most about 9% of it, sustained. */
export const PORTAL_CROSS_RATE: CommandRateLimits = { burst: 4, perSecond: 0.5 };

/** A token bucket: `tokens` left, as of `updatedAtMs`. */
export type CommandBucket = Readonly<{ tokens: number; updatedAtMs: number }>;

export type CommandRateOutcome = Readonly<{
  allowed: boolean;
  bucket: CommandBucket;
  /** Whole seconds until the next command would pass; 0 when allowed. */
  retryAfterSeconds: number;
}>;

/** A bucket as a fresh connection gets it: full.
 *
 *  Example: `buckets.set(socket, fullBucket(clock.now().getTime()))` */
export function fullBucket(nowMs: number, limits: CommandRateLimits = BOARD_RATE): CommandBucket {
  return { tokens: limits.burst, updatedAtMs: nowMs };
}

/** Whether one more command of a connection passes the limit. The time comes in, so the rule
 *  has no clock; the bucket refills at `limits.perSecond` up to `limits.burst` (20 a second up to
 *  40 by default). A command costs `cost` tokens; one that cannot pay takes nothing, and one
 *  costing more than `burst` never passes.
 *
 *  Example: `const outcome = new CommandRateBo(bucket, DICE_RATE).take(clock.now().getTime())` */
export class CommandRateBo {
  constructor(
    private readonly bucket: CommandBucket,
    private readonly limits: CommandRateLimits = BOARD_RATE,
  ) {}

  take(nowMs: number, cost = 1): CommandRateOutcome {
    const { burst, perSecond } = this.limits;
    const elapsedMs = Math.max(0, nowMs - this.bucket.updatedAtMs);
    const refilled = Math.min(burst, this.bucket.tokens + (elapsedMs * perSecond) / 1000);
    if (refilled >= cost) {
      return {
        allowed: true,
        bucket: { tokens: refilled - cost, updatedAtMs: nowMs },
        retryAfterSeconds: 0,
      };
    }
    const waitMs = ((cost - refilled) * 1000) / perSecond;
    return {
      allowed: false,
      bucket: { tokens: refilled, updatedAtMs: nowMs },
      retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
    };
  }
}
