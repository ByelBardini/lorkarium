import { REPOSITORY_URL } from '@/lib/desktop-release';

// Every promise here maps to a shipped feature documented in docs/context/.

/** A shipped feature, by name: the `featureList` of the structured data. */
export interface FeatureCopy {
  title: string;
}

export interface FaqCopy {
  question: string;
  answer: string;
  /** Answers that send to the sign-up end with the "Criar conta" link to the app. */
  signUp?: boolean;
  /** A page the answer ends with, after the sign-up link (a page of the site or the repository). */
  link?: { label: string; href: string };
}

export interface RequirementCopy {
  label: string;
  value: string;
}

export type SectionId = 'preparar' | 'mapa' | 'combate' | 'dados' | 'grupo';

export interface LandingSection {
  /** The `<section>` id and anchor; lowercase letters only. */
  id: SectionId;
  title: string;
  lead: string;
  /** One sentence per line, shown beside the capture. */
  lines: readonly string[];
  /** Only in `dados`, which also holds the chat (`#chat`): the lines beside the d20. */
  diceLines?: readonly string[];
  /** Only in `dados`: the lines beside the chat capture. */
  chatLines?: readonly string[];
}

export interface ConditionCopy {
  name: string;
  /** Rounds left; `null` lasts until someone removes it. */
  rounds: number | null;
}

export interface CombatantCopy {
  name: string;
  detail: string;
  initiative: number;
  hp: number;
  maxHp: number;
  conditions: readonly ConditionCopy[];
  hasTurn: boolean;
}

export interface EncounterCopy {
  round: number;
  combatants: readonly CombatantCopy[];
}

const features: FeatureCopy[] = [
  { title: 'Grid de combate' },
  { title: 'Iniciativa e rodadas' },
  { title: 'Condições e duração' },
  { title: 'Barras de recursos' },
  { title: 'Biblioteca da mesa' },
  { title: 'Visão, luz e paredes' },
  { title: 'Dados 3D na mesa' },
  { title: 'Chat com o grupo' },
  { title: 'Formas e auras' },
  { title: 'Fichas programáveis' },
  { title: 'Mapas interativos' },
  { title: 'Documentos com abas' },
  { title: 'Patrulhas' },
  { title: 'Personagens da mesa' },
  { title: 'Amigos e perfil' },
];

// The home shows the product in five sections, each with a real capture and plain lines;
// the text is the one approved on the plan's screen, without the review label "Novo".
const sections: LandingSection[] = [
  {
    id: 'preparar',
    title: 'Preparar a campanha',
    lead: 'Mapas, documentos e fichas ficam na biblioteca da mesa, escondidos dos jogadores até você mostrar.',
    lines: [
      'Grids, imagens, mapas e documentos em pastas; cada item aparece para o grupo só quando você decide.',
      'No mapa da região, cada cidade ou masmorra leva a um documento, a um grid ou a outro mapa.',
      'A história, as notas de cada lugar e o diário do grupo em documentos com abas e imagens; um jogador escolhido também escreve.',
      'A ficha do seu sistema em HTML, CSS e JavaScript: ela ajusta as barras do token e põe dados na bandeja.',
      'Tokens prontos, como as invocações do necromante, guardados para arrastar ao mapa na hora.',
    ],
  },
  {
    id: 'mapa',
    title: 'O mapa',
    lead: 'Cada jogador vê o mapa pelos olhos dos próprios personagens.',
    lines: [
      'Uma imagem vira mapa: ajuste o grid e mova os tokens casa a casa, com a régua contando casas e metros.',
      'Paredes, portas e luzes decidem o que cada token enxerga; uma estátua bloqueia a visão pelo próprio contorno.',
      'O que o grupo já explorou continua no mapa, em cinza, sem mostrar quem está lá agora.',
      'Um token escondido aparece só para quem tem visão mágica.',
      'Desenhos à mão livre e ping para apontar um lugar ao grupo.',
      'Áreas de efeito em cone, linha ou círculo marcam as casas atingidas.',
      'O guarda faz a ronda sozinho e para quando alguém o move ou o combate começa.',
    ],
  },
  {
    id: 'combate',
    title: 'O combate',
    lead: 'Você aperta “Próximo turno”; a vez, a rodada e a duração das condições andam sozinhas.',
    lines: [
      'A ordem de iniciativa, a rodada e quem vem a seguir à vista de toda a mesa; criaturas iguais agem numa linha só.',
      'Até 8 barras por token, como PV, mana e escudo; digite −7 ou +5 direto na barra.',
      'Condições com duração que desce no turno de quem sofre, com ícone escolhido entre mais de 4 mil e busca em português.',
      'A arte do token muda conforme os PV caem: inteiro, ferido, à beira da morte.',
      'Ciclos que viram a cada rodada, como dia e noite ou a maré, com aviso para a mesa.',
      'O druida vira lobo e mantém PV e condições; cada token tem até 8 formas e auras.',
    ],
  },
  {
    id: 'dados',
    title: 'Dados e chat',
    lead: 'A mesa inteira vê o mesmo arremesso cair, e a conversa fica ao lado do mapa.',
    lines: [],
    diceLines: [
      'Do d4 ao d100, com vantagem, desvantagem e rolagem secreta.',
      'Partes com nome na bandeja: o histórico mostra “Acerto 17 + Bênção 3”.',
      'Rolagens salvas em pastas, para repetir ataques e testes.',
    ],
    chatLines: [
      'Narre para a mesa, sussurre para um jogador ou abra um grupo privado.',
      'Fale como o seu personagem, com balão sobre o token.',
      '/r rola dados e /w manda um sussurro, sem sair do chat.',
    ],
  },
  {
    id: 'grupo',
    title: 'O grupo',
    lead: 'Passe o código da mesa. Quem entra chega como espectador, e você decide quem joga.',
    lines: [
      'Promova espectadores a jogadores e escolha os tokens de cada um.',
      'O personagem do jogador divide PV, condições e ficha entre todos os tokens ligados a ele.',
      'Amigos pelo @, quem está online agora e conversa fora da mesa.',
      'Perfil com foto, banner, bio, a reputação de quem jogou com você e quantos 20 naturais você tirou.',
    ],
  },
];

// The demo table "Os Sinos de Vharn" at round 3, the same state as the site captures.
const encounter: EncounterCopy = {
  round: 3,
  combatants: [
    {
      name: 'Lyra',
      detail: 'jogado por Caio',
      initiative: 19,
      hp: 22,
      maxHp: 27,
      conditions: [{ name: 'Concentrando', rounds: null }],
      hasTurn: false,
    },
    {
      name: 'Bandidos ×6',
      detail: '6 de 6 de pé',
      initiative: 15,
      hp: 44,
      maxHp: 66,
      conditions: [],
      hasTurn: false,
    },
    {
      name: 'Kaoru',
      detail: 'jogado por Caio',
      initiative: 14,
      hp: 38,
      maxHp: 45,
      conditions: [{ name: 'Abençoado', rounds: 8 }],
      hasTurn: false,
    },
    {
      name: 'Ogro das Cinzas',
      detail: 'NPC',
      initiative: 11,
      hp: 41,
      maxHp: 68,
      conditions: [{ name: 'Envenenado', rounds: 2 }],
      hasTurn: true,
    },
    {
      name: 'Thoren',
      detail: 'jogado por Caio',
      initiative: 8,
      hp: 6,
      maxHp: 32,
      conditions: [{ name: 'Abençoado', rounds: 8 }],
      hasTurn: false,
    },
  ],
};

const requirements: RequirementCopy[] = [
  { label: 'Sistema', value: 'Windows 10 ou 11, 64 bits' },
  { label: 'Conta', value: 'Grátis, pelo e-mail' },
  { label: 'Instalação', value: 'Sem permissão de administrador' },
  { label: 'Internet', value: 'Conexão necessária durante a sessão' },
];

const faqs: FaqCopy[] = [
  {
    question: 'Quanto custa?',
    answer:
      'Jogar é de graça: toda conta começa no plano Grátis, que tem limites menores que os tetos citados nesta página (uma mesa como dono e 1 barra por token, por exemplo). Para ir além, os planos pagos Apoiador, Narrador e Lenda são assinados no app, por cartão ou Pix, e podem ser cancelados quando você quiser.',
    link: { label: 'Ver os planos', href: '/planos/' },
  },
  {
    question: 'O Lorkarium é open source?',
    answer:
      'Sim. O código é aberto, sob a licença AGPL-3.0: você pode ler, estudar, modificar e redistribuir. Quem oferecer uma versão modificada como serviço tem que publicar o código dela. O nome e o logo do Lorkarium não fazem parte da licença.',
    link: { label: 'Ver o código-fonte', href: REPOSITORY_URL },
  },
  {
    question: 'Como consigo uma conta?',
    answer:
      'O cadastro é feito pelo app, com o seu e-mail, e é só para maiores de 18 anos. Abra o link que chega no e-mail para escolher seu nome de usuário e sua senha.',
    signUp: true,
  },
  {
    question: 'Funciona no Mac, no Linux ou no celular?',
    answer:
      'O aplicativo está disponível para Windows 10 e 11. No Mac e no Linux, use o navegador com a mesma conta. Ainda não há suporte para jogar pelo celular.',
  },
  {
    question: 'Os jogadores também precisam baixar?',
    answer:
      'Não. Cada participante pode escolher entre o aplicativo para Windows e o navegador. Com uma conta criada, basta usar o código para entrar na mesa do grupo.',
  },
  {
    question: 'Funciona com qual sistema de RPG?',
    answer:
      'O Lorkarium não aplica as regras de um sistema específico. Você configura barras, condições e iniciativa conforme a mesa, seja de D&D, Tormenta20, Ordem Paranormal ou um sistema próprio, e pode programar a ficha do seu sistema. A interpretação das regras continua com o grupo.',
  },
  {
    question: 'Minhas mesas ficam salvas?',
    answer:
      'Sim. Mapas, tokens, personagens, fichas, documentos, condições, rolagens salvas e a biblioteca ficam na sua conta e podem ser acessados de outro computador. As mensagens do chat e o histórico de resultados dos dados ficam apenas no navegador durante a visita à mesa, e quem entra depois não recebe o histórico anterior. As conversas com amigos ficam só no seu aparelho.',
  },
  {
    question: 'Posso rolar dados pelo chat?',
    answer:
      'Sim. Digite /r 1d20+5 para uma rolagem pública ou /gr 1d20+5 para uma rolagem visível apenas para você e os mestres. Pela aba Dados, você também pode montar fórmulas, aplicar vantagem ou desvantagem e salvar as rolagens usadas naquela mesa.',
  },
  {
    question: 'Posso conversar com amigos fora da mesa?',
    answer:
      'Sim. Adicione amigos pelo @ e converse em particular pela tela de Amigos enquanto os dois estão online. Você também pode ficar invisível. As conversas ficam no seu aparelho, não no servidor.',
  },
  {
    question: 'Por que o Windows mostra um aviso ao instalar?',
    answer:
      'O SmartScreen mostra “O Windows protegeu o computador” para programas que ele ainda não conhece. O instalador do Lorkarium ainda não tem a assinatura digital de um editor reconhecido pelo Windows, por isso aparece como “Editor desconhecido”. O aviso não significa que um vírus foi encontrado. Se você baixou pelo link deste site, selecione “Mais informações” e depois “Executar assim mesmo”. Isso só acontece na primeira instalação: as atualizações são feitas pelo próprio aplicativo.',
  },
];

export const landingCopy = {
  features,
  sections,
  encounter,
  requirements,
  faqs,
} as const;

/**
 * The section of the home with this anchor.
 * Example: `sectionById('mapa').title // 'O mapa'`
 */
export function sectionById(id: SectionId): LandingSection {
  const section = sections.find((candidate) => candidate.id === id);
  if (!section)
    throw new Error(
      `No landing section with id "${id}"; expected one of ${sections.map((s) => s.id).join(', ')}`,
    );
  return section;
}

/**
 * The sign-up page of the app, where an account is created by e-mail.
 * Example: `signUpUrlOf('https://mesa.lorkarium.com.br') // 'https://mesa.lorkarium.com.br/sign-up'`
 */
export function signUpUrlOf(appUrl: string): string {
  return new URL('/sign-up', appUrl).href;
}
