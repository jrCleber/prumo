# Prumo

Aplicativo Android de orçamento pessoal em pt-BR. A primeira abertura oferece a conta Carteira com saldo zero. O registro de movimentações e as consultas funcionam offline.

## Compilar e instalar

A partir da raiz do projeto, em Windows ou Linux:

~~~sh
go run ./cmd/prumo doctor
go run ./cmd/prumo test
go run ./cmd/prumo android apk
go run ./cmd/prumo android install
go run ./cmd/prumo android aab
~~~

Use `go run ./cmd/prumo android install SERIAL` para selecionar um dispositivo diretamente. Com mais de um dispositivo disponível, a CLI também oferece uma seleção interativa.

- APK de depuração em `dist/android/prumo-debug.apk`. O Gradle usa a assinatura local de depuração.
- Bundle de release em `dist/android/prumo-release.aab`. Para assinar, forneça `PRUMO_KEYSTORE` com o caminho absoluto do keystore, `PRUMO_STORE_PASSWORD`, `PRUMO_KEY_ALIAS` e `PRUMO_KEY_PASSWORD` ao processo de build. Um bundle gerado sem essas quatro variáveis sai sem assinatura.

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

O roteiro usa ADB e o protocolo de depuração da WebView do APK debug. Caso o ADB esteja fora do PATH, aponte `PRUMO_ADB` para ele. Use um emulador de teste com uma base independente. O roteiro gera lançamentos de validação e desliga a rede do emulador durante a prova de persistência.

Compatibilidade de páginas verificável com `zipalign -c -P 16 -v 4` e `llvm-objdump -p` para cada `libgojni.so`. O procedimento segue a documentação do Android. [Compatibilidade com páginas de 16 KB](https://developer.android.com/guide/practices/page-sizes).


O relatório docs/validacao.md reúne os resultados, as capturas e o que ficou sem validação no dispositivo.

## Licença

MIT. Consulte [LICENSE](LICENSE).
