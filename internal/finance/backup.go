package finance

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"errors"
	"io"
	"strconv"
	"strings"
	"time"
)

type Snapshot struct {
	Version    int        `json:"version"`
	Created    string     `json:"created"`
	Accounts   []Account  `json:"accounts"`
	Categories []Category `json:"categories"`
	Entries    []Entry    `json:"entries"`
	Budgets    []Budget   `json:"budgets"`
}
type Preview struct {
	Created    string `json:"created"`
	Accounts   int    `json:"accounts"`
	Categories int    `json:"categories"`
	Entries    int    `json:"entries"`
	Budgets    int    `json:"budgets"`
}

var errBackup = errors.New("Arquivo de backup inválido ou incompatível. Seus dados foram preservados.")

func (c *Core) Backup() (string, error) {
	tx, err := c.db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	result := Snapshot{Version: 1, Created: time.Now().UTC().Format(time.RFC3339)}
	if result.Accounts, err = accounts(tx); err != nil {
		return "", err
	}
	if result.Categories, err = categories(tx); err != nil {
		return "", err
	}
	if result.Entries, err = readEntries(tx, "WHERE deleted=0 ORDER BY id"); err != nil {
		return "", err
	}
	if result.Budgets, err = budgets(tx, ""); err != nil {
		return "", err
	}
	data, err := json.MarshalIndent(result, "", "  ")
	if err != nil {
		return "", err
	}
	return string(data), tx.Commit()
}
func (c *Core) Restore(raw string, apply bool) (Preview, error) {
	var s Snapshot
	decoder := json.NewDecoder(strings.NewReader(raw))
	decoder.DisallowUnknownFields()
	if len(raw) > 8*1024*1024 || decoder.Decode(&s) != nil || decoder.Decode(new(any)) != io.EOF || s.Version != 1 ||
		len(s.Accounts) == 0 || len(s.Accounts) > 5000 || len(s.Categories) > 5000 || len(s.Entries) > 50000 || len(s.Budgets) > 50000 {
		return Preview{}, errBackup
	}
	if _, err := time.Parse(time.RFC3339, s.Created); err != nil {
		return Preview{}, errBackup
	}
	tx, err := c.db.Begin()
	if err != nil {
		return Preview{}, errBackup
	}
	defer tx.Rollback()
	if _, err = tx.Exec("DELETE FROM entries; DELETE FROM budgets; DELETE FROM categories; DELETE FROM accounts; DELETE FROM operations; DELETE FROM alerts;"); err != nil {
		return Preview{}, errBackup
	}
	active := false
	for _, a := range s.Accounts {
		if !identifier.MatchString(a.ID) || strings.TrimSpace(a.Name) == "" || !clean(a.Name, 60) || a.Initial < -MaxCents || a.Initial > MaxCents {
			return Preview{}, errBackup
		}
		if _, err = tx.Exec("INSERT INTO accounts(id,name,kind,initial,archived) VALUES(?,?,?,?,?)", a.ID, a.Name, a.Kind, a.Initial, a.Archived); err != nil {
			return Preview{}, errBackup
		}
		active = active || !a.Archived
	}
	if !active {
		return Preview{}, errBackup
	}
	for _, a := range s.Categories {
		if !identifier.MatchString(a.ID) || strings.TrimSpace(a.Name) == "" || !clean(a.Name, 60) || !colorPattern.MatchString(a.Color) || !identifier.MatchString(a.Icon) || a.Position < 0 || a.Position > 9999 {
			return Preview{}, errBackup
		}
		if _, err = tx.Exec("INSERT INTO categories VALUES(?,?,?,?,?,?,?)", a.ID, a.Name, a.Kind, a.Color, a.Icon, a.Position, a.Archived); err != nil {
			return Preview{}, errBackup
		}
	}
	ids := map[string]bool{}
	for _, e := range s.Entries {
		_, stampErr := time.Parse(time.RFC3339Nano, e.Created)
		if ids[e.ID] || e.Deleted || stampErr != nil || validateEntry(tx, &e, Entry{}, true) != nil ||
			(e.Series == "" && e.Occurrence != 0) || (e.Series != "" && (!identifier.MatchString(e.Series) || e.Occurrence < 1 || e.Occurrence > 120)) {
			return Preview{}, errBackup
		}
		ids[e.ID] = true
		if err = putEntry(tx, e); err != nil {
			return Preview{}, errBackup
		}
	}
	for _, b := range s.Budgets {
		if _, _, err = MonthBounds(b.Month); err != nil || b.Amount <= 0 || b.Amount > MaxCents {
			return Preview{}, errBackup
		}
		if b.Category != "" {
			var kind string
			if tx.QueryRow("SELECT kind FROM categories WHERE id=?", b.Category).Scan(&kind) != nil || kind != "expense" {
				return Preview{}, errBackup
			}
		}
		if _, err = tx.Exec("INSERT INTO budgets VALUES(?,?,?)", b.Month, b.Category, b.Amount); err != nil {
			return Preview{}, errBackup
		}
	}
	out := Preview{Created: s.Created, Accounts: len(s.Accounts), Categories: len(s.Categories), Entries: len(s.Entries), Budgets: len(s.Budgets)}
	if apply {
		if err = tx.Commit(); err != nil {
			return Preview{}, errBackup
		}
	}
	return out, nil
}

func (c *Core) CSV() (string, error) {
	tx, err := c.db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	entries, err := readEntries(tx, "WHERE deleted=0 ORDER BY COALESCE(NULLIF(settled,''),due) DESC")
	if err != nil {
		return "", err
	}
	aa, err := accounts(tx)
	if err != nil {
		return "", err
	}
	cc, err := categories(tx)
	if err != nil {
		return "", err
	}
	names := map[string]string{}
	for _, a := range aa {
		names["account:"+a.ID] = a.Name
	}
	for _, category := range cc {
		names["category:"+category.ID] = category.Name
	}
	var data bytes.Buffer
	data.WriteString("\uFEFF")
	writer := csv.NewWriter(&data)
	writer.Comma = ';'
	safe := func(value string) string {
		inspect := strings.TrimLeft(value, " \t\r\n")
		if inspect != "" && strings.ContainsRune("=+-@", rune(inspect[0])) {
			return "'" + value
		}
		return value
	}
	if err = writer.Write([]string{"Tipo", "Valor (centavos)", "Conta", "Destino", "Categoria", "Descrição", "Vencimento", "Liquidação", "Meio", "Observações"}); err != nil {
		return "", err
	}
	for _, e := range entries {
		label := map[string]string{"income": "Receita", "expense": "Despesa", "transfer": "Transferência"}[e.Kind]
		if err = writer.Write([]string{label, strconv.FormatInt(e.Amount, 10), safe(names["account:"+e.Account]), safe(names["account:"+e.Destination]), safe(names["category:"+e.Category]), safe(e.Description), e.Due, e.Settled, safe(e.Method), safe(e.Notes)}); err != nil {
			return "", err
		}
	}
	writer.Flush()
	if err = writer.Error(); err != nil {
		return "", err
	}
	return data.String(), tx.Commit()
}
