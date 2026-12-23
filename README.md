![Prumo, orçamento pessoal para Android](marca/prumo-capa.webp)

# Prumo

Aplicativo Android de orçamento pessoal em pt-BR. A primeira abertura pede login e, após autenticar, oferece a conta Carteira com saldo zero em uma instalação nova. O registro de movimentações e as consultas funcionam offline com uma sessão salva.

## O Prumo por dentro

As telas abaixo usam dados fictícios da demonstração. Clique nas imagens para ampliar.

### Saldo e orçamento mensal

Veja na tela inicial quanto entrou e saiu no mês e quanto sobra do orçamento. Na tela de orçamento, acompanhe o teto mensal e os limites de categorias como alimentação, moradia e transporte.

<p align="center">
  <a href="docs/imagens/tela-inicial.webp"><img src="docs/imagens/tela-inicial.webp" width="288" alt="Tela inicial com saldo, receitas, despesas e lançamentos recentes"></a>
  <a href="docs/imagens/orcamento-mensal.webp"><img src="docs/imagens/orcamento-mensal.webp" width="288" alt="Orçamento mensal com teto, valor restante e limites por categoria"></a>
</p>

### Gráficos de receitas e despesas

Compare receitas e despesas ao longo dos meses. Na distribuição por categoria, veja quanto gastou em reais e qual porcentagem cada categoria representa no total.

<p align="center">
  <a href="docs/imagens/receitas-e-despesas.webp"><img src="docs/imagens/receitas-e-despesas.webp" width="288" alt="Gráfico de barras com receitas e despesas de três meses"></a>
  <a href="docs/imagens/gastos-por-categoria.webp"><img src="docs/imagens/gastos-por-categoria.webp" width="288" alt="Gráfico de rosca seguido dos valores em reais e percentuais de cada categoria"></a>
</p>

## Compilar e instalar

### Gerar sua própria versão

Você pode compilar e distribuir sua versão do Prumo com uma chave sua, sem pedir a chave do mantenedor. Para preparar uma cópia independente do projeto:

1. Instale as [ferramentas de build](#ferramentas-de-build).
2. Em `prumo.config.json`, escolha o `name` que aparece no Android e um `applicationId` próprio, como `br.com.suaempresa.prumo`. Um ID diferente permite instalar as duas versões no mesmo aparelho.
3. No seu projeto Firebase, registre o app Android com esse mesmo `applicationId`, habilite **E-mail/senha** e **Google** em **Authentication** e salve o `google-services.json` em `android/app/`. Para o login com Google, cadastre também os certificados que assinam os APKs instalados. Siga o [guia de configuração do Firebase](docs/firebase-auth.md).
4. Na raiz do projeto, rode `go run ./cmd/prumo doctor` para conferir a configuração e `go run ./cmd/prumo test` para rodar os testes.

### Build de teste

Para gerar um APK de teste, pode rodar direto. O Gradle usa a chave de depuração local.

~~~sh
go run ./cmd/prumo android debug
~~~

### Build de produção

Na raiz do projeto, rode o comando abaixo em um terminal interativo no Windows ou Linux.

~~~sh
go run ./cmd/prumo android production --guided
~~~

- **Primeira distribuição.** Responda `s` para criar sua chave e escolha e confirme uma senha. A senha fica oculta enquanto você digita. O comando cria o arquivo `.p12` fora do repositório, assina o APK e o AAB e mostra onde salvou cada arquivo.
- **Próximas versões.** Rode o mesmo comando e informe a senha da chave existente. Guarde uma cópia privada da chave e da senha para atualizar o app. O caminho da chave aparece no terminal. Para `br.app.prumo` no Windows, é `%LOCALAPPDATA%\Prumo\signing\prumo-release.p12`.

`go run ./cmd/prumo android production` também abre o modo guiado quando as quatro variáveis de assinatura estão vazias. Use `--guided` se ainda houver variáveis antigas no terminal e você quiser usar a chave gerenciada pelo Prumo.

Se você já distribui o app com outra chave ou precisa compilar no CI, rode `go run ./cmd/prumo android production` com `PRUMO_KEYSTORE` (caminho absoluto do arquivo original), `PRUMO_KEY_ALIAS`, `PRUMO_STORE_PASSWORD` e `PRUMO_KEY_PASSWORD` no ambiente do processo. Mantenha a chave e as senhas fora do Git.

Para distribuir na Play Store com o Play App Signing, assine o AAB com a sua chave de upload. O Google Play assina os APKs que entrega usando a chave de assinatura do app. [Assinatura de apps Android](https://developer.android.com/studio/publish/app-signing)

### Onde encontrar os arquivos

O build imprime no terminal os caminhos completos do APK e do AAB que salvou. O APK é o arquivo para instalar diretamente. Os nomes usam o `versionName` de `prumo.config.json`.

| Canal | APK | AAB |
| --- | --- | --- |
| Depuração | `dist/android/debug/prumo-0.2.1.apk` | `dist/android/debug/prumo-0.2.1.aab` |
| Produção | `dist/android/production/prumo-0.2.1.apk` | `dist/android/production/prumo-0.2.1.aab` |

Para instalar via ADB, use `go run ./cmd/prumo android install [SERIAL]` para debug ou `go run ./cmd/prumo android install-release [SERIAL]` para produção. Sem serial, a CLI permite escolher quando há mais de um dispositivo conectado.

### Atualizar sem perder os dados

Mantenha o mesmo ID do app e a mesma chave do APK instalado. Aumente o `versionCode` a cada versão distribuída. Esse código fica em `prumo.config.json` e também pode ser sobrescrito por `PRUMO_ANDROID_VERSION_CODE`. Use um novo `versionName` para manter os arquivos da versão anterior na pasta de distribuição.

Se o Android mostrar **App não instalado**, mantenha o Prumo instalado e faça um backup em **Configurações → Exportar e restaurar**. Compare a assinatura e o código da versão com os do APK anterior. Se ambos os arquivos estiverem disponíveis, execute `apksigner verify --print-certs ARQUIVO.apk` com cada um e compare o SHA-256 do certificado. Os lançamentos ficam no aparelho. Após desinstalar, use um backup exportado anteriormente para restaurá-los.

Para atualizar o Prumo oficial já instalado, use uma atualização publicada pelo mantenedor no canal original de instalação. O responsável por esse canal assina a atualização com a chave correspondente. [Como o Android verifica atualizações](https://developer.android.com/google/play/app-updates)

Se a instalação anterior usou a chave de depuração desta máquina:

~~~sh
go run ./cmd/prumo android production --debug-key
go run ./cmd/prumo android install-release --debug-key
~~~

Esse build gera o APK e o AAB de teste em `dist/android/release-debug-key/`. O APK é compatível com instalações assinadas pela mesma chave de debug. A instalação usa `adb install -r` para preservar os dados. Se o Android recusar a assinatura, preserve a instalação atual e confira a chave de origem. Uma instalação da Play Store usa a chave de assinatura gerenciada pelo Google Play quando o Play App Signing está ativo.

Os comandos individuais `apk`, `apk-release`, `apks` e `aab` continuam disponíveis. O comando `aab` sem chave de release gera o bundle em `dist/android/unsigned/`.

### Publicar uma versão no GitHub

1. Aumente o `versionCode` e atualize o `versionName` no [prumo.config.json](prumo.config.json). Registre as mudanças no topo do [CHANGELOG.md](CHANGELOG.md), com cabeçalho `## [X.Y.Z] - AAAA-MM-DD`, seções `### Adicionado`, `### Aprimorado`, `### Corrigido` ou `### Removido` conforme o caso e itens iniciados por `- `. A página de instalação consulta esse arquivo na branch `main`.
2. Rode `go run ./cmd/prumo android production --guided` com a chave que assina a distribuição. O build gera o APK e `prumo-release.json` em `dist/android/production/`. O manifesto é extraído do APK assinado e acompanha exatamente esse arquivo.
3. Faça commit e push. Crie uma **GitHub Release pública e estável** na tag `vX.Y.Z` do commit, anexe o APK versionado e o `prumo-release.json` do mesmo build e publique como a release mais recente. O AAB é o arquivo de distribuição pelo Play Console.

O APK verifica a release ao abrir o app ou retomá-lo e quando a pessoa toca em **Configurações → Versão do app → Buscar atualizações**. Uma atualização compatível aparece na tela inicial. Para receber também um aviso na barra do Android, ative **Notificações de novas versões** e permita as notificações. O Android agenda a verificação em segundo plano a cada seis horas com rede disponível e pode adiá-la conforme as condições do aparelho. O botão de atualização abre o APK no navegador e a pessoa confirma a instalação pelo Android. [Tarefas agendadas do Android](https://developer.android.com/reference/android/app/job/JobInfo.Builder#setPeriodic(long)) · [Publicar releases no GitHub](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

O aviso está disponível no Prumo 0.2.1 a partir da compilação 5. Quem tem um APK anterior sem a opção **Buscar atualizações** precisa atualizar manualmente uma vez. A configuração `releaseRepository` aponta o APK para o repositório GitHub da distribuição. Em um fork, use o repositório próprio ou deixe o campo vazio para desativar a consulta. O AAB para a Google Play abre a página do app na loja para atualizações. [Política de atualizações da Google Play](https://support.google.com/googleplay/android-developer/answer/16559646)

### Servir o APK no site

Se o site usa Nginx em Docker com a raiz padrão, copie apenas o APK que deseja distribuir para `/srv/prumo/apks/prumo.apk` no host. Nesse cenário, adicione ao serviço web o volume de leitura `/srv/prumo/apks:/usr/share/nginx/html/apk:ro`. O arquivo fica disponível em `/apk/prumo.apk`. Se o container usa outra raiz web, monte o volume em um subdiretório dessa raiz. Use o APK assinado com a chave escolhida para aquele canal de distribuição.

### Ferramentas de build

| Ferramenta | Versão usada no build |
| --- | --- |
| Go | 1.27.2 |
| gomobile e gobind | `v0.0.0-20261117202452-47699113848a` |
| SQLite | `github.com/mattn/go-sqlite3 v1.14.53` |
| Node e npm | 24.19.0 e 12.0.2 |
| Capacitor | Core, Android e CLI 8.7.2, plugin App 8.0.0 |
| JDK | Temurin 21.0.13.1 |
| Android | compileSdk e targetSdk 36, minSdk 24, Build Tools 36.0.0 |
| NDK | 28.2.13676358 |
| Gradle e AGP | Wrapper 8.14.3 e plugin 8.13.0 |
| Kotlin | 2.2.21 |

Configure `JAVA_HOME` e, se necessário, `ANDROID_HOME`. Para Go no computador, instale um compilador C no PATH, como GCC do MSYS2 UCRT64 no Windows ou GCC no Linux. O build Android usa Clang do NDK. Baixe `platform-tools`, `platforms;android-36`, `build-tools;36.0.0` e `ndk;28.2.13676358` pelo SDK Manager. A CLI instala as ferramentas móveis em `.tools/bin`, usa npm com lockfile e executa `gradlew.bat` no Windows e `gradlew` pelo shell no Linux.

## Desenvolvimento

~~~sh
go run ./cmd/prumo dev
go run ./cmd/prumo dev --demo
~~~

O modo dev abre o Vite e usa o mesmo núcleo Go com uma base de desenvolvimento em `.tools/prumo-dev.sqlite`. O servidor local de desenvolvimento escuta somente em loopback. O modo de demonstração tem dados fictícios identificados na interface e usa uma base temporária. O adaptador de desenvolvimento e o catálogo de componentes ficam fora do APK. A marca e o ID do aplicativo ficam em `prumo.config.json`. Os SVGs editáveis estão em `marca/` e `icones/`.

O APK inclui a WebView com os assets locais. O plugin Kotlin usa um executor para acionar a fachada Go pelo AAR. O banco SQLite fica no diretório privado do app. O driver compila o SQLite com CGO para Android e usa migrações, chaves estrangeiras e transações. Cada transferência referencia origem e destino no mesmo registro atômico. Os saldos individuais usam as duas pontas, enquanto o consolidado e as análises excluem as transferências. Centavos trafegam como strings decimais.

## Conta Prumo no Android

Entre com e-mail ou Google na primeira tela. Uma sessão salva permite reabrir o app sem internet. O menu **Conta Prumo** mostra a conta atual e permite sair. Os lançamentos ficam no SQLite local. Consulte [Login com Firebase](docs/firebase-auth.md) para configurar outro ambiente de build.

## Assistente opcional

No app, abra **Configurações → Preferências de IA**. Ative o assistente, informe a URL HTTPS e o código de pareamento, carregue os modelos e selecione provedor e modelo. A tela permite testar, revogar e apagar o histórico local. Antes de cada envio, a pessoa pode revisar o texto. A conexão usa a data civil para interpretar termos como “ontem”. A consulta e a comparação são calculadas na base local, e o rascunho só vira lançamento ao salvar no formulário. O Android protege o token de pareamento no Keystore.

Para operar o serviço, copie `config/ai.example.json` para um arquivo privado, como `config/ai.local.json`. Preencha `models` com entradas que incluam `id`, `name` e `provider`. Use `openai`, `anthropic`, `gemini` ou `compatible` em `provider`. Informe as chaves no arquivo privado do servidor ou monte o arquivo como segredo do contêiner. Para o endpoint compatível, forneça a URL base que precede `/chat/completions`, normalmente terminada em `/v1`.

~~~sh
go run ./cmd/prumo-ai serve config/ai.local.json
go run ./cmd/prumo-ai pair config/ai.local.json
~~~

O código é de uso único e expira em 10 minutos. A sessão revogável expira em uma hora e permite até 30 operações de IA por hora. O serviço aceita TLS direto com `certificate` e `privateKey`, ou HTTP em loopback atrás de um proxy HTTPS. O aplicativo exige HTTPS.

~~~sh
docker build -t prumo-ai .
~~~

No contêiner, monte o JSON em `/run/secrets/prumo-ai.json` e um volume gravável em `/data`. Com TLS direto, monte o certificado e a chave TLS para leitura, ajuste o campo `address` e publique a porta indicada. Para manter o bind exclusivamente local com proxy, execute o proxy na mesma rede de processo conforme a configuração do host. Gere o código com o comando `pair` no mesmo contêiner ou volume do serviço.

Documentação consultada para os adaptadores. [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), [Anthropic Messages](https://platform.claude.com/docs/en/build-with-claude/working-with-messages), [Google Gemini generateContent](https://ai.google.dev/api/generate-content).

## IDs de campanhas

`PRUMO_META_PIXEL_ID` e `PRUMO_GTAG_ID` são opcionais e ficam em `.env` ou no ambiente do build. Os valores são identificadores públicos e aparecem em `dist/web/tracking-config.json`. O app não carrega scripts de anúncios ou analytics na WebView e não envia dados financeiros por essas integrações.

## Marcos e evidências

1. **Go, SQLite e Android.** A versão mínima salvou e recuperou uma despesa após encerrar o processo em um emulador x86_64 e desligar a rede. Consulte `docs/evidencias/milestone-1.txt`.
2. **Interface e regras de negócio.** Navegação, lançamento, extrato, contas, categorias, orçamento e análises formam um fluxo executável sobre o mesmo núcleo. Os testes Go cobrem liquidação, transferências, parcelamento, recorrência, edição de série, alertas, filtros, comparação e projeção. O catálogo roda em desenvolvimento.
3. **IA, backup e privacidade.** Serviço separado e opcional, testes HTTP com respostas simuladas dos quatro adaptadores, importação com prévia transacional, exportação com seletor Android, bloqueio do dispositivo e temas.
4. **Android e distribuição.** Os artefatos ficam em `dist/android/`. A pasta `docs/evidencias/` contém capturas do app nos dois temas e os resultados executados.

~~~sh
node scripts/android-smoke.mjs SERIAL docs/evidencias
~~~

O roteiro usa ADB e o protocolo de depuração da WebView do APK debug. Se o emulador estiver sem sessão, forneça uma conta de teste existente em `PRUMO_SMOKE_EMAIL` e `PRUMO_SMOKE_PASSWORD` no ambiente do processo. Caso o ADB esteja fora do PATH, aponte `PRUMO_ADB` para ele. Use um emulador de teste com uma base independente. O roteiro gera lançamentos de validação e desliga a rede do emulador durante a prova de persistência.

Compatibilidade de páginas verificável com `zipalign -c -P 16 -v 4` e `llvm-objdump -p` para cada `libgojni.so`. O procedimento segue a documentação do Android. [Compatibilidade com páginas de 16 KB](https://developer.android.com/guide/practices/page-sizes).


O relatório docs/validacao.md reúne os resultados, as capturas e o que ficou sem validação no dispositivo.

## Licença

MIT. Consulte [LICENSE](LICENSE).
