package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"prumo.local/prumo/mobile"
)

const ndkVersion = "28.2.13676358"
const mobileVersion = "v0.0.0-20261117202452-47699113848a"

var windows = runtime.GOOS == "windows"

func executable(name string) string {
	if windows {
		return name + ".exe"
	}
	return name
}
func script(name string) string {
	if windows {
		return name + ".cmd"
	}
	return name
}
func sdk() string {
	for _, key := range []string{"ANDROID_HOME", "ANDROID_SDK_ROOT"} {
		if v := os.Getenv(key); v != "" {
			return v
		}
	}
	if windows {
		return filepath.Join(os.Getenv("LOCALAPPDATA"), "Android", "Sdk")
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, "Android", "Sdk")
}
func exists(path string) bool { _, err := os.Stat(path); return err == nil }
func run(dir, name string, args ...string) error {
	fmt.Println(">", name, strings.Join(args, " "))
	var cmd *exec.Cmd
	if windows && (strings.HasSuffix(name, ".cmd") || strings.HasSuffix(name, ".bat")) {
		cmd = exec.Command("cmd.exe", append([]string{"/d", "/c", name}, args...)...)
	} else {
		cmd = exec.Command(name, args...)
	}
	cmd.Dir = dir
	cmd.Stdin = os.Stdin
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	return cmd.Run()
}
func setup() {
	os.Setenv("ANDROID_HOME", sdk())
	os.Setenv("ANDROID_NDK_HOME", filepath.Join(sdk(), "ndk", ndkVersion))
	if java := os.Getenv("JAVA_HOME"); java != "" {
		os.Setenv("PATH", filepath.Join(java, "bin")+string(os.PathListSeparator)+os.Getenv("PATH"))
	}
}
func doctor() error {
	setup()
	missing := 0
	check := func(label string, ok bool, fix string) {
		if ok {
			fmt.Println("OK", label)
			return
		}
		missing++
		fmt.Println("FALTA", label, "—", fix)
	}
	for _, item := range []struct{ name, fix string }{{"go", "Instale Go 1.27.2."}, {"node", "Instale Node 24."}, {script("npm"), "Instale o npm do Node 24."}, {executable("java"), "Instale JDK 21 e defina JAVA_HOME."}} {
		_, err := exec.LookPath(item.name)
		check(item.name, err == nil, item.fix)
	}
	_, cc := exec.LookPath(executable("gcc"))
	_, clang := exec.LookPath(executable("clang"))
	check("Compilador C", cc == nil || clang == nil, "Instale GCC ou Clang e adicione ao PATH para os testes locais com CGO.")
	check("Android SDK 36", exists(filepath.Join(sdk(), "platforms", "android-36", "android.jar")), "Instale platforms;android-36 e configure ANDROID_HOME.")
	check("Android Build Tools 36", exists(filepath.Join(sdk(), "build-tools", "36.0.0", "source.properties")), "Instale build-tools;36.0.0.")
	check("Android NDK "+ndkVersion, exists(filepath.Join(os.Getenv("ANDROID_NDK_HOME"), "source.properties")), "Instale ndk;"+ndkVersion+".")
	check("ADB", exists(filepath.Join(sdk(), "platform-tools", executable("adb"))), "Instale platform-tools.")
	check("Gradle Wrapper", exists(filepath.Join("android", "gradle", "wrapper", "gradle-wrapper.jar")), "Recupere android/gradle/wrapper do projeto.")
	if missing > 0 {
		return fmt.Errorf("%d dependências ausentes", missing)
	}
	fmt.Println("A CLI instala gomobile e gobind fixados em .tools/bin conforme necessário.")
	return nil
}
func dependencies() error {
	if !exists(filepath.Join("node_modules", ".bin", script("vite"))) {
		return run(".", script("npm"), "ci")
	}
	return nil
}
func bind() error {
	setup()
	dir, err := filepath.Abs(filepath.Join(".tools", "bin"))
	if err != nil {
		return err
	}
	if err = os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	marker := filepath.Join(dir, mobileVersion)
	if !exists(marker) || !exists(filepath.Join(dir, executable("gomobile"))) || !exists(filepath.Join(dir, executable("gobind"))) {
		os.Setenv("GOBIN", dir)
		if err = run(".", "go", "install", "golang.org/x/mobile/cmd/gomobile@"+mobileVersion, "golang.org/x/mobile/cmd/gobind@"+mobileVersion); err != nil {
			return err
		}
		if err = os.WriteFile(marker, nil, 0644); err != nil {
			return err
		}
	}
	os.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	aar := filepath.Join("android", "app", "libs", "prumo.aar")
	if err = os.MkdirAll(filepath.Dir(aar), 0755); err != nil {
		return err
	}
	return run(".", filepath.Join(dir, executable("gomobile")), "bind", "-target=android/arm64,android/amd64", "-androidapi=24", "-o", aar, "./mobile")
}
func android(bundle bool) error {
	if err := doctor(); err != nil {
		return err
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
	task, src, dest := "assembleDebug", "app/build/outputs/apk/debug/app-debug.apk", "prumo-debug.apk"
	if bundle {
		task, src, dest = "bundleRelease", "app/build/outputs/bundle/release/app-release.aab", "prumo-release.aab"
	}
	if windows {
		if err := run("android", "gradlew.bat", "--console=plain", task); err != nil {
			return err
		}
	} else if err := run("android", "sh", "./gradlew", "--console=plain", task); err != nil {
		return err
	}
	output := filepath.Join("dist", "android", dest)
	if err := os.MkdirAll(filepath.Dir(output), 0755); err != nil {
		return err
	}
	in, err := os.Open(filepath.Join("android", src))
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(output)
	if err != nil {
		return err
	}
	_, err = io.Copy(out, in)
	closeErr := out.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	fmt.Println(output)
	if bundle && os.Getenv("PRUMO_KEYSTORE") == "" {
		fmt.Println("Bundle sem assinatura.")
	}
	return nil
}
func install(args []string) error {
	setup()
	if len(args) > 1 {
		return errors.New("Uso: prumo android install [serial]")
	}
	apk := filepath.Join("dist", "android", "prumo-debug.apk")
	if !exists(apk) {
		if err := android(false); err != nil {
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
	return run(".", adb, "-s", serial, "install", "-r", apk)
}

func dev(demo bool) error {
	if err := dependencies(); err != nil {
		return err
	}
	if err := os.MkdirAll(".tools", 0755); err != nil {
		return err
	}
	path := filepath.Join(".tools", "prumo-dev.sqlite")
	if demo {
		temporary, err := os.MkdirTemp("", "prumo-demo-")
		if err != nil {
			return err
		}
		defer os.RemoveAll(temporary)
		path = filepath.Join(temporary, "demo.sqlite")
	}
	core, err := mobile.Open(path)
	if err != nil {
		return err
	}
	defer core.Close()
	if demo {
		if err = seedDemo(core); err != nil {
			return err
		}
		os.Setenv("PRUMO_DEV_DEMO", "true")
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	defer listener.Close()
	operations := map[string]func(string) (string, error){
		"summary": core.Summary, "list": core.List, "create": core.Create, "edit": core.Edit, "delete": core.Delete,
		"saveAccount": core.SaveAccount, "saveCategory": core.SaveCategory, "reclassify": core.Reclassify,
		"saveBudget": core.SaveBudget, "copyBudget": core.CopyBudget, "analysis": core.Analysis,
		"backup": core.Backup, "preview": core.Preview, "restore": core.Restore, "csv": core.CSV,
	}
	server := &http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		operation := operations[strings.TrimPrefix(r.URL.Path, "/__prumo/")]
		if r.Method != "POST" || operation == nil || r.Header.Get("Content-Type") != "application/json" {
			http.NotFound(w, r)
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 16*1024*1024))
		if err != nil {
			http.Error(w, "Solicitação inválida.", 400)
			return
		}
		result, err := operation(string(body))
		if err != nil {
			w.WriteHeader(400)
			json.NewEncoder(w).Encode(map[string]string{"message": err.Error()})
			return
		}
		w.Header().Set("Content-Type", "application/json")
		io.WriteString(w, result)
	})}
	go server.Serve(listener)
	defer server.Close()
	os.Setenv("PRUMO_DEV_TARGET", "http://"+listener.Addr().String())
	return run(".", script("npm"), "run", "dev", "--", "--open")
}
func seedDemo(core *mobile.Bridge) error {
	now := time.Now()
	today := now.Format("2006-01-02")
	for _, row := range []struct{ id, kind, category, amount, description string }{
		{"demo-income", "income", "salary", "500000", "Salário"},
		{"demo-food", "expense", "food", "8590", "Mercado"},
		{"demo-home", "expense", "housing", "167360", "Moradia"},
	} {
		payload, err := json.Marshal(map[string]any{"v": 1, "data": map[string]string{
			"id": row.id, "kind": row.kind, "category": row.category, "amount": row.amount, "description": row.description,
			"due": today, "settled": today, "account": "wallet",
		}})
		if err != nil {
			return err
		}
		if _, err = core.Create(string(payload)); err != nil {
			return err
		}
	}
	payload, err := json.Marshal(map[string]any{"v": 1, "data": map[string]string{"month": now.Format("2006-01"), "amount": "300000"}})
	if err != nil {
		return err
	}
	_, err = core.SaveBudget(string(payload))
	return err
}

func main() {
	os.Setenv("CGO_ENABLED", "1")
	args := os.Args[1:]
	var err error
	switch {
	case len(args) == 1 && args[0] == "doctor":
		err = doctor()
	case len(args) == 1 && args[0] == "dev":
		err = dev(false)
	case len(args) == 2 && args[0] == "dev" && args[1] == "--demo":
		err = dev(true)
	case len(args) == 1 && args[0] == "test":
		if err = run(".", "go", "test", "./..."); err == nil {
			if err = dependencies(); err == nil {
				err = run(".", script("npm"), "test")
			}
		}
	case len(args) == 2 && args[0] == "android" && args[1] == "apk":
		err = android(false)
	case len(args) == 2 && args[0] == "android" && args[1] == "aab":
		err = android(true)
	case len(args) >= 2 && args[0] == "android" && args[1] == "install":
		err = install(args[2:])
	default:
		err = errors.New("Uso: prumo doctor | dev [--demo] | test | android apk | android aab | android install [serial]")
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
