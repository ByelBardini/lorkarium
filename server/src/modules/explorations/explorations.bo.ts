import type { CampaignAccessBo, CampaignRole } from '../campaigns/campaign-access.bo';
import { ExplorationOffError, PlayerNotFoundError } from './explorations.error';

/** What the rules read of a grid. */
export type ExploredGrid = Readonly<{
  id: string;
  visionMode: 'off' | 'dark' | 'daylight';
  rememberExplored: boolean;
}>;

/** Who may grow and who may erase the explored memory of a grid (spec §3.9): only a player
 *  explores, and only where the grid remembers; only the master (owner or co-master) erases.
 *
 *  Example: `new ExplorationRulesBo(access).requireExplorer(scene)` */
export class ExplorationRulesBo {
  constructor(private readonly access: CampaignAccessBo) {}

  /** The master and the spectator see everything already, so they never send what they see.
   *
   *  Example: `rules.requireExplorer({ id, visionMode: 'off', rememberExplored: true }) // EXPLORATION_OFF` */
  requireExplorer(grid: ExploredGrid): void {
    if (this.access.requireViewer() !== 'player') {
      this.access.forbid('explore as master or spectator', 'the player role');
    }
    if (grid.visionMode !== 'off' && grid.rememberExplored) return;
    throw new ExplorationOffError(grid.id, grid.visionMode, grid.rememberExplored);
  }

  /** Example: `rules.requireEraser() // FORBIDDEN for a player` */
  requireEraser(): void {
    this.access.requireMaster('erase what the players have seen');
  }

  /** The one whose memory is erased must be a player of the table (`role` read from their seat,
   *  `null` without one).
   *
   *  Example: `rules.requireErasedPlayer(biaId, 'spectator') // PLAYER_NOT_FOUND` */
  requireErasedPlayer(userId: string, role: CampaignRole | null): void {
    if (role === 'player') return;
    throw new PlayerNotFoundError(this.access.campaignIdOf(), userId);
  }
}
