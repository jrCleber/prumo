package main

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"

	"golang.org/x/term"
)

const guidedKeyAlias = "prumo"

var androidApplicationID = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$`)

func guidedKeystorePath(applicationID string) (string, error) {
	if !androidApplicationID.MatchString(applicationID) {
		return "", errors.New("Defina um applicationId Android válido em prumo.config.json.")
	}
	base := os.Getenv("LOCALAPPDATA")
	if !windows || base == "" {
		var err error
		base, err = os.UserConfigDir()
		if err != nil {
			return "", err
		}
	}
	filename := "app-" + applicationID + "-release.p12"
	if applicationID == "br.app.prumo" {
		filename = "prumo-release.p12"
	}
	return filepath.Join(base, "Prumo", "signing", filename), nil
}

func guidedAndroidSigning(applicationID string) ([]string, error) {
	if !term.IsTerminal(int(os.Stdin.Fd())) {
		return nil, errors.New("Abra um terminal interativo para criar ou desbloquear a chave de produção. Em automações, configure as quatro variáveis PRUMO_ de assinatura.")
	}
	keystore, err := guidedKeystorePath(applicationID)
	if err != nil {
		return nil, err
	}
	keytool, err := exec.LookPath(executable("keytool"))
	if err != nil {
		return nil, errors.New("O keytool do JDK não está disponível. Confira a instalação do JDK e o JAVA_HOME.")
	}
	info, err := os.Stat(keystore)
	create := errors.Is(err, os.ErrNotExist)
	if err != nil && !create {
		return nil, err
	}
	if !create && !info.Mode().IsRegular() {
		return nil, fmt.Errorf("O caminho da chave de produção precisa ser um arquivo. Caminho recebido %s.", keystore)
	}
	fmt.Println("Chave de produção:", keystore)
	if create {
		fmt.Println("Nenhuma chave encontrada nesse caminho. Se você já distribui esse app, use a chave original.")
		fmt.Print("Quer criar uma chave para a primeira distribuição? [s/N] ")
		var answer string
		if _, err := fmt.Fscanln(os.Stdin, &answer); err != nil || !strings.EqualFold(answer, "s") {
			return nil, errors.New("Criação da chave cancelada.")
		}
	}

	prompt := "Senha da chave existente"
	if create {
		prompt = "Escolha uma senha para a nova chave (mínimo de 6 caracteres)"
	}
	password, err := readSigningPassword(prompt)
	if err != nil {
		return nil, err
	}
	defer clear(password)
	if len(password) == 0 {
		return nil, errors.New("Informe a senha da chave de produção.")
	}
	passwordEnv := "PRUMO_STORE_PASSWORD=" + string(password)
	if create {
		if len(password) < 6 {
			return nil, errors.New("Escolha uma senha com pelo menos 6 caracteres e rode o comando de novo.")
		}
		confirmation, err := readSigningPassword("Confirme a senha da nova chave")
		if err != nil {
			return nil, err
		}
		defer clear(confirmation)
		if !bytes.Equal(password, confirmation) {
			return nil, errors.New("As senhas digitadas são diferentes. Rode o comando de novo.")
		}
		if err := createAndroidKeystore(keytool, keystore, passwordEnv); err != nil {
			return nil, err
		}
		fmt.Printf("Chave criada em %s. Guarde uma cópia do arquivo e a senha para as próximas atualizações.\n", keystore)
	} else {
		cmd := exec.Command(keytool, "-list", "-keystore", keystore, "-storepass:env", "PRUMO_STORE_PASSWORD", "-alias", guidedKeyAlias)
		cmd.Env = append(os.Environ(), passwordEnv)
		if output, err := cmd.CombinedOutput(); err != nil {
			return nil, fmt.Errorf("Não foi possível abrir a chave. Confira a senha e o alias prumo. %s", strings.TrimSpace(string(output)))
		}
	}
	return []string{"PRUMO_KEYSTORE=" + keystore, passwordEnv, "PRUMO_KEY_ALIAS=" + guidedKeyAlias, "PRUMO_KEY_PASSWORD=" + string(password)}, nil
}

func readSigningPassword(prompt string) ([]byte, error) {
	fmt.Print(prompt + ": ")
	password, err := term.ReadPassword(int(os.Stdin.Fd()))
	fmt.Println()
	if err != nil {
		return nil, fmt.Errorf("Erro ao ler a senha no terminal. %w", err)
	}
	return password, nil
}

func createAndroidKeystore(keytool, keystore, passwordEnv string) error {
	dir := filepath.Dir(keystore)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	temp, err := os.MkdirTemp(dir, ".prumo-signing-")
	if err != nil {
		return err
	}
	staged := filepath.Join(temp, "release.p12")
	defer os.Remove(temp)
	defer os.Remove(staged)
	cmd := exec.Command(keytool, "-genkeypair", "-storetype", "PKCS12", "-keystore", staged,
		"-storepass:env", "PRUMO_STORE_PASSWORD", "-alias", guidedKeyAlias,
		"-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-dname", "CN=Prumo Android")
	cmd.Env = append(os.Environ(), passwordEnv)
	if output, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("O JDK não conseguiu criar a chave de produção. %s", strings.TrimSpace(string(output)))
	}
	if err := os.Chmod(staged, 0600); err != nil {
		return err
	}
	// Publish the completed keystore without overwriting a key created concurrently.
	return os.Link(staged, keystore)
}
