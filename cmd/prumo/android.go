package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

type androidArtifact struct {
	task, source, channel, extension string
}

var (
	debugAPK       = androidArtifact{"assembleDirectDebug", "app/build/outputs/apk/direct/debug/app-direct-debug.apk", "debug", "apk"}
	debugAAB       = androidArtifact{"bundlePlayDebug", "app/build/outputs/bundle/playDebug/app-play-debug.aab", "debug", "aab"}
	releaseAPK     = androidArtifact{"assembleDirectRelease", "app/build/outputs/apk/direct/release/app-direct-release.apk", "production", "apk"}
	testReleaseAPK = androidArtifact{"assembleDirectRelease", "app/build/outputs/apk/direct/release/app-direct-release.apk", "release-debug-key", "apk"}
	testReleaseAAB = androidArtifact{"bundlePlayRelease", "app/build/outputs/bundle/playRelease/app-play-release.aab", "release-debug-key", "aab"}
	releaseAAB     = androidArtifact{"bundlePlayRelease", "app/build/outputs/bundle/playRelease/app-play-release.aab", "production", "aab"}
	unsignedAAB    = androidArtifact{"bundlePlayRelease", "app/build/outputs/bundle/playRelease/app-play-release.aab", "unsigned", "aab"}
)

var signingVariables = []string{"PRUMO_KEYSTORE", "PRUMO_STORE_PASSWORD", "PRUMO_KEY_ALIAS", "PRUMO_KEY_PASSWORD"}

const androidUsage = "Uso: prumo android debug | production [--guided | --debug-key] | install [serial] | install-release [--debug-key] [serial]\nComandos individuais: apk | apk-release [--debug-key] | apks [--debug-key] | aab"

var artifactVersion = regexp.MustCompile(`^[0-9][A-Za-z0-9._+-]{0,79}$`)

type androidIdentity struct {
	ApplicationID string `json:"applicationId"`
	VersionName   string `json:"versionName"`
}

func readAndroidIdentity(configPath string) (androidIdentity, error) {
	var config androidIdentity
	data, err := os.ReadFile(configPath)
	if err != nil {
		return config, err
	}
	if err := json.Unmarshal(data, &config); err != nil {
		return config, fmt.Errorf("Configuração Android inválida em %s: %w", configPath, err)
	}
	if !artifactVersion.MatchString(config.VersionName) || strings.HasSuffix(config.VersionName, ".") {
		return config, errors.New("Defina um versionName válido em prumo.config.json, como 0.2.1 ou 0.3.0-beta.1.")
	}
	return config, nil
}

func signingCount() int {
	count := 0
	for _, key := range signingVariables {
		if os.Getenv(key) != "" {
			count++
		}
	}
	return count
}

func androidCommand(args []string) error {
	if len(args) == 0 {
		return errors.New(androidUsage)
	}
	action, options := args[0], args[1:]
	switch action {
	case "debug", "production", "apk", "aab", "apk-release", "apks", "install", "install-release":
	default:
		return errors.New(androidUsage)
	}
	identity, err := readAndroidIdentity("prumo.config.json")
	if err != nil {
		return err
	}
	version := identity.VersionName
	switch action {
	case "debug", "apk", "aab":
		if len(options) != 0 {
			return errors.New(androidUsage)
		}
		switch action {
		case "debug":
			return buildAndroid(version, debugAPK, debugAAB)
		case "apk":
			return buildAndroid(version, debugAPK)
		default:
			if signingCount() == 0 {
				return buildAndroid(version, unsignedAAB)
			}
			return buildAndroid(version, releaseAAB)
		}
	case "production", "apk-release", "apks", "install-release":
		apk, bundle := releaseAPK, releaseAAB
		if len(options) > 0 && options[0] == "--debug-key" {
			apk, bundle = testReleaseAPK, testReleaseAAB
			options = options[1:]
		}
		if action == "install-release" {
			return installAPK(version, apk, options)
		}
		if action == "production" && apk == releaseAPK &&
			(len(options) == 0 && signingCount() == 0 || len(options) == 1 && options[0] == "--guided") {
			return buildAndroidWithSigning(version, &identity, apk, bundle)
		}
		if len(options) != 0 {
			return errors.New(androidUsage)
		}
		switch action {
		case "production":
			return buildAndroid(version, apk, bundle)
		case "apks":
			return buildAndroid(version, debugAPK, apk)
		default:
			return buildAndroid(version, apk)
		}
	case "install":
		return installAPK(version, debugAPK, options)
	default:
		return errors.New(androidUsage)
	}
}

func buildAndroid(version string, artifacts ...androidArtifact) error {
	return buildAndroidWithSigning(version, nil, artifacts...)
}

func buildAndroidWithSigning(version string, guided *androidIdentity, artifacts ...androidArtifact) error {
	supplied := signingCount()
	if guided == nil && supplied != 0 && supplied != len(signingVariables) {
		return errors.New("Configure as quatro variáveis de assinatura de release ou deixe todas vazias.")
	}
	args := []string{"--console=plain"}
	useDebugKey := false
	requiresReleaseKey := false
	for _, artifact := range artifacts {
		switch artifact {
		case releaseAPK, releaseAAB:
			if guided == nil && supplied != len(signingVariables) {
				return errors.New("A produção exige PRUMO_KEYSTORE, PRUMO_STORE_PASSWORD, PRUMO_KEY_ALIAS e PRUMO_KEY_PASSWORD. Para gerar APK e AAB de release com a chave debug local, execute go run ./cmd/prumo android production --debug-key.")
			}
			requiresReleaseKey = true
		case testReleaseAPK, testReleaseAAB:
			if supplied != 0 {
				return errors.New("O modo --debug-key exige que as variáveis de assinatura de release estejam vazias.")
			}
			useDebugKey = true
		}
		args = append(args, ":app:"+artifact.task)
	}
	if requiresReleaseKey && guided == nil {
		keystore := os.Getenv("PRUMO_KEYSTORE")
		if !filepath.IsAbs(keystore) {
			keystore = filepath.Join("android", "app", keystore)
		}
		info, err := os.Stat(keystore)
		if err != nil {
			return fmt.Errorf("Não foi possível acessar a chave de produção em %s. Confira PRUMO_KEYSTORE ou use o modo guiado com android production --guided. %w", keystore, err)
		}
		if !info.Mode().IsRegular() {
			return fmt.Errorf("PRUMO_KEYSTORE deve apontar para um arquivo de keystore. Caminho recebido %q.", keystore)
		}
	}
	if useDebugKey {
		args = append(args, "-PprumoUseDebugKey=true")
	}

	if err := doctor(); err != nil {
		return err
	}
	var gradleEnv []string
	if guided != nil {
		var err error
		gradleEnv, err = guidedAndroidSigning(guided.ApplicationID)
		if err != nil {
			return err
		}
	}
	if err := dependencies(); err != nil {
		return err
	}
	if err := bind(); err != nil {
		return err
	}
	if err := run(".", script("npm"), "run", "build"); err != nil {
		return err
	}
	if err := run(".", filepath.Join("node_modules", ".bin", script("cap")), "sync", "android"); err != nil {
		return err
	}
	if windows {
		if err := runWithEnv("android", gradleEnv, "gradlew.bat", args...); err != nil {
			return err
		}
	} else if err := runWithEnv("android", gradleEnv, "sh", append([]string{"./gradlew"}, args...)...); err != nil {
		return err
	}

	for _, artifact := range artifacts {
		destination, err := filepath.Abs(artifact.path(version))
		if err != nil {
			return err
		}
		if err := copyAndroidArtifact(artifact, destination); err != nil {
			return fmt.Errorf("Falha ao salvar o artefato em %q. %w", destination, err)
		}
		fmt.Println(destination)
		if artifact == releaseAPK {
			manifest, err := writeReleaseManifest(destination, version)
			if err != nil {
				return err
			}
			fmt.Println(manifest)
		}
		if artifact == unsignedAAB {
			fmt.Println("Bundle sem assinatura.")
		}
	}
	if useDebugKey {
		fmt.Println("Artefatos de release assinados com a chave debug local, para testes.")
	}
	return nil
}

func (artifact androidArtifact) path(version string) string {
	return filepath.Join("dist", "android", artifact.channel, "prumo-"+version+"."+artifact.extension)
}

func copyAndroidArtifact(artifact androidArtifact, destination string) error {
	dir := filepath.Dir(destination)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	source, err := os.Open(filepath.Join("android", artifact.source))
	if err != nil {
		return err
	}
	defer source.Close()
	draft, err := os.CreateTemp(dir, ".prumo-android-*")
	if err != nil {
		return err
	}
	defer os.Remove(draft.Name())
	_, copyErr := io.Copy(draft, source)
	closeErr := draft.Close()
	if err = errors.Join(copyErr, closeErr); err != nil {
		return err
	}
	if err = os.Chmod(draft.Name(), 0644); err != nil {
		return err
	}
	return os.Rename(draft.Name(), destination)
}

func installAPK(version string, artifact androidArtifact, args []string) error {
	if len(args) > 1 || (len(args) == 1 && strings.HasPrefix(args[0], "-")) {
		return errors.New(androidUsage)
	}
	setup()
	apk := artifact.path(version)
	if !exists(apk) || os.Getenv("PRUMO_ANDROID_VERSION_CODE") != "" {
		if err := buildAndroid(version, artifact); err != nil {
			return err
		}
	}
	adb := filepath.Join(sdk(), "platform-tools", executable("adb"))
	data, err := exec.Command(adb, "devices").Output()
	if err != nil {
		return err
	}
	devices := []string{}
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 2 && fields[1] == "device" {
			devices = append(devices, fields[0])
		}
	}
	if len(devices) == 0 {
		return errors.New("Inicie um emulador ou conecte um aparelho autorizado no ADB.")
	}
	var serial string
	if len(args) == 1 {
		serial = args[0]
	} else if len(devices) == 1 {
		serial = devices[0]
	} else {
		for index, device := range devices {
			fmt.Printf("%d. %s\n", index+1, device)
		}
		fmt.Print("Dispositivo: ")
		line, _ := bufio.NewReader(os.Stdin).ReadString('\n')
		n, err := strconv.Atoi(strings.TrimSpace(line))
		if err != nil || n < 1 || n > len(devices) {
			return errors.New("Dispositivo inválido.")
		}
		serial = devices[n-1]
	}
	fmt.Println(">", adb, "-s", serial, "install -r", apk)
	result, err := exec.Command(adb, "-s", serial, "install", "-r", apk).CombinedOutput()
	fmt.Print(string(result))
	if err != nil {
		return fmt.Errorf("%s %w", installFailure(string(result)), err)
	}
	return nil
}

func installFailure(result string) string {
	switch {
	case strings.Contains(result, "INSTALL_FAILED_UPDATE_INCOMPATIBLE"):
		return "O APK tem uma assinatura diferente da versão instalada. Mantenha o app instalado e gere a atualização com a chave original. Se precisar trocar de canal, exporte um backup antes."
	case strings.Contains(result, "INSTALL_FAILED_VERSION_DOWNGRADE"):
		return "Este APK tem um versionCode inferior ao instalado. Gere um APK com versionCode maior e mantenha o app instalado."
	default:
		return "O Android recusou a instalação. Confira o motivo acima e mantenha a instalação atual para preservar os dados."
	}
}
