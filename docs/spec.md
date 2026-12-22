# RPG VTT — Documento de Planejamento e Arquitetura

**Versão:** 0.1.0  
**Status:** Planejamento inicial  
**Tipo:** Projeto pessoal / Plataforma Web Multiplayer  
**Linguagem principal:** TypeScript  
**Arquitetura:** Monólito modular, client-server  
**Público-alvo:** Mestres e jogadores de RPG de mesa

---

## 1. Visão geral

O RPG VTT (Virtual Tabletop) será uma plataforma web voltada à execução e ao gerenciamento de combates em RPG de mesa.

A aplicação permitirá que mestres criem cenários de combate utilizando mapas e grids personalizáveis, posicionem personagens e criaturas, acompanhem rodadas, turnos, pontos de vida e condições e compartilhem essas informações em tempo real com outros participantes pela internet.

O sistema terá como princípio a independência de regras: não ficará limitado a D&D, Pathfinder, Tormenta ou qualquer outro sistema específico.

Inicialmente, funcionará como um gerenciador visual e interativo de combate. Futuramente, poderá evoluir para ferramentas de gerenciamento de campanhas, personagens, mapas e automações.

### 1.1. Problema que pretende resolver

Durante sessões de RPG, mestres frequentemente utilizam ferramentas separadas para:

- Exibir mapas de combate.
- Controlar a posição dos personagens.
- Acompanhar iniciativas e rodadas.
- Gerenciar pontos de vida.
- Identificar condições e efeitos.
- Compartilhar informações com os jogadores.

O projeto pretende centralizar essas atividades em uma interface única, com sincronização em tempo real.

### 1.2. Objetivo principal

Construir um sistema visual, flexível e acessível pelo navegador, capaz de administrar combates de RPG com múltiplos participantes conectados simultaneamente.

### 1.3. Objetivos específicos

- Permitir criação e personalização de cenas.
- Importar imagens para utilização como mapas.
- Implementar grids quadrados, com possibilidade futura de grids hexagonais.
- Permitir criação, posicionamento e movimentação de tokens.
- Sincronizar modificações em tempo real.
- Desenvolver um tracker de combate baseado em turnos e rodadas.
- Gerenciar pontos de vida e condições.
- Diferenciar permissões de mestres, jogadores e espectadores.
- Salvar e recuperar sessões.
- Manter uma arquitetura extensível e modular.

---

## 2. Princípios do projeto

### 2.1. Independência de sistemas de RPG

O sistema deve fornecer ferramentas genéricas para gerenciamento de combate.

Regras específicas de RPG deverão ser implementadas posteriormente como configurações, módulos ou extensões.

Por exemplo, uma condição poderá representar "Atordoado", mas o sistema não deverá presumir inicialmente quais penalidades essa condição aplica.

### 2.2. Servidor autoritativo

O backend será a autoridade sobre o estado compartilhado.

O frontend poderá solicitar operações, mas será responsabilidade do servidor validar permissões, executar mudanças e comunicar os resultados aos participantes autorizados.

### 2.3. Separação entre lógica e representação

As regras de combate e a representação gráfica deverão existir em módulos independentes.

O motor de combate não deverá depender diretamente de React, PixiJS, Fastify ou Socket.IO.

### 2.4. Desenvolvimento incremental

O sistema deverá ser desenvolvido em entregas pequenas e funcionais.

Cada etapa deverá produzir uma funcionalidade testável, evitando implementar muitos sistemas parcialmente concluídos.

### 2.5. Simplicidade operacional

A infraestrutura inicial deverá exigir poucos serviços e permitir execução local e implantação em uma VPS.

Não serão utilizados microserviços, Kubernetes ou infraestrutura distribuída no MVP.

### 2.6. Segurança desde o início

Autenticação, autorização, validação de entrada e isolamento dos dados entre campanhas deverão fazer parte da arquitetura inicial, não ser adicionados somente ao final.

---

## 3. Escopo funcional

### 3.1. Gerenciamento de campanhas

O mestre poderá:

- Criar campanhas.
- Definir nome e descrição.
- Criar múltiplas cenas em uma campanha.
- Selecionar a cena ativa.
- Gerenciar participantes.
- Abrir e encerrar sessões.

Uma campanha poderá conter diversos combates e cenas reutilizáveis.

### 3.2. Gerenciamento de cenas

Uma cena será o ambiente visual no qual os tokens serão posicionados.

Funcionalidades:

- Criar, editar e excluir cenas.
- Importar uma imagem de fundo.
- Definir dimensões da cena.
- Configurar tamanho e origem do grid.
- Mostrar ou ocultar linhas do grid.
- Alterar opacidade e aparência do grid.
- Salvar posições dos tokens.
- Reabrir cenas anteriormente configuradas.
- Ligar o movimento livre em um grid (extensão aprovada, só o mestre): os tokens arrastados naquele grid caem onde forem soltos, em passos de 1/64 de casa, em vez de encaixar. As paredes continuam barrando o jogador, a régua mostra uma casa decimal, e ao desligar os tokens ficam onde estão e voltam a encaixar quando arrastados. Criar token e pontos de patrulha continuam encaixados.
- Ligar dois pontos do mesmo grid por um par de portais (extensão aprovada, só o mestre e o co-mestre configuram): cada ponta ocupa de 1 a 10 casas inteiras de largura e de altura, com uma cor do par, um nome opcional e uma imagem opcional por ponta. Quem para um token em cima de uma ponta recebe a pergunta "Atravessar?" e, no sim, o token some dali e aparece na outra, no centro dela ou na casa livre mais perto; a volta é igual. Passar por cima não pergunta, e chegar por um portal também não. Um grupo atravessa inteiro ou não atravessa. O portal salta as paredes entre as pontas.

Inicialmente, somente grids quadrados serão implementados.

O modelo de dados deverá permitir adicionar outros formatos posteriormente.

### 3.3. Motor gráfico

O motor gráfico será responsável por:

- Renderizar mapas.
- Renderizar grid.
- Renderizar tokens.
- Permitir movimentação da câmera.
- Aplicar zoom.
- Selecionar elementos.
- Arrastar e posicionar tokens.
- Exibir informações sobre os tokens.
- Exibir barras de vida e condições.
- Animar movimentações.

O motor gráfico será executado no navegador.

### 3.4. Sistema de tokens

Um token representa visualmente uma entidade dentro de uma cena.

Propriedades iniciais:

- Identificador único.
- Referência à cena.
- Referência opcional a um personagem ou criatura.
- Nome.
- Imagem.
- Posição X e Y.
- Tamanho em células.
- Rotação.
- Visibilidade.
- Pontos de vida atuais.
- Pontos de vida máximos.
- Condições ativas.
- Participantes autorizados a controlá-lo.

Funcionalidades:

- Criar token.
- Editar token.
- Duplicar token.
- Remover token.
- Arrastar token.
- Selecionar múltiplos tokens (evolução posterior).
- Vincular token a personagem.
- Exibir barras de vida.
- Exibir identificadores e condições.
- Patrulha do token: o mestre desenha um caminho em loop que o token percorre sozinho para todos, deslizando ou de casa em casa (pausa ao ser mexido à mão ou entrar no combate).

A posição visual deverá ser derivada de coordenadas de mundo, não de coordenadas da tela.

### 3.5. Gerenciamento de combate

O módulo de combate permitirá:

- Iniciar e encerrar combate.
- Adicionar e remover participantes.
- Definir iniciativa.
- Ordenar participantes pela iniciativa.
- Identificar o participante ativo.
- Avançar turno.
- Avançar rodada.
- Alterar ordem de iniciativa manualmente.
- Registrar condições.
- Ajustar pontos de vida.
- Sincronizar informações com os participantes conectados.

O controle de rodadas deverá ser independente das regras específicas de cada sistema.

### 3.6. Sistema de pontos de vida

Cada token poderá possuir:

- HP atual.
- HP máximo.
- HP temporário (o `temp` de qualquer barra: a subtração gasta primeiro, a soma não o alcança).
- Barra visual de HP.
- Preferências de exibição da barra.

O mestre poderá modificar os valores numericamente.

A interface deverá refletir imediatamente mudanças confirmadas pelo servidor.

### 3.7. Sistema de condições

As condições serão configuráveis.

Cada condição terá:

- Identificador.
- Nome.
- Descrição.
- Ícone.
- Cor visual.
- Duração opcional.
- Unidade de duração.
- Referência opcional ao turno ou rodada de expiração.

Exemplos:

- Atordoado.
- Caído.
- Envenenado.
- Invisível.
- Imobilizado.
- Amedrontado.

No MVP, condições serão marcadores informativos. A aplicação automática de efeitos mecânicos ficará para versões futuras.

### 3.8. Sessões multiplayer

O mestre poderá criar uma sessão e compartilhar um convite.

Os jogadores poderão:

- Acessar pelo navegador.
- Entrar com identificação.
- Visualizar cenas autorizadas.
- Movimentar tokens permitidos.
- Acompanhar as atualizações em tempo real.
- Reconectar sem perder o estado da sessão.

O MVP suportará um servidor central e múltiplos participantes simultâneos por sessão.

### 3.9. Permissões

Serão considerados inicialmente três papéis.

**Mestre**

- Administração da campanha.
- Controle completo das cenas.
- Controle dos tokens.
- Edição de personagens.
- Gerenciamento das rodadas.
- Gerenciamento dos participantes.

**Jogador**

- Visualização de informações permitidas.
- Controle dos próprios tokens.
- Consulta às informações públicas do combate.

**Espectador**

- Visualização de informações públicas.
- Sem permissão para modificar o estado.

Quem entra na campanha pelo código entra como espectador; qualquer mestre o promove a jogador (e pode movê-lo de volta para espectador).

O criador da mesa é o **dono**: um mestre fixo, que ninguém rebaixa. Só o dono promove um jogador ou espectador a **mestre** (co-mestre) e o rebaixa de volta; o co-mestre tem tudo do mestre, menos gerir os mestres e excluir a mesa. Um admin do Lorkarium pode ligar, mesa a mesa, o modo **juggernaut**: enquanto ligado, é mestre com os poderes do dono, ninguém o rebaixa, e a mesa só o vê enquanto ele está online.

O mestre pode esconder um par de portais inteiro: o servidor não o envia a jogador nem a espectador, e a travessia do mestre por ele não diz por qual portal o token passou. Atravessa quem já pode mover o token; o espectador, nunca.

As permissões serão validadas exclusivamente no servidor.

### 3.10. Persistência

Serão armazenados:

- Usuários.
- Campanhas.
- Cenas.
- Configurações de grid.
- Personagens.
- Tokens.
- Condições.
- Combates.
- Participantes.
- Sessões e permissões.
- Referências a imagens.
- Estado atual do combate.

O estado deverá sobreviver à atualização da página, desconexão dos participantes e reinicialização do servidor.

---

### 3.11. Planos

Extensão aprovada em 11/11/2026. Cada conta tem **um plano só** — Grátis, Apoiador, Narrador, Lenda ou Amigo do Dono. A conta nova nasce no Grátis; o admin global troca o plano no backoffice (inclusive o próprio, que não lhe dá poder nenhum), e o plano comprado vem do serviço de cobrança (abaixo).

- **Quem define o limite.** Os limites da mesa seguem o plano do **dono** da mesa e valem para todos os membros: o jogador de uma mesa Grátis sente o Grátis, qualquer que seja o plano dele. A exceção são as rolagens salvas e as pastas delas, que são da pessoa: vale o maior entre a grade da mesa e a grade pessoal de quem salva (a do próprio plano; a do Apoiador é a do Narrador, 15 / 5), e o plano da pessoa nunca chega a quem joga na mesa dela. As personalizações da conta seguem o plano da **própria pessoa**: cor personalizada no perfil, no número do dado e nas cores salvas, textura própria do dado e foto de perfil em GIF animado. O banner do perfil também é da pessoa, mas só a Lenda (com o Amigo do Dono, o admin e o Dono do Lorkarium) o tem; abaixo dela, o card e a mesa não o mostram. Apoiador, Narrador, Lenda, Amigo do Dono, o admin e o Dono do Lorkarium as têm; o Grátis fica com a paleta, o dado na cor do perfil e a foto parada (o primeiro quadro).
- **Admin, Dono do Lorkarium e Amigo do Dono.** O admin global não tem limite de plano: vale para ele, e para as mesas de que é dono, a grade do Amigo do Dono, que não tem teto de plano e segue só os tetos técnicos de sempre (500 tokens por cena, 100 luzes etc.). O mesmo vale para o **Dono do Lorkarium**, que não é plano: é a conta cujo @ a configuração do servidor aponta (vazia, ninguém), com as personalizações liberadas.
- **Plano pago.** Além do plano do admin, a conta pode ter um plano comprado (Apoiador, Narrador ou Lenda) com data de fim, que já inclui 7 dias de carência. Vale o maior dos dois enquanto o pago estiver em vigor (comprar um plano pago maior não reembolsa o menor: o tempo que sobrava dele volta quando o maior acaba); vencido, sobra o do admin, sem apagar nada. Só o serviço de cobrança grava o plano pago, e o admin só o plano dele.
- **Apoiador.** É o plano de quem apoia a casa: as mesas dele seguem a grade do Grátis (inclusive a paleta no conteúdo da mesa), e só a conta se abre: as personalizações acima (sem o banner do perfil) e, para si mesmo em qualquer mesa, as rolagens salvas e pastas do Narrador (15 / 5).
- **A grade.** — = sem teto de plano. Os números da Lenda com † são uso justo (a tela diz "ilimitado"). A coluna Grátis vale também para o Apoiador. O Grátis leva o jogo inteiro (visão, luz, paredes, combate) numa escala menor; o Narrador serve à mesa de um ou dois grupos fixos; a Lenda guarda mais de tudo e os recursos de quem prepara muito.

| Recurso                                                                                                                                                                                      | Grátis         | Narrador       | Lenda                | Amigo do Dono e admin |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------------- | -------------------- | --------------------- |
| Mesas como dono                                                                                                                                                                              | 1              | 3              | 10                   | —                     |
| Armazenamento (soma das mesas do dono)                                                                                                                                                       | 100 MB         | 1 GB           | 5 GB                 | —                     |
| Jogadores / co-mestres / espectadores por mesa                                                                                                                                               | 5 / 1 / 1      | 8 / 2 / 5      | 20 / 5 / 50          | —                     |
| Grids / mapas interativos / modelos de ficha por mesa                                                                                                                                        | 3 / 0 / 1      | 15 / 3 / 3     | 500 † / 100 † / 50 † | —                     |
| Fichas de NPC (de token) por mesa                                                                                                                                                            | 5              | 30             | 1000 †               | —                     |
| Abas por documento / luzes por cena                                                                                                                                                          | 3 / 10         | 10 / 30        | 200 / 100            | 200 / 100 (técnico)   |
| Barras / formas por token                                                                                                                                                                    | 1 / 2          | 4 / 4          | 8 / 8                | 8 / 8 (técnico)       |
| Patrulhas ligadas por grid / tokens que bloqueiam visão por cena                                                                                                                             | 0 / 0          | 3 / 5          | 30 / 50              | 30 / 50 (técnico)     |
| Pares de portais por grid                                                                                                                                                                    | 0              | 5              | 20                   | 20 (técnico)          |
| Rolagens salvas / pastas por membro (o maior entre a mesa e a pessoa; o Apoiador leva 15 / 5)                                                                                                | 3 / 0          | 15 / 5         | 50 / 50              | 50 / 50 (técnico)     |
| Ciclos por rodada por mesa / fases por ciclo                                                                                                                                                 | 1 / 3          | 3 / 6          | 10 / 12              | 20 / 12 (técnico)     |
| Dados com física por rolagem                                                                                                                                                                 | 8              | 15             | 20                   | 20 (técnico)          |
| Lado máximo do mapa / do fundo do grid                                                                                                                                                       | 4096 / 2048 px | 8192 / 4096 px | idem                 | idem                  |
| Scripts (JS) no modelo de ficha, capa e banner próprios da mesa (parados), mesa privada, duplicar grid, condição com imagem, fase de ciclo com imagem, cor personalizada no conteúdo da mesa | não            | sim            | sim                  | sim                   |
| Janelas Chat e Imagens do desktop, aura com efeito ou imagem, foto, capa e banner da mesa em GIF animado, banner do perfil, importar mapa do Daidalos (`.lkmap`)                             | não            | não            | sim                  | sim                   |

- **Validação.** Toda checagem mora no servidor, que lê o plano do dono na mesma transação da escrita, travando a linha que já trava (sem cache: um plano trocado no backoffice vale na escrita seguinte). A recusa é uma só, com código `PLAN_LIMIT`, o recurso, o limite, o plano e o motivo (passou do teto ao criar, ou o item está só leitura), no HTTP (403) e no ack do Socket.IO; o client monta a frase ("Esta mesa usa o plano Grátis, que permite até 3 grids. O Narrador libera 15.") e antecipa o limite desabilitando os botões de criar mais comuns. Dados acima do teto por rolagem não são recusados: sorteiam sem modelo 3D.
- **Imagens e visibilidade da mesa.** No Grátis, sem capa e banner próprios, a mesa mostra a Foto recortada no centro como Capa e como Banner (sem Foto, o desenho da capa); a mesa nova nasce pública e não vira privada. Foto, capa e banner em GIF são aceitos em todo plano, mas só animam na Lenda: no Grátis e no Narrador ficam parados no 1º quadro.
- **Queda de plano.** Descer de plano não apaga nada. O que passou do teto continua existindo, mas fica **só leitura**: os N mais antigos do grupo (os N do teto, pela ordem de criação) seguem editáveis, e o resto trava; apagar sempre passa, e apagar um item destrava o próximo. A lista da biblioteca, das abas e das rolagens salvas marca o item travado com um cadeado.
  - **O jogo continua livre**, também no item travado: mover token, combate, ping, chat, dados, desenho e área de efeito no grid; os valores das barras e das fichas; abrir e fechar porta; acender e apagar luz, ligar e desligar o bloqueador de visão, atravessar, esconder e mostrar portal e pausar a patrulha (desligar só diminui o uso; religar passa pelo teto de novo).
  - **O que trava é a configuração do item:** no grid, o nome, o fundo, a régua, as paredes, as portas, as luzes e duplicar; no mapa interativo, a imagem, os lugares, o nome e a pasta; no modelo de ficha, os arquivos; na aba, o conteúdo e o nome; na rolagem salva, a fórmula e o nome; na barra, o nome, o máximo e a cor; na forma, a imagem e o nome; na luz, a posição, o alcance e a cor; no par de portais, o nome, a cor, o lugar, o tamanho e a imagem das pontas; na patrulha ligada, a rota. O grupo é a mesa (grids, mapas, modelos), o documento (abas), a cena (luzes, portais, patrulhas, bloqueadores), o token (barras e formas, pela posição) e o membro (rolagens salvas).
  - **Scripts do modelo de ficha.** Numa mesa sem o plano que os libera, os `.js` do modelo param de rodar: a ficha abre só com HTML, CSS e os campos `data-lk`, e o console da ficha avisa. Os `.js` gravados e intactos sobrevivem e voltam a rodar quando a mesa sobe de plano; criar, importar ou duplicar um modelo com JS, e acrescentar ou alterar um `.js`, é recusado. O mestre continua corrigindo o HTML e o CSS.
  - **Ficam de fora da trava**, só barrando o que é novo: as mesas como dono (continuam inteiras), os membros (ninguém sai da mesa; só o convite novo é barrado), o armazenamento (só o envio novo) e as fichas de NPC (os valores delas são jogo).
  - A personalização já configurada fica; só a troca por uma nova é barrada. As contas de antes dos planos entraram no Amigo do Dono.
- **Armazenamento.** A cota soma os arquivos das mesas de que a pessoa é dona; o arquivo que nenhum conteúdo usa mais é liberado, e excluir a mesa apaga os dela.
- **Selos.** Cada conta mostra um selo só, o mais alto: Dono do Lorkarium (a logo, marfim), Admin (espada erguida, brasa), Amigo do Dono (cálice, rosa), Lenda (brasão, dourado), Narrador (pena, azul) e Apoiador (chama, violeta). São ícones próprios no traço da logo, só o símbolo, colado ao @ da pessoa em todo lugar que mostra o @ (ou ao nome, onde a tela não mostra o @), com o nome em palavras para leitor de tela e no tooltip; chegam às mesas abertas sem recarregar, também quando o backoffice troca o papel. O Grátis não tem selo. A conta mostra "Seu plano", com os limites e o uso.

Contratos, regra efetiva, onde cada limite é conferido e provas: [context/plans.md](context/plans.md). Pagamento e preços na tela: [context/billing.md](context/billing.md) (o serviço de cobrança é outra aplicação). Fora desta entrega: modo só leitura de mesa e transferência de posse da mesa.

---

### 3.12. Documentos livres na biblioteca

Extensão aprovada em 29/10/2026: a biblioteca também organiza documentos de texto rico nas pastas da campanha. Mestres criam e administram; jogadores escolhidos como donos editam título e conteúdo, inclusive dos documentos ocultos. Outros jogadores e espectadores consultam apenas os públicos. A posse depende do papel atual de jogador e não concede administração.

O conteúdo usa JSON validado pelo servidor, com fontes locais, estilos, listas, links seguros, tabelas simples e imagens guardadas no armazenamento da campanha. O editor Tiptap é carregado ao abrir o documento. Salvamento automático usa versão esperada e recibos idempotentes; conflito preserva o rascunho e exige reconciliação explícita. Invalidação e reconexão reautorizam o documento aberto; perda de leitura desmonta conteúdo e imagens. A biblioteca transmite somente resumos autorizados, sem corpos.

**Abas (extensão de 31/10/2026).** Cada documento tem abas nomeadas (1–40 caracteres), cada uma com o próprio conteúdo e a própria versão: duas pessoas editando abas diferentes não conflitam, e só os comandos estruturais (criar, renomear, ocultar, reordenar, excluir) usam a versão do documento. Todo documento nasce com a aba "Geral", tem no máximo 200 abas e nunca fica sem nenhuma. Quem edita o documento cria, renomeia, reordena (pelo menu ou arrastando) e exclui abas; só o mestre marca uma aba como "só mestres". Essa aba e as imagens dela não chegam ao jogador por nenhuma via — nem na lista de abas, nem pelo id, nem pelos bytes —, e o jogador não tem como descobrir que ela existe; quando ele reordena as que vê, a oculta fica no mesmo lugar para o mestre. Leitores sem edição só trocam de aba.

Contratos, limites, persistência e rotas: [context/documents.md](context/documents.md). Sem fichas mecânicas de sistemas, colaboração CRDT/OT, histórico de versões ou persistência offline nesta entrega.

---

### 3.13. Fichas personalizadas

Extensão aprovada em 31/10/2026. O mestre (co-mestre incluso) escreve na biblioteca um **modelo** de ficha como uma lista de arquivos HTML, CSS e JS (a página é o `index.html`, que inclui outras páginas por `<lk-include>`; o CSS e o JS rodam na ordem da lista, e o JS só numa mesa cujo plano tem scripts na ficha, §3.11), com fontes WOFF2 e imagens próprias do modelo; jogadores não veem nem escrevem modelos. Uma **ficha** liga um modelo a um dono: o personagem de um jogador (vale em todo grid em que ele tem token; a primeira dada vira a principal) ou um token solto. Corrigir o modelo atualiza todas as fichas dele, e excluir um modelo em uso é recusado.

- **Sandbox.** A ficha roda num iframe `sandbox="allow-scripts"` **sem** `allow-same-origin` (origem opaca: não lê o app, o cookie nem o storage), com o código em `srcdoc` atrás de um CSP sem rede (`default-src 'none'`; imagem e fonte só por `data:`/`blob:`). O app declara `frame-src 'self'`, então a ficha também não navega para fora; se tentar, o frame é destruído ("Ficha recarregada"). Uma ficha que não responde em 5 s ganha o aviso "A ficha não respondeu" e o botão de recarregar. Uma moldura do app diz o nome do modelo e "Ficha da mesa · código do mestre".
- **API (`window.lorkarium`, por `MessagePort`).** Ler o token ligado (nome, retrato e barras que quem olha já vê), ajustar as barras dele, rolar dados com o rótulo "<modelo> · <rótulo>" e guardar valores próprios no servidor. A ficha de personagem também lê o personagem (nome, CA e CD) e, se o modelo declarar no manifesto, grava CA e CD (`character:stats`), troca o retrato (`character:portrait`) e envia e lê imagens da própria ficha por bytes (`sheet:images`; quem lê a ficha lê a imagem); com `character:bars`, cria no dono uma barra que ele ainda não tem (cheia, até 8; já existe pelo nome → nada muda), conferido também no servidor: o jogador não cria barra à mão, e a permissão que o mestre aprova ao importar o modelo é o aval. O que o manifesto não declara o host recusa. Toda ficha debita várias barras num pedido só, tudo ou nada e só do valor atual ("Usar habilidade", descansos), e grava valores por caminho, sem sobrescrever o resto da árvore (listas de habilidades e itens, com id estável); um campo se liga a um valor só pelo atributo `data-lk`, e um botão rola com valores por `data-lk-roll`. O texto rico gravado é limpo por uma lista fixa de tags antes de aparecer. A ficha guarda também um estado de tela de quem olha (a aba interna, a rolagem; até 4 KiB de JSON) que sobrevive à troca de aba ou janela, só na memória do app: nunca vai ao servidor nem muda a tela dos outros. Nenhuma mensagem do frame escolhe token, mesa ou ficha: o host sabe qual ficha é, e o servidor reautoriza cada pedido com a identidade da sessão. A ficha nunca faz mais do que quem está olhando faria à mão.
- **Acesso.** Editam valores e barras o mestre e quem controla o token. Veem o mestre e os controladores (padrão) **ou** a mesa toda, só leitura, por escolha do mestre ficha a ficha. Quem não pode ver recebe 404, e a ficha aberta fecha com o motivo.
- **Fontes e imagens do modelo.** Só o mestre envia; o manifesto as nomeia por caminho e o CSS/HTML as usa por `asset:<caminho>`, que o host troca por `data:` ao montar a ficha (a sandbox segue sem rede). Lê quem lê alguma ficha do modelo, e o mestre. Excluir o modelo não apaga os arquivos.
- **Limites.** Código até 512 KiB somando os arquivos (até 64 arquivos, `<lk-include>` até 8 níveis); fontes e imagens do modelo até 8 MiB juntas (fonte até 2 MiB, conferida pela assinatura WOFF2; até 32 por modelo); valores até 256 KiB, 1000 chaves, 8 níveis, chave de até 64 caracteres; até 10 rolagens em 10 s por ficha aberta, 10 gravações de CA/CD em 10 s, 10 imagens enviadas por minuto (até 20 MiB cada), 120 lidas por minuto e 10 barras criadas por minuto. Valores sem versão esperada: a última escrita vence por chave, como as barras.
- **Exportar e importar.** O mestre baixa um modelo num arquivo `.lksheet` (JSON versionado com o nome, os arquivos, o manifesto e os bytes das fontes e imagens, até 12 MiB; nunca fichas, valores ou dono; um arquivo do formato anterior, com um HTML, um CSS e um JS, ainda é lido), sempre da versão **salva**, e o importa em outra mesa, que ganha um modelo **novo** na pasta escolhida depois de uma confirmação (nome editável, tamanho, aviso de código de terceiro); as fontes e imagens do arquivo são enviadas de novo para a mesa que importa. O arquivo é lido no client e vira o mesmo `POST …/sheet-templates` de sempre, que o servidor revalida; um arquivo de versão mais nova do formato é recusado com mensagem própria. O código importado roda na mesma sandbox, sem exceção nenhuma.
- **Ficha de referência.** A ficha de Lork (nove abas, perícias, habilidades com custo em barras, inventário com a CA da armadura em uso, descansos, fontes próprias) é um modelo real do produto, importado de um `.lksheet` no teste de ponta a ponta: dar a ficha cria HP, MP, EN e ES; vestir a armadura grava a CA no personagem; "Usar habilidade" debita ou recusa sem debitar; o descanso recupera as barras; a imagem de uma habilidade aparece a quem só lê. Ela guarda tudo nos valores da ficha, nunca no navegador.

Contratos, tabelas, rotas e provas: [context/sheets.md](context/sheets.md). Fora desta entrega: API de chat, condições, combate ou mover token, rede dentro da ficha, modelo escrito por jogador, importação de fichas de outros VTTs e histórico de versões do modelo.

### 3.14. Mapas interativos na biblioteca

Extensão aprovada em 09/11/2026. O mestre (co-mestre incluso) cria na biblioteca mapas com imagem própria (até 8192 px e 20 MiB) e desenha sobre eles **lugares**: polígonos ou pinos com nome, descrição, cor e, no pino, um ícone. Cada lugar pode levar a um documento (inteiro ou a uma aba dele), grid, imagem ou outro mapa. Ciclos entre mapas valem. Coordenadas normalizadas (0 a 1) sobre a imagem, e cada lugar grava ao confirmar.

- **Explorar.** Um clique abre, ao lado do ponto, um cartão com nome, descrição e "Abrir"; o duplo clique abre o item. Grid abre em aba pessoal e nunca move o grupo; outro mapa abre na mesma aba, com trilha e voltar. "Lugares neste mapa" lista em hierarquia, cada lugar dentro da região que o contém, com busca.
- **Spoilers.** Lugar oculto nunca chega ao jogador. Lugar visível com item que o jogador não pode abrir mostra "O mestre ainda não revelou isto", sem nome, tipo ou id do item. A permissão é sempre a do item ligado, calculada no servidor para cada leitor; o aviso por socket não leva nome nem forma.
- **Principal.** Um mapa por mesa pode ser o Principal (garantido por índice único no banco): abre sozinho na chegada e volta ao clicar no nome da mesa. Enquanto for Principal, todos o veem, mesmo privado, e excluí-lo é recusado. Com o mapa aberto, ativar um grid leva a sala de volta a ele.
- **Item excluído.** O lugar fica, sem link, e o mestre vê "Link removido".
- **Mostrar a todos.** Evento efêmero que abre o mapa e centraliza o lugar para quem está na sala; recusado se os jogadores não puderem vê-lo.
- **Aparece em.** O documento lista os lugares que levam a ele, filtrados pelo que o leitor pode ver.
- **Limites.** Nome de 1 a 60 caracteres, descrição até 500, 300 lugares por mapa, polígono de 3 a 1024 vértices.

Contratos, tabelas, rotas e provas: [context/library-maps.md](context/library-maps.md). Fora desta entrega: camadas e grupos de marcadores, cursores e ping no mapa, janela separada no desktop, ficha como alvo de link, edição por jogadores, imagem em ladrilhos, troca da imagem de um mapa já criado, duplicar e exportar.

### 3.15. Amigos, presença da conta e mensagens privadas

Extensão aprovada em 12/11/2026. A conta tem amigos fora de qualquer mesa, vê quem está online e conversa com eles em particular. A tela é a rota `/friends`; o trilho mostra "Amigos" com a soma dos pedidos recebidos e das mensagens não lidas.

- **Pedido.** Pelo @ exato (sem busca por pedaço nem sugestão). Quem recebe aceita, recusa, ou recusa e bloqueia; quem enviou cancela. Se os dois se pediram, o segundo pedido vira aceite. Tetos iguais para todo plano: 200 amigos, 50 pedidos enviados, 200 bloqueios.
- **Remover amigo.** Desfaz a amizade dos dois lados; a conversa fica no aparelho.
- **Bloqueio.** Desfaz amizade e pedidos, impede novo pedido e mensagem, tira o bloqueado das mesas de que o bloqueador é **dono** e o impede de entrar nelas: pelo código ele lê "Nenhuma mesa com esse código." e no Explorar a mesa some. O bloqueio nunca é revelado: o pedido de quem foi bloqueado parece enviado e nunca chega. Desbloquear não refaz a amizade. Bloqueio de co-mestre não tira ninguém da mesa.
- **Presença da conta.** Online, Ausente (automático, aba sem uso) ou Offline, com tolerância de 5 s para F5 e queda curta. A pessoa escolhe Online ou Invisível no menu da conta; invisível aparece como offline para os amigos e não conversa. Amigo em mesa pública mostra "Na mesa X"; mesa privada e papel não aparecem. Só amigos veem a presença.
- **Mensagens privadas.** Só entre amigos, os dois visivelmente online (ausente recebe). **Nada é gravado no servidor:** a mensagem vai às abas conectadas das duas contas e o histórico fica no aparelho (até 200 por conversa, apagado ao sair da conta ou ao bloquear). Com "digitando…" de 4 s. Sem entrega posterior, sem "visto".

**Modelo de dados.** Três tabelas, todas com as duas chaves para `users` em cascata: `friend_requests` (uma linha por sentido, `from_user_id`, `to_user_id`), `friendships` (uma linha por par em ordem canônica, `user_low` < `user_high`) e `user_blocks` (`blocker_id`, `blocked_id`, gravado num sentido e lido nos dois). Presença e mensagens vivem só em memória, numa instância (como a presença da mesa, §5.7).

**Comunicação.** REST sob `/api`: `GET /friends` (amigos, recebidos, enviados, bloqueados), `POST /friends/requests`, `POST /friends/requests/:userId/accept`, `DELETE /friends/requests/:userId`, `DELETE /friends/:userId`, `POST /blocks`, `DELETE /blocks/:userId`. Socket da conta (fora da sala da mesa, sala `user:<id>`): `presence:sync` (a presença de todos os amigos, pedida a cada conexão e a cada mudança nas listas), `presence:setVisibility`, `presence:friendChanged`, `friends:changed` (sem motivo: o client relê a lista), `dm:send` → `dm:sent`, `dm:typing` → `dm:typingFrom`. Identidade sempre da sessão (§7.3).

Contratos, regras e provas: [context/friends.md](context/friends.md), [context/direct-messages.md](context/direct-messages.md) e [context/client/friends.md](context/client/friends.md). Fora desta entrega: convidar amigo para a mesa, mensagem para quem está offline e histórico no servidor, recibo de leitura, ausente manual, conversa de amigo dentro da sala e várias instâncias do servidor.

### 3.16. Ciclos por rodada

Extensão aprovada em 25/11/2026. Um **ciclo** é uma sequência de 2 a 12 fases, cada uma com nome e um ícone (os mesmos das condições) e, do Narrador para cima, uma imagem da mesa no lugar do ícone (GIF anima pela regra de plano da arte da mesa), que vira sozinha no começo de cada rodada do combate. Exemplo: as fases da Lua de uma personagem (Nova › Crescente › Cheia › Minguante › Nova). O mestre (co-mestre incluso) cria os ciclos numa aba própria da sala; até 20 por mesa. O plano do dono da mesa limita os ciclos e as fases (§3.11: Grátis 1 ciclo de até 3 fases, Narrador 3 de até 6, Lenda 10 de até 12); quem desceu de plano mantém tudo, os ciclos mais novos além do teto ficam só leitura (seguem virando e podem ser apagados) e a imagem que uma fase já tinha fica.

- **Dono.** O ciclo é da mesa (entra em todo combate) ou de um personagem (NPC incluso) ou token solto: entra no combate quando o portador entra e sai quando ele sai. Apagar o portador apaga o ciclo.
- **Virada.** Todo combate começa o ciclo na 1ª fase; fechar a rodada leva à fase seguinte (a 1ª depois da última), no mesmo comando e na mesma versão do grid. O portador que entra no meio do combate começa na 1ª fase.
- **Escolha da próxima fase.** O mestre e os membros marcados no ciclo escolhem, a qualquer hora da rodada, qual será a fase da próxima (repetir a atual vale); o ciclo segue a partir dela. Dá para trocar ou desfazer até a virada. O sistema não cobra o uso da habilidade (§2.1, §3.7).
- **Quem vê.** Todos, só alguns membros escolhidos ou só o mestre; quem pode escolher também vê. O server corta cada evento por público: quem não vê o ciclo recebe a mesma versão sem ele.
- **Aviso.** Opcional por ciclo: anuncia cada fase (começo do combate e cada virada) a **todos** os membros da sala do grid, mesmo a quem não vê o ciclo. Efêmero, sem versão.
- **Tela.** Um selo por ciclo visto no topo do tabuleiro, com a fase atual, a próxima e, para quem pode, a escolha; a virada também entra no aviso da rodada.

Fora desta entrega: efeito mecânico da fase, ciclo fora de combate, virada por turno ou a cada N rodadas, contagem do uso da habilidade.

## 4. Tecnologias

### 4.1. Frontend

| Tecnologia       | Responsabilidade                       |
| ---------------- | -------------------------------------- |
| React            | Interface web                          |
| TypeScript       | Tipagem estática                       |
| Vite             | Ferramentas de desenvolvimento e build |
| PixiJS v8        | Renderização do tabuleiro              |
| Zustand          | Estado local da aplicação              |
| Tailwind CSS     | Estilização                            |
| shadcn/ui        | Componentes visuais base               |
| React Router     | Navegação                              |
| Socket.IO Client | Comunicação em tempo real              |
| Zod              | Validação de contratos                 |

O React será responsável por painéis, formulários, menus, tracker de combate e demais componentes da interface.

O PixiJS será responsável pela renderização e interação gráfica com o tabuleiro.

### 4.2. Backend

| Tecnologia  | Responsabilidade              |
| ----------- | ----------------------------- |
| Node.js LTS | Ambiente de execução          |
| TypeScript  | Linguagem                     |
| Fastify     | Framework HTTP                |
| Socket.IO   | Comunicação bidirecional      |
| Zod         | Validação de entrada          |
| PostgreSQL  | Banco de dados                |
| Drizzle ORM | Consultas e modelagem         |
| Pino        | Logs estruturados             |
| Vitest      | Testes unitários e integração |

A aplicação seguirá uma arquitetura de monólito modular.

### 4.3. Infraestrutura

| Tecnologia                  | Responsabilidade                                |
| --------------------------- | ----------------------------------------------- |
| Docker                      | Containers                                      |
| Docker Compose              | Ambiente local                                  |
| Coolify                     | Implantação e gerenciamento                     |
| VPS Linux                   | Hospedagem                                      |
| Cloudflare                  | DNS, proxy e proteção de borda quando aplicável |
| Armazenamento S3 compatível | Imagens e arquivos                              |
| GitHub Actions              | CI/CD                                           |

A infraestrutura poderá ser adaptada conforme a utilização.

### 4.4. Ferramentas de desenvolvimento

- pnpm para gerenciamento de pacotes.
- pnpm Workspaces para o monorepo.
- ESLint para análise estática.
- Prettier para formatação.
- TypeScript em modo strict.
- Vitest para testes.
- Playwright para testes de ponta a ponta.
- Git para versionamento.
- GitHub para repositório e automações.

---

## 5. Arquitetura técnica

### 5.1. Modelo arquitetural

Será utilizada uma arquitetura client-server, com backend centralizado.

O frontend executará as operações gráficas e apresentará o estado da aplicação.

O backend será responsável por autenticação, permissões, regras compartilhadas, gerenciamento de sessões, persistência e comunicação entre clientes.

### 5.2. Comunicação

Serão utilizados dois mecanismos.

**HTTP REST**

Responsável por operações tradicionais:

- Autenticação.
- Consulta de campanhas.
- Criação de cenas.
- Upload de arquivos.
- Recuperação de dados persistidos.
- Configurações.

**Socket.IO**

Responsável por operações em tempo real:

- Entrada e saída de participantes.
- Movimentação de tokens.
- Alterações de HP.
- Aplicação de condições.
- Mudança de turnos.
- Alteração de cenas.
- Notificações de estado.

### 5.3. Separação de responsabilidades

**Frontend**

- Renderizar interface.
- Capturar ações do usuário.
- Enviar comandos.
- Exibir estados confirmados.
- Aplicar animações.
- Gerenciar estados temporários de interação.

**Backend**

- Autenticar participantes.
- Validar comandos.
- Verificar permissões.
- Executar regras de domínio.
- Persistir alterações.
- Publicar eventos autorizados.
- Sincronizar sessões.

**Game Core**

- Representar coordenadas.
- Converter posições em células.
- Calcular distâncias.
- Validar movimentos básicos.
- Gerenciar turnos.
- Gerenciar durações de condições.
- Aplicar modificações de estado.

### 5.4. Fluxo de uma movimentação

1. Usuário seleciona token.
2. Usuário arrasta token.
3. Frontend calcula posição desejada.
4. Frontend envia comando ao backend.
5. Backend autentica o solicitante.
6. Backend verifica acesso à sessão e ao token.
7. Backend valida o movimento.
8. Backend aplica e persiste o novo estado.
9. Backend publica o evento para os participantes autorizados.
10. Frontends atualizam a posição e apresentam a animação.

O servidor deverá enviar o estado confirmado, e não confiar integralmente nas coordenadas declaradas pelo cliente.

### 5.5. Estado das sessões

Uma instância do backend manterá o estado operacional das sessões ativas em memória.

O PostgreSQL será a fonte persistente dos dados.

Mudanças relevantes serão persistidas antes de serem confirmadas como concluídas.

Os eventos deverão possuir identificadores e versões para auxiliar na detecção de duplicações ou estados desatualizados.

### 5.6. Reconexão

Ao reconectar:

1. O participante será autenticado novamente.
2. O servidor verificará sua participação na sessão.
3. O cliente receberá um snapshot autorizado do estado atual.
4. O estado visual local será reconciliado.
5. A sincronização em tempo real continuará.

Snapshots deverão possuir versão, evitando que eventos recebidos durante a reconexão sobrescrevam dados mais recentes.

### 5.7. Evolução da escala

O MVP utilizará uma única instância do servidor.

Redis, filas distribuídas e múltiplas instâncias deverão ser considerados somente quando a aplicação exigir escalabilidade horizontal.

---

## 6. Modelo de dados conceitual

### User

Representa um usuário registrado.

Campos principais: id, name, email, passwordHash ou identidade externa, plan (o plano da conta: free, apoiador, narrador, lenda ou amigo_do_dono; a conta nova nasce free; o do admin), paidPlan e paidPlanUntil (o plano comprado e até quando vale, carência incluída; só o serviço de cobrança grava), createdAt. O Dono do Lorkarium não é campo: vem da configuração do servidor, pelo @. Ver §3.11.

### Campaign

Representa uma campanha.

Campos: id, ownerId, name, description, createdAt, updatedAt.

### CampaignMember

Associa usuários e convidados às campanhas, com papéis e permissões.

### Scene

Representa uma cena ou mapa.

Campos: id, campaignId, name, backgroundAssetId, gridType, gridSize, gridOriginX, gridOriginY, width, height.

### Asset

Registra arquivos armazenados externamente.

Campos: id, ownerId, storageKey, mimeType, size, createdAt.

### Character

Representa o personagem de um jogador na mesa: a fonte única da identidade, das barras, das condições e do controle que todo token ligado a ele veste em todo grid (como o Actor do Foundry). Nasce quando o membro vira jogador (um por jogador por mesa); rebaixar a espectador o guarda inerte, sair da mesa o deixa sem jogador (só o mestre vê), e promover de novo a mesma pessoa traz o mesmo. Tem versão própria por mesa (o fluxo da mesa, que também leva a lista de condições), separada da de cada grid.

Campos: id, campaignId, userId (nulo = sem jogador), name, initials, side, imageAssetId, frame, defeated, aura, width, height (tamanho padrão do token), armorClass, difficultyClass, noteOne, noteTwo, bars, conditions, controllerIds, mainSheetId (a ficha principal).

O que fica no token (por grid): posição, tamanho, camada, direção, inverter, visão, cone, luz e formas.

### Token

Representa uma instância visual em uma cena.

Campos: id, sceneId, characterId opcional, x, y, width, height, rotation, currentHp, maxHp, visibility.

### TokenController

Relaciona um token aos usuários ou participantes autorizados a controlá-lo.

### Combat

Representa um combate.

Campos: id, sceneId, status, currentRound, currentTurnIndex, version.

### Combatant

Entrada de iniciativa: age numa vez só e tem de nenhum a vários tokens (todos os inimigos juntos, o boss sozinho, o "Covil" sem token).

Campos: id, combatId, name (opcional: sem ele, a tela nomeia pelos tokens), initiative, sortOrder.

### CombatantToken

Liga um token a uma entrada de iniciativa; um token está em no máximo uma.

Campos: tokenId, combatantId.

### ConditionDefinition

Define condições disponíveis em uma campanha.

Campos: id, campaignId, name, description, icon, color.

### ActiveCondition

Representa uma condição aplicada.

Campos: id, tokenId, conditionId, durationValue, durationUnit, expirationRule.

### Session

Representa uma sessão multiplayer.

Campos: id, campaignId, activeSceneId, status, createdAt, closedAt.

### SessionMember

Registra participantes e suas permissões.

Campos: id, sessionId, userId ou guestIdentityId, role, joinedAt.

### ProcessedCommand

Registra identificadores de comandos processados para evitar duplicidade de operações críticas durante retransmissões.

---

## 7. API inicial

### 7.1. API REST

**Autenticação**

- POST /sign-up (pede o link por e-mail; a conta nasce no aceite do link, como o convite) e POST /password-resets/request ("esqueci minha senha")
- POST /auth/login
- POST /auth/logout
- GET /auth/me

**Campanhas**

- GET /campaigns
- POST /campaigns
- GET /campaigns/:id
- PATCH /campaigns/:id
- DELETE /campaigns/:id

**Cenas**

- GET /campaigns/:id/scenes
- POST /campaigns/:id/scenes
- GET /scenes/:id
- PATCH /scenes/:id
- DELETE /scenes/:id

**Assets**

- POST /assets
- GET /assets/:id

**Sessões**

- POST /sessions
- GET /sessions/:id
- POST /sessions/:id/join
- POST /sessions/:id/leave
- POST /sessions/:id/close

Os endpoints serão protegidos de acordo com autenticação e autorização.

### 7.2. Eventos Socket.IO

**Sessões**

- session:join
- session:leave
- session:state
- session:memberJoined
- session:memberLeft

**Cenas**

- scene:activate
- scene:activated
- scene:updated

**Tokens**

- token:move
- token:moved
- token:update
- token:updated
- token:create
- token:created
- token:delete
- token:deleted
- token:teleportedMany

**Portais**

- portal:create
- portal:created
- portal:update
- portal:updated
- portal:setHidden
- portal:delete
- portal:deleted
- portal:cross

**Combate**

- combat:start
- combat:started
- combat:nextTurn
- combat:turnChanged
- combat:end
- combat:ended

**Condições**

- condition:apply
- condition:applied
- condition:remove
- condition:removed

A nomenclatura distingue comandos solicitados de eventos que informam alterações confirmadas.

### 7.3. Estrutura das mensagens

Os comandos deverão conter:

- actionId.
- Identificador da sessão.
- Tipo de comando.
- Payload validado.

As respostas deverão informar sucesso ou falha e, quando necessário, o motivo.

Os eventos de estado deverão conter:

- Tipo do evento.
- Identificador da entidade.
- Versão do estado.
- Dados alterados.
- Momento do processamento.

A identidade do usuário será obtida da conexão autenticada, nunca de um identificador arbitrário declarado no payload.

---

## 8. Segurança

### 8.1. Autenticação

O MVP utilizará contas de mestre e poderá permitir convidados através de convites temporários.

Senhas locais deverão ser armazenadas com hash apropriado, como Argon2id.

A autenticação deverá utilizar sessões seguras, com cookies HttpOnly, Secure e SameSite configurados adequadamente.

### 8.2. Autorização

Toda operação deverá verificar:

- Identidade do solicitante.
- Participação na campanha ou sessão.
- Papel do participante.
- Permissões específicas sobre recursos.
- Regras de visibilidade.

Nenhum identificador fornecido pelo cliente deverá ser tratado como prova de autorização.

### 8.3. Proteção da comunicação

O ambiente público utilizará HTTPS e WSS.

As conexões Socket.IO deverão validar autenticação, origem e acesso aos recursos.

### 8.4. Rate limiting

Deverão existir limites para:

- Tentativas de login.
- Criação de sessões.
- Uploads.
- Entrada por convite.
- Comandos de movimentação.
- Frequência de alterações de estado.

### 8.5. Uploads

Arquivos deverão passar por validações de extensão, tipo real, tamanho e dimensões.

Os arquivos não serão executados no servidor.

Os objetos serão armazenados com identificadores seguros, e não diretamente com nomes fornecidos pelos usuários.

### 8.6. Dependências e segredos

- Verificação de vulnerabilidades conhecidas.
- Dependências com versões fixadas no lockfile.
- Variáveis de ambiente para segredos.
- Ausência de credenciais no repositório.
- Atualizações regulares de segurança.
- Princípio de menor privilégio no banco de dados.

---

## 9. Requisitos não funcionais

### 9.1. Desempenho

Metas iniciais propostas para validação:

- Buscar renderização próxima de 60 FPS em computadores compatíveis.
- Evitar recriar todos os objetos PixiJS a cada alteração de estado.
- Transmitir alterações pequenas em vez de enviar todo o mapa repetidamente.
- Manter comandos interativos responsivos em condições normais de rede.

A latência de sincronização deverá ser medida separando tempo de rede, processamento e renderização.

### 9.2. Escalabilidade

A arquitetura deverá permitir sessões independentes.

O MVP não terá requisitos de escalabilidade horizontal.

### 9.3. Confiabilidade

- Restaurar estados após reinicialização.
- Recuperar conexões interrompidas.
- Evitar aplicação duplicada de comandos críticos.
- Garantir isolamento de dados por campanha.
- Utilizar transações para alterações consistentes.
- Executar backups periódicos.

### 9.4. Manutenibilidade

- Módulos separados por domínio.
- Interfaces e contratos compartilhados.
- Testes automatizados.
- Documentação das decisões técnicas.
- Padronização de código.
- Baixo acoplamento entre motor, transporte e persistência.

---

## 10. Estrutura do repositório

```text
rpg-vtt/
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   │   ├── campaigns/
│   │   │   │   ├── scenes/
│   │   │   │   ├── board/
│   │   │   │   ├── tokens/
│   │   │   │   ├── combat/
│   │   │   │   └── sessions/
│   │   │   ├── renderer/
│   │   │   ├── services/
│   │   │   └── stores/
│   │   └── package.json
│   │
│   └── server/
│       ├── src/
│       │   ├── app/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── campaigns/
│       │   │   ├── scenes/
│       │   │   ├── tokens/
│       │   │   ├── combat/
│       │   │   ├── sessions/
│       │   │   └── assets/
│       │   ├── realtime/
│       │   ├── database/
│       │   └── infrastructure/
│       └── package.json
│
├── packages/
│   ├── contracts/
│   ├── game-core/
│   └── tsconfig/
│
├── infra/
│   ├── docker/
│   └── compose/
│
├── docs/
│   ├── architecture/
│   ├── api/
│   └── decisions/
│
├── pnpm-workspace.yaml
└── package.json
```

---

## 11. Plano de implementação

### Fase 0 — Fundação

Objetivo: estruturar o repositório e validar a integração entre os principais componentes.

Tarefas:

- Criar monorepo.
- Configurar TypeScript strict.
- Configurar React e Vite.
- Configurar Fastify.
- Configurar Socket.IO.
- Configurar PixiJS.
- Criar ambiente Docker local.
- Configurar lint e testes.
- Implementar health check no backend.
- Validar conexão entre dois navegadores.

**Entrega:** ambiente funcional para desenvolvimento.

### Fase 1 — Protótipo do grid

Objetivo: implementar as operações fundamentais do tabuleiro.

Tarefas:

- Renderizar canvas.
- Renderizar grid quadrado.
- Implementar câmera.
- Implementar zoom.
- Criar tokens.
- Selecionar tokens.
- Arrastar tokens.
- Ajustar posições às células.
- Separar coordenadas de mundo e tela.
- Testar redimensionamento do navegador.

**Entrega:** tabuleiro local interativo.

### Fase 2 — Sincronização multiplayer

Objetivo: permitir que vários participantes interajam com o mesmo tabuleiro.

Tarefas:

- Criar sessões temporárias.
- Permitir entrada de participantes.
- Criar rooms Socket.IO.
- Sincronizar movimentos.
- Validar permissão de movimentação.
- Sincronizar criação e remoção de tokens.
- Tratar desconexões.
- Implementar snapshot inicial.
- Implementar reconexão com controle de versão.

**Entrega:** tabuleiro multiplayer funcional.

### Fase 3 — Persistência

Objetivo: manter o estado do projeto entre sessões.

Tarefas:

- Configurar PostgreSQL.
- Implementar Drizzle.
- Criar migrations.
- Criar entidades de campanha, cena e token.
- Salvar configurações de grid.
- Salvar estados de tokens.
- Carregar cenas existentes.
- Persistir sessões relevantes.
- Implementar autenticação e autorização persistentes.

**Entrega:** campanhas e cenas persistentes.

### Fase 4 — Combate

Objetivo: implementar gerenciamento completo do combate básico.

Tarefas:

- Criar combates.
- Adicionar participantes.
- Configurar iniciativa.
- Ordenar participantes.
- Avançar turnos.
- Avançar rodadas.
- Adicionar HP e HP máximo.
- Renderizar barras de vida.
- Implementar condições.
- Definir duração de condições.
- Sincronizar alterações.

**Entrega:** sistema de combate utilizável.

### Fase 5 — Interface do mestre

Objetivo: melhorar o gerenciamento das sessões.

Tarefas:

- Criar painel lateral.
- Criar tracker de iniciativa.
- Implementar edição de tokens.
- Criar biblioteca de condições.
- Criar gerenciamento de cenas.
- Criar biblioteca de imagens.
- Criar gerenciamento de participantes.
- Criar visão do jogador.
- Criar controles de visibilidade.

**Entrega:** experiência de utilização integrada.

### Fase 6 — Publicação

Objetivo: disponibilizar o sistema pela internet.

Tarefas:

- Criar imagens Docker de produção.
- Configurar VPS.
- Configurar proxy reverso.
- Configurar HTTPS e WSS.
- Configurar banco de produção.
- Configurar armazenamento de arquivos.
- Configurar variáveis e segredos.
- Configurar backups.
- Configurar logs.
- Executar testes de segurança.
- Executar testes de reconexão e concorrência.

**Entrega:** MVP público funcional.

---

## 12. Funcionalidades futuras

Não fazem parte do MVP inicial:

- Grid hexagonal.
- Fog of war.
- Visão individual por personagem.
- Iluminação dinâmica.
- Colisões complexas.
- Pathfinding.
- Medição avançada de áreas de efeito.
- Sistema de dados.
- Automação de regras.
- Efeitos de partículas.
- Áudio sincronizado.
- Chat.
- Histórico avançado e replay de combate.
- Aplicativo desktop.
- Marketplace de extensões.
- API pública.
- Importação de conteúdo de outros VTTs.

A implementação dessas funcionalidades dependerá da evolução da arquitetura e das necessidades reais de utilização.

---

## 13. Critérios de conclusão do MVP

O MVP será considerado funcional quando:

1. Um mestre conseguir criar uma conta e uma campanha.
2. O mestre conseguir criar uma cena com imagem de fundo.
3. O grid puder ser configurado e visualizado.
4. O mestre conseguir adicionar e movimentar tokens.
5. Um jogador conseguir entrar pela internet (pelo código, como espectador, e ser promovido a jogador pelo mestre).
6. Os participantes visualizarem movimentos em tempo real.
7. As permissões de movimentação forem respeitadas.
8. O mestre conseguir iniciar um combate.
9. O sistema conseguir controlar turnos e rodadas.
10. Tokens possuírem barras de vida e condições.
11. Alterações relevantes serem persistidas.
12. Um participante conseguir reconectar e recuperar o estado correto.
13. O sistema continuar funcional após reinicialização do servidor.
14. Uma sessão não permitir acesso não autorizado a dados de outra campanha.

---

## 14. Riscos técnicos

### Renderização

A integração entre React e PixiJS deverá evitar atualizações gráficas desnecessárias.

### Sincronização

Será necessário lidar com eventos duplicados, conexões interrompidas e comandos concorrentes.

### Consistência

O banco e o estado em memória não poderão divergir silenciosamente.

### Autorização

Todas as operações por campanha, sessão e token deverão verificar permissões.

### Evolução do domínio

O modelo deverá distinguir personagens, tokens, cenas e combates, evitando dependências que impeçam suporte a sistemas de RPG diferentes.

### Complexidade funcional

Recursos avançados de visão, iluminação e automação de regras deverão ser adicionados somente após estabilização do tabuleiro e do multiplayer.

---

## 15. Decisões técnicas iniciais

- Aplicação web, acessível pela internet.
- Backend em Node.js e TypeScript.
- Fastify para HTTP.
- Socket.IO para eventos.
- React para interface.
- PixiJS para renderização.
- PostgreSQL para persistência.
- Drizzle ORM para acesso ao banco.
- Zod para validação.
- Monólito modular.
- Servidor autoritativo.
- Uma instância de backend no MVP.
- Grid quadrado inicialmente.
- Regras genéricas.
- Desenvolvimento incremental.
- Hospedagem em VPS.
- Deploy via Docker e Coolify.

Essas decisões constituem a arquitetura de referência inicial e poderão ser revistas mediante protótipos, testes e requisitos novos.
