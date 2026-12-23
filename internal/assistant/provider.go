package assistant

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
)

var (
	ErrCredential  = errors.New("credencial ausente")
	ErrUnavailable = errors.New("provedor indisponível")
	ErrLimit       = errors.New("limite do provedor")
	ErrResponse    = errors.New("resposta inválida")
)

type Provider interface {
	Generate(context.Context, string, string, string) (string, error)
}
type HTTPProvider struct {
	Kind    string
	BaseURL string
	Key     string
	Client  *http.Client
}
type message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}
type part struct {
	Text string `json:"text"`
}
type content struct {
	Role  string `json:"role,omitempty"`
	Parts []part `json:"parts"`
}

var modelID = regexp.MustCompile(`^[A-Za-z0-9_.:/-]{1,160}$`)

func (p HTTPProvider) Generate(ctx context.Context, model, system, text string) (string, error) {
	if p.Key == "" {
		return "", ErrCredential
	}
	if !modelID.MatchString(model) {
		return "", ErrUnavailable
	}
	root, err := url.Parse(p.BaseURL)
	if err != nil || root.Host == "" || root.User != nil || root.RawQuery != "" || root.Fragment != "" ||
		(root.Scheme != "https" && !(root.Scheme == "http" && root.Hostname() == "127.0.0.1")) {
		return "", ErrUnavailable
	}
	root.Path = strings.TrimRight(root.Path, "/")
	var payload any
	headers := http.Header{}
	switch p.Kind {
	case "openai", "compatible":
		root.Path += "/chat/completions"
		body := map[string]any{"model": model, "messages": []message{{"system", system}, {"user", text}}}
		if p.Kind == "openai" {
			body["max_completion_tokens"] = 512
			body["response_format"] = map[string]string{"type": "json_object"}
		} else {
			body["max_tokens"] = 512
		}
		payload = body
		headers.Set("Authorization", "Bearer "+p.Key)
	case "anthropic":
		root.Path += "/messages"
		payload = map[string]any{"model": model, "system": system, "max_tokens": 512, "messages": []message{{"user", text}}}
		headers.Set("x-api-key", p.Key)
		headers.Set("anthropic-version", "2026-10-21")
	case "gemini":
		if strings.ContainsAny(model, "/:") {
			return "", ErrUnavailable
		}
		root.Path += "/models/" + model + ":generateContent"
		payload = map[string]any{
			"systemInstruction": content{Parts: []part{{system}}},
			"contents":          []content{{Role: "user", Parts: []part{{text}}}},
			"generationConfig":  map[string]any{"maxOutputTokens": 512, "responseMimeType": "application/json"},
		}
		headers.Set("x-goog-api-key", p.Key)
	default:
		return "", ErrUnavailable
	}
	data, err := json.Marshal(payload)
	if err != nil {
		return "", ErrUnavailable
	}
	req, err := http.NewRequestWithContext(ctx, "POST", root.String(), bytes.NewReader(data))
	if err != nil {
		return "", ErrUnavailable
	}
	req.Header = headers
	req.Header.Set("Content-Type", "application/json")
	resp, err := p.Client.Do(req)
	if err != nil {
		return "", ErrUnavailable
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusTooManyRequests:
		return "", ErrLimit
	case http.StatusUnauthorized, http.StatusForbidden:
		return "", ErrCredential
	case http.StatusOK:
	default:
		return "", ErrUnavailable
	}
	var envelope struct {
		Choices []struct {
			Message message `json:"message"`
		} `json:"choices"`
		Content    []part `json:"content"`
		Candidates []struct {
			Content content `json:"content"`
		} `json:"candidates"`
	}
	if err = json.NewDecoder(io.LimitReader(resp.Body, 256<<10)).Decode(&envelope); err != nil {
		return "", ErrResponse
	}
	switch p.Kind {
	case "openai", "compatible":
		if len(envelope.Choices) > 0 && envelope.Choices[0].Message.Content != "" {
			return envelope.Choices[0].Message.Content, nil
		}
	case "anthropic":
		for _, value := range envelope.Content {
			if value.Text != "" {
				return value.Text, nil
			}
		}
	case "gemini":
		if len(envelope.Candidates) > 0 {
			for _, value := range envelope.Candidates[0].Content.Parts {
				if value.Text != "" {
					return value.Text, nil
				}
			}
		}
	}
	return "", ErrResponse
}

type Intent struct {
	Action      string `json:"action"`
	Kind        string `json:"kind,omitempty"`
	Amount      string `json:"amount,omitempty"`
	Category    string `json:"category,omitempty"`
	Description string `json:"description,omitempty"`
	Date        string `json:"date,omitempty"`
	Method      string `json:"method,omitempty"`
	Period      string `json:"period,omitempty"`
}

var amountPattern = regexp.MustCompile(`^[1-9][0-9]{0,11}$`)
var datePattern = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

func ParseIntent(raw string) (Intent, error) {
	var i Intent
	if len(raw) > 2048 {
		return i, ErrResponse
	}
	d := json.NewDecoder(strings.NewReader(raw))
	d.DisallowUnknownFields()
	if d.Decode(&i) != nil || d.Decode(new(any)) != io.EOF || len([]rune(i.Category)) > 60 || len([]rune(i.Description)) > 140 ||
		strings.ContainsAny(i.Category+i.Description, "\x00\r\n") {
		return i, ErrResponse
	}
	hasDraft := i.Amount != "" || i.Description != "" || i.Date != "" || i.Method != ""
	kind := i.Kind == "expense" || i.Kind == "income"
	switch i.Action {
	case "draft":
		allowedMethod := i.Method == "" || i.Method == "Pix" || i.Method == "Cartão" || i.Method == "Dinheiro" || i.Method == "Boleto"
		if !kind || !amountPattern.MatchString(i.Amount) || i.Category == "" || !datePattern.MatchString(i.Date) || !allowedMethod || i.Period != "" {
			return i, ErrResponse
		}
	case "query":
		if hasDraft || !kind || i.Category == "" || (i.Period != "this_month" && i.Period != "last_month") {
			return i, ErrResponse
		}
	case "compare", "need_amount":
		if hasDraft || i.Kind != "" || i.Category != "" || i.Period != "" {
			return i, ErrResponse
		}
	default:
		return i, ErrResponse
	}
	return i, nil
}
func Prompt(today string) string {
	return fmt.Sprintf(`Classifique a solicitação de finanças pessoais como um objeto JSON. Hoje local é %s.
 Campos e valores permitidos:
 {"action":"draft","kind":"expense","amount":"8590","category":"Alimentação","description":"Mercado","date":"AAAA-MM-DD","method":"Pix"}
 {"action":"query","kind":"expense","category":"Transporte","period":"this_month"}
 {"action":"compare"}
 {"action":"need_amount"}
 draft aceita expense ou income. amount é string de centavos positivos. Resolva hoje e ontem como datas civis. Quando faltar valor para um lançamento use need_amount.
 Categorias iniciais de despesa: Alimentação, Moradia, Transporte, Saúde, Educação, Lazer, Assinaturas, Doações, Impostos, Outras despesas.
 Categorias iniciais de receita: Salário, Serviços, Vendas, Rendimentos, Reembolsos, Outras receitas.
 Para query use apenas this_month ou last_month. Para comparar gastos use compare. Não invente valores, contas ou causas. Não inclua campos fora do esquema.`, today)
}
