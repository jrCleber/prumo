package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

var (
	apkPackage = regexp.MustCompile(`(?m)^package: name='([^']+)' versionCode='([0-9]+)' versionName='([^']+)'`)
	apkSigner  = regexp.MustCompile(`(?m)^Signer #[0-9]+ certificate SHA-256 digest: ([a-fA-F0-9]{64})\r?$`)
)

type releaseManifest struct {
	PackageName       string `json:"packageName"`
	VersionCode       int    `json:"versionCode"`
	VersionName       string `json:"versionName"`
	APK               string `json:"apk"`
	APKSHA256         string `json:"apkSha256"`
	CertificateSHA256 string `json:"certificateSha256"`
}

func writeReleaseManifest(apk, version string) (string, error) {
	buildTools := filepath.Join(sdk(), "build-tools", "36.0.0")
	packageOutput, err := exec.Command(filepath.Join(buildTools, executable("aapt")), "dump", "badging", apk).Output()
	if err != nil {
		return "", fmt.Errorf("Falha ao ler a versão do APK %s. %w", apk, err)
	}
	properties := apkPackage.FindSubmatch(packageOutput)
	if len(properties) != 4 || string(properties[3]) != version {
		return "", fmt.Errorf("O APK %s tem metadados de versão inesperados.", apk)
	}
	versionCode, err := strconv.Atoi(string(properties[2]))
	if err != nil || versionCode < 1 || versionCode > 2100000000 {
		return "", fmt.Errorf("O APK %s tem um versionCode inválido.", apk)
	}
	signerReport, err := exec.Command(executable("java"), "-jar", filepath.Join(buildTools, "lib", "apksigner.jar"),
		"verify", "--print-certs", apk).CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("A assinatura do APK %s não foi validada. %w", apk, err)
	}
	signers := apkSigner.FindAllSubmatch(signerReport, -1)
	if len(signers) != 1 {
		return "", fmt.Errorf("O APK %s deve ter um único certificado de assinatura para publicar o manifesto.", apk)
	}

	apkFile, err := os.Open(apk)
	if err != nil {
		return "", err
	}
	defer apkFile.Close()
	checksum := sha256.New()
	if _, err := io.Copy(checksum, apkFile); err != nil {
		return "", err
	}
	manifest := releaseManifest{
		PackageName:       string(properties[1]),
		VersionCode:       versionCode,
		VersionName:       version,
		APK:               filepath.Base(apk),
		APKSHA256:         hex.EncodeToString(checksum.Sum(nil)),
		CertificateSHA256: strings.ToLower(string(signers[0][1])),
	}
	dir := filepath.Dir(apk)
	dest := filepath.Join(dir, "prumo-release.json")
	file, err := os.CreateTemp(dir, ".prumo-release-*")
	if err != nil {
		return "", err
	}
	defer os.Remove(file.Name())
	encoder := json.NewEncoder(file)
	encoder.SetIndent("", "  ")
	writeErr := encoder.Encode(manifest)
	closeErr := file.Close()
	if writeErr != nil {
		return "", writeErr
	}
	if closeErr != nil {
		return "", closeErr
	}
	return dest, os.Rename(file.Name(), dest)
}
