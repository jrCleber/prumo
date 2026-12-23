package store

import (
	"database/sql"
	"path/filepath"
	"testing"
)

func TestUpgradeAddsCategoriesWithoutChangingExistingData(t *testing.T) {
	path := filepath.Join(t.TempDir(), "prumo.sqlite")
	legacy, err := sql.Open("sqlite3", path)
	if err != nil {
		t.Fatal(err)
	}
	defer legacy.Close()
	tx, err := legacy.Begin()
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if err := createSchema(tx); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(`
		PRAGMA user_version=1;
		UPDATE categories SET name='Refeições', color='#112233', archived=1 WHERE id='food';
		INSERT INTO categories VALUES ('personal-internet','  INTERNET  ','expense','#123456','carteira',100,1);
		INSERT INTO entries(id,kind,amount,account,category,description,due,settled,created)
		VALUES ('legacy-bill','expense',8590,'wallet','food','Restaurante','2026-12-23','2026-12-23','2026-12-23T12:00:00Z');
	`); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
	if err := legacy.Close(); err != nil {
		t.Fatal(err)
	}

	verifyCategory := func(db *sql.DB, id, wantName, wantColor, wantIcon string, wantArchived bool) {
		t.Helper()
		var name, color, icon string
		var archived bool
		if err := db.QueryRow("SELECT name,color,icon,archived FROM categories WHERE id=?", id).Scan(&name, &color, &icon, &archived); err != nil {
			t.Fatal(err)
		}
		if name != wantName || color != wantColor || icon != wantIcon || archived != wantArchived {
			t.Fatalf("unexpected category %s: %s %s %s %t", id, name, color, icon, archived)
		}
	}
	for range 2 {
		db, err := Open(path)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { db.Close() })
		verifyCategory(db, "food", "Refeições", "#112233", "alimentacao", true)
		verifyCategory(db, "personal-internet", "  INTERNET  ", "#123456", "carteira", true)
		verifyCategory(db, "phone", "Telefone e celular", "#BAE6FD", "telefone", false)

		var categories, order, amount int
		if err := db.QueryRow("SELECT count(*) FROM categories").Scan(&categories); err != nil {
			t.Fatal(err)
		}
		if want := 16 + len(additionalExpenseCategories) + len(additionalIncomeCategories); categories != want {
			t.Fatalf("got %d categories, want %d", categories, want)
		}
		if err := db.QueryRow("SELECT position FROM categories WHERE id='phone'").Scan(&order); err != nil || order <= 100 {
			t.Fatalf("added category did not follow the existing order: %d, %v", order, err)
		}
		if err := db.QueryRow("SELECT amount FROM entries WHERE id='legacy-bill' AND category='food'").Scan(&amount); err != nil || amount != 8590 {
			t.Fatalf("legacy entry changed: %d, %v", amount, err)
		}
	}
}

func TestFreshCatalogIncludesPhoneAndInternet(t *testing.T) {
	db, err := Open(filepath.Join(t.TempDir(), "prumo.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for id, wantIcon := range map[string]string{"phone": "telefone", "internet": "wifi", "freelance": "codigo"} {
		var icon string
		if err := db.QueryRow("SELECT icon FROM categories WHERE id=? AND archived=0", id).Scan(&icon); err != nil || icon != wantIcon {
			t.Fatalf("category %s: icon %q, error %v", id, icon, err)
		}
	}
}
