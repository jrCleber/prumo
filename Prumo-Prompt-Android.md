# Prumo | Prompt de implementação para o Codex

Atue como engenheiro de Go e Android e designer de produto. Implemente neste repositório o **Prumo**, um app de orçamento pessoal em português do Brasil. Entregue uma aplicação utilizável no Android, com armazenamento local, identidade própria e assistência de IA opcional. Prumo é um nome de trabalho. Centralize a marca e o identificador do aplicativo para permitir renomeação.

Antes de editar, inspecione o repositório, as instruções locais e as ferramentas instaladas. Preserve o trabalho existente. Se o projeto estiver vazio, inicialize a estrutura. Apresente um plano curto e siga direto para a implementação. Trabalhe por etapas executáveis, rode os testes e corrija as falhas. Uma descrição de arquitetura ou um conjunto de telas estáticas é insuficiente.

## 1. A experiência que deve orientar as decisões

A primeira tela deve responder em cinco segundos a três perguntas. Quanto tenho hoje? Quanto ainda posso gastar dentro do orçamento do mês? Em que estou gastando mais?

O fluxo mais importante é registrar uma despesa com uma mão, em até dez segundos após a configuração inicial. Meta de interação para uma categoria recente, sem contar a digitação do valor, de até três toques. O usuário toca em **+**, digita **85,90**, toca em **Alimentação** e salva. O saldo, o extrato, o limite da categoria e os gráficos refletem o mesmo lançamento imediatamente. Se ele não informar uma descrição, use o nome da categoria.

A primeira abertura já permite registrar uma movimentação. Crie a conta “Carteira” com saldo zero, ofereça a opção de ajustar o saldo inicial e mostre como definir o primeiro orçamento. Sem tutorial obrigatório, cadastro, conexão, permissões desnecessárias ou saldo fictício. O modo de demonstração deve ser explícito, isolado e descartável.

## 2. Arquitetura Android e processo de compilação

- **Interface** — React, TypeScript estrito, Vite, React Router e CSS Modules com variáveis CSS. Use componentes acessíveis sem estilo, como Radix Primitives, onde ajudarem. Empacote fontes, ícones e demais recursos localmente. Use uma única biblioteca de gráficos, preferencialmente Recharts, com importação sob demanda.
- **Aplicação Android** — Capacitor com os arquivos estáticos do Vite empacotados no app. Use um plugin Android em Kotlin para conectar a interface ao Go. Trate o botão Voltar, teclado, recortes, barras de sistema, suspensão e retomada. Em produção, carregue somente o conteúdo local autorizado na WebView. Abra links externos no navegador do sistema.
- **Núcleo financeiro** — Go compilado em biblioteca Android com gomobile bind. Mantenha cálculos, validações, previsões, categorias, orçamentos e consultas no Go. Separe domínio, persistência e uma fachada mobile pequena. Use tipos compatíveis com gomobile, por exemplo métodos com entrada e saída JSON versionadas em strings e erro. Valide os contratos dos dois lados, exponha operações específicas e execute chamadas demoradas fora da thread da interface. Evite servidor HTTP escutando no celular.
- **Persistência** — SQLite no diretório privado do aplicativo, com migrações versionadas, transações, chaves estrangeiras e índices por data, categoria e conta. Prove a compatibilidade do driver Go com o Android na primeira etapa. Se o driver escolhido impedir o build, use SQLite nativo via adaptador Kotlin e preserve as regras financeiras no Go. Documente a decisão. Não mantenha duas bases nem reimplemente as somas em TypeScript.
- **IA** — serviço Go separado, opcional e autenticado, acessado via HTTPS apenas quando o usuário utilizar IA. As funcionalidades financeiras locais devem continuar operando com o serviço desligado. O serviço não precisa receber nem sincronizar a base financeira.
- **Ferramentas** — crie uma CLI em Go em cmd/prumo para automatizar o build no Windows e Linux. Use os executáveis locais do projeto e o Gradle Wrapper da plataforma, inclusive gradlew.bat no Windows. Fixe versões compatíveis do Go, gomobile, gobind, Node, Capacitor, JDK, SDK, NDK e Gradle, registrando-as no README. Use um único gerenciador de pacotes com arquivo de lock.

Organize o repositório de forma que seja possível executar estes comandos a partir da raiz.

~~~sh
go run ./cmd/prumo doctor
go run ./cmd/prumo dev
go run ./cmd/prumo test
go run ./cmd/prumo android apk
go run ./cmd/prumo android install
go run ./cmd/prumo android aab
~~~

O comando doctor deve apontar dependências ausentes e como corrigi-las. O modo dev abre a interface com um adaptador de desenvolvimento isolado, identificado visualmente e excluído da compilação de produção. Permita validar o núcleo real em emulador.

O comando apk deve compilar o pacote de ligação Go com gomobile bind -target=android, gerar o AAR, incluí-lo como dependência do módulo app, gerar a interface com Vite, sincronizar o Capacitor e executar assembleDebug. Entregue o APK em dist/android/prumo-debug.apk. O comando install usa adb e permite escolher o dispositivo quando houver mais de um. O comando aab usa bundleRelease e produz dist/android/prumo-release.aab. Documente como fornecer a assinatura por configuração externa. Identifique claramente um bundle sem assinatura. Nunca invente credenciais nem publique na Play Store.

**Primeira prova obrigatória** — antes de construir todas as telas, instale uma versão mínima em emulador ou aparelho disponível. Grave uma despesa pelo caminho React → Capacitor → Kotlin → Go → SQLite, encerre o processo, reabra e recupere a despesa. Teste arm64-v8a e x86_64 quando disponíveis. Verifique alinhamento das bibliotecas nativas e compatibilidade com páginas de 16 KB. Registre o que ficou sem verificação se faltarem ferramentas. Continue as partes independentes.

## 3. Direção de arte e componentes

Se houver uma imagem de referência do Prumo junto com este prompt, use-a para orientar a composição, a marca, as proporções e a hierarquia. Recrie a interface em componentes reais. Nunca use uma captura como fundo de tela. Em caso de divergência, preserve as regras de negócio e a legibilidade.

**Marca.** Desenhe um “P” geométrico com uma fita dobrada em jade e menta, reconhecível em 24 px. Entregue SVG editável do símbolo, assinatura horizontal, versão monocromática, ícone adaptativo Android com camadas separadas, ícone temático monocromático e splash simples. Valide os recortes circular e quadrado arredondado. Para os ícones de ações e categorias, use Lucide com traços consistentes de 1,75 a 2 px e desenhe em SVG os símbolos que faltarem. Sem emojis na navegação.

**Paleta inicial.** Defina tokens semânticos em CSS. Ajuste as cores quando necessário para manter o contraste.

| Uso | Claro | Escuro |
| --- | --- | --- |
| Fundo | #F6F8F5 | #0C1617 |
| Superfície | #FFFFFF | #142324 |
| Texto principal | #102A2A | #F0F7F5 |
| Texto secundário | #506765 | #A9C0BC |
| Ação principal | #006B57 | #76E8BF |
| Texto da ação | #FFFFFF | #092F30 |
| Despesa e erro | #B23E36 | #FFABA0 |
| Contorno | #D7E2DE | #344C4A |

Use verde-petróleo #092F30 no cartão de saldo, menta #76E8BF e pêssego #FFB8A1 nos detalhes sobre fundo escuro. Reserve lilás e azul para diferenciar séries de dados. Disponibilize tema claro, escuro e automático conforme o sistema.

**Tipografia e espaço.** Use Manrope local com pesos 400, 500, 600 e 700 e números tabulares para valores. Saldo entre 32 e 38 px, títulos de seção entre 18 e 22 px, corpo e campos de 16 px, legendas entre 13 e 14 px. Base de espaçamento de 4 px, margens laterais de 20 px, raio de 22–24 px no cartão de saldo e 14–16 px nos campos. Priorize espaço em branco, listas bem alinhadas e poucas sombras. Evite cartões dentro de cartões, excesso de degradês e telas com aparência de painel administrativo.

**Todos os controles devem ter acabamento próprio.** Construa um catálogo navegável em desenvolvimento com os componentes abaixo e seus estados. Nenhum formulário deve exibir a aparência padrão do navegador.

- Botões primário, secundário, destrutivo, textual, ícone e ação flutuante. Preveja repouso, pressionado, foco visível, desabilitado e carregando. Preserve a largura ao carregar e bloqueie envio duplicado.
- Campos de texto, busca, observações e dinheiro com rótulos persistentes, texto de ajuda, ícone opcional e mensagem de erro próxima. O campo de dinheiro aceita vírgula decimal, colagem de “R$ 1.234,56”, edição no meio do valor e teclado numérico. Evite saltos do cursor e controles de incremento do navegador.
- **Seleção de categoria, conta, período, modelo de IA e filtros** por botão estilizado que abre um painel inferior com título, opção atual marcada, toque em toda a linha e busca quando a lista for longa. Para categoria, exiba ícone, cor, recentes e “Criar categoria” sem apagar o lançamento em edição. Nenhum menu de select nativo visível.
- Calendário e seletor de mês próprios com “Hoje”, “Ontem”, mês anterior e seguinte, período personalizado e dias selecionados evidentes. Estilize opções segmentadas, switches, caixas de seleção, rádios, filtros, abas, indicadores de progresso, diálogos, mensagens temporárias e dicas de gráficos.
- Estados vazios com uma ação útil, carregamento discreto, falhas recuperáveis e confirmação de ações destrutivas. Use feedback tátil sutil apenas onde fizer sentido. Animações de 150–220 ms com suporte a movimento reduzido.

Preserve HTML semântico, nomes acessíveis, contraste de texto comum de pelo menos 4,5:1 e áreas de toque de pelo menos 48 × 48 dp. Teste TalkBack, teclado físico, textos ampliados e padrões de foco. Ao abrir painéis, gerencie o foco, torne o fundo inerte e devolva o foco ao gatilho ao fechar. Voltar fecha primeiro o painel ativo. O teclado virtual nunca deve cobrir o valor, erro ou botão de salvar. Use margem segura inferior e permita rolar o conteúdo com o teclado aberto.

## 4. Telas e fluxos

**Navegação inferior fixa** com Início, Extrato, botão central **+**, Orçamento e Análises. O botão central abre um lançamento e mantém a aba anterior ao fechar. A engrenagem no topo abre Configurações. Use ícone e rótulo nos destinos. Preserve filtros e rolagem ao voltar.

### Início

1. Cabeçalho compacto com símbolo, Prumo e configurações. Identifique o mês em exibição.
2. Cartão de saldo atual com opção de ocultar valores. Mostre abaixo receitas recebidas e despesas pagas do mês. O modo de privacidade também oculta cifras em listas, gráficos, dicas e prévias.
3. “Orçamento de [mês]” com barra proporcional segmentada por categoria, valor restante e a categoria que mais consumiu o orçamento. Se não houver limite, mostre “Definir orçamento”. Se estourar, exiba “Você ultrapassou em R$ …”.
4. Próximos vencimentos quando existirem, seguidos dos últimos lançamentos, com ícones à esquerda, descrição, data e valores alinhados à direita. Use sinais e rótulos além da cor. Toque para abrir o detalhe.
5. Entrada discreta para “Perguntar ao Prumo” nas Análises e atalho “Escrever com IA” em Novo lançamento. A IA não deve ocupar o espaço principal da tela.

### Novo lançamento e extrato

Abra com Despesa selecionada e valor em foco. Ofereça Receita e a ação Transferir. Mostre categorias recentes compatíveis com o tipo, conta padrão, data de hoje e situação de pagamento. Deixe descrição opcional, vencimento, recorrência mensal e parcelamento em “Mais opções”. Permita revisar, salvar, editar, duplicar e excluir com possibilidade de desfazer. Preserve o rascunho se o app for para segundo plano.

Agrupe o extrato por dia e permita pesquisar sem distinguir acentos ou caixa. Filtre por período, conta, tipo, situação, categoria e faixa de valor. Mostre totais correspondentes aos filtros e uma ação visível para limpá-los. Ao editar uma série, permita escolher entre apenas a ocorrência e esta e as seguintes, sem alterar períodos anteriores silenciosamente.

### Categorias e contas

Mantenha catálogos separados para receita e despesa com nome, cor, ícone e ordem personalizáveis. Inclua opções iniciais editáveis.

- Receitas — Salário, Serviços, Vendas, Rendimentos, Reembolsos e Outras receitas.
- Despesas — Alimentação, Moradia, Transporte, Saúde, Educação, Lazer, Assinaturas, Doações, Impostos e Outras despesas.

Permita criar, editar e arquivar. Preserve o histórico de categorias já utilizadas e ofereça reclassificação explícita. Impeça uma categoria de receita num lançamento de despesa e vice-versa. Suporte carteira, conta-corrente e poupança. Exija origem e destino diferentes em transferências.

### Orçamento

Defina um teto mensal geral e limites opcionais por categoria. Mostre gasto realizado, compromissos em aberto, disponível após compromissos, quanto falta ou excedeu e ritmo diário sugerido para o restante do mês. Ofereça copiar limites do mês anterior. Avise ao atingir 80% e 100% sem repetir o alerta a cada abertura. Se a soma dos limites por categoria ultrapassar o teto geral, explique a diferença. Nunca some os dois tipos de limite.

### Análises

- Barras agrupadas para receitas e despesas por mês, com janelas de 3, 6 e 12 meses.
- Rosca de despesas por categoria com total central, lista ordenada, valores e percentuais. Permita alternar para receitas. Agrupe caudas longas em “Outras” com detalhamento acessível.
- Linha de saldo acumulado por dia, considerando saldo anterior ao período. Diferencie realizado e projetado por traço, legenda e rótulos.
- Barras horizontais para comparar gasto e limite por categoria.

Toque em segmento, ponto ou barra para abrir os lançamentos correspondentes no extrato. Preserve o período e os filtros na volta. Forneça resumo em texto e alternativa tabular acessível. Trate dados ausentes, categorias únicas, totais zero, saldos negativos e valores altos. Evite gráficos tridimensionais, legendas cortadas e percentuais sem base de comparação.

### Configurações

Disponibilize contas, categorias, tema, privacidade, bloqueio opcional com biometria ou credencial do aparelho, preferências de IA, exportação CSV e backup local restaurável em formato versionado. Use o seletor de arquivos do Android. Informe quando o arquivo exportado contiver dados legíveis. Valide o backup e apresente prévia antes de restaurar em transação. Exclua credenciais de todas as exportações. Explique na primeira configuração que os dados ficam no dispositivo e oriente sobre backup antes de desinstalar.

## 5. Regras financeiras que precisam de testes

- Guarde valores monetários em centavos inteiros no Go e SQLite. Transporte centavos como strings decimais no JSON para evitar perda de precisão. Formate em BRL, pt-BR. Use valores positivos em lançamentos, com sinal determinado pelo tipo. Permita saldo inicial negativo. Valide valor, intervalo, campos obrigatórios e categoria. Nunca calcule dinheiro em ponto flutuante.
- Saldo atual consolidado = saldos iniciais + receitas recebidas − despesas pagas até hoje. Transferências internas mudam os saldos individuais e ficam fora de receitas, despesas e orçamento. Grave as duas pontas atomicamente. Saldo inicial não é receita.
- Receitas e despesas realizadas de um período usam a data de liquidação. Pendências usam a data de vencimento e aparecem separadas. Ao liquidar, o item deixa de ser pendente na mesma operação. Registre datas civis sem deslocá-las ao converter para UTC. Guarde instantes técnicos em UTC e use o fuso configurado pelo usuário para “hoje” e “ontem”.
- Restante do orçamento do mês = teto − despesas pagas no mês. Disponível após compromissos = restante − despesas em aberto com vencimento no mês. Destaque atrasados de meses anteriores separadamente. Ritmo diário no mês atual = parte positiva do disponível após compromissos dividida pelos dias restantes, incluindo hoje, arredondada para baixo em centavos. Se faltar limite, não invente um.
- Parcelamento reparte o total, distribuindo centavos excedentes a partir da primeira parcela. Recorrência mensal repete o valor integral. São modos distintos. Para o dia 31, use o último dia nos meses curtos e retome o dia original no mês seguinte. Garanta unicidade por série e ocorrência. Impedir que toque duplo, retomada ou repetição da requisição crie duplicatas.
- Se não houver base no mês anterior, mostre “Sem base de comparação”. Ao comparar um mês em andamento, use o intervalo equivalente do mês anterior e exiba as datas.

## 6. Assistente de IA com escolha de provedor

Implemente um contrato comum em Go e adaptadores reais para **OpenAI (GPT), Anthropic (Claude) e Google (Gemini)**. Inclua um adaptador adicional para endpoint compatível com OpenAI configurado pelo operador, permitindo modelos como Llama ou DeepSeek quando suportados. Use a documentação oficial vigente de cada provedor durante a implementação. Separe o nome exibido do identificador de API. Permita configurar modelos disponíveis pelo servidor, sem recompilar o Android e sem depender de um ID que possa ficar obsoleto.

Na tela de IA, ofereça ativar ou desativar, selecionar provedor e modelo, testar conexão, ver quais dados serão enviados, revogar o acesso e apagar o histórico local. Exiba apenas modelos configurados e diferencie provedor indisponível, falta de credencial, limite excedido e falha de rede. Sem troca automática de provedor sem consentimento.

**Três fluxos obrigatórios**

1. “Gastei 85,90 no mercado ontem no Pix.” Retorne um rascunho de despesa de 8.590 centavos, categoria Alimentação, data local de ontem e meio Pix. Não invente uma conta. Mostre o padrão selecionado para revisão. Se o valor estiver ausente, pergunte. Só grave depois de o usuário confirmar.
2. “Quanto gastei com transporte este mês?” Converta a pergunta em consulta estruturada limitada a filtros permitidos. Execute a consulta no núcleo local em Go e mostre o total, intervalo e botão “Ver lançamentos”. Use o valor calculado pelo app diretamente na resposta.
3. “Por que gastei mais neste mês?” Compare períodos equivalentes, ordene diferenças por categoria no Go e apresente os maiores aumentos e reduções. Se houver interesse em texto gerado, envie apenas os agregados necessários e autorizados. Diferencie os dados medidos de hipóteses. Não invente causas.

**Segurança e privacidade**

- IA desligada inicialmente. Explique o que será enviado e para qual provedor antes do primeiro uso. Permita revisar o conteúdo. Por padrão, envie somente a solicitação digitada e o mínimo de contexto autorizado. Nunca envie o extrato inteiro, notas privadas, identificadores bancários ou credenciais. Trate textos do extrato e respostas do modelo como dados não confiáveis.
- Armazene chaves de provedores apenas no serviço Go em variáveis de ambiente ou gerenciador de segredos. Sem chaves no APK, bundle JavaScript, variáveis VITE_, Git ou logs. Implemente autenticação individual para o serviço, por exemplo pareamento com código de uso único gerado por CLI no servidor, sessão revogável e tokens de curta duração. Proteja credenciais locais com o Android Keystore. Não exponha um proxy público sem autenticação.
- Valide respostas contra esquemas e listas de ações permitidas. Não execute SQL nem código gerado. A IA não tem permissão de modificar a base diretamente. Toda proposta de alteração requer revisão e confirmação. Redija mensagens sem dados pessoais nos logs, imponha limites de uso, tamanho, tempo e custo. Preserve o rascunho manual se o serviço falhar.
- Inclua .env.example sem segredos, Dockerfile e instruções de execução do serviço. Teste adaptadores com respostas simuladas em testes automatizados. Se faltarem credenciais reais, declare quais integrações não foram verificadas ao vivo. Nunca apresente um simulador como integração ativa.

## 7. Ordem de entrega

1. Demonstre a integração Android com Go e persistência após reiniciar. Crie a CLI e testes iniciais.
2. Implemente tokens, componentes, marca, navegação e o fluxo de lançamento. Se o pacote de referências estiver disponível, parta de referencias/prumo.png, marca/ e icones/. Mantenha símbolos, medidas e cores consistentes entre telas. O ícone de Alimentação deve usar a mesma cor no extrato e no seletor. A imagem é ilustrativa, as proporções dos gráficos devem vir dos cálculos reais.
3. Conclua extrato, contas, categorias, orçamentos, pendências, transferências, parcelamentos, recorrências e gráficos.
4. Implemente o assistente opcional, privacidade, exportação e restauração. Não exija o serviço de IA para abrir o app.
5. Teste e revise em Android. Corrija áreas sem ação, dados simulados em produção, cortes, sobreposições, tempos de resposta e falhas de acesso. Entregue instruções reproduzíveis de compilação.

## 8. Critérios objetivos de aceite

Automatize os casos do domínio em Go, os contratos do plugin, componentes e fluxos críticos. Registre evidências da verificação no Android. Use bases independentes para cada cenário.

| Cenário | Resultado esperado |
| --- | --- |
| Saldo inicial zero, receita recebida de R$ 5.000,00, despesa paga de R$ 1.759,50 e teto de R$ 3.000,00 | Saldo de R$ 3.240,50 e orçamento restante de R$ 1.240,50 |
| Adicionar R$ 300,00 a pagar neste mês ao cenário anterior | O saldo permanece em R$ 3.240,50 e o disponível após compromissos é R$ 940,50 |
| Liquidar essa pendência hoje, no mesmo mês | Saldo de R$ 2.940,50, orçamento restante de R$ 940,50 e nenhuma duplicação |
| Transferir R$ 250,00 entre duas contas | Consolidado e gráficos de receitas e despesas permanecem iguais |
| Parcelar R$ 100,00 em três vezes | R$ 33,34, R$ 33,33 e R$ 33,33 |
| Teto de R$ 500,00 e despesas de R$ 530,00 | Excesso de R$ 30,00 e ritmo diário sugerido de R$ 0,00 |
| Reabrir o app sem internet após salvar e editar | Histórico e totais preservados, sem dependência da IA |
| Recusar a proposta de lançamento da IA ou receber JSON inválido | Nenhum dado gravado |
| Selecionar uma categoria em um gráfico e voltar | Extrato filtrado com o mesmo total e retorno ao período original |
| Restaurar arquivo inválido | Base anterior intacta e mensagem de erro compreensível |

Verifique larguras de 320, 360, 390 e 412 dp, tema claro e escuro, teclado aberto, gestos de navegação, fontes ampliadas e contraste de texto. Teste um valor como R$ 1.234.567,89. Se faltar espaço, permita que o layout se reorganize sem esconder centavos ou truncar o valor.

**Entrega final** — informe o que foi implementado, como instalar e executar, caminhos dos artefatos existentes, comandos de teste e resultados, capturas reais das telas principais nos dois temas e eventuais limitações verificáveis. Distinga APK gerado, APK instalado e APK testado. Nunca afirme que um build ou teste passou sem executá-lo.
