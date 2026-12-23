package finance

import (
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

const MaxCents int64 = 999_999_999_999
const dateLayout = "2006-01-02"

var identifier = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,80}$`)
var colorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
var ErrInvalid = errors.New("Confira os dados informados.")
var ErrMissing = errors.New("Registro não encontrado.")

type Account struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	Initial  int64  `json:"initial,string"`
	Archived bool   `json:"archived"`
	Balance  int64  `json:"balance,string"`
}
type Category struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	Color    string `json:"color"`
	Icon     string `json:"icon"`
	Position int    `json:"position"`
	Archived bool   `json:"archived"`
}
type Entry struct {
	ID          string `json:"id"`
	Kind        string `json:"kind"`
	Amount      int64  `json:"amount,string"`
	Account     string `json:"account"`
	Destination string `json:"destination,omitempty"`
	Category    string `json:"category,omitempty"`
	Description string `json:"description"`
	Due         string `json:"due"`
	Settled     string `json:"settled"`
	Method      string `json:"method"`
	Notes       string `json:"notes"`
	Series      string `json:"series,omitempty"`
	Occurrence  int    `json:"occurrence,omitempty"`
	Created     string `json:"created,omitempty"`
	Deleted     bool   `json:"deleted,omitempty"`
}
type Save struct {
	Entry
	Request string `json:"request,omitempty"`
	Mode    string `json:"mode,omitempty"`
	Count   int    `json:"count,omitempty"`
	Scope   string `json:"scope,omitempty"`
}
type Filter struct {
	From     string `json:"from,omitempty"`
	To       string `json:"to,omitempty"`
	Account  string `json:"account,omitempty"`
	Category string `json:"category,omitempty"`
	Kind     string `json:"kind,omitempty"`
	Status   string `json:"status,omitempty"`
	Search   string `json:"search,omitempty"`
	Minimum  int64  `json:"minimum,string,omitempty"`
	Maximum  int64  `json:"maximum,string,omitempty"`
}
type Totals struct {
	Income         int64 `json:"income,string"`
	Expense        int64 `json:"expense,string"`
	PendingIncome  int64 `json:"pendingIncome,string"`
	PendingExpense int64 `json:"pendingExpense,string"`
}
type Statement struct {
	Rows []Entry `json:"rows"`
	Totals
}
type Budget struct {
	Month    string `json:"month"`
	Category string `json:"category"`
	Amount   int64  `json:"amount,string"`
}
type Usage struct {
	Category string `json:"category"`
	Limit    int64  `json:"limit,string"`
	Paid     int64  `json:"paid,string"`
	Pending  int64  `json:"pending,string"`
	Income   int64  `json:"income,string"`
}
type Summary struct {
	Today      string     `json:"today"`
	Month      string     `json:"month"`
	Balance    int64      `json:"balance,string"`
	Accounts   []Account  `json:"accounts"`
	Categories []Category `json:"categories"`
	Totals
	Limit            int64    `json:"limit,string"`
	Remaining        int64    `json:"remaining,string"`
	Available        int64    `json:"available,string"`
	Daily            int64    `json:"daily,string"`
	Overdue          int64    `json:"overdue,string"`
	Allocated        int64    `json:"allocated,string"`
	Usage            []Usage  `json:"usage"`
	Upcoming         []Entry  `json:"upcoming"`
	Recent           []Entry  `json:"recent"`
	RecentCategories []string `json:"recentCategories"`
	Alert            int      `json:"alert,omitempty"`
}

func ParseDate(date string) (time.Time, error) {
	value, err := time.Parse(dateLayout, date)
	if err != nil || value.Year() < 1900 || value.Year() > 2199 {
		return time.Time{}, ErrInvalid
	}
	return value, nil
}
func MonthBounds(month string) (time.Time, time.Time, error) {
	start, err := ParseDate(month + "-01")
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	return start, start.AddDate(0, 1, -1), nil
}
func monthDate(anchor time.Time, offset int) time.Time {
	start := time.Date(anchor.Year(), anchor.Month()+time.Month(offset), 1, 0, 0, 0, 0, time.UTC)
	return start.AddDate(0, 0, min(anchor.Day(), start.AddDate(0, 1, -1).Day())-1)
}
func dateOf(entry Entry) string {
	if entry.Settled != "" {
		return entry.Settled
	}
	return entry.Due
}
func normalize(value string) string {
	return strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Mn, r) {
			return -1
		}
		return unicode.ToLower(r)
	}, norm.NFD.String(value))
}
func kindValid(kind string) bool { return kind == "expense" || kind == "income" || kind == "transfer" }
func clean(value string, limit int) bool {
	return len([]rune(value)) <= limit && !strings.ContainsRune(value, 0)
}
