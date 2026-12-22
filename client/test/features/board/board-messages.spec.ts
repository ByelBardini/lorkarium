import { initiativeExpressionOf } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import {
  addPlayersNotice,
  boardCommandFailureMessage,
  connectionStatusLine,
  deleteSelectionQuestion,
  initiativeModifierMessage,
  initiativeRollFailureMessage,
  keptTokensNotice,
  movedAnnouncement,
  npcRollFailureMessage,
  pingAnnouncement,
  portalCrossFailureMessage,
  resizedAnnouncement,
  roleChangedNotice,
  selectedAnnouncement,
  tokenCommandFailureMessage,
} from '@/features/board/board-messages';

describe('a token off the cells is announced to the hundredth', () => {
  it('selected and moved read short positions', () => {
    expect(selectedAnnouncement('Kael', 3.015625, 2.5)).toBe(
      'Kael selecionado, coluna 4,02, linha 3,5',
    );
    expect(movedAnnouncement('Kael', 3.015625, 2)).toBe('Kael foi para a coluna 4,02, linha 3');
  });
});

describe('connectionStatusLine', () => {
  it.each([
    ['connecting', 'loading', 'Conectando à mesa…'],
    ['reconnecting', 'ready', 'Reconectando…'],
    ['live', 'loading', 'Carregando o tabuleiro…'],
    ['live', 'ready', ''],
    ['live', 'failed', ''],
    ['failed', 'loading', ''],
  ] as const)('presence %s with the board %s reads "%s"', (presence, board, line) => {
    expect(connectionStatusLine(presence, board)).toBe(line);
  });
});

describe('boardCommandFailureMessage', () => {
  it.each([
    ['forbidden', 'Só o mestre pode fazer isso.'],
    ['rate_limited', 'Muitas ações seguidas. Espere um instante.'],
    ['offline', 'Sem conexão com o servidor. Confira sua internet e tente de novo.'],
    ['stale_undo', 'Alguém mexeu nisso depois; não dá para desfazer.'],
    ['drawing_limit', 'A cena já tem desenhos demais. Apague alguns antes.'],
    ['token_limit', 'A cena já tem o máximo de 500 tokens.'],
    ['token_blocker_limit', 'A cena já tem o máximo de 50 tokens que bloqueiam a visão.'],
    ['effect_area_not_found', 'Essa área não está mais na mesa.'],
    ['effect_area_limit', 'A cena já tem áreas demais. Apague algumas antes.'],
    ['drawing_not_found', 'Esse desenho não está mais na mesa.'],
    ['member_not_found', 'Essa pessoa não está mais na mesa.'],
    ['no_free_cells', 'Não há casas livres neste grid.'],
    ['portal_not_found', 'Esse portal não está mais na mesa.'],
    ['portal_limit', 'O grid já tem portais demais. Apague algum antes.'],
    ['portal_ends_overlap', 'Os dois lados do portal não podem ocupar a mesma casa.'],
  ] as const)('%s reads "%s"', (failure, message) => {
    expect(boardCommandFailureMessage(failure)).toBe(message);
  });

  it('a plan refusal reads the sentence of the plan, not a generic one', () => {
    const planLimit = { resource: 'tokenBars', limit: 1, plan: 'free' } as const;
    expect(boardCommandFailureMessage({ kind: 'plan_limit', planLimit })).toBe(
      'Esta mesa usa o plano Grátis, que permite até 1 barra por token. O Narrador libera 4.',
    );
  });
});

describe('tokenCommandFailureMessage', () => {
  it.each([
    ['forbidden', 'Esse token não é seu.'],
    ['out_of_scene', 'Fora da cena.'],
    ['turn_changed', 'A vez já passou.'],
    ['combat_active', 'Já há um combate nesta cena.'],
    ['rate_limited', 'Muitas ações seguidas. Espere um instante.'],
  ] as const)('%s reads "%s"', (failure, message) => {
    expect(tokenCommandFailureMessage(failure)).toBe(message);
  });
});

describe('portalCrossFailureMessage', () => {
  it.each([
    ['no_free_cells', 'Não há casa livre na saída. Espere alguém sair e tente de novo.'],
    ['forbidden', 'Esse token não é seu.'],
    ['not_on_portal', 'Para atravessar, o token precisa estar no portal.'],
    ['portal_not_found', 'Esse portal não está mais na mesa.'],
    ['offline', 'Sem conexão com o servidor. Confira sua internet e tente de novo.'],
  ] as const)('%s reads "%s"', (failure, message) => {
    expect(portalCrossFailureMessage(failure)).toBe(message);
  });
});

describe('announcements', () => {
  it('count cells from 1', () => {
    expect(selectedAnnouncement('Kael', 7, 5)).toBe('Kael selecionado, coluna 8, linha 6');
    expect(movedAnnouncement('Kael', 8, 5)).toBe('Kael foi para a coluna 9, linha 6');
  });
});

describe('resizedAnnouncement', () => {
  it('says the new sides in cells, with a comma for half a cell', () => {
    expect(resizedAnnouncement('Kael', { width: 2, height: 1.5 })).toBe(
      'Kael agora ocupa 2 × 1,5 casas.',
    );
  });
});

describe('deleteSelectionQuestion', () => {
  it('one token alone is asked by its name', () => {
    expect(
      deleteSelectionQuestion({ tokenNames: ['Goblin'], drawings: 0, areas: 0, walls: 0 }),
    ).toBe('Excluir Goblin?');
  });

  it.each([
    [
      { tokenNames: ['Goblin', 'Lobo'], drawings: 1, areas: 0, walls: 0 },
      'Excluir 2 tokens e 1 desenho?',
    ],
    [
      { tokenNames: ['Goblin'], drawings: 0, areas: 2, walls: 3 },
      'Excluir 1 token, 2 áreas e 3 paredes?',
    ],
    [
      { tokenNames: ['Goblin'], drawings: 2, areas: 1, walls: 1 },
      'Excluir 1 token, 2 desenhos, 1 área e 1 parede?',
    ],
  ])('%j reads "%s"', (selection, question) => {
    expect(deleteSelectionQuestion(selection)).toBe(question);
  });
});

describe('addPlayersNotice', () => {
  it('names who was skipped, one or several', () => {
    expect(addPlayersNotice({ created: 2, skipped: ['Davi'] })).toBe('Davi ainda não tem token.');
    expect(addPlayersNotice({ created: 0, skipped: ['Davi', 'Edu'] })).toBe(
      'Davi e Edu ainda não têm token.',
    );
  });

  it('says everyone was there when nobody was placed, and nothing when the tokens arrive', () => {
    expect(addPlayersNotice({ created: 0, skipped: [] })).toBe('Os jogadores já estão neste grid.');
    expect(addPlayersNotice({ created: 2, skipped: [] })).toBeNull();
  });
});

describe('character refusals', () => {
  it.each([
    ['character_already_placed', 'Esse personagem já tem um token neste grid.'],
    ['no_free_cells', 'Não há casas livres neste grid.'],
  ] as const)('%s reads "%s"', (failure, message) => {
    expect(boardCommandFailureMessage(failure)).toBe(message);
  });
});

describe('pingAnnouncement', () => {
  it('a ping at (5.5, 2.2) is announced by the cell it falls in, counted from 1', () => {
    expect(pingAnnouncement('Bia', 5.5, 2.2)).toBe('Bia marcou um ponto (coluna 6, linha 3).');
  });

  it('a ping on the corner of the grid is the first cell', () => {
    expect(pingAnnouncement('Ana', 0, 0)).toBe('Ana marcou um ponto (coluna 1, linha 1).');
  });
});

describe('roleChangedNotice', () => {
  it.each([
    ['player', 'Agora você é jogador nesta mesa.'],
    ['spectator', 'Agora você assiste a esta mesa.'],
    ['master', 'Agora você é mestre desta mesa.'],
  ] as const)('becoming %s reads "%s"', (role, notice) => {
    expect(roleChangedNotice(role)).toBe(notice);
  });
});

describe('keptTokensNotice', () => {
  it.each([
    [1, '1 token que não é seu fica.'],
    [2, '2 tokens que não são seus ficam.'],
  ])('%i kept reads "%s"', (count, text) => {
    expect(keptTokensNotice(count)).toBe(text);
  });
});

describe('initiative refusals', () => {
  it.each([
    ['initiative_already_set', 'Essa iniciativa já foi rolada.'],
    ['rolling_initiative', 'A mesa ainda está rolando iniciativa.'],
    ['initiative_phase_over', 'A rodada 1 já começou.'],
    ['invalid_initiative', 'O total da iniciativa passou de ±999.'],
    ['invalid_dice_expression', 'Modificador ilegível: confira a notação, por exemplo 5+1d6.'],
  ] as const)('%s reads "%s"', (failure, text) => {
    expect(tokenCommandFailureMessage(failure)).toBe(text);
  });

  it('a roll refused by the bucket says how long to wait', () => {
    expect(initiativeRollFailureMessage('rate_limited', 2)).toBe(
      'Muitas rolagens seguidas. Tente de novo em 2 s.',
    );
  });

  it('a bucket refusal without the wait reads the general sentence', () => {
    expect(initiativeRollFailureMessage('rate_limited')).toBe(
      'Muitas ações seguidas. Espere um instante.',
    );
  });

  it('"Rolar NPCs" refused names what did not pass', () => {
    expect(npcRollFailureMessage('rate_limited', 2)).toBe(
      'Não deu para rolar os NPCs: muitas rolagens seguidas. Tente de novo em 2 s.',
    );
  });
});

describe('initiativeModifierMessage', () => {
  const refusalOf = (modifier: string): unknown => {
    try {
      initiativeExpressionOf('1d20', modifier);
    } catch (error) {
      return error;
    }
    throw new Error(`modifier '${modifier}' was accepted: expected a refusal`);
  };

  it('an unreadable modifier reads "Modificador ilegível:" and the reason', () => {
    expect(initiativeModifierMessage(refusalOf('5+d'))).toMatch(/^Modificador ilegível: .+/);
  });

  it('a table die says only numbered dice go in', () => {
    expect(initiativeModifierMessage(refusalOf('1dF'))).toBe(
      'O modificador só leva dados numerados e números: nada de dado da mesa.',
    );
  });

  it('a modifier past 100 characters names the ceiling', () => {
    expect(initiativeModifierMessage(refusalOf('1'.repeat(101)))).toBe(
      'O modificador pode ter no máximo 100 caracteres.',
    );
  });

  it('anything but a notation error goes on up', () => {
    const boom = new TypeError('boom');

    expect(() => initiativeModifierMessage(boom)).toThrow(boom);
  });
});
