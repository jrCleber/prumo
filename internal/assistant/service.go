package assistant

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

type Model struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Provider string `json:"provider"`
}
type Service struct {
	DB        *sql.DB
	Models    []Model
	Providers map[string]Provider
}

func Open(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS pairing(digest BLOB PRIMARY KEY,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(digest BLOB PRIMARY KEY,expires INTEGER NOT NULL,window INTEGER NOT NULL DEFAULT 0,used INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS attempts(client TEXT PRIMARY KEY,window INTEGER NOT NULL,used INTEGER NOT NULL);`)
	if err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}
func token() (string, error) {
	data := make([]byte, 32)
	if _, err := rand.Read(data); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(data), nil
}
func hash(value string) []byte { digest := sha256.Sum256([]byte(value)); return digest[:] }
func validToken(value string) bool {
	data, err := base64.RawURLEncoding.DecodeString(value)
	return err == nil && len(data) == 32
}
func PairCode(db *sql.DB) (string, error) {
	code, err := token()
	if err != nil {
		return "", err
	}
	_, err = db.Exec("INSERT INTO pairing VALUES(?,?)", hash(code), time.Now().Add(10*time.Minute).Unix())
	return code, err
}

func read[T any](w http.ResponseWriter, r *http.Request, dst *T) bool {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		return false
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	d.DisallowUnknownFields()
	return d.Decode(dst) == nil && d.Decode(new(any)) == io.EOF
}
func send(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(value)
}
func (s Service) allowPair(request *http.Request) (bool, error) {
	host, _, err := net.SplitHostPort(request.RemoteAddr)
	if err != nil {
		host = request.RemoteAddr
	}
	now := time.Now().Unix() / 300
	tx, err := s.DB.Begin()
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("DELETE FROM attempts WHERE window<?", now-2); err != nil {
		return false, err
	}
	if _, err = tx.Exec("DELETE FROM sessions WHERE expires<?", time.Now().Unix()); err != nil {
		return false, err
	}
	if _, err = tx.Exec("DELETE FROM pairing WHERE expires<?", time.Now().Unix()); err != nil {
		return false, err
	}
	var used int
	err = tx.QueryRow(`INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(client) DO UPDATE SET
 used=CASE WHEN attempts.window=excluded.window THEN attempts.used+1 ELSE 1 END,window=excluded.window RETURNING used`, host, now).Scan(&used)
	if err != nil {
		return false, err
	}
	return used <= 20, tx.Commit()
}
func (s Service) pair(w http.ResponseWriter, r *http.Request) {
	enabled, err := s.allowPair(r)
	if err != nil {
		w.WriteHeader(503)
		return
	}
	if !enabled {
		w.WriteHeader(429)
		return
	}
	var input struct {
		Code string `json:"code"`
	}
	if !read(w, r, &input) || !validToken(input.Code) {
		w.WriteHeader(401)
		return
	}
	tx, err := s.DB.Begin()
	if err != nil {
		w.WriteHeader(503)
		return
	}
	defer tx.Rollback()
	now := time.Now()
	res, err := tx.Exec("DELETE FROM pairing WHERE digest=? AND expires>?", hash(input.Code), now.Unix())
	if err != nil {
		w.WriteHeader(503)
		return
	}
	n, err := res.RowsAffected()
	if err != nil || n != 1 {
		w.WriteHeader(401)
		return
	}
	session, err := token()
	if err != nil {
		w.WriteHeader(503)
		return
	}
	expires := now.Add(time.Hour)
	if _, err = tx.Exec("INSERT INTO sessions(digest,expires) VALUES(?,?)", hash(session), expires.Unix()); err != nil {
		w.WriteHeader(503)
		return
	}
	if err = tx.Commit(); err != nil {
		w.WriteHeader(503)
		return
	}
	send(w, map[string]any{"token": session, "expires": expires.UTC().Format(time.RFC3339)})
}
func (s Service) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/pair", s.pair)
	for _, pattern := range []string{"GET /v1/models", "POST /v1/intent", "POST /v1/test", "POST /v1/revoke"} {
		mux.HandleFunc(pattern, s.authenticated)
	}
	return mux
}
func (s Service) authenticated(w http.ResponseWriter, r *http.Request) {
	value := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !validToken(value) {
		w.WriteHeader(401)
		return
	}
	digest := hash(value)
	now := time.Now().Unix()
	window := now / 3600
	var exists bool
	if err := s.DB.QueryRow("SELECT EXISTS(SELECT 1 FROM sessions WHERE digest=? AND expires>?)", digest, now).Scan(&exists); err != nil {
		w.WriteHeader(503)
		return
	}
	if !exists {
		w.WriteHeader(401)
		return
	}
	switch r.URL.Path {
	case "/v1/models":
		send(w, s.Models)
		return
	case "/v1/revoke":
		if _, err := s.DB.Exec("DELETE FROM sessions WHERE digest=?", digest); err != nil {
			w.WriteHeader(503)
			return
		}
		send(w, map[string]bool{"revoked": true})
		return
	}
	var input struct {
		Provider string `json:"provider"`
		Model    string `json:"model"`
		Today    string `json:"today,omitempty"`
		Text     string `json:"text,omitempty"`
	}
	if !read(w, r, &input) {
		w.WriteHeader(400)
		return
	}
	provider := s.Providers[input.Provider]
	found := false
	for _, m := range s.Models {
		if m.ID == input.Model && m.Provider == input.Provider {
			found = true
			break
		}
	}
	if !found || provider == nil {
		w.WriteHeader(503)
		return
	}
	test := r.URL.Path == "/v1/test"
	if !test {
		if _, err := time.Parse("2006-01-02", input.Today); err != nil || len(input.Text) > 1600 || strings.TrimSpace(input.Text) == "" {
			w.WriteHeader(400)
			return
		}
	}
	result, err := s.DB.Exec(`UPDATE sessions SET used=CASE WHEN window=? THEN used+1 ELSE 1 END,window=?
 WHERE digest=? AND expires>? AND (window<>? OR used<30)`, window, window, digest, now, window)
	if err != nil {
		w.WriteHeader(503)
		return
	}
	n, err := result.RowsAffected()
	if err != nil || n == 0 {
		w.WriteHeader(429)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 25*time.Second)
	defer cancel()
	if test {
		input.Text = "Faça um teste. Responda {\"action\":\"need_amount\"}."
		input.Today = time.Now().UTC().Format("2006-01-02")
	}
	raw, err := provider.Generate(ctx, input.Model, Prompt(input.Today), input.Text)
	if err != nil {
		code := 503
		switch {
		case errors.Is(err, ErrCredential):
			code = 424
		case errors.Is(err, ErrLimit):
			code = 429
		case errors.Is(err, ErrResponse):
			code = 422
		}
		w.WriteHeader(code)
		return
	}
	intent, err := ParseIntent(raw)
	if err != nil {
		w.WriteHeader(422)
		return
	}
	if test {
		send(w, map[string]bool{"ok": true})
		return
	}
	send(w, intent)
}
func ValidateModels(models []Model) error {
	keys := map[string]bool{}
	for _, m := range models {
		key := m.Provider + ":" + m.ID
		if !modelID.MatchString(m.ID) || strings.TrimSpace(m.Name) == "" || len(m.Name) > 160 || keys[key] ||
			(m.Provider != "openai" && m.Provider != "compatible" && m.Provider != "anthropic" && m.Provider != "gemini") {
			return fmt.Errorf("Lista de modelos inválida")
		}
		keys[key] = true
	}
	return nil
}
