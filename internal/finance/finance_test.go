package finance_test

import (
	"encoding/json"
	"path/filepath"
	"testing"

	"prumo.local/prumo/internal/finance"
	"prumo.local/prumo/internal/store"
)

func openCore(t *testing.T) (*finance.Core, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "prumo.sqlite")
	db, err := store.Open(path)
	must(t, err)
	t.Cleanup(func() { db.Close() })
	return finance.New(db), path
}
func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

const today = "2026-12-20"
const month = "2026-12"

func movement(id, kind, category string, amount int64) finance.Save {
	return finance.Save{Entry: finance.Entry{ID: id, Kind: kind, Amount: amount, Account: "wallet", Category: category, Due: today, Settled: today}}
}
func TestBalanceBudgetSettlementAndTransfer(t *testing.T) {
	c, _ := openCore(t)
	summary := func() finance.Summary {
		t.Helper()
		data, err := c.Summary(today, month, true)
		must(t, err)
		return data
	}
	if value := summary(); value.Balance != 0 || len(value.Accounts) != 1 || value.Accounts[0].Name != "Carteira" {
		t.Fatalf("seed: %+v", value)
	}
	must(t, c.SetBudget(finance.Budget{Month: month, Amount: 300000}))
	must(t, c.SaveEntry(movement("salary", "income", "salary", 500000), false))
	must(t, c.SaveEntry(movement("market", "expense", "food", 175950), false))
	value := summary()
	if value.Balance != 324050 || value.Remaining != 124050 {
		t.Fatalf("initial summary: %+v", value)
	}
	pending := movement("bill", "expense", "housing", 30000)
	pending.Settled = ""
	must(t, c.SaveEntry(pending, false))
	value = summary()
	if value.Balance != 324050 || value.Available != 94050 || value.PendingExpense != 30000 || value.Daily != 7837 {
		t.Fatalf("pending: %+v", value)
	}
	pending.Settled = today
	pending.Request = "settle-once"
	must(t, c.SaveEntry(pending, true))
	must(t, c.SaveEntry(pending, true))
	value = summary()
	if value.Balance != 294050 || value.Remaining != 94050 || value.PendingExpense != 0 || value.Expense != 205950 {
		t.Fatalf("settled: %+v", value)
	}
	must(t, c.SaveAccount(finance.Account{ID: "bank", Name: "Banco", Kind: "checking", Initial: -1000}))
	transfer := movement("move", "transfer", "", 25000)
	transfer.Destination = "bank"
	must(t, c.SaveEntry(transfer, false))
	value = summary()
	if value.Balance != 293050 || value.Accounts[0].Balance != 269050 || value.Accounts[1].Balance != 24000 || value.Expense != 205950 || value.Income != 500000 {
		t.Fatalf("transfer: %+v", value)
	}
	graphs, err := c.Analysis(finance.AnalysisInput{Today: today, Month: month, Window: 3})
	must(t, err)
	if graphs.Months[2].Expense != value.Expense || graphs.Months[2].Income != value.Income {
		t.Fatalf("transfer in charts: %+v", graphs.Months)
	}
}
func TestInstallmentsAndRecurringCivilDates(t *testing.T) {
	c, _ := openCore(t)
	for _, mode := range []string{"installments", "monthly"} {
		row := movement(mode, "expense", "food", 10000)
		row.Due = "2026-01-31"
		row.Settled = ""
		row.Mode, row.Count, row.Request = mode, 3, mode+"-request"
		must(t, c.SaveEntry(row, false))
		must(t, c.SaveEntry(row, false))
	}
	result, err := c.Statement(finance.Filter{Kind: "expense", Status: "pending"})
	must(t, err)
	if len(result.Rows) != 6 {
		t.Fatalf("got %d occurrences", len(result.Rows))
	}
	expected := map[string]int64{"2026-01-31": 3334, "2026-02-28": 3333, "2026-03-31": 3333}
	for _, row := range result.Rows {
		amount := int64(10000)
		if row.Series == "installments" {
			amount = expected[row.Due]
		}
		if row.Amount != amount || expected[row.Due] == 0 {
			t.Fatalf("bad occurrence: %+v", row)
		}
	}
	feb := result.Rows[2]
	if feb.Series != "installments" {
		feb = result.Rows[3]
	}
	feb.Description = "Editado"
	must(t, c.SaveEntry(finance.Save{Entry: feb, Scope: "following"}, true))
	rows, err := c.Statement(finance.Filter{Search: "editado"})
	must(t, err)
	if len(rows.Rows) != 2 || rows.Rows[0].Due != "2026-03-31" {
		t.Fatalf("subsequent edits lost the 31st: %+v", rows)
	}
}
func TestOverBudgetAlertsAndFilteredAmounts(t *testing.T) {
	c, _ := openCore(t)
	must(t, c.SetBudget(finance.Budget{Month: month, Amount: 50000}))
	must(t, c.SetBudget(finance.Budget{Month: month, Category: "food", Amount: 60000}))
	bill := movement("bill", "expense", "food", 53000)
	bill.Description = "Açougue"
	bill.Due = "2026-11-01"
	must(t, c.SaveEntry(bill, false))
	s, err := c.Summary(today, month, true)
	must(t, err)
	if s.Remaining != -3000 || s.Daily != 0 || s.Alert != 100 || s.Allocated != 60000 {
		t.Fatalf("over budget: %+v", s)
	}
	s, err = c.Summary(today, month, true)
	must(t, err)
	if s.Alert != 0 {
		t.Fatalf("alert repeated: %d", s.Alert)
	}
	rows, err := c.Statement(finance.Filter{From: "2026-12-01", To: today, Search: "ACOUGUE", Category: "food", Minimum: 53000})
	must(t, err)
	if len(rows.Rows) != 1 || rows.Expense != 53000 {
		t.Fatalf("filter: %+v", rows)
	}
}
func TestTransactionalRestore(t *testing.T) {
	c, _ := openCore(t)
	must(t, c.SaveEntry(movement("market", "expense", "food", 8590), false))
	raw, err := c.Backup()
	must(t, err)
	var file finance.Snapshot
	must(t, json.Unmarshal([]byte(raw), &file))
	file.Entries[0].Category = "salary"
	corrupt, err := json.Marshal(file)
	must(t, err)
	if _, err = c.Restore(string(corrupt), true); err == nil {
		t.Fatal("invalid restore succeeded")
	}
	value, err := c.Statement(finance.Filter{})
	must(t, err)
	if value.Expense != 8590 {
		t.Fatalf("original lost: %+v", value)
	}
	must(t, c.SetDeleted("market", true))
	if _, err = c.Restore(raw, false); err != nil {
		t.Fatal(err)
	}
	value, err = c.Statement(finance.Filter{})
	must(t, err)
	if value.Expense != 0 {
		t.Fatal("preview applied a restore")
	}
	if _, err = c.Restore(raw, true); err != nil {
		t.Fatal(err)
	}
	value, err = c.Statement(finance.Filter{})
	must(t, err)
	if value.Expense != 8590 {
		t.Fatal("restore failed")
	}
}
func TestEquivalentDateAndProjection(t *testing.T) {
	c, _ := openCore(t)
	older := movement("older", "expense", "food", 1000)
	older.Settled, older.Due = "2026-11-15", "2026-11-15"
	outside := movement("outside", "expense", "food", 13000)
	outside.Settled, outside.Due = "2026-11-22", "2026-11-22"
	now := movement("now", "expense", "food", 3000)
	for _, row := range []finance.Save{older, outside, now} {
		must(t, c.SaveEntry(row, false))
	}
	value, err := c.Analysis(finance.AnalysisInput{Today: today, Month: month, Window: 3})
	must(t, err)
	if !value.HasBase || value.PreviousTo != "2026-11-20" || len(value.Differences) != 1 || value.Differences[0].Change != 2000 {
		t.Fatalf("comparison: %+v", value)
	}
	if value.Days[0].Actual == nil || *value.Days[0].Actual != -14000 || value.Days[19].Actual == nil || *value.Days[19].Actual != -17000 {
		t.Fatalf("opening and realized: %+v", value.Days)
	}
}
