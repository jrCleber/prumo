package mobile

import (
	"encoding/json"
	"errors"
	"io"
	"strings"
	"sync"

	"prumo.local/prumo/internal/finance"
	"prumo.local/prumo/internal/store"
)

type Bridge struct {
	core  *finance.Core
	mutex sync.Mutex
}

func Open(path string) (*Bridge, error) {
	if path == "" || path == ":memory:" {
		return nil, finance.ErrInvalid
	}
	db, err := store.Open(path)
	if err != nil {
		return nil, errors.New("Não foi possível abrir os dados do Prumo.")
	}
	return &Bridge{core: finance.New(db)}, nil
}

type request[T any] struct {
	Version int `json:"v"`
	Data    T   `json:"data"`
}
type response[T any] struct {
	Version int `json:"v"`
	Data    T   `json:"data"`
}

func invoke[I, O any](b *Bridge, payload string, action func(I) (O, error)) (string, error) {
	if len(payload) > 16*1024*1024 {
		return "", finance.ErrInvalid
	}
	d := json.NewDecoder(strings.NewReader(payload))
	d.DisallowUnknownFields()
	var r request[I]
	if d.Decode(&r) != nil || r.Version != 1 || d.Decode(new(any)) != io.EOF {
		return "", finance.ErrInvalid
	}
	b.mutex.Lock()
	defer b.mutex.Unlock()
	value, err := action(r.Data)
	if err != nil {
		return "", err
	}
	data, err := json.Marshal(response[O]{Version: 1, Data: value})
	return string(data), err
}
func command[I any](b *Bridge, payload string, action func(I) error) (string, error) {
	return invoke(b, payload, func(value I) (bool, error) { err := action(value); return err == nil, err })
}

type summaryInput struct {
	Today  string `json:"today"`
	Month  string `json:"month"`
	Notify bool   `json:"notify"`
}

func (b *Bridge) Summary(payload string) (string, error) {
	return invoke(b, payload, func(i summaryInput) (finance.Summary, error) { return b.core.Summary(i.Today, i.Month, i.Notify) })
}
func (b *Bridge) List(payload string) (string, error) { return invoke(b, payload, b.core.Statement) }
func (b *Bridge) Create(payload string) (string, error) {
	return command(b, payload, func(i finance.Save) error { return b.core.SaveEntry(i, false) })
}
func (b *Bridge) Edit(payload string) (string, error) {
	return command(b, payload, func(i finance.Save) error { return b.core.SaveEntry(i, true) })
}

type deletion struct {
	ID      string `json:"id"`
	Deleted bool   `json:"deleted"`
}

func (b *Bridge) Delete(payload string) (string, error) {
	return command(b, payload, func(i deletion) error { return b.core.SetDeleted(i.ID, i.Deleted) })
}
func (b *Bridge) SaveAccount(payload string) (string, error) {
	return command(b, payload, b.core.SaveAccount)
}
func (b *Bridge) SaveCategory(payload string) (string, error) {
	return command(b, payload, b.core.SaveCategory)
}

type reclassification struct {
	From string `json:"from"`
	To   string `json:"to"`
}

func (b *Bridge) Reclassify(payload string) (string, error) {
	return command(b, payload, func(i reclassification) error { return b.core.Reclassify(i.From, i.To) })
}
func (b *Bridge) SaveBudget(payload string) (string, error) {
	return command(b, payload, b.core.SetBudget)
}
func (b *Bridge) CopyBudget(payload string) (string, error) {
	return command(b, payload, b.core.CopyBudget)
}

func (b *Bridge) Analysis(payload string) (string, error) { return invoke(b, payload, b.core.Analysis) }
func (b *Bridge) Backup(payload string) (string, error) {
	return invoke(b, payload, func(_ struct{}) (string, error) { return b.core.Backup() })
}
func (b *Bridge) CSV(payload string) (string, error) {
	return invoke(b, payload, func(_ struct{}) (string, error) { return b.core.CSV() })
}
func (b *Bridge) Preview(payload string) (string, error) {
	return invoke(b, payload, func(raw string) (finance.Preview, error) { return b.core.Restore(raw, false) })
}
func (b *Bridge) Restore(payload string) (string, error) {
	return invoke(b, payload, func(raw string) (finance.Preview, error) { return b.core.Restore(raw, true) })
}

func (b *Bridge) Close() error {
	b.mutex.Lock()
	defer b.mutex.Unlock()
	return b.core.Close()
}
