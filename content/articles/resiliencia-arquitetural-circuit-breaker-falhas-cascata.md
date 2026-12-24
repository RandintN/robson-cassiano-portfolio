---
title: "Circuit Breaker: Guia Prático de Resiliência e Cascateamento"
slug: "resiliencia-arquitetural-circuit-breaker-falhas-cascata"
date: "2026-02-05"
author: "Robson Cassiano"
updated: "2026-12-23"
category: "Carreira & Engenharia"
readTime: "11 min de leitura"
tags: ["Arquitetura de Software", "Resiliência", "Microsserviços", "Circuit Breaker", "Cascateamento", "Sistemas Distribuídos"]
summary: "Entenda o padrão circuit breaker, o que é cascateamento em microsserviços e como configurar timeout, retry, bulkhead e estados para conter falhas em cascata."
coverImage: "assets/images/robson-cassiano-mentor.jpg"
canonicalUrl: "https://eu.robsoncassiano.software/artigos/resiliencia-arquitetural-circuit-breaker-falhas-cascata/"
preSoldTarget: "mentoria"
---

# Circuit Breaker e Cascateamento: Resiliência em Microsserviços na Prática

## Resposta rápida

**Circuit breaker** é um padrão de resiliência que interrompe chamadas a um serviço degradado quando a taxa de erro ou a latência ultrapassa um limite. O estado aberto evita que o consumidor continue gastando threads e conexões em chamadas condenadas. **Cascateamento** é o efeito dominó que ocorre quando a falha de um serviço se propaga pelos dependentes em sequência. O circuit breaker corta esse ciclo e concede tempo para o sistema se recuperar.

Sistemas distribuídos falham o tempo todo. Redes oscilam, bancos de dados atingem limites de conexão, processos morrem por exaustão de memória. A engenharia de resiliência parte da premissa de que falhas vão ocorrer e atua para impedir que uma falha localizada derrube o sistema inteiro.

*Resiliência* vem do latim *resilire*, saltar para trás, retornar ao estado original após sofrer uma força externa. Na computação, é a capacidade de um sistema continuar operando de forma previsível quando partes da infraestrutura colapsam.

## O que é cascateamento em microsserviços

O cascateamento é a propagação de uma falha entre serviços de um sistema distribuído. A comunicação síncrona via HTTP (Hypertext Transfer Protocol, protocolo de transferência de hipertexto) entre microsserviços cria uma dependência temporal rígida. Quando o Serviço A faz uma chamada bloqueante ao Serviço B, o Serviço A aloca threads e memória enquanto aguarda resposta. Se o Serviço B fica lento ou para de responder, as threads do Serviço A ficam retidas até o timeout.

Quando todos os recursos do Serviço A se esgotam, ele também deixa de responder, repassando a inoperância aos seus consumidores. É o efeito dominó.

```
+-----------------+   Chamada síncrona   +-----------------+
|   Serviço A     | -------------------> |   Serviço B     |
| (Gateway)       | <------------------- | (Processamento) |
+-----------------+   Aguardando/Timeout +-----------------+
        |                                        |
        v                                        v
(Threads esgotadas)                     (Recurso lento/fora)
        |
        v
[Colapso em cascata]
```

Um detalhe que costuma passar despercebido: um serviço secundário pode derrubar o ecossistema principal. Já vi, em análise de sistemas mal projetados, um componente sem qualquer relação com a jornada do cliente final, dedicado apenas a exibir documentação interna, comprometer a disponibilidade dos demais quando a resiliência era inexistente. O acoplamento não perdoa a irrelevância funcional do serviço.

## Desacoplamento assíncrono via filas

A estratégia primária contra a dependência síncrona é introduzir um intermediário de mensagens. A comunicação passa a ser assíncrona: o produtor publica um evento em uma fila central e libera imediatamente seus recursos, sem aguardar o processamento.

```
+-----------+  Publica  +----------------+  Consome  +-----------+
| Serviço A | ---------> | Fila de Mensagens | -------> | Serviço B |
| (Produtor)| (Imediato) | (RabbitMQ/Kafka)  |          |(Consumidor)|
+-----------+            +----------------+            +-----------+
```

A fila funciona como buffer de absorção de choque. Se o consumidor fica indisponível, as mensagens permanecem retidas com persistência garantida. O impacto fica restrito à latência do processamento, preservando a disponibilidade do produtor e a estabilidade para o cliente final.

## O padrão Circuit Breaker

Quando a integração síncrona é inevitável, entra o **Circuit Breaker** (disjuntor). Inspirado em dispositivos de proteção elétrica, ele monitora taxa de erros e latência das chamadas externas e corta o fluxo quando o serviço dependente está degradado.

O padrão opera como uma máquina de estados finitos:

1. **Fechado (Closed):** o fluxo passa normalmente e a biblioteca monitora sucessos e falhas em uma janela de tempo.
2. **Aberto (Open):** quando a taxa de falhas ultrapassa o limite configurado, o disjuntor abre. As chamadas subsequentes falham imediatamente (fail-fast), sem reter recursos.
3. **Meio-Aberto (Half-Open):** após uma janela de espera, um número limitado de requisições de teste é permitido. Se passarem, o disjuntor volta a Fechado. Se falharem, volta a Aberto.

```
        Taxa de erro > threshold
FECHADO -------------------------> ABERTO
   ^                                 |
   |  Sucesso nos testes             | Janela expirada
   |                                 v
   +----------------------------- MEIO-ABERTO
```

O ganho é concreto: ao identificar que o serviço dependente está fora do ar, o consumidor interrompe o tráfego e concede tempo para a infraestrutura degradada se restabelecer, em vez de acumular chamadas condenadas.

### Circuit breaker, retry, timeout e bulkhead

| Padrão | Problema que resolve | Quando usar | Cuidado |
| :--- | :--- | :--- | :--- |
| **Timeout** | Chamada que pode travar indefinidamente | Toda chamada remota | Prazo curto demais gera falha prematura |
| **Retry** | Erro transitório de rede ou de serviço | Operações idempotentes com falha temporária | Repetir durante uma degradação amplifica a carga |
| **Circuit breaker** | Falha persistente de um dependente | Integrações síncronas críticas | Abrir cedo demais esconde instabilidade real |
| **Bulkhead** | Contenção de recursos compartilhados | Pools de threads ou conexões disputados | Adiciona complexidade operacional |

Os padrões se complementam. O timeout define quanto uma chamada pode esperar. O retry tenta novamente apenas quando a falha tem chance de ser transitória. O circuit breaker interrompe o fluxo quando a falha persiste. O bulkhead isola os recursos para que um dependente lento não consuma todo o pool.

### Como implementar com Resilience4j

A documentação do [Resilience4j](https://resilience4j.readme.io/docs) detalha a configuração dos limites. Um exemplo mínimo em Java:

```java
CircuitBreakerConfig config = CircuitBreakerConfig.custom()
    .failureRateThreshold(50)
    .slidingWindowSize(20)
    .waitDurationInOpenState(Duration.ofSeconds(30))
    .permittedNumberOfCallsInHalfOpenState(5)
    .build();

CircuitBreaker breaker = CircuitBreaker.of("inventory", config);
Supplier<Inventory> call = CircuitBreaker.decorateSupplier(
    breaker, () -> inventoryClient.get(sku));
Inventory inventory = call.get();
```

Os valores acima são uma referência inicial. A taxa de erro de 50% e uma janela de 20 chamadas tornam o disjuntor sensível a padrões sustentados. O tempo de 30 segundos em estado aberto define quanto o dependente tem para se recuperar. Ajuste os limites a partir do comportamento real: uma janela pequena reage rápido a picos e a oscilações; uma janela grande suaviza a decisão e atrasa a proteção. Em Spring Boot, a dependência `resilience4j-spring-boot3` expõe a anotação `@CircuitBreaker` e permite configurar os limites no `application.yml`.

### Meça o estado do disjuntor

Sem métricas, o circuit breaker vira configuração esquecida. Exponha a taxa de erro, o número de chamadas rejeitadas e o tempo em estado aberto. O artigo sobre [OpenTelemetry e Grafana](/artigos/otimizacao-com-open-telemetry-e-grafana/) mostra como transformar esses sinais em painéis e alertas em um backend Kotlin com Spring.

## Tolerância a falhas no ciclo de vida dos containers

A aplicação prática da resiliência aparece na gestão da infraestrutura orquestrada. Em Kubernetes, eliminar um pod deve ser um evento corriqueiro e inofensivo para a operação global.

Os mecanismos que sustentam essa estabilidade:

- **Liveness e Readiness Probes:** o orquestrador direciona tráfego apenas a instâncias inicializadas e remove containers irrecuperáveis.
- **Degradação graciosa:** entregar resposta parcial quando um serviço secundário está inacessível. Se o serviço de recomendações falha, o catálogo continua funcionando.
- **Estratégias de cache:** camada de contingência para dados de leitura frequente, reduzindo carga sobre bancos e serviços externos.

A meta é que qualquer pod possa ser eliminado sem afetar os demais, dentro de condições controladas. Isso transforma falhas de infraestrutura de emergências operacionais em eventos estatísticos previstos, isolados e absorvidos pelo próprio design.

## Perguntas frequentes

### O que é circuit breaker?

Circuit breaker é um padrão de resiliência que monitora chamadas a um serviço externo e interrompe o tráfego quando a taxa de erro ou a latência passa do limite configurado. As chamadas seguintes falham rápido, sem consumir threads e conexões, até que uma janela de teste permita verificar a recuperação.

### O que é cascateamento em microsserviços?

Cascateamento é a propagação de uma falha de um serviço para os serviços que dependem dele. Acontece com mais frequência em cadeias de chamadas síncronas, quando um componente lento retém threads e conexões dos consumidores até esgotar os recursos de toda a cadeia.

### Quais são os estados do circuit breaker?

O padrão tem três estados: fechado, em que as chamadas passam e são monitoradas; aberto, em que as chamadas falham imediatamente; e meio-aberto, em que um número limitado de requisições testa se o serviço se recuperou. Um teste bem-sucedido devolve o disjuntor ao estado fechado; uma falha o mantém aberto.

### Circuit breaker e retry resolvem o mesmo problema?

Os dois padrões atuam em momentos diferentes. O retry trata falhas transitórias, repetindo uma chamada que tem chance de funcionar. O circuit breaker trata falhas persistentes, interrompendo as chamadas enquanto o dependente está degradado. Usar retry sem limite durante uma indisponibilidade aumenta a carga sobre o serviço e acelera o colapso.

### Quando usar circuit breaker?

Use circuit breaker em integrações síncronas nas quais uma falha do dependente pode esgotar threads, conexões ou memória do consumidor. Em fluxos já desacoplados por filas, o próprio intermediário absorve a indisponibilidade e o circuit breaker perde prioridade. Ele faz sentido quando a chamada precisa de resposta imediata e o custo de falhar rápido é menor que o custo de esperar.

## Conclusão

Resiliência se define na arquitetura e se sustenta na operação. Desacoplar por filas, proteger integrações síncronas com circuit breaker e projetar componentes descartáveis são decisões que se tomam no início. O tratamento posterior ao incidente recupera o que o desenho deixou escapar, quase sempre com custo maior. Quem trata falha como certeza projeta sistemas que sobrevivem a ela.

---

**Sobre o autor.** Robson Cassiano é engenheiro de software sênior com quase uma década de atuação em backend Java e Kotlin, com experiência em arquiteturas de microsserviços, observabilidade e sistemas distribuídos de alta disponibilidade. Publica análises técnicas a partir de experiência prática em ambientes corporativos críticos.
