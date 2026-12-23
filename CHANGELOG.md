# Histórico de versões do Prumo

## [0.3.1]

### Corrigido

- O orçamento abre assim que o login com e-mail ou Google é concluído. O cadastro e a saída também atualizam a tela assim que o Firebase confirma a operação.
- O instalador pela CLI explica quando a atualização é recusada por assinatura diferente ou por uma versão inferior e orienta a preservar a instalação e os dados.

## [0.3.0] - 2026-12-23

### Adicionado

- Aviso na tela inicial quando há uma atualização compatível para o APK do GitHub.
- Versão instalada, busca manual de atualizações e notificações opcionais em Configurações.
- Histórico de versões consultado pela página de instalação.
- Manifesto da release com versão, pacote, SHA-256 do APK e certificado de assinatura.

### Aprimorado

- O APK usa o canal de distribuição direta. O AAB da Google Play usa as atualizações da loja.
- A verificação exige uma compilação mais recente, o mesmo pacote e a mesma assinatura. O download é aberto no navegador e a instalação é confirmada no Android.
- O terminal informa os caminhos completos do APK, do AAB e do manifesto.

## [0.2.1]

### Adicionado

- Login obrigatório na primeira tela, com e-mail e senha ou Google. O botão do Google usa o ícone oficial.
- Cadastro, recuperação de senha e tela Conta Prumo para conferir a sessão e sair.

### Aprimorado

- A sessão salva permite voltar ao orçamento offline. Os lançamentos continuam armazenados no aparelho.
- Build de produção guiado, com criação e reutilização da chave de assinatura no terminal.
- Nomes de APK e AAB incluem a versão. Builds de teste e produção têm pastas próprias.

### Removido

- Acesso direto às telas do orçamento antes do login no Android.
- Nomes genéricos como `prumo-debug.apk` nos artefatos gerados pela CLI.

## [0.2.0]

### Adicionado

- Categorias de telefone e celular, internet e outras despesas e receitas do dia a dia.
- Catálogo ampliado de ícones com busca, paleta de cores e opção de cor personalizada.
- Comando de teste para atualizar uma instalação assinada com a mesma chave de depuração.

### Corrigido

- Cabeçalhos de lançamentos e orçamentos respeitam a barra de status do Android.
- O botão de salvar permanece acessível com o teclado numérico aberto.

## [0.1.0]

### Adicionado

- Orçamento Android com armazenamento SQLite local e núcleo financeiro em Go.
- Receitas, despesas, transferências, contas, categorias, parcelamento e recorrência.
- Extrato, orçamento mensal, análises e projeções.
- Temas claro e escuro, opção para ocultar valores e bloqueio do aparelho.
- Exportação CSV, backup local e restauração com prévia.
- Assistente de IA opcional, configurado dentro do aplicativo.
- Variáveis opcionais de campanha para a Meta e o Google.
