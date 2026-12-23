package assistant

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func TestProviderAdapters(t *testing.T) {
	formats := map[string]string{
		"openai":     `{"choices":[{"message":{"content":"{\"action\":\"need_amount\"}"}}]}`,
		"compatible": `{"choices":[{"message":{"content":"{\"action\":\"need_amount\"}"}}]}`,
		"anthropic":  `{"content":[{"type":"text","text":"{\"action\":\"need_amount\"}"}]}`,
		"gemini":     `{"candidates":[{"content":{"parts":[{"text":"{\"action\":\"need_amount\"}"}]}}]}`,
	}
	for provider, response := range formats {
		t.Run(provider, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				expectedPath := "/chat/completions"
				header, value := "Authorization", "Bearer test"
				if provider == "anthropic" {
					expectedPath = "/messages"
					header, value = "x-api-key", "test"
					if r.Header.Get("anthropic-version") == "" {
						t.Error("missing API version")
					}
				}
				if provider == "gemini" {
					expectedPath = "/models/example:generateContent"
					header, value = "x-goog-api-key", "test"
				}
				if r.Method != "POST" || r.URL.Path != expectedPath || r.Header.Get(header) != value {
					t.Errorf("bad provider request: %s %s", r.Method, r.URL.Path)
				}
				var body map[string]any
				if json.NewDecoder(r.Body).Decode(&body) != nil || len(body) == 0 {
					t.Error("invalid request body")
				}
				w.Write([]byte(response))
			}))
			defer server.Close()
			adapter := HTTPProvider{Kind: provider, BaseURL: server.URL, Key: "test", Client: server.Client()}
			result, err := adapter.Generate(context.Background(), "example", "system", "solicitação")
			if err != nil {
				t.Fatal(err)
			}
			intent, err := ParseIntent(result)
			if err != nil || intent.Action != "need_amount" {
				t.Fatalf("result %s: %v", result, err)
			}
		})
	}
}

type mockProvider struct{ output string }

func (p mockProvider) Generate(context.Context, string, string, string) (string, error) {
	return p.output, nil
}
func TestPairingRevocationAndInvalidIntents(t *testing.T) {
	db, err := Open(filepath.Join(t.TempDir(), "ai.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	code, err := PairCode(db)
	if err != nil {
		t.Fatal(err)
	}
	providers := map[string]Provider{"openai": mockProvider{output: `{"action":"draft","kind":"expense","amount":"8590","category":"Alimentação","description":"Mercado","date":"2026-12-22","method":"Pix"}`}}
	handler := Service{DB: db, Models: []Model{{ID: "model", Name: "Modelo", Provider: "openai"}}, Providers: providers}.Handler()
	invoke := func(method, path, body, token string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		r.Header.Set("Content-Type", "application/json")
		if token != "" {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	if w := invoke("GET", "/v1/models", "", ""); w.Code != 401 {
		t.Fatalf("public listing %d", w.Code)
	}
	body := `{"code":"` + code + `"}`
	w := invoke("POST", "/v1/pair", body, "")
	var paired struct {
		Token string `json:"token"`
	}
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &paired) != nil || paired.Token == "" {
		t.Fatalf("pair failed: %d", w.Code)
	}
	if w = invoke("POST", "/v1/pair", body, ""); w.Code != 401 {
		t.Fatalf("reused code: %d", w.Code)
	}
	input := `{"provider":"openai","model":"model","today":"2026-12-23","text":"Gastei 85,90 no mercado ontem no Pix."}`
	if w = invoke("POST", "/v1/intent", input, paired.Token); w.Code != 200 || !strings.Contains(w.Body.String(), "8590") {
		t.Fatalf("intent: %d", w.Code)
	}
	providers["openai"] = mockProvider{output: `{"action":"draft","amount":"8590","account":"fake"}`}
	if w = invoke("POST", "/v1/intent", input, paired.Token); w.Code != 422 {
		t.Fatalf("invalid model output: %d", w.Code)
	}
	if w = invoke("POST", "/v1/revoke", "{}", paired.Token); w.Code != 200 {
		t.Fatalf("revoke: %d", w.Code)
	}
	if w = invoke("POST", "/v1/intent", input, paired.Token); w.Code != 401 {
		t.Fatalf("revoked session: %d", w.Code)
	}
}
