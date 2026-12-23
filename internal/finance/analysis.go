package finance

import (
	"sort"
	"time"
)

type AnalysisInput struct {
	Today  string `json:"today"`
	Month  string `json:"month"`
	Window int    `json:"window"`
}
type MonthPoint struct {
	Month string `json:"month"`
	Totals
}
type DayPoint struct {
	Day       string `json:"day"`
	Actual    *int64 `json:"actual,string"`
	Projected *int64 `json:"projected,string"`
}
type Difference struct {
	Category string `json:"category"`
	Current  int64  `json:"current,string"`
	Previous int64  `json:"previous,string"`
	Change   int64  `json:"change,string"`
}
type Analysis struct {
	Months       []MonthPoint `json:"months"`
	Days         []DayPoint   `json:"days"`
	Differences  []Difference `json:"differences"`
	CurrentFrom  string       `json:"currentFrom"`
	CurrentTo    string       `json:"currentTo"`
	PreviousFrom string       `json:"previousFrom"`
	PreviousTo   string       `json:"previousTo"`
	HasBase      bool         `json:"hasBase"`
}

func (c *Core) Analysis(in AnalysisInput) (Analysis, error) {
	out := Analysis{Months: []MonthPoint{}, Days: []DayPoint{}, Differences: []Difference{}}
	today, err := ParseDate(in.Today)
	if err != nil {
		return out, err
	}
	start, last, err := MonthBounds(in.Month)
	if err != nil {
		return out, err
	}
	if in.Window != 3 && in.Window != 6 && in.Window != 12 {
		return out, ErrInvalid
	}
	previous := start.AddDate(0, -1, 0)
	previousEnd := start.AddDate(0, 0, -1)
	currentEnd := last
	if today.Before(last) && !today.Before(start) {
		currentEnd = today
		previousEnd = previous.AddDate(0, 0, min(today.Day(), previousEnd.Day())-1)
	}
	out.CurrentFrom, out.CurrentTo = start.Format(dateLayout), currentEnd.Format(dateLayout)
	out.PreviousFrom, out.PreviousTo = previous.Format(dateLayout), previousEnd.Format(dateLayout)
	tx, err := c.db.Begin()
	if err != nil {
		return out, err
	}
	defer tx.Rollback()
	list, err := accounts(tx)
	if err != nil {
		return out, err
	}
	rows, err := readEntries(tx, "WHERE deleted=0")
	if err != nil {
		return out, err
	}
	var opening, projectedOpening int64
	for _, a := range list {
		opening += a.Initial
	}
	actual, pending := map[string]int64{}, map[string]int64{}
	monthly := map[string]Totals{}
	differences := map[string]Difference{}
	for _, e := range rows {
		if e.Kind == "transfer" {
			continue
		}
		delta := e.Amount
		if e.Kind == "expense" {
			delta = -delta
		}
		if e.Settled == "" {
			day := e.Due
			if day < in.Today {
				day = in.Today
			}
			if day < out.CurrentFrom {
				projectedOpening += delta
			} else {
				pending[day] += delta
			}
			continue
		}
		if e.Settled > in.Today {
			pending[e.Settled] += delta
			continue
		}
		month := e.Settled[:7]
		total := monthly[month]
		total.add(e)
		monthly[month] = total
		if e.Settled < out.CurrentFrom {
			opening += delta
		} else {
			actual[e.Settled] += delta
		}
		if e.Kind == "expense" {
			d := differences[e.Category]
			d.Category = e.Category
			if e.Settled >= out.CurrentFrom && e.Settled <= out.CurrentTo {
				d.Current += e.Amount
			}
			if e.Settled >= out.PreviousFrom && e.Settled <= out.PreviousTo {
				d.Previous += e.Amount
				out.HasBase = true
			}
			differences[e.Category] = d
		}
	}
	for offset := 1 - in.Window; offset <= 0; offset++ {
		month := start.AddDate(0, offset, 0).Format("2006-01")
		out.Months = append(out.Months, MonthPoint{Month: month, Totals: monthly[month]})
	}
	for _, d := range differences {
		d.Change = d.Current - d.Previous
		if d.Change != 0 {
			out.Differences = append(out.Differences, d)
		}
	}
	sort.Slice(out.Differences, func(i, j int) bool {
		a, b := out.Differences[i], out.Differences[j]
		if a.Change == b.Change {
			return a.Category < b.Category
		}
		return a.Change > b.Change
	})
	for day := start; !day.After(last); day = day.AddDate(0, 0, 1) {
		date := day.Format(dateLayout)
		opening += actual[date]
		projectedOpening += pending[date]
		point := DayPoint{Day: date}
		if date <= in.Today {
			value := opening
			point.Actual = &value
		}
		if date >= in.Today {
			value := opening + projectedOpening
			point.Projected = &value
		}
		out.Days = append(out.Days, point)
	}
	return out, tx.Commit()
}

func LocalToday(zone string) (string, error) {
	location, err := time.LoadLocation(zone)
	if err != nil {
		return "", ErrInvalid
	}
	return time.Now().In(location).Format(dateLayout), nil
}
