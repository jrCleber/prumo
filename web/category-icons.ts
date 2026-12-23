import {
  Armchair, Backpack, Banknote, BedDouble, Bike, BookOpen, Briefcase, Building2, CalendarDays, CarFront,
  ChartNoAxesCombined, CircleParking, CodeXml, Coffee, CreditCard, Droplet, Dumbbell, Flame, Fuel, Gamepad2,
  Gift, GraduationCap, HeartHandshake, House, KeyRound, Landmark, Laptop, Music, Package, PawPrint,
  Pill, Plane, ReceiptText, Scissors, Shield, Shirt, ShoppingBag, Smartphone, Stethoscope, Ticket, TrainFront,
  Trophy, Truck, UsersRound, Utensils, Video, WashingMachine, Wifi, Wrench, Zap
} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'

type Choice = readonly [id:string, label:string, component?:LucideIcon, keywords?:string]

export const iconGroups: ReadonlyArray<{label:string; choices:readonly Choice[]}> = [
  {label:'Casa e contas', choices:[
    ['telefone','Telefone',Smartphone,'celular smartphone móvel'],
    ['wifi','Wi-Fi',Wifi,'internet conexão banda larga'],
    ['moradia','Casa',House],
    ['energia','Energia',Zap,'luz eletricidade raio'],
    ['agua','Água',Droplet,'esgoto gota'],
    ['gas','Gás',Flame,'chama fogo'],
    ['predio','Prédio',Building2,'condomínio apartamento'],
    ['chaves','Chaves',KeyRound,'aluguel'],
    ['ferramenta','Ferramentas',Wrench,'manutenção conserto'],
    ['sofa','Sofá',Armchair,'móveis poltrona'],
    ['lavadora','Lavadora',WashingMachine,'eletrodoméstico'],
  ]},
  {label:'Alimentação e compras', choices:[
    ['alimentacao','Carrinho'],['mercado','Cesta',undefined,'supermercado'],
    ['restaurante','Restaurante',Utensils,'talheres comida delivery'],
    ['cafe','Café',Coffee,'lanche'],
    ['compras','Sacola',ShoppingBag,'loja compras'],
    ['roupa','Roupa',Shirt,'camiseta calçado'],
    ['presente','Presente',Gift],['caixa','Caixa',Package,'pedido pacote'],
    ['entrega','Entrega',Truck,'frete caminhão'],
  ]},
  {label:'Transporte e viagem', choices:[
    ['transporte','Ônibus'],['carro','Carro',CarFront,'táxi automóvel'],
    ['combustivel','Combustível',Fuel,'gasolina posto'],
    ['estacionamento','Estacionamento',CircleParking,'pedágio'],
    ['bicicleta','Bicicleta',Bike],['trem','Trem',TrainFront,'metrô'],
    ['viagem','Avião',Plane,'viagem passagem'],
    ['hotel','Hotel',BedDouble,'hospedagem cama'],
  ]},
  {label:'Saúde e família', choices:[
    ['saude','Saúde'],['farmacia','Farmácia',Pill,'remédio'],
    ['consulta','Consulta',Stethoscope,'médico exame'],
    ['academia','Academia',Dumbbell,'halter exercício'],
    ['familia','Família',UsersRound,'criança pessoas'],
    ['pet','Animal de estimação',PawPrint,'pet cachorro gato'],
    ['beleza','Beleza',Scissors,'cabelo salão'],
    ['doacao','Doação',HeartHandshake],
  ]},
  {label:'Trabalho e dinheiro', choices:[
    ['servicos','Computador',Laptop],['maleta','Maleta',Briefcase,'trabalho escritório'],
    ['codigo','Código',CodeXml,'software aplicativo'],
    ['receita','Receita',Banknote],['despesa','Despesa'],
    ['carteira','Carteira'],['orcamento','Orçamento'],['extrato','Extrato'],
    ['transferencia','Transferência'],['analises','Análises'],
    ['investimento','Investimentos',ChartNoAxesCombined,'dividendos gráfico'],
    ['banco','Banco',Landmark],['cartao','Cartão',CreditCard],
    ['seguro','Seguro',Shield,'proteção'],
    ['documento','Documento',ReceiptText,'imposto cartório'],
    ['calendario','Calendário',CalendarDays],
  ]},
  {label:'Educação e lazer', choices:[
    ['livro','Livro',BookOpen],['diploma','Diploma',GraduationCap,'curso faculdade'],
    ['mochila','Mochila',Backpack,'escola'],
    ['lazer','Controle de jogo',Gamepad2,'game'],
    ['video','Vídeo',Video,'streaming filme'],['musica','Música',Music,'show'],
    ['ingresso','Ingresso',Ticket,'cinema evento'],['trofeu','Troféu',Trophy,'prêmio'],
  ]},
]

const choices=iconGroups.flatMap(group=>group.choices)
export const categoryIconComponents=new Map(choices.flatMap(([id,,component])=>component?[[id,component] as const]:[]))
export const categoryIconLabels=new Map(choices.map(([id,label])=>[id,label]))
