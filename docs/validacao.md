# Validação do Prumo

| Verificação | Resultado observado |
| --- | --- |
| `go run ./cmd/prumo doctor` | SDK 36, NDK r28, JDK 21, GCC, ADB e Wrapper encontrados no Windows. |
| `go run ./cmd/prumo test` e `go vet ./...` | Passaram. Domínio financeiro, restauração transacional, contrato mobile, adaptadores HTTP simulados, moeda e datas civis. |
| `go run ./cmd/prumo dev --demo` | A interface Vite respondeu e o núcleo Go isolado retornou saldo de R$ 3.240,50 e orçamento restante de R$ 1.240,50. |
| `go run ./cmd/prumo android apk` | Gerou o APK debug com assinatura v2 validada por apksigner. Instalado em dois emuladores Android 15 x86_64. |
| `:app:connectedDebugAndroidTest` | Um teste de contrato passou em cada emulador, com páginas de 4.096 e 16.384 bytes. |
| Roteiro da WebView no emulador de 16 KB | Registrou despesa, ajustou orçamento, abriu extrato por categoria a partir da rosca e recuperou dados após encerrar o processo com a rede desligada. Verificou o modo de privacidade e as larguras CSS 320, 360, 390 e 412 na tela inicial. |
| Teclado Android e fonte ampliada | Campo monetário e botão de salvar visíveis com IME aberto e `font_scale=1.25`. A digitação de 1234567,89 permaneceu visível. |
| `zipalign -c -P 16 -v 4` e segmentos ELF | Alinhamento confirmado no APK. Todos os segmentos de carga de ambas as bibliotecas nativas têm alinhamento de 16 KB. |
| `go run ./cmd/prumo android aab` | Gerou o bundle de release. Jarsigner confirmou que o arquivo está sem assinatura. |
| `docker build --tag prumo-ai:local .` | Imagem do serviço construída localmente. |

## Capturas reais

| Tela | Claro | Escuro |
| --- | --- | --- |
| Início | [Ver captura](evidencias/inicio-claro.png) | [Ver captura](evidencias/inicio-escuro.png) |
| Novo lançamento | [Ver captura](evidencias/lancamento-claro.png) | [Ver captura](evidencias/lancamento-escuro.png) |
| Extrato | [Ver captura](evidencias/extrato-claro.png) | [Ver captura](evidencias/extrato-escuro.png) |
| Orçamento | [Ver captura](evidencias/orcamento-claro.png) | [Ver captura](evidencias/orcamento-escuro.png) |
| Análises | [Ver captura](evidencias/analises-claro.png) | [Ver captura](evidencias/analises-escuro.png) |

[Teclado e fonte ampliada](evidencias/valor-teclado.png) · [Prova inicial de persistência](evidencias/milestone-1.txt) · [Roteiro Android](evidencias/android-smoke.txt) · [Alinhamento](evidencias/alinhamento-16kb.txt)

## Limites desta validação

- O APK contém arm64-v8a e x86_64. A execução ocorreu em x86_64. A biblioteca arm64-v8a passou na inspeção de alinhamento.
- OpenAI, Anthropic, Gemini e o endpoint compatível foram verificados com respostas HTTP simuladas. O pareamento e a revogação foram exercitados em teste do serviço. Nenhum provedor recebeu dados reais nesta validação.
- A instrumentação cobre SQLite e a fachada Go em Android. A restauração inválida e a prévia foram exercitadas em testes Go. A jornada completa com o seletor de arquivos, biometria e TalkBack não foi validada no dispositivo.
- As larguras pequenas foram medidas na tela inicial. As capturas das outras telas foram feitas na configuração do emulador. O teste com teclado utilizou o IME do emulador.
- O roteiro de compilação Android foi executado no Windows. O serviço também foi compilado na imagem Linux do Docker. O bundle de release ficou sem assinatura.
- A recorrência mensal gera o número de ocorrências escolhido na edição, com limite de 120. O modo de demonstração está disponível na CLI de desenvolvimento.
