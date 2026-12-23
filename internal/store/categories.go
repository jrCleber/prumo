package store

import (
	"database/sql"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

type defaultCategory struct {
	id, name, color, icon string
}

var additionalExpenseCategories = []defaultCategory{
	{"phone", "Telefone e celular", "#BAE6FD", "telefone"},
	{"internet", "Internet", "#BFDBFE", "wifi"},
	{"electricity", "Energia elétrica", "#FEF08A", "energia"},
	{"water", "Água e esgoto", "#A5F3FC", "agua"},
	{"cooking-gas", "Gás", "#FED7AA", "gas"},
	{"rent", "Aluguel", "#DDD6FE", "chaves"},
	{"condo", "Condomínio", "#C7D2FE", "predio"},
	{"home-maintenance", "Manutenção da casa", "#E7E5E4", "ferramenta"},
	{"home-items", "Móveis e eletrodomésticos", "#E9D5FF", "sofa"},
	{"groceries", "Supermercado", "#BBF7D0", "mercado"},
	{"dining", "Restaurantes e delivery", "#FECACA", "restaurante"},
	{"coffee", "Café e lanches", "#FED7AA", "cafe"},
	{"fuel", "Combustível", "#FDBA74", "combustivel"},
	{"ride-hailing", "Táxi e transporte por app", "#FDE68A", "carro"},
	{"parking", "Estacionamento e pedágio", "#BAE6FD", "estacionamento"},
	{"vehicle-maintenance", "Manutenção do veículo", "#E2E8F0", "ferramenta"},
	{"vehicle-tax", "IPVA e licenciamento", "#C7D2FE", "carro"},
	{"insurance", "Seguros", "#BFDBFE", "seguro"},
	{"pharmacy", "Farmácia", "#FBCFE8", "farmacia"},
	{"medical", "Consultas e exames", "#99F6E4", "consulta"},
	{"health-plan", "Plano de saúde", "#BBF7D0", "seguro"},
	{"fitness", "Academia e esportes", "#D9F99D", "academia"},
	{"pets", "Animais de estimação", "#FEF3C7", "pet"},
	{"children", "Crianças e família", "#FBCFE8", "familia"},
	{"clothing", "Roupas e calçados", "#E9D5FF", "roupa"},
	{"personal-care", "Beleza e cuidados pessoais", "#FBCFE8", "beleza"},
	{"shopping", "Compras", "#F5D0FE", "compras"},
	{"gifts", "Presentes", "#F9A8D4", "presente"},
	{"travel", "Viagens", "#BAE6FD", "viagem"},
	{"accommodation", "Hospedagem", "#C7D2FE", "hotel"},
	{"streaming", "Streaming", "#DDD6FE", "video"},
	{"events", "Cinema, shows e eventos", "#F5D0FE", "ingresso"},
	{"software", "Software e aplicativos", "#BFDBFE", "codigo"},
	{"office", "Material de escritório", "#A7F3D0", "maleta"},
	{"courses", "Cursos e livros", "#FEF08A", "diploma"},
	{"bank-fees", "Tarifas bancárias", "#CBD5E1", "banco"},
	{"loan-payments", "Empréstimos e financiamentos", "#FECACA", "cartao"},
	{"shipping", "Frete e entregas", "#FED7AA", "entrega"},
	{"documents", "Documentos e cartório", "#E7E5E4", "documento"},
}

var additionalIncomeCategories = []defaultCategory{
	{"freelance", "Freelance", "#A7F3D0", "codigo"},
	{"bonus", "Bônus e comissões", "#FDE68A", "trofeu"},
	{"thirteenth", "13º salário", "#BBF7D0", "calendario"},
	{"vacation-pay", "Férias", "#BAE6FD", "viagem"},
	{"pension", "Aposentadoria e pensão", "#C7D2FE", "seguro"},
	{"benefits", "Benefícios", "#DDD6FE", "presente"},
	{"rental-income", "Aluguel recebido", "#DDD6FE", "chaves"},
	{"dividends", "Dividendos", "#99F6E4", "investimento"},
	{"cashback", "Cashback", "#BFDBFE", "cartao"},
	{"gifts-received", "Presentes recebidos", "#FBCFE8", "presente"},
	{"tax-refund", "Restituição de imposto", "#E2E8F0", "documento"},
}

func categoryNameKey(name string) string {
	name = strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Mn, r) {
			return -1
		}
		return unicode.ToLower(r)
	}, norm.NFD.String(name))
	return strings.Join(strings.Fields(name), " ")
}

func addDefaultCategories(tx *sql.Tx) error {
	if err := addCategories(tx, "expense", additionalExpenseCategories); err != nil {
		return err
	}
	return addCategories(tx, "income", additionalIncomeCategories)
}

func addCategories(tx *sql.Tx, kind string, defaults []defaultCategory) error {
	names := make(map[string]bool)
	position := 0
	rows, err := tx.Query("SELECT name,position FROM categories WHERE kind=?", kind)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var name string
		var order int
		if err = rows.Scan(&name, &order); err != nil {
			return err
		}
		names[categoryNameKey(name)] = true
		position = max(position, order)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	for _, category := range defaults {
		if names[categoryNameKey(category.name)] {
			continue
		}
		position = min(position+1, 9999)
		if _, err = tx.Exec(
			"INSERT INTO categories(id,name,kind,color,icon,position) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
			category.id, category.name, kind, category.color, category.icon, position,
		); err != nil {
			return err
		}
	}
	return nil
}
