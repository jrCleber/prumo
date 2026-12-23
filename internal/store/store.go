package store

import (
	"database/sql"
	"fmt"

	_ "github.com/mattn/go-sqlite3"
)

func Open(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err = migrate(db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func migrate(db *sql.DB) error {
	if _, err := db.Exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL"); err != nil {
		return err
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var version int
	if err = tx.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version > len(migrations) {
		return fmt.Errorf("Esta base foi criada em uma versão mais recente do Prumo")
	}
	for index := version; index < len(migrations); index++ {
		if err = migrations[index](tx); err != nil {
			return err
		}
		if _, err = tx.Exec(fmt.Sprintf("PRAGMA user_version=%d", index+1)); err != nil {
			return err
		}
	}
	return tx.Commit()
}

var migrations = []func(*sql.Tx) error{createSchema, addDefaultCategories}

func createSchema(tx *sql.Tx) error {
	_, err := tx.Exec(`
CREATE TABLE accounts(id TEXT PRIMARY KEY,name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('wallet','checking','savings')), initial INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('expense','income')),color TEXT NOT NULL,icon TEXT NOT NULL,position INTEGER NOT NULL,archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE entries(
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('expense','income','transfer')),
 amount INTEGER NOT NULL CHECK(amount>0), account TEXT NOT NULL REFERENCES accounts(id),
 destination TEXT REFERENCES accounts(id), category TEXT REFERENCES categories(id), description TEXT NOT NULL,
 due TEXT NOT NULL, settled TEXT NOT NULL, method TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
 series TEXT, occurrence INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
 CHECK((kind='transfer' AND destination IS NOT NULL AND destination<>account AND category IS NULL) OR (kind<>'transfer' AND destination IS NULL AND category IS NOT NULL)),
 UNIQUE(series,occurrence)
);
CREATE INDEX entries_due ON entries(due);
CREATE INDEX entries_settled ON entries(settled);
CREATE INDEX entries_category ON entries(category);
CREATE INDEX entries_account ON entries(account);
CREATE INDEX entries_destination ON entries(destination);
CREATE TABLE budgets(month TEXT NOT NULL,category TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0),PRIMARY KEY(month,category));
CREATE TABLE operations(id TEXT PRIMARY KEY);
CREATE TABLE alerts(month TEXT NOT NULL, threshold INTEGER NOT NULL, PRIMARY KEY(month,threshold));
INSERT INTO accounts(id,name,kind,initial) VALUES ('wallet','Carteira','wallet',0);
INSERT INTO categories(id,name,kind,color,icon,position) VALUES
 ('salary','Salário','income','#B8EBD0','receita',1),('services','Serviços','income','#C9F1DA','servicos',2),
 ('sales','Vendas','income','#C8E3FF','mercado',3),('returns','Rendimentos','income','#DDD4F7','analises',4),
 ('refund','Reembolsos','income','#FFE0CC','transferencia',5),('other-income','Outras receitas','income','#D5EBE8','carteira',6),
 ('food','Alimentação','expense','#FFDAC9','alimentacao',1),('housing','Moradia','expense','#E4D9F9','moradia',2),
 ('transport','Transporte','expense','#CEE6FB','transporte',3),('health','Saúde','expense','#F8D4D8','saude',4),
 ('education','Educação','expense','#DEE0FC','livro',5),('leisure','Lazer','expense','#F6DEEF','lazer',6),
 ('subscriptions','Assinaturas','expense','#D9ECE7','extrato',7),('donations','Doações','expense','#C9F1DA','doacao',8),
 ('taxes','Impostos','expense','#D9E1E8','orcamento',9),('other-expense','Outras despesas','expense','#F9E8BD','despesa',10);
`)
	return err
}
