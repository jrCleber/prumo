# Login com Firebase no Android

O Android pede login ao abrir o Prumo sem uma sessão. Você pode criar uma conta, entrar com e-mail e senha, solicitar a redefinição da senha ou continuar com Google. Após o primeiro login, uma sessão salva permite usar o orçamento offline. Use **Conta Prumo** para consultar a sessão ou sair. Os lançamentos continuam no SQLite do dispositivo. O login não sincroniza nem cria uma base por conta.

## Configurar outro ambiente de build

1. Em um projeto Firebase ao qual você tem acesso, registre um app Android com o `applicationId` de `prumo.config.json`.
2. Ative **E-mail/senha** e **Google** em **Authentication → Sign-in method**. Baixe `google-services.json` no console e salve em `android/app/google-services.json` para preparar o primeiro build.
3. Para usar o login com Google, use os certificados de assinatura de cada canal que você pretende usar no aparelho.
   - **Debug.** Rode `go run ./cmd/prumo android debug` uma vez para preparar o Gradle e criar a chave local. Na pasta `android/`, rode `.\gradlew.bat signingReport` no PowerShell ou `./gradlew signingReport` no Linux e consulte a variante `directDebug`.
   - **APK de produção distribuído diretamente.** Faça o [build de produção](../README.md#build-de-produção) e consulte o certificado do AAB assinado com a mesma chave. Use `& "$env:JAVA_HOME\bin\keytool.exe" -printcert -jarfile dist/android/production/prumo-0.2.1.aab` no PowerShell ou `keytool -printcert -jarfile dist/android/production/prumo-0.2.1.aab` no Linux. Use o nome do AAB exibido no fim do build.
   - **Play Store.** Consulte o certificado de assinatura do app no Play Console se usar o Play App Signing.
4. Cadastre as impressões digitais SHA-1 e SHA-256 no app Android do Firebase. Baixe novamente o `google-services.json`, substitua o arquivo em `android/app/` e recompile com o comando do canal desejado.

O arquivo `google-services.json` é a configuração do cliente Firebase. A CLI exige esse arquivo para compilar o Android. A interface web de desenvolvimento continua com a base local isolada. Chaves de conta de serviço Firebase Admin são credenciais de servidor. Mantenha-as em armazenamento privado. O projeto ignora os arquivos `*-firebase-adminsdk-*.json`.

A integração usa o SDK Firebase Auth e o Credential Manager nativo. A interface recebe apenas o e-mail, o nome e o método da sessão. O botão Google usa o ícone oficial incluído no app.

[Firebase Auth por e-mail](https://firebase.google.com/docs/auth/android/password-auth) · [Firebase Auth com Google](https://firebase.google.com/docs/auth/android/google-signin) · [Marca do Google](https://developers.google.com/identity/branding-guidelines)

[Captura do login inicial](evidencias/login-inicial.png) · [Validação do acesso obrigatório](evidencias/login-inicial.txt)
