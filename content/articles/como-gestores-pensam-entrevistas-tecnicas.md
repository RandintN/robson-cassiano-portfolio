---
title: "Como Gestores Pensam em Entrevistas Técnicas e Orçamento"
slug: "como-gestores-pensam-entrevistas-tecnicas"
date: "2026-09-27"
author: "Robson Cassiano"
category: "Carreira & Engenharia"
readTime: "10 min de leitura"
tags: ["Entrevistas Técnicas", "Carreira Internacional", "Gestão de Engenharia", "Segurança", "Programação Defensiva"]
youtubeVideoId: "Cx9bum1cw5Q"
videoDuration: "PT42M51S"
lang: "pt-BR"
sources: ["https://www.youtube.com/watch?v=Cx9bum1cw5Q"]
summary: "Entenda como gestores avaliam orçamento, segurança e suporte N1 a N3 em entrevistas técnicas e como defender código, testes e economia de recursos."
coverImage: "assets/images/robson-cassiano-mentor.jpg"
canonicalUrl: "https://eu.robsoncassiano.software/artigos/como-gestores-pensam-entrevistas-tecnicas/"
preSoldTarget: "mentoria"
---

# Como Gestores Pensam em Entrevistas Técnicas e Como Responder

Em uma entrevista técnica com empresa estrangeira, muitos desenvolvedores dominam código, frameworks e algoritmos, mas saem frustrados logo após conversar com o gestor de engenharia. O vocábulo *gestor* vem do latim *gerere*, que significa conduzir, levar adiante e administrar. Enquanto o candidato entra na sala preocupado com sintaxe, o gestor olha para o encontro sob a lente de risco operacional, orçamento finito e custo de manutenção.

Essa diferença de leitura nasce da própria palavra *entrevista*, originada do francês *entrevue* (ver entre si, encontro mútuo para exame). Quando você entende as pressões que recaem sobre quem assina a contratação, cada resposta técnica ganha contexto financeiro direto. Este ensaio sintetiza os pontos práticos de uma sessão real de mentoria gravada no canal (`Cx9bum1cw5Q`), traduzindo a ótica de gestão para decisões concretas na sua preparação.

## Projeto Simples Dominado vs. Projeto Complexo Gerado por IA

Um dilema recorrente acontece quando a empresa pede para você apresentar um projeto próprio durante a chamada. No caso real da mentoria, o desenvolvedor tinha duas opções:

- Um aplicativo mais simples (lista de vídeos, navegação entre telas e download), escrito por ele e totalmente compreendido.
- Um aplicativo mais complexo (lista de filmes, detalhes de atores, episódios, sinopse, favoritos e acesso por PIN de quatro dígitos), gerado com auxílio de IA e refatorado em cerca de duas horas.

O projeto complexo já havia ajudado a passar pela triagem inicial de um desafio técnico, mas ali o avaliador verificou apenas se a entrega existia. Na conversa ao vivo com um líder sênior ou gestor, qualquer sintaxe incomum vira uma pergunta de aprofundamento: *"por que você escolheu essa abordagem aqui?"*. Sem saber justificar a própria arquitetura, o candidato entra em saia justa.

A regra prática para a sua apresentação é direta: leve o projeto mais simples que você consegue explicar de ponta a ponta. Quando quiser elevar o nível sem criar código que você desconhece, adicione melhorias pontuais que domina e que mostram preocupação com produção.

## Segurança da Aplicação: O Filtro que Quase Todo Candidato Esquece

A maioria dos profissionais lembra de segurança apenas depois de um incidente grave. A palavra *segurança* deriva do latim *securitas* (*sine cura*, livre de cuidado ou ameaça). Em entrevistas para back-end, front-end ou mobile, mencionar proativamente medidas de proteção diferencia o seu repertório mesmo quando o enunciado do teste deixa o tema implícito:

- **No back-end:** mencione *rate limit* para impedir que um cliente faça milhares de chamadas abusivas e derrube a API ou estoure custos de infraestrutura.
- **No front-end e no mobile:** destaque validação de entradas e mitigação de riscos listados no OWASP Top 10 antes que dados inválidos saiam do dispositivo.

Um exemplo concreto surgiu na própria mentoria: o aplicativo iOS do candidato precisava de uma exceção para consultar uma API em HTTP (sem HTTPS) e, após cerca de dez acessos, algumas imagens e vídeos paravam de carregar. Em vez de travar e dizer *"não sei por que parou"*, você explica com embasamento técnico que a demonstração usa uma API gratuita sujeita a *rate limit* (por exemplo, um teto baixo de chamadas por minuto no plano gratuito em comparação a planos pagos). Entender a causa do comportamento demonstra domínio do *problema*, termo vindo do grego *pro* (à frente) + *ballein* (lançar), algo arremessado adiante para exame.

## Programação Defensiva e Economia de Recursos no Ano

Quase nenhum desenvolvedor pensa no preço de cada requisição inválida. Ao adotar programação defensiva (*defensive programming*), derivada do latim *defendere* (afastar um perigo antes que atinja o núcleo), você bloqueia cenários ruins nas camadas mais externas da aplicação:

- **Back-end:** uma requisição JSON de contratação de cartão chega com CPF de três dígitos. Sem validação na entrada, o dado atravessa controller, service, consulta SQL no banco e memória antes de retornar erro. Com validação antecipada (11 dígitos e dígitos verificadores), a chamada é recusada imediatamente sem desperdiçar CPU, memória e I/O de banco.
- **Front-end e mobile:** um login exige formato válido de e-mail (`@` e domínio) ou uma busca de filmes rejeita sequências formadas apenas por símbolos (`@`, `#`, `$`). Validar no cliente evita chamadas desnecessárias ao servidor e reduz a superfície para tentativas de abuso.

O ponto-chave ao conversar com gestores está na escala temporal do número. Economizar 2 centavos ou 20 centavos em uma chamada isolada soa irrelevante. Quando você projeta esse ganho sobre milhares ou milhões de requisições ao longo de doze meses (*"imagine the savings over a year across thousands of requests"*), o impacto aparece no orçamento anual.

O mesmo raciocínio vale para pipelines de CI/CD. Em um caso relatado durante a sessão, uma startup na Noruega pediu que o time parasse de disparar a esteira a cada push porque estava estourando a cota gratuita do ambiente (mesmo custos da ordem de 1 centavo de dólar por execução se acumulam rápido com múltiplos repositórios e revisões). Saber medir o custo de build e de requisições coloca você acima do perfil puramente operacional que trata nuvem como recurso infinito.

```
  FLUXO SEM VALIDAÇÃO DEFENSIVA (custo acumulado)
  [Cliente] --(input inválido)--> [Controller] --> [Service] --> [Banco: SELECT]
                                                                       │
  [Cliente] <------------------(erro após gastar CPU e I/O)────────────┘

  FLUXO COM VALIDAÇÃO DEFENSIVA (economia de escala)
  [Cliente: valida formato/regras] --(bloqueado na borda)--> zero chamada ao backend
```

Ao citar economias na entrevista, apoie-se sempre em estimativas transparentes e dados observáveis de projetos reais ou benchmarks públicos, explicitando de onde partiu o cálculo.

## Como o Gestor Pensa: Orçamento e Suporte N1, N2 e N3

Cada gestor responde por um orçamento finito (*budget*, palavra ligada ao francês antigo *bougette*, bolsa de recursos, oriunda do latim *bulga*). Se a equipe estoura o limite, o gestor sofre cobrança da diretoria. Se sobra demais sem justificativa, corre o risco de perder verba no ciclo seguinte. É por esse motivo que emprestar um desenvolvedor de uma squad para outra vira disputa interna mesmo dentro da mesma empresa: quem paga a conta no fechamento do trimestre precisa fechar a equação.

Por trás de reclamações aparentemente técnicas do gestor (processo de *code review* frágil, falta de testes antes do deploy, reuniões improdutivas), existe sempre um reflexo financeiro. Um bug que passa despercebido no *code review* vira chamado de suporte, e suporte custa caro. A maior parte das operações globais organiza esse atendimento em três camadas:

```
  ESCALONAMENTO DE SUPORTE E CUSTO POR INCIDENTE

  [URA / autoatendimento]   custo mínimo (triagem automatizada)
            │
            ▼
  [N1: atendimento inicial] custo baixo (ex.: R$ 5/ligação em operação terceirizada)
            │
            ▼
  [N2: suporte técnico]     custo intermediário (limpeza de cache, diagnóstico básico)
            │
            ▼
  [N3: engenharia / devs]   custo máximo (correção em código, cai na conta da squad)
```

Na conversa da mentoria, o exemplo citado pelo mentorado no contexto de bancos brasileiros ilustra o peso da operação terceirizada (valores na casa de R$ 5 por ligação em atendimento N1). Quando o chamado não resolve no N1 nem no N2, ocorre o transbordo para o N3: os próprios desenvolvedores. A diretoria contabiliza quantos transbordos saíram da squad de renegociação de dívidas em comparação com a squad de cartão de crédito. Quem reduz bugs antes de chegar à produção protege diretamente o indicador do gestor.

Por isso, práticas simples contam muitos pontos quando conectadas à consequência financeira:

- Fazer revisão rigorosa no *code review* e pedir esclarecimentos quando um trecho estiver obscuro.
- Testar a própria alteração localmente antes de abrir PR ou enviar para QA, abandonando o hábito do *"a garantia sou eu"*.
- Gerar evidências claras de validação antes de promover código para produção.

Essas atitudes diminuem o volume de chamados no N3 e tornam o seu *trabalho* (do latim *tripalium*, esforço contínuo) previsível para quem precisa responder por metas.

## A Curva de Produtividade: -1, 0 e +1

Outro relato concreto apresentado na sessão veio de uma entrevista com um gestor baseado em Portugal que supervisionava operações nos Estados Unidos e no Brasil. Ao decidir se alocava o profissional em um projeto de grande porte (como Epic Games) ou em um SaaS interno, o critério girava em torno do tempo de retorno sobre o *salário* (do latim *salarium*, pagamento em sal devido aos legionários romanos) e sobre o *contrato* (do latim *contractus*, puxar junto, firmar vínculo).

O modelo mental que muitos gestores usam divide a entrada de um engenheiro em três estágios:

| Estágio | Comportamento no time | Efeito no orçamento |
| :--- | :--- | :--- |
| **-1** | Curva de aprendizado inicial em stack ou domínio novo, exigindo apoio frequente | Custo líquido enquanto ganha contexto |
| **0** | Entrega as tarefas previstas no Jira dentro do esperado, com pouca fricção | Equilíbrio operacional |
| **+1** | Resolve demandas, previne bugs, melhora processos e reduz custos extras | Retorno positivo sobre o investimento |

Um engenheiro que age como mero executor (*code monkey*), dizendo que orçamento, suporte e custo de infraestrutura dizem respeito a outra área, tende a estagnar no estágio 0 ou virar risco em cortes. Quando você demonstra *valor* (do latim *valere*, ter força e vigor) pensando em segurança, economia de recursos e estabilidade, encurta a percepção de risco do contratante sobre quanto tempo levará para chegar ao `+1`.

## Inglês sob Pressão, Roteiro Base e Pior Cenário

Um obstáculo comum relatado pelo mentorado acontece na hora da entrevista em inglês: quanto mais tenta seguir um roteiro decorado palavra por palavra, mais rígida fica a fala e mais a ansiedade bloqueia o vocabulário. A solução recomendada usa o roteiro como piso de segurança:

1. **Escreva uma base enxuta em inglês** com quatro ou cinco frases diretas cobrindo segurança (OWASP / *rate limit*), programação defensiva, economia anual de requisições e cuidado com *code review* e testes.
2. **Repita essa base em voz alta antes da chamada** para internalizar as estruturas.
3. **Converse naturalmente durante a entrevista.** Use essa base apenas se travar em uma pergunta inesperada, evitando preencher pausas com hesitações repetidas.

Para lidar com o receio de entrar em uma vaga nova ou pouco detalhada (como processos curtos de uma ou duas etapas), aplique o exercício do pior cenário: *"se eu aceitar e o ambiente for ruim, qual é a pior consequência real para mim e para a minha família?"*. Entrar, perceber que o contexto não encaixa e encerrar o ciclo continua sendo uma *decisão* (do latim *decidere*, *de* + *caedere*, cortar alternativas) administrável. Esse enquadramento remove boa parte do travamento emocional antes da conversa.

Durante a chamada de preparação (*tech prep*) com o recrutador, anote quais tecnologias e dores do cliente aparecem com mais peso. O encontro funciona pela lógica de oferta e demanda: revise com foco os pontos que você já domina e seja transparente sobre o que ainda está aprofundando. Alinhar o seu preparo técnico às metas financeiras e operacionais do gestor transforma uma entrevista comum em conversa entre pares que assumem *responsabilidade* (do latim *respondere*, prestar contas do que foi entregue).

## Referência

- Sessão gravada no canal: [Como os gestores costumam pensar e como responder eles nas entrevistas](https://www.youtube.com/watch?v=Cx9bum1cw5Q) (`Cx9bum1cw5Q`, 42 min 51 s).
