package finance

import (
	"database/sql"
	"errors"
	"sort"
	"strings"
	"time"
)

type Core struct{ db *sql.DB }

func New(db *sql.DB) *Core { return &Core{db: db} }

type queryer interface {
	Query(string, ...any) (*sql.Rows, error)
	QueryRow(string, ...any) *sql.Row
}

const entryColumns = "id,kind,amount,account,COALESCE(destination,''),COALESCE(category,''),description,due,settled,method,notes,COALESCE(series,''),occurrence,created,deleted"

func readEntries(db queryer, where string, args ...any) ([]Entry, error) {
	rows, err := db.Query("SELECT "+entryColumns+" FROM entries "+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []Entry{}
	for rows.Next() {
		var e Entry
		if err = rows.Scan(&e.ID, &e.Kind, &e.Amount, &e.Account, &e.Destination, &e.Category, &e.Description, &e.Due, &e.Settled, &e.Method, &e.Notes, &e.Series, &e.Occurrence, &e.Created, &e.Deleted); err != nil {
			return nil, err
		}
		result = append(result, e)
	}
	return result, rows.Err()
}
func accounts(db queryer) ([]Account, error) {
	rows, err := db.Query("SELECT id,name,kind,initial,archived FROM accounts ORDER BY rowid")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []Account{}
	for rows.Next() {
		var a Account
		if err = rows.Scan(&a.ID, &a.Name, &a.Kind, &a.Initial, &a.Archived); err != nil {
			return nil, err
		}
		a.Balance = a.Initial
		result = append(result, a)
	}
	return result, rows.Err()
}
func categories(db queryer) ([]Category, error) {
	rows, err := db.Query("SELECT id,name,kind,color,icon,position,archived FROM categories ORDER BY position,name")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []Category{}
	for rows.Next() {
		var c Category
		if err = rows.Scan(&c.ID, &c.Name, &c.Kind, &c.Color, &c.Icon, &c.Position, &c.Archived); err != nil {
			return nil, err
		}
		result = append(result, c)
	}
	return result, rows.Err()
}

func (c *Core) SaveAccount(a Account) error {
	a.Name = strings.TrimSpace(a.Name)
	if !identifier.MatchString(a.ID) || a.Name == "" || !clean(a.Name, 60) || a.Initial < -MaxCents || a.Initial > MaxCents ||
		(a.Kind != "wallet" && a.Kind != "checking" && a.Kind != "savings") {
		return ErrInvalid
	}
	tx, err := c.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("INSERT INTO accounts(id,name,kind,initial,archived) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,initial=excluded.initial,archived=excluded.archived", a.ID, a.Name, a.Kind, a.Initial, a.Archived); err != nil {
		return err
	}
	var active int
	if err = tx.QueryRow("SELECT count(*) FROM accounts WHERE archived=0").Scan(&active); err != nil {
		return err
	}
	if active == 0 {
		return errors.New("Mantenha pelo menos uma conta ativa.")
	}
	return tx.Commit()
}
func (c *Core) SaveCategory(a Category) error {
	a.Name = strings.TrimSpace(a.Name)
	if !identifier.MatchString(a.ID) || a.Name == "" || !clean(a.Name, 60) || (a.Kind != "expense" && a.Kind != "income") ||
		!colorPattern.MatchString(a.Color) || !identifier.MatchString(a.Icon) || a.Position < 0 || a.Position > 9999 {
		return ErrInvalid
	}
	result, err := c.db.Exec("INSERT INTO categories VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,color=excluded.color,icon=excluded.icon,position=excluded.position,archived=excluded.archived WHERE categories.kind=excluded.kind", a.ID, a.Name, a.Kind, a.Color, a.Icon, a.Position, a.Archived)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return ErrInvalid
	}
	return err
}
func (c *Core) Reclassify(from, to string) error {
	if from == to || !identifier.MatchString(from) || !identifier.MatchString(to) {
		return ErrInvalid
	}
	tx, err := c.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var valid bool
	if err = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM categories a JOIN categories b ON a.kind=b.kind WHERE a.id=? AND b.id=? AND b.archived=0)", from, to).Scan(&valid); err != nil {
		return err
	}
	if !valid {
		return ErrInvalid
	}
	if _, err = tx.Exec("UPDATE entries SET category=? WHERE category=?", to, from); err != nil {
		return err
	}
	return tx.Commit()
}

func validateEntry(db queryer, e *Entry, previous Entry, allowArchived bool) error {
	if !identifier.MatchString(e.ID) || !kindValid(e.Kind) || e.Amount <= 0 || e.Amount > MaxCents ||
		!clean(e.Description, 140) || !clean(e.Notes, 2000) || !clean(e.Method, 40) {
		return ErrInvalid
	}
	if _, err := ParseDate(e.Due); err != nil {
		return err
	}
	if e.Settled != "" {
		if _, err := ParseDate(e.Settled); err != nil {
			return err
		}
	}
	validAccount := func(id, old string) bool {
		var archived bool
		return db.QueryRow("SELECT archived FROM accounts WHERE id=?", id).Scan(&archived) == nil && (!archived || id == old || allowArchived)
	}
	if !validAccount(e.Account, previous.Account) {
		return errors.New("Escolha uma conta válida.")
	}
	e.Description = strings.TrimSpace(e.Description)
	if e.Kind == "transfer" {
		if e.Account == e.Destination || !validAccount(e.Destination, previous.Destination) || e.Category != "" {
			return errors.New("Escolha contas de origem e destino diferentes.")
		}
		if e.Description == "" {
			e.Description = "Transferência"
		}
		return nil
	}
	if e.Destination != "" {
		return ErrInvalid
	}
	var name, kind string
	var archived bool
	if db.QueryRow("SELECT name,kind,archived FROM categories WHERE id=?", e.Category).Scan(&name, &kind, &archived) != nil || kind != e.Kind || (archived && e.Category != previous.Category && !allowArchived) {
		return errors.New("Escolha uma categoria compatível com a movimentação.")
	}
	if e.Description == "" {
		e.Description = name
	}
	return nil
}

func putEntry(tx *sql.Tx, e Entry) error {
	_, err := tx.Exec(`INSERT INTO entries(id,kind,amount,account,destination,category,description,due,settled,method,notes,series,occurrence,created,deleted)
 VALUES(?,?,?,?,NULLIF(?,''),NULLIF(?,''),?,?,?,?,?,NULLIF(?,''),?,?,?)
 ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,amount=excluded.amount,account=excluded.account,destination=excluded.destination,category=excluded.category,description=excluded.description,due=excluded.due,settled=excluded.settled,method=excluded.method,notes=excluded.notes`,
		e.ID, e.Kind, e.Amount, e.Account, e.Destination, e.Category, e.Description, e.Due, e.Settled, e.Method, e.Notes, e.Series, e.Occurrence, e.Created, e.Deleted)
	return err
}
func (c *Core) SaveEntry(input Save, editing bool) error {
	tx, err := c.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if input.Request != "" {
		if !identifier.MatchString(input.Request) {
			return ErrInvalid
		}
		result, err := tx.Exec("INSERT OR IGNORE INTO operations VALUES(?)", input.Request)
		if err != nil {
			return err
		}
		n, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if n == 0 {
			return nil
		}
	}
	entry := input.Entry
	previous := Entry{}
	rows, err := readEntries(tx, "WHERE id=?", entry.ID)
	if err != nil {
		return err
	}
	if len(rows) > 0 {
		if !editing {
			return nil
		}
		previous = rows[0]
		if previous.Deleted {
			return ErrMissing
		}
	} else if editing {
		return ErrMissing
	}
	if err = validateEntry(tx, &entry, previous, false); err != nil {
		return err
	}
	entry.Series, entry.Occurrence, entry.Deleted = previous.Series, previous.Occurrence, false
	entry.Created = previous.Created
	if entry.Created == "" {
		entry.Created = time.Now().UTC().Format(time.RFC3339Nano)
	}
	anchor, _ := ParseDate(entry.Due)
	if editing {
		if input.Mode != "" || (input.Scope != "" && input.Scope != "one" && input.Scope != "following") {
			return ErrInvalid
		}
		if err = putEntry(tx, entry); err != nil {
			return err
		}
		if input.Scope == "following" && previous.Series != "" {
			later, err := readEntries(tx, "WHERE series=? AND occurrence>? AND deleted=0", previous.Series, previous.Occurrence)
			if err != nil {
				return err
			}
			for _, old := range later {
				next := entry
				next.ID, next.Occurrence, next.Created = old.ID, old.Occurrence, old.Created
				next.Due = old.Due
				if entry.Due != previous.Due {
					next.Due = monthDate(anchor, old.Occurrence-entry.Occurrence).Format(dateLayout)
					if _, err = ParseDate(next.Due); err != nil {
						return err
					}
				}
				if entry.Amount == previous.Amount {
					next.Amount = old.Amount
				}
				next.Settled = old.Settled
				if err = putEntry(tx, next); err != nil {
					return err
				}
			}
		}
		return tx.Commit()
	}
	count := 1
	switch input.Mode {
	case "":
	case "installments":
		count = input.Count
		if count < 2 || count > 120 || entry.Amount < int64(count) {
			return ErrInvalid
		}
	case "monthly":
		count = input.Count
		if count < 2 || count > 120 {
			return ErrInvalid
		}
	default:
		return ErrInvalid
	}
	for i := 0; i < count; i++ {
		next := entry
		if count > 1 {
			next.Series = entry.ID
			next.Occurrence = i + 1
			next.Due = monthDate(anchor, i).Format(dateLayout)
			if _, err = ParseDate(next.Due); err != nil {
				return err
			}
			if i > 0 {
				next.ID = entry.ID + "_" + next.Due
				next.Settled = ""
			}
			if input.Mode == "installments" {
				next.Amount = entry.Amount / int64(count)
				if int64(i) < entry.Amount%int64(count) {
					next.Amount++
				}
			}
		}
		if err = putEntry(tx, next); err != nil {
			return err
		}
	}
	return tx.Commit()
}
func (c *Core) SetDeleted(id string, deleted bool) error {
	result, err := c.db.Exec("UPDATE entries SET deleted=? WHERE id=?", deleted, id)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return ErrMissing
	}
	return err
}

func validateFilter(f Filter) error {
	for _, date := range []string{f.From, f.To} {
		if date != "" {
			if _, err := ParseDate(date); err != nil {
				return err
			}
		}
	}
	if (f.From != "" && f.To != "" && f.From > f.To) || (f.Kind != "" && !kindValid(f.Kind)) ||
		(f.Status != "" && f.Status != "settled" && f.Status != "pending") ||
		f.Minimum < 0 || f.Maximum < 0 || f.Maximum > MaxCents || f.Minimum > MaxCents ||
		(f.Maximum != 0 && f.Minimum > f.Maximum) || !clean(f.Search, 140) {
		return ErrInvalid
	}
	return nil
}
func (t *Totals) add(row Entry) {
	if row.Kind == "income" {
		if row.Settled != "" {
			t.Income += row.Amount
		} else {
			t.PendingIncome += row.Amount
		}
	}
	if row.Kind == "expense" {
		if row.Settled != "" {
			t.Expense += row.Amount
		} else {
			t.PendingExpense += row.Amount
		}
	}
}
func (c *Core) Statement(f Filter) (Statement, error) {
	out := Statement{Rows: []Entry{}}
	if err := validateFilter(f); err != nil {
		return out, err
	}
	clauses := []string{"deleted=0"}
	args := []any{}
	add := func(clause string, values ...any) { clauses = append(clauses, clause); args = append(args, values...) }
	if f.From != "" {
		add("(settled<>'' AND settled>=? OR settled='' AND due>=?)", f.From, f.From)
	}
	if f.To != "" {
		add("(settled<>'' AND settled<=? OR settled='' AND due<=?)", f.To, f.To)
	}
	if f.Account != "" {
		add("(account=? OR destination=?)", f.Account, f.Account)
	}
	if f.Category != "" {
		add("category=?", f.Category)
	}
	if f.Kind != "" {
		add("kind=?", f.Kind)
	}
	if f.Status == "settled" {
		add("settled<>''")
	}
	if f.Status == "pending" {
		add("settled=''")
	}
	if f.Minimum > 0 {
		add("amount>=?", f.Minimum)
	}
	if f.Maximum > 0 {
		add("amount<=?", f.Maximum)
	}
	rows, err := readEntries(c.db, "WHERE "+strings.Join(clauses, " AND ")+" ORDER BY COALESCE(NULLIF(settled,''),due) DESC,created DESC,id", args...)
	if err != nil {
		return out, err
	}
	categoryNames := map[string]string{}
	if f.Search != "" {
		list, err := categories(c.db)
		if err != nil {
			return out, err
		}
		for _, category := range list {
			categoryNames[category.ID] = category.Name
		}
	}
	search := normalize(strings.TrimSpace(f.Search))
	for _, row := range rows {
		if search != "" && !strings.Contains(normalize(row.Description+" "+row.Notes+" "+row.Method+" "+categoryNames[row.Category]), search) {
			continue
		}
		out.Rows = append(out.Rows, row)
		out.add(row)
	}
	return out, nil
}

func (c *Core) SetBudget(b Budget) error {
	if _, _, err := MonthBounds(b.Month); err != nil {
		return err
	}
	if b.Amount < 0 || b.Amount > MaxCents {
		return ErrInvalid
	}
	if b.Category != "" {
		var kind string
		if c.db.QueryRow("SELECT kind FROM categories WHERE id=?", b.Category).Scan(&kind) != nil || kind != "expense" {
			return ErrInvalid
		}
	}
	if b.Amount == 0 {
		_, err := c.db.Exec("DELETE FROM budgets WHERE month=? AND category=?", b.Month, b.Category)
		return err
	}
	_, err := c.db.Exec("INSERT INTO budgets VALUES(?,?,?) ON CONFLICT(month,category) DO UPDATE SET amount=excluded.amount", b.Month, b.Category, b.Amount)
	return err
}
func (c *Core) CopyBudget(month string) error {
	start, _, err := MonthBounds(month)
	if err != nil {
		return err
	}
	_, err = c.db.Exec("INSERT OR IGNORE INTO budgets(month,category,amount) SELECT ?,category,amount FROM budgets WHERE month=?", month, start.AddDate(0, -1, 0).Format("2006-01"))
	return err
}
func budgets(db queryer, month string) ([]Budget, error) {
	query := "SELECT month,category,amount FROM budgets"
	args := []any{}
	if month != "" {
		query += " WHERE month=?"
		args = append(args, month)
	}
	rows, err := db.Query(query+" ORDER BY month,category", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Budget{}
	for rows.Next() {
		var b Budget
		if err = rows.Scan(&b.Month, &b.Category, &b.Amount); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (c *Core) Summary(today, month string, notify bool) (Summary, error) {
	now, err := ParseDate(today)
	out := Summary{Today: today, Month: month, Usage: []Usage{}, Recent: []Entry{}, Upcoming: []Entry{}, RecentCategories: []string{}}
	if err != nil {
		return out, err
	}
	start, end, err := MonthBounds(month)
	if err != nil {
		return out, err
	}
	first, last := start.Format(dateLayout), end.Format(dateLayout)
	tx, err := c.db.Begin()
	if err != nil {
		return out, err
	}
	defer tx.Rollback()
	out.Accounts, err = accounts(tx)
	if err != nil {
		return out, err
	}
	out.Categories, err = categories(tx)
	if err != nil {
		return out, err
	}
	rows, err := readEntries(tx, "WHERE deleted=0 ORDER BY created DESC,id")
	if err != nil {
		return out, err
	}
	limits, err := budgets(tx, month)
	if err != nil {
		return out, err
	}
	usage := map[string]Usage{}
	balance := map[string]int64{}
	for _, a := range out.Accounts {
		balance[a.ID] = a.Initial
	}
	for _, b := range limits {
		if b.Category == "" {
			out.Limit = b.Amount
			continue
		}
		out.Allocated += b.Amount
		usage[b.Category] = Usage{Category: b.Category, Limit: b.Amount}
	}
	seen := map[string]bool{}
	for _, e := range rows {
		paid := e.Settled != "" && e.Settled <= today
		if paid {
			if e.Kind == "income" {
				balance[e.Account] += e.Amount
			} else {
				balance[e.Account] -= e.Amount
			}
			if e.Kind == "transfer" {
				balance[e.Destination] += e.Amount
			}
		}
		date := dateOf(e)
		if e.Category != "" && !seen[e.Category] {
			seen[e.Category] = true
			out.RecentCategories = append(out.RecentCategories, e.Category)
		}
		if e.Settled == "" {
			out.Upcoming = append(out.Upcoming, e)
			if e.Kind == "expense" && e.Due < first && e.Due < today {
				out.Overdue += e.Amount
			}
		} else if paid {
			out.Recent = append(out.Recent, e)
		}
		if date < first || date > last || (e.Settled != "" && !paid) {
			continue
		}
		out.Totals.add(e)
		if e.Kind == "transfer" {
			continue
		}
		u := usage[e.Category]
		u.Category = e.Category
		switch {
		case e.Kind == "income" && paid:
			u.Income += e.Amount
		case e.Kind == "expense" && paid:
			u.Paid += e.Amount
		case e.Kind == "expense":
			u.Pending += e.Amount
		}
		usage[e.Category] = u
	}
	for i := range out.Accounts {
		a := &out.Accounts[i]
		a.Balance = balance[a.ID]
		out.Balance += a.Balance
	}
	for _, u := range usage {
		out.Usage = append(out.Usage, u)
	}
	sort.Slice(out.Usage, func(i, j int) bool {
		a, b := out.Usage[i], out.Usage[j]
		if a.Paid == b.Paid {
			return a.Category < b.Category
		}
		return a.Paid > b.Paid
	})
	sort.SliceStable(out.Upcoming, func(i, j int) bool { return out.Upcoming[i].Due < out.Upcoming[j].Due })
	sort.SliceStable(out.Recent, func(i, j int) bool { return out.Recent[i].Settled > out.Recent[j].Settled })
	out.Recent = out.Recent[:min(len(out.Recent), 5)]
	out.Upcoming = out.Upcoming[:min(len(out.Upcoming), 4)]
	if out.Limit > 0 {
		out.Remaining = out.Limit - out.Expense
		out.Available = out.Remaining - out.PendingExpense
		if now.Format("2006-01") == month {
			out.Daily = max(0, out.Available) / int64(end.Day()-now.Day()+1)
			if notify {
				threshold := 0
				if out.Expense >= out.Limit {
					threshold = 100
				} else if out.Expense >= (out.Limit*80+99)/100 {
					threshold = 80
				}
				if threshold > 0 {
					result, err := tx.Exec("INSERT OR IGNORE INTO alerts VALUES(?,?)", month, threshold)
					if err != nil {
						return out, err
					}
					n, err := result.RowsAffected()
					if err != nil {
						return out, err
					}
					if n > 0 {
						out.Alert = threshold
					}
					if threshold == 100 {
						if _, err = tx.Exec("INSERT OR IGNORE INTO alerts VALUES(?,80)", month); err != nil {
							return out, err
						}
					}
				}
			}
		}
	}
	return out, tx.Commit()
}

func (c *Core) Close() error { return c.db.Close() }
