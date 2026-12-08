import { writeStoredChoice, type ChoiceStorage } from './stored-choice';

/** Whose modifier it is: the account, the table and the entry's first token. */
export type InitiativeModifierOwner = Readonly<{
  accountId: string;
  campaignId: string;
  tokenId: string;
}>;

/** Where the modifier of a token is kept in the browser.
 *
 *  Example: `initiativeModifierKeyOf({ accountId, campaignId, tokenId }) // 'lorkarium.initiative.…'` */
export function initiativeModifierKeyOf(owner: InitiativeModifierOwner): string {
  return `lorkarium.initiative.${owner.accountId}.${owner.campaignId}.${owner.tokenId}`;
}

/** The modifier last rolled with for this key, or `''` (nothing kept, or a storage that throws):
 *  a convenience, never state.
 *
 *  Example: `readInitiativeModifier(window.localStorage, key) // '5+1d6'` */
export function readInitiativeModifier(storage: ChoiceStorage, key: string): string {
  try {
    return storage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

/** Keeps the modifier of a confirmed roll; a storage that throws keeps nothing.
 *
 *  Example: `writeInitiativeModifier(window.localStorage, key, '5+1d6')` */
export function writeInitiativeModifier(storage: ChoiceStorage, key: string, text: string): void {
  writeStoredChoice(storage, key, text);
}
