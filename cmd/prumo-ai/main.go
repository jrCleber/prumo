package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"strings"
	"time"

	"prumo.local/prumo/internal/assistant"
)

type Config struct {
	Address           string            `json:"address"`
	Database          string            `json:"database"`
	Certificate       string            `json:"certificate"`
	PrivateKey        string            `json:"privateKey"`
	Models            []assistant.Model `json:"models"`
	ProviderKeys      map[string]string `json:"providerKeys"`
	CompatibleBaseURL string            `json:"compatibleBaseURL"`
}

func run(args []string) error {
	if len(args) != 2 || (args[0] != "serve" && args[0] != "pair") {
		return errors.New("Uso: prumo-ai serve|pair caminho-da-configuracao.json")
	}
	if info, err := os.Stat(args[1]); err != nil || info.Size() > 256<<10 {
		return errors.New("Arquivo de configuração indisponível")
	}
	file, err := os.Open(args[1])
	if err != nil {
		return err
	}
	defer file.Close()
	config := Config{Address: "127.0.0.1:8080", Database: "prumo-ai.sqlite", Models: []assistant.Model{}}
	decoder := json.NewDecoder(file)
	decoder.DisallowUnknownFields()
	if decoder.Decode(&config) != nil || assistant.ValidateModels(config.Models) != nil {
		return errors.New("Configuração de IA inválida")
	}
	db, err := assistant.Open(config.Database)
	if err != nil {
		return err
	}
	defer db.Close()
	if args[0] == "pair" {
		code, err := assistant.PairCode(db)
		if err != nil {
			return err
		}
		fmt.Println(code)
		return nil
	}
	client := &http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	base := map[string]string{"openai": "https://api.openai.com/v1", "anthropic": "https://api.anthropic.com/v1", "gemini": "https://generativelanguage.googleapis.com/v1beta", "compatible": config.CompatibleBaseURL}
	providers := map[string]assistant.Provider{}
	for kind, endpoint := range base {
		providers[kind] = assistant.HTTPProvider{Kind: kind, BaseURL: endpoint, Key: strings.TrimSpace(config.ProviderKeys[kind]), Client: client}
	}
	service := assistant.Service{DB: db, Models: config.Models, Providers: providers}
	server := &http.Server{Addr: config.Address, Handler: service.Handler(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 8 * time.Second, WriteTimeout: 35 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 8192}
	if config.Certificate != "" && config.PrivateKey != "" {
		return server.ListenAndServeTLS(config.Certificate, config.PrivateKey)
	}
	host, _, err := net.SplitHostPort(config.Address)
	if err != nil || (host != "127.0.0.1" && host != "::1") {
		return errors.New("Use TLS para escutar fora da interface local")
	}
	return server.ListenAndServe()
}
func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
