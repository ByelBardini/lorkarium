import type { CustomDiceChangedDto } from '@lorkarium/contracts';

/** Tells the whole table, after the commit, the catalog of custom dice as it now is. */
export interface CustomDicePublisherPort {
  customDiceChanged(event: CustomDiceChangedDto): void;
}
