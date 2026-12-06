import { describe, expect, it } from 'vitest';
import * as landingCopyModule from '@/copy/landing-copy';
import {
  type LandingSection,
  type SectionId,
  landingCopy,
  sectionById,
  signUpUrlOf,
} from '@/copy/landing-copy';
import { REPOSITORY_URL } from '@/lib/desktop-release';

describe('signUpUrlOf', () => {
  it('points at the sign-up page of the app', () => {
    expect(signUpUrlOf('https://mesa.lorkarium.com.br')).toBe(
      'https://mesa.lorkarium.com.br/sign-up',
    );
  });

  it('ignores a trailing slash or path on the app address', () => {
    expect(signUpUrlOf('https://mesa.lorkarium.com.br/login/')).toBe(
      'https://mesa.lorkarium.com.br/sign-up',
    );
  });
});

function faqAsking(question: string): (typeof landingCopy.faqs)[number] | undefined {
  return landingCopy.faqs.find((faq) => faq.question === question);
}

describe('landingCopy', () => {
  it('says the paid plans are on sale, no longer "não estão à venda"', () => {
    const price = faqAsking('Quanto custa?');

    expect(price?.answer).not.toMatch(/não estão à venda|acesso antecipado/);
    expect(price?.answer).toMatch(/Apoiador, Narrador e Lenda/);
    expect(price?.link?.href).toBe('/planos/');
  });

  it('answers that the Lorkarium is open source under the AGPL, linking the repository', () => {
    const openSource = faqAsking('O Lorkarium é open source?');

    expect(openSource?.answer).toMatch(/AGPL-3\.0/);
    expect(openSource?.link?.href).toBe(REPOSITORY_URL);
  });
});

describe('landingCopy without the acts', () => {
  it('drops the keys only the old acts read', () => {
    const keys = Object.keys(landingCopy);
    const dead = ['acts', 'steps', 'dice', 'chat', 'combatPoints', 'initiativePoints'];

    expect(keys.filter((key) => dead.includes(key))).toEqual([]);
  });

  it('no longer exports the act lookup', () => {
    expect(Object.keys(landingCopyModule)).not.toContain('actById');
  });

  it('keeps only the feature names the structured data lists, without icon or text', () => {
    const fields = new Set(landingCopy.features.flatMap((feature) => Object.keys(feature)));

    expect([...fields]).toEqual(['title']);
    expect(landingCopy.features.map((feature) => feature.title)).toContain('Grid de combate');
  });
});

describe('landingCopy without the invite', () => {
  it('never asks for an invite in the requirements or the questions', () => {
    const texts = [
      ...landingCopy.requirements.map((requirement) => requirement.value),
      ...landingCopy.faqs.flatMap((faq) => [faq.question, faq.answer]),
    ];

    expect(texts.filter((text) => /convite/i.test(text))).toEqual([]);
  });

  it('says the account is free and made by e-mail', () => {
    const account = landingCopy.requirements.find((requirement) => requirement.label === 'Conta');

    expect(account?.value).toBe('Grátis, pelo e-mail');
  });

  it('answers that the account is created in the app, for adults only', () => {
    const account = faqAsking('Como consigo uma conta?');

    expect(account?.answer).toMatch(/pelo app/);
    expect(account?.answer).toMatch(/18 anos/);
    expect(account?.signUp).toBe(true);
  });
});

describe('landingCopy.faqs', () => {
  it('explains the SmartScreen warning as a missing signature, not a virus, shown once', () => {
    const smartScreen = landingCopy.faqs.find((faq) => faq.question.includes('aviso'));

    expect(smartScreen?.answer).toContain('assinatura digital');
    expect(smartScreen?.answer).toContain('não significa que um vírus');
    expect(smartScreen?.answer).toContain('primeira instalação');
    expect(smartScreen?.answer).toContain('Executar assim mesmo');
  });
});

function linesOf(section: LandingSection): readonly string[] {
  return [...section.lines, ...(section.diceLines ?? []), ...(section.chatLines ?? [])];
}

function textsOf(section: LandingSection): readonly string[] {
  return [section.title, section.lead, ...linesOf(section)];
}

describe('landingCopy.sections', () => {
  it('shows the five sections of the home in order, with lowercase anchors', () => {
    const ids = landingCopy.sections.map((section) => section.id);

    expect(ids).toEqual(['preparar', 'mapa', 'combate', 'dados', 'grupo']);
    expect(ids.every((id) => /^[a-z]+$/.test(id))).toBe(true);
  });

  it('gives every section a title, a lead and its lines', () => {
    for (const section of landingCopy.sections) {
      expect(section.title.length, section.id).toBeGreaterThan(0);
      expect(section.lead.length, section.id).toBeGreaterThan(0);
      expect(linesOf(section).length, section.id).toBeGreaterThan(0);
    }
  });

  it('writes each line as one sentence ending in a period, on one line, up to 160 characters', () => {
    const lines = landingCopy.sections.flatMap(linesOf);
    const misshapen = lines.filter(
      (line) => !line.endsWith('.') || /\n/.test(line) || line.length > 160,
    );

    expect(misshapen).toEqual([]);
  });

  it('splits the dice and chat section into dice lines and chat lines', () => {
    const dice = sectionById('dados');

    expect(dice.diceLines?.[0]).toBe('Do d4 ao d100, com vantagem, desvantagem e rolagem secreta.');
    expect(dice.chatLines?.[0]).toBe(
      'Narre para a mesa, sussurre para um jogador ou abra um grupo privado.',
    );
  });

  it('copies the approved lines of the map and the combat', () => {
    expect(sectionById('mapa').lines).toContain(
      'O que o grupo já explorou continua no mapa, em cinza, sem mostrar quem está lá agora.',
    );
    expect(sectionById('combate').lines).toContain(
      'A arte do token muda conforme os PV caem: inteiro, ferido, à beira da morte.',
    );
  });

  it('never carries the review label "Novo" into a line', () => {
    const labelled = landingCopy.sections.flatMap(linesOf).filter((line) => /Novo/.test(line));

    expect(labelled).toEqual([]);
  });

  it('promises at most the 8 bars a token takes', () => {
    const texts = landingCopy.sections.flatMap(textsOf);

    expect(texts.some((text) => /quantas barras quiser/i.test(text))).toBe(false);
    expect(
      sectionById('combate').lines.filter((line) => line.includes('Até 8 barras')),
    ).toHaveLength(1);
  });

  it('finds a section by its anchor', () => {
    expect(sectionById('mapa').title).toBe('O mapa');
  });

  it('refuses an unknown section naming the value and the accepted ids', () => {
    expect(() => sectionById('recursos' as SectionId)).toThrow(/"recursos".*preparar, mapa/);
  });
});

describe('landingCopy with Kaoru', () => {
  it('never names Kael in the sections', () => {
    expect(landingCopy.sections.flatMap(textsOf).filter((text) => /Kael/.test(text))).toEqual([]);
  });

  it('puts Kaoru in the encounter, played by Caio, and no Kael', () => {
    const names = landingCopy.encounter.combatants.map((combatant) => combatant.name);
    const kaoru = landingCopy.encounter.combatants.find((c) => c.name === 'Kaoru');

    expect(names).not.toContain('Kael');
    expect(kaoru?.detail).toBe('jogado por Caio');
  });
});

describe('landingCopy.encounter', () => {
  const { combatants } = landingCopy.encounter;

  it('lists five combatants in descending initiative', () => {
    const initiatives = combatants.map((combatant) => combatant.initiative);

    expect(combatants).toHaveLength(5);
    expect(initiatives).toEqual([...initiatives].sort((a, b) => b - a));
  });

  it('never has current hit points above the maximum', () => {
    expect(combatants.every((combatant) => combatant.hp <= combatant.maxHp)).toBe(true);
  });

  it('gives the turn to exactly one combatant', () => {
    expect(combatants.filter((combatant) => combatant.hasTurn)).toHaveLength(1);
  });
});
