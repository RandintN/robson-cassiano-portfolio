---
title: "Calculadora Devs: Como Calcular Salário PJ e Internacional"
slug: "calculadora-devs"
date: "2026-12-25"
author: "Robson Cassiano"
category: "Carreira & Engenharia"
readTime: "9 min de leitura"
tags: ["Calculadora Devs", "Salário PJ", "Carreira Internacional", "Simples Nacional", "Fator R"]
summary: "Aprenda a usar a calculadora devs para comparar CLT, PJ e contratos internacionais. Entenda impostos, benefícios e custos para definir seu valor hora real."
coverImage: "assets/images/robson-cassiano-mentor.jpg"
canonicalUrl: "https://eu.robsoncassiano.software/artigos/calculadora-devs/"
preSoldTarget: "mentoria"
lang: "pt-BR"
sources: ["https://www.gov.br/receitafederal/pt-br", "https://www.bcb.gov.br/"]
---

# Calculadora Devs: Como Calcular Salário PJ e Internacional

Avaliar propostas de trabalho em desenvolvimento de software exige precisão contábil. A migração frequente entre o regime da Consolidação das Leis do Trabalho (CLT), contratos de prestação de serviços (PJ) no Brasil e contratos internacionais de prestação de serviços como contratante independente (B2B/Contractor) gera confusão financeira. Muitos profissionais comparam apenas o valor nominal bruto de cada formato e esquecem encargos sociais, provisões de férias, tributação de notas fiscais e taxas de câmbio.

Uma calculadora para desenvolvedores precisa converter propostas brutas em rendimento líquido mensal comparável, considerando a carga tributária da Receita Federal, o enquadramento no Simples Nacional e as despesas bancárias de repatriação de capitais. Compreender a lógica matemática por trás dessa conversão permite tomar decisões profissionais embasadas em planilhas e números verificáveis.

---

## O que compõe a remuneração real do desenvolvedor

A remuneração contratual raramente reflete o poder de compra mensal disponível na conta corrente. Cada modalidade jurídica de contratação transfere riscos, benefícios e obrigações tributárias de maneiras distintas entre as partes.

No regime CLT, o salário bruto sofre desconto obrigatório de Instituto Nacional do Seguro Social (INSS) e Imposto de Renda Retido na Fonte (IRRF). O trabalhador recebe, adicionalmente, o depósito mensal de Fundo de Garantia do Tempo de Serviço (FGTS), correspondente a 8% do salário bruto, pago pela empresa sem desconto em folha. Há também o direito ao décimo terceiro salário e a trinta dias de férias remuneradas com acréscimo de um terço constitucional. Planos de saúde, vale-refeição e benefícios flexíveis complementam o pacote sem incidência de encargos tributários diretos para o profissional.

No regime PJ nacional, o desenvolvedor emite nota fiscal por meio de uma pessoa jurídica (sociedade limitada unipessoal ou similar). A receita bruta da empresa precisa cobrir os impostos sobre o faturamento, as taxas contábeis, o INSS e o IRRF sobre o pró-labore, além da ausência estatutária de férias pagas e gratificações de fim de ano.

Nos contratos internacionais, o pagamento ocorre em moeda forte (geralmente dólares americanos ou euros). A remuneração líquida depende da cotação comercial da moeda no momento do fechamento do câmbio, do spread cobrado pela instituição financeira, do Imposto sobre Operações Financeiras (IOF) e da isenção de impostos indiretos (PIS e COFINS) na exportação de serviços. Para entender as faixas salariais praticadas fora do país, confira o guia sobre [quanto ganha dev júnior, pleno e sênior na gringa](/artigos/quanto-ganha-dev-junior-pleno-senior-gringa/).

---

## CLT versus PJ: a matemática dos benefícios e encargos

A comparação direta entre um salário CLT e um honorário PJ demanda o cálculo do custo anual total dividido por doze meses. Um profissional CLT recebe mais de doze folhas de pagamento por ano quando se somam as garantias legais.

### Provisões que compõem o ganho anual CLT

Para quantificar o ganho real de uma posição CLT, calcula-se a soma dos seguintes componentes anuais:

1. **Doze salários brutos**: a base mensal contratada multiplicada por 12.
2. **Décimo terceiro salário**: equivale a 1 salário bruto integral.
3. **Um terço de férias**: equivale a 0,33 do salário bruto mensal.
4. **FGTS anual**: 8% recolhidos sobre os doze salários e o décimo terceiro, totalizando 1,04 salários brutos por ano.
5. **Benefícios mensais**: soma de auxílio-alimentação, seguro saúde e subsídios, multiplicada por 12.

Sem considerar eventuais bônus ou participação nos lucros e resultados (PLR), um contrato CLT equivale a aproximadamente 14,37 salários contratuais mais o total dos benefícios monetizados.

### Multiplicador de equivalência

Se um desenvolvedor recebe 10.000 reais brutos via CLT mais 1.500 reais em benefícios, seu ganho anual bruto atinge cerca de 161.700 reais (143.700 reais de salários e encargos trabalhistas mais 18.000 reais de benefícios). Para que uma proposta PJ ofereça o mesmo patamar financeiro bruto anual antes dos impostos, o faturamento precisa ser de no mínimo 13.475 reais por mês.

Entretanto, as alíquotas de imposto diferem. No CLT, a alíquota marginal de IRPF atinge 27,5% sobre a base tributável, com desconto adicional de INSS. No regime PJ pelo Simples Nacional, o imposto efetivo inicial sobre o faturamento pode começar em 6% se aplicado o Fator R, embora incida IRPF e INSS sobre o valor estipulado como pró-labore.

Em termos práticos, uma remuneração PJ precisa superar o valor nominal da CLT entre 30% e 50% para compensar a ausência de benefícios, os riscos rescisórios (inexistência de aviso prévio proporcional e multa rescisória de 40% do FGTS) e as despesas fixas com contabilidade e taxas corporativas.

---

## Fator R e enquadramento tributário para software

A tributação de empresas de desenvolvimento e licenciamento de programas de computador no Brasil é regulamentada pela legislação do Simples Nacional (Lei Complementar nº 123/2006). Os serviços de tecnologia da informação encontram-se enquadrados originalmente no Anexo V, cujas alíquotas começam em 15,5% do faturamento.

Existe, contudo, a regra do **Fator R**. Caso a folha de pagamento da empresa nos últimos doze meses (incluindo salários, encargos e pró-labore dos sócios) represente 28% ou mais da receita bruta acumulada no mesmo período, os serviços de desenvolvimento podem ser tributados pelo Anexo III.

```
Fator R = Folha de Pagamento dos últimos 12 meses / Receita Bruta dos últimos 12 meses
```

Quando o resultado dessa razão é igual ou superior a 0,28:

- A alíquota inicial cai de 15,5% (Anexo V) para 6,0% (Anexo III) na primeira faixa de faturamento (até 180.000 reais por ano).
- O sócio define um pró-labore de pelo menos 28% do faturamento mensal.
- Sobre o pró-labore, incide INSS de 11% (com teto máximo fixado pelo governo) e IRPF de acordo com a tabela progressiva mensal.
- O restante do faturamento da empresa é retirado na forma de lucros e dividendos distribuídos, isentos de imposto de renda no regime atual.

### Exemplo de faturamento mensal de R$ 20.000 via Simples Nacional

Considere uma empresa unipessoal de software que fatura 20.000 reais mensais:

1. **Faturamento bruto**: R$ 20.000,00.
2. **Pró-labore fixado em 28%**: R$ 5.600,00.
3. **Imposto Simples Nacional (Anexo III)**: 6% sobre R$ 20.000,00 = R$ 1.200,00.
4. **INSS sobre o pró-labore**: 11% sobre R$ 5.600,00 = R$ 616,00.
5. **IRPF sobre o pró-labore**: cálculo conforme tabela progressiva oficial sobre a base deduzida do INSS, gerando aproximadamente R$ 420,00.
6. **Total de impostos e encargos**: R$ 1.200 + R$ 616 + R$ 420 = R$ 2.236,00.
7. **Carga tributária efetiva combinada**: aproximadamente 11,18% da receita bruta.

Caso o desenvolvedor não utilize o Fator R e fature pelo Anexo V sem pró-labore equivalente, pagará 15,5% diretamente na guia do Documento de Arrecadação do Simples Nacional (DAS), totalizando R$ 3.100,00 de imposto inicial. O uso de uma calculadora especializada em engenharia de software automatiza essa distinção para encontrar o menor custo legal.

---

## Contratos internacionais: cálculo de faturamento em moeda estrangeira

Trabalhar remotamente para empresas dos Estados Unidos ou da Europa exige uma camada adicional de cálculos. A negociação quase sempre ocorre em dólar (USD), e as transferências passam por intermediários de câmbio.

As técnicas para conduzir essas tratativas foram detalhadas no artigo sobre [como negociar US$ 8k/mês no exterior sem inglês nativo](/artigos/como-negociar-contratos-8k-mes-dev-java/). No lado matemático da conversão cambial, três variáveis reduzem o valor bruto creditado:

### 1. Desoneração de exportação de serviços

A legislação brasileira concede benefícios fiscais a empresas exportadoras de serviços cuja fonte pagadora resida no exterior e cujo resultado se produza fora do território nacional. A nota fiscal emitida para o exterior fica isenta de:

- PIS (Programa de Integração Social);
- COFINS (Contribuição para o Financiamento da Seguridade Social);
- ISS (Imposto Sobre Serviços de Qualquer Natureza), conforme normas de cada município.

Dentro do Simples Nacional (Anexos III ou V), o sistema recalcula a guia DAS subtraindo os percentuais referentes a esses três tributos. Em consequência, uma alíquota inicial que seria de 6% no mercado interno recua para cerca de 3,05% a 4,5% na exportação direta, dependendo da faixa de faturamento.

### 2. Spread cambial e taxas bancárias

Ao receber transferências internacionais via SWIFT ou plataformas especializadas (como Deel, Remote, Wise ou Husky), o desenvolvedor raramente recebe a taxa cambial do Banco Central (PTAX). As intermediárias cobram:

- **Spread cambial**: margem percentual embutida sobre a cotação comercial, variando entre 0,5% e 2,5%.
- **Tarifa fixa de recebimento**: custos por ordem recebida (geralmente entre zero e 20 dólares).
- **IOF (Imposto sobre Operações Financeiras)**: alíquota de 0,38% para transferências de recursos de terceiros vinculados a faturamento de serviços.

### Impacto do câmbio no cálculo final

Se um contrato prevê o pagamento de US$ 5.000 por mês, e a taxa comercial do dólar está cotada a R$ 5,50:

- **Receita teórica**: US$ 5.000 × 5,50 = R$ 27.500,00.
- **Spread cambial (1,0%)**: retenção de US$ 50,00 (R$ 275,00).
- **IOF (0,38%)**: R$ 103,45.
- **Valor creditado na conta jurídica**: R$ 27.121,55.
- **Imposto Simples Nacional exportação (~3,5%)**: R$ 962,50.
- **Custos previdenciários e contábeis**: aproximadamente R$ 1.200,00.
- **Líquido real aproximado**: R$ 24.959,05.

A volatilidade cambial exige que o desenvolvedor utilize uma taxa de segurança em suas estimativas, descontando entre 5% e 10% da cotação vigente para não comprometer o planejamento financeiro doméstico em períodos de desvalorização do dólar frente ao real.

---

## Custos operacionais ocultos do trabalho PJ e remoto

Trabalhar como pessoa jurídica impõe custos de manutenção da empresa que não existem no vínculo celetista. Esses valores devem entrar na fórmula da calculadora:

| Custo Operacional | Periodicidade | Custo Médio Estimado (R$) |
| :--- | :--- | :--- |
| Assessoria contábil | Mensal | R$ 150 a R$ 500 |
| Certificado digital (e-CNPJ) | Anual | R$ 150 a R$ 250 |
| Taxa de Fiscalização do Estabelecimento (TFE) | Anual (conforme município) | R$ 100 a R$ 600 |
| Plano de saúde privado individual | Mensal | R$ 500 a R$ 1.800 |
| Seguro de equipamentos e previdência privada | Mensal | R$ 300 a R$ 1.000 |
| Reserva de emergência corporativa (provisão de férias) | Mensal | 8,33% da renda pretendida |

A provisão de férias é um dos erros mais comuns no planejamento financeiro. Se o desenvolvedor deseja parar 20 dias úteis ao ano para descanso sem receber remuneração da empresa contratante, ele precisa faturar o suficiente nos outros 11 meses para bancar esse período sem renda. Cada mês de trabalho deve financiar 1/11 do mês inativo.

---

## Passo a passo para calcular seu valor hora ideal

Para quem trabalha por hora (muito frequente em contratos de prestação de serviços nos Estados Unidos), o cálculo do valor horário mínimo de cobrança segue uma fórmula precisa.

### Passo 1: Defina a renda líquida mensal almejada
Estabeleça o montante líquido necessário para cobrir despesas pessoais, investimentos e lazer. Suponha uma meta líquida de R$ 15.000,00 mensais.

### Passo 2: Adicione custos fixos e impostos da pessoa jurídica
Adicione as despesas fixas (contabilidade, saúde, ferramentas de software) e a carga tributária estimada. Suponha R$ 1.500 de custos fixos mais 10% de carga tributária média sobre a receita. Para retirar 16.500 reais livres de taxas fixas, a receita bruta da empresa precisa ser de aproximadamente R$ 18.333,00 por mês.

### Passo 3: Determine as semanas reais de trabalho no ano
O ano comercial possui 52 semanas. Deduza:
- 4 semanas de férias/descanso (sem faturamento);
- 2 semanas de feriados e imprevistos de saúde.
Restam 46 semanas produtivas no ano.

### Passo 4: Estipule a média de horas faturáveis semanais
Em contratos de dedicação integral (Full-Time), consideram-se 40 horas semanais. Em modelos de consultoria ou múltiplos clientes, raramente se ultrapassam 30 horas faturáveis semanais, dado o tempo gasto com prospecção e administração.

Para 40 horas semanais:
```
Total de horas anuais = 46 semanas × 40 horas = 1.840 horas faturáveis por ano
Total de horas mensais médias = 1.840 / 12 meses = 153,3 horas por mês
```

### Passo 5: Divida o faturamento bruto mensal pelas horas faturáveis
```
Valor Hora = R$ 18.333,00 / 153,3 horas ≈ R$ 119,58 por hora
```

Se o contrato for cotado em moeda estrangeira a uma taxa conservadora de R$ 5,00 por dólar, a taxa horária mínima contratual deverá ser de US$ 23,92 por hora.

---

## Como usar a ferramenta prática de cálculo

Para agilizar simulações sem depender de planilhas complexas com equações manuais, o ecossistema do blog mantém uma ferramenta online dedicada: a [calculadora.robsoncassiano.software](https://calculadora.robsoncassiano.software/).

A aplicação processa cenários comuns do mercado de tecnologia:

1. **Conversor CLT para PJ**: informe o salário CLT atual e o pacote de benefícios. O sistema calcula a equivalência necessária no faturamento de serviços para preservar o mesmo padrão econômico anual.
2. **Simulador de Fator R**: insira o faturamento projetado para descobrir a divisão exata entre pró-labore e dividendos, mantendo a empresa no Anexo III e minimizando encargos.
3. **Cálculo de Exportação de Serviços**: configure pagamentos em dólar ou euro com desconto automatizado de spread cambial, IOF e desonerações tributárias de PIS, COFINS e ISS.

Utilizar números objetivos remove a carga emocional na hora de pedir aumento ou responder a um recrutador com uma pretensão salarial adequada.

---

## Erros comuns ao calcular propostas salariais

O cálculo incorreto da remuneração causa prejuízos financeiros severos ao longo do ano. Os equívocos mais recorrentes observados em avaliações de propostas incluem:

- **Ignorar a dedução do décimo terceiro salário**: aceitar um contrato PJ de valor mensal idêntico ao salário bruto CLT representa uma perda financeira líquida superior a 20% ao ano.
- **Não prever a reserva de ociosidade**: contratos internacionais costumam prever cláusulas de rescisão com aviso prévio imediato (frequentemente de 15 a 30 dias sem indenização compensatória). O valor hora precisa financiar um colchão financeiro corporativo robusto.
- **Trabalhar na pessoa física com fontes do exterior**: receber valores em moeda estrangeira diretamente no CPF submete os ganhos à tabela do carnê-leão, com alíquota progressiva de até 27,5%, enquanto a pessoa jurídica estruturada no Simples Nacional opera em faixas expressivamente menores.
- **Subestimar os encargos sobre o pró-labore**: esquecer que a alíquota de 6% do Simples Nacional não cobre o IRPF e o INSS devidos pela pessoa física sobre a remuneração de pró-labore fixada pelo Fator R.

---

## Perguntas frequentes sobre remuneração de devs

### Vale a pena ser PJ para faturar menos de R$ 5.000 por mês?
Para valores mensais inferiores a R$ 5.000, os custos de manutenção corporativa (contabilidade, certificado digital, taxas de abertura e manutenção de conta jurídica) consomem uma parcela proporcional maior da receita. Frequentemente, a CLT oferece estabilidade, direitos previdenciários automáticos e benefícios que compensam os descontos em folha nessa faixa de renda.

### Como a exportação de serviços reduz o imposto do Simples Nacional?
A legislação federal estabelece imunidade tributária de PIS e COFINS sobre a exportação de serviços prestados a tomadores sediados no exterior, com pagamento em moeda estrangeira e efeitos econômicos ocorrendo fora do Brasil. Adicionalmente, o ISS municipal costuma ser desonerado sob as mesmas condições. O Documento de Arrecadação do Simples Nacional calcula a guia excluindo esses percentuais da alíquota unificada.

### Qual é o percentual mínimo de pró-labore exigido pelo Fator R?
Para que a empresa de tecnologia migre a apuração do Simples Nacional do Anexo V (15,5% inicial) para o Anexo III (6% inicial), a folha de salários acumulada dos últimos 12 meses deve representar no mínimo 28% da receita bruta acumulada do mesmo período. Na ausência de funcionários registrados, a totalidade dessa folha é composta pelo pró-labore dos sócios.

### É possível trabalhar para o exterior como MEI?
O desenvolvimento de software e a programação de sistemas de computadores são atividades intelectuais e regulamentadas que não constam na lista de ocupações permitidas para o Microempreendedor Individual (MEI). A atuação regular exige a constituição de uma microempresa (ME), geralmente optante pelo Simples Nacional ou Lucro Presumido.

---

Determinar o valor hora correto e analisar as variáveis tributárias transforma a relação do profissional com o mercado corporativo internacional. A precisão contábil garante previsibilidade de caixa, longevidade na prestação de serviços e segurança jurídica para atuar em projetos globais de engenharia de software.