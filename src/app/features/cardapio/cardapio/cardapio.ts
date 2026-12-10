import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, NgOptimizedImage } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { CarrinhoService } from '../../carrinho/carrinho/carrinho.service';
import { Rodape } from '../../home/home/pginicial/rodape/rodape';
import { Menu } from '../../home/home/pginicial/menu/menu';
import { CarrosselPeekComponent } from './carrosel-peek/carrosel-peek';
import { DESTAQUE_SELOS } from './favoritos-data';

interface Produto {
  id?: string;
  tipo?: 'food' | 'drink';
  nome: string;
  descricao: string;
  preco: number;
  precoAntigo: string;
  imagem: string;
}

// Representa uma bebida devolvida pelo endpoint /api/drinks.
interface BebidaApi {
  id: number | string;
  name: string;
  type: string;
  price: number;
  description?: string;
  image?: string;
}

// Representa o envelope de resposta usado pela API de bebidas.
interface RespostaApi {
  total: number;
  data: BebidaApi[];
}

// Representa uma comida devolvida pelo endpoint /api/foods.
interface ComidaApi {
  id: number | string;
  categoria: 'salgados' | 'doces';
  nome: string;
  descricao: string;
  preco: number;
  precoAntigo: string;
  imagem: string;
}

// Representa o envelope de resposta usado pela API de comidas.
interface RespostaComidasApi {
  total: number;
  data: ComidaApi[];
}

@Component({
  selector: 'app-cardapio',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    NgOptimizedImage,
    Rodape,
    Menu,
    CarrosselPeekComponent,
  ],
  templateUrl: './cardapio.html',
  styleUrls: ['./cardapio.css'],
  host: {
    '(window:scroll)': 'carregarMaisItens()',
  },
})
export class CardapioComponent implements OnInit, OnDestroy {
  constructor(
    private carrinhoService: CarrinhoService,
    private http: HttpClient,
  ) {}

  termoBusca: string = '';
  categoriaSelecionada: string = 'Todos';
  private readonly itensPorLote = 6;
  private quantidadeItensVisiveis = this.itensPorLote;

  carregandoBebidas: boolean = false;
  erroBebidas: boolean = false;

  // =====================================================
  // SALGADOS
  // =====================================================

  comidasSalgadas: Produto[] = [
    {
      nome: 'Croissants e Folhados Especiais',
      descricao:
        'Leves, delicados e com camadas perfeitas, nossos folhados são feitos com manteiga de verdade e técnica artesanal, resultando em uma textura incrível.',
      preco: 13.0,
      precoAntigo: '',
      imagem: 'croacan.jpg',
    },
    {
      nome: 'Croissants Recheados',
      descricao:
        'Massa folhada super leve, crocante por fora e macia por dentro, recheada com ingredientes selecionados e muito queijo derretido. O lanche perfeito!',
      preco: 22.0,
      precoAntigo: '',
      imagem: 'croacanrecheado.jpg',
    },
    {
      nome: 'Misto Quente',
      descricao:
        'Pão de forma tostado na chapa com manteiga até ficar dourado e crocante! Recheado com muito presunto e queijo derretido.',
      preco: 11.99,
      precoAntigo: '16,99',
      imagem: 'misto.jpeg',
    },
    {
      nome: 'Pão com Mortadela',
      descricao: 'Pão com mortadela defumada e queijo mussarela.',
      preco: 15.0,
      precoAntigo: '',
      imagem: 'pao com mortadela.jpeg',
    },
    {
      nome: 'Empadinhas',
      descricao:
        'Massa de empadas feitas com manteiga verdadeira. Sabores: frango com catupiry, camarão, queijo, calabresa...',
      preco: 10.0,
      precoAntigo: '',
      imagem: 'empadas.jpeg',
    },
    {
      nome: 'Pão de queijo',
      descricao:
        'Nosso pão de queijo é feito com muito queijo de qualidade, casquinha levemente dourada e crocante. Perfeito para acompanhar o seu café.',
      preco: 1.99,
      precoAntigo: '3.99',
      imagem: 'pao de queijo.jpeg',
    },
    {
      nome: 'Mini pão francês',
      descricao:
        'Mini pão francês artesanal, quentinho e com casquinha crocante e miolo super macio.',
      preco: 1.0,
      precoAntigo: '',
      imagem: 'pao.jpg',
    },
    {
      nome: 'Salgado',
      descricao:
        'Salgado de massa folhada leve e dourada, super recheado com presunto e queijo mussarela derretido.',
      preco: 9.0,
      precoAntigo: '',
      imagem: 'joelho.jpg',
    },
    {
      nome: 'Coxinha',
      descricao:
        'Coxinha com massa leve e casquinha super crocante, recheada com frango desfiado temperado e muito requeijão cremoso.',
      preco: 7.0,
      precoAntigo: '',
      imagem: 'coxinha.jpg',
    },
  ];

  // =====================================================
  // SOBREMESAS
  // =====================================================

  sobremesas: Produto[] = [
    {
      nome: 'Bolo de Cenoura com Cobertura de Chocolate',
      descricao: 'Bolo artesanal de cenoura com cobertura cremosa de brigadeiro belga.',
      preco: 12.0,
      precoAntigo: '',
      imagem: 'bolodecenora.jpg',
    },
    {
      nome: 'Brownie',
      descricao:
        'Brownie artesanal super cremoso por dentro, com casquinha craquelada perfeita por cima.',
      preco: 7.0,
      precoAntigo: '',
      imagem: 'brownie.jpg',
    },
    {
      nome: 'Torta Cookie',
      descricao:
        'Fatia de torta cookie com massa de baunilha e gotas de chocolate, recheada com muita Nutella cremosa.',
      preco: 22.0,
      precoAntigo: '',
      imagem: 'tortadecookie.jpg',
    },
    {
      nome: 'Torta de Morango',
      descricao:
        'Torta de morango clássica com massa crocante e amanteigada, recheio cremoso e cobertura de morangos frescos.',
      preco: 35.0,
      precoAntigo: '40.00',
      imagem: 'tortademorango.jpg',
    },
    {
      nome: 'Croissants Doce',
      descricao:
        'Massa folhada crocante recheada com creme de natas suave e morangos frescos, finalizada com açúcar de confeiteiro.',
      preco: 18.0,
      precoAntigo: '',
      imagem: 'croacandoce.jpg',
    },
    {
      nome: 'Brigadeiro com Morango',
      descricao: 'Morango fresco inteiro coberto com brigadeiro cremoso e granulado de chocolate.',
      preco: 8.0,
      precoAntigo: '10.00',
      imagem: 'brigadeirocommorango.jpg',
    },
    {
      nome: 'Mini Churros',
      descricao:
        'Churros artesanais fritos na hora, dourados e crocantes por fora, com interior macio.',
      preco: 4.0,
      precoAntigo: '',
      imagem: 'churros.jpg',
    },
    {
      nome: 'Sonhos',
      descricao:
        'Massa fofinha e sequinha polvilhada com açúcar, recheada com muito doce de leite cremoso artesanal.',
      preco: 5.0,
      precoAntigo: '',
      imagem: 'sonhos.jpg',
    },
    {
      nome: 'Donuts Americanos',
      descricao:
        'Donuts americanos com massa super fofinha e coberturas variadas de chocolate, confeitos, Oreo e bombons.',
      preco: 10.0,
      precoAntigo: '',
      imagem: 'dounalt.jpg',
    },
  ];

  // =====================================================
  // BEBIDAS
  // AGORA VÊM DA API
  // =====================================================

  bebidas: Produto[] = [];

  private readonly bebidasFallback: Produto[] = [
    {
      nome: 'Espresso',
      descricao: 'Café espresso intenso e preparado na hora.',
      preco: 2.5,
      precoAntigo: '',
      imagem: 'cafepreto.jpg',
    },
    {
      nome: 'Latte',
      descricao: 'Café suave com leite vaporizado e espuma cremosa.',
      preco: 4,
      precoAntigo: '',
      imagem: 'lattedebaunilha.jpg',
    },
  ];

  private readonly comidasApiUrl = '/api/foods';
  private readonly apiUrl = '/api/drinks';

  // =====================================================
  // INICIALIZAÇÃO
  // =====================================================

  ngOnInit(): void {
    this.carregarComidas();
    this.carregarBebidas();
  }

  carregarComidas(): void {
    this.http.get<RespostaComidasApi>(this.comidasApiUrl).subscribe({
      next: (resposta) => {
        const comidas = resposta.data.map(({ categoria, ...produto }) => ({
          ...produto,
          id: String(produto.id),
          tipo: 'food' as const,
        }));

        this.comidasSalgadas = comidas.filter(
          (_, indice) => resposta.data[indice].categoria === 'salgados',
        );

        this.sobremesas = comidas.filter(
          (_, indice) => resposta.data[indice].categoria === 'doces',
        );
      },
      error: (erro) => {
        console.error('Erro ao carregar comidas:', erro);
      },
    });
  }

  // =====================================================
  // CONSUMIR API
  // =====================================================

  carregarBebidas(): void {
    this.carregandoBebidas = true;
    this.erroBebidas = false;

    this.http.get<RespostaApi | BebidaApi[]>(this.apiUrl).subscribe({
      next: (resposta) => {
        const bebidasApi = Array.isArray(resposta) ? resposta : resposta.data;

        if (!Array.isArray(bebidasApi) || bebidasApi.length === 0) {
          this.bebidas = this.bebidasFallback;
          this.carregandoBebidas = false;
          return;
        }

        this.bebidas = bebidasApi.map((bebida) => ({
          id: String(bebida.id),
          tipo: 'drink' as const,
          nome: bebida.name,
          descricao:
            bebida.description ||
            (bebida.type === 'hot'
              ? 'Bebida quente preparada especialmente para você.'
              : 'Bebida gelada, refrescante e preparada especialmente para você.'),
          preco: Number(bebida.price),
          precoAntigo: '',
          imagem: bebida.image || this.obterImagemBebida(bebida.name),
        }));

        this.carregandoBebidas = false;
      },

      error: (erro) => {
        console.error('Erro ao carregar bebidas:', erro);

        this.bebidas = this.bebidasFallback;
        this.carregandoBebidas = false;
        this.erroBebidas = false;
      },
    });
  }

  // =====================================================
  // IMAGENS DAS BEBIDAS
  // =====================================================

  obterImagemBebida(nome: string): string {
    const nomeNormalizado = nome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    if (nomeNormalizado.includes('laranja') || nomeNormalizado.includes('limonada')) {
      return 'limonada.jpg';
    }

    if (nomeNormalizado.includes('caramelo')) {
      return 'classiccaramel.jpg';
    }

    if (nomeNormalizado.includes('cold brew')) {
      return 'cafe.jpg';
    }

    if (nomeNormalizado.includes('matcha')) {
      return 'brownsugarbubbletea.jpg';
    }

    if (nomeNormalizado.includes('chocolate')) {
      return 'chocolatequente.jpg';
    }

    if (nomeNormalizado.includes('mocha')) {
      return 'mocha.jpg';
    }

    if (nomeNormalizado.includes('flat white')) {
      return 'whitemocha.jpg';
    }

    if (
      nomeNormalizado.includes('latte') ||
      nomeNormalizado.includes('cappuccino') ||
      nomeNormalizado.includes('macchiato') ||
      nomeNormalizado.includes('leite')
    ) {
      return 'lattedebaunilha.jpg';
    }

    return 'cafepreto.jpg';
  }

  usarImagemReserva(event: Event): void {
    const imagem = event.target;

    if (!(imagem instanceof HTMLImageElement) || imagem.dataset['reservaAplicada']) {
      return;
    }

    imagem.dataset['reservaAplicada'] = 'true';
    imagem.src = '/cafepreto.jpg';
  }

  // =====================================================
  // DESTAQUES
  // =====================================================

  readonly destaqueSelos = DESTAQUE_SELOS;

  // =====================================================
  // AVALIAÇÕES
  // =====================================================

  readonly notas: Record<string, number> = {
    'Croissants e Folhados Especiais': 4.5,
    'Croissants Recheados': 4.0,
    'Misto Quente': 4.2,
    'Pão com Mortadela': 4.0,
    Empadinhas: 4.0,
    'Pão de queijo': 4.5,
    'Mini pão francês': 4.0,
    Salgado: 4.0,
    Coxinha: 4.0,

    'Bolo de Cenoura com Cobertura de Chocolate': 4.5,
    Brownie: 4.0,
    'Torta Cookie': 4.0,
    'Torta de Morango': 4.5,
    'Croissants Doce': 4.0,
    'Brigadeiro com Morango': 4.0,
    'Mini Churros': 3.9,
    Sonhos: 4.0,
    'Donuts Americanos': 4.0,

    Espresso: 4.5,
    Americano: 4.2,
    Cappuccino: 4.6,
    Macchiato: 4.4,
    Latte: 4.5,
    'Flat White': 4.5,
    Mocha: 4.5,
    'Cold Brew': 4.5,
    Matcha: 4.0,
    'Chocolate Quente': 4.7,
    Chai: 4.3,
    Cafe: 4.4,
  };

  private normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  private readonly notasNormalizadas: [string, number][] = Object.entries(this.notas)
    .map(([nome, valor]) => [this.normalizar(nome), valor] as [string, number])
    .sort((a, b) => b[0].length - a[0].length);

  notaDe(nome: string): number | undefined {
    const alvo = this.normalizar(nome);

    const exata = this.notasNormalizadas.find(([chave]) => chave === alvo);
    if (exata) return exata[1];

    const parcial = this.notasNormalizadas.find(([chave]) => alvo.includes(chave));
    if (parcial) return parcial[1];

    const ehBebida = this.bebidas.some((b) => this.normalizar(b.nome) === alvo);
    return ehBebida ? this.notaPadrao(alvo) : undefined;
  }

  private notaPadrao(nomeNormalizado: string): number {
    let soma = 0;

    for (const letra of nomeNormalizado) {
      soma += letra.charCodeAt(0);
    }

    return 4 + (soma % 10) / 10;
  }

  // =====================================================
  // DESTAQUES EM CACHE
  // =====================================================

  private destaquesCache: Produto[] = [];
  private destaquesOrigem: Produto[][] = [];

  get destaques(): Produto[] {
    const origem = [this.comidasSalgadas, this.sobremesas, this.bebidas];

    if (origem.some((lista, i) => lista !== this.destaquesOrigem[i])) {
      this.destaquesOrigem = origem;

      const todos = [...this.comidasSalgadas, ...this.sobremesas, ...this.bebidas];

      this.destaquesCache = todos.filter(
        (produto) => this.destaqueSelos[produto.nome] !== undefined,
      );
    }

    return this.destaquesCache;
  }

  // =====================================================
  // FILTROS
  // =====================================================

  get salgadosFiltrados(): Produto[] {
    return this.comidasSalgadas.filter(
      (item) =>
        item.nome.toLowerCase().includes(this.termoBusca.toLowerCase()) ||
        item.descricao.toLowerCase().includes(this.termoBusca.toLowerCase()),
    );
  }

  get sobremesasFiltradas(): Produto[] {
    return this.sobremesas.filter(
      (item) =>
        item.nome.toLowerCase().includes(this.termoBusca.toLowerCase()) ||
        item.descricao.toLowerCase().includes(this.termoBusca.toLowerCase()),
    );
  }

  get bebidasFiltradas(): Produto[] {
    return this.bebidas.filter(
      (item) =>
        item.nome.toLowerCase().includes(this.termoBusca.toLowerCase()) ||
        item.descricao.toLowerCase().includes(this.termoBusca.toLowerCase()),
    );
  }

  private semDestaques(lista: Produto[]): Produto[] {
    const ocultar = this.categoriaSelecionada === 'Todos' && !this.termoBusca;

    return ocultar
      ? lista.filter((produto) => this.destaqueSelos[produto.nome] === undefined)
      : lista;
  }

  get salgadosVisiveis(): Produto[] {
    return this.semDestaques(this.salgadosFiltrados).slice(0, this.quantidadeItensVisiveis);
  }

  get sobremesasVisiveis(): Produto[] {
    return this.semDestaques(this.sobremesasFiltradas).slice(0, this.quantidadeItensVisiveis);
  }

  get bebidasVisiveis(): Produto[] {
    return this.semDestaques(this.bebidasFiltradas).slice(0, this.quantidadeItensVisiveis);
  }

  carregarMaisItens(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const pertoDoFim =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 500;

    if (pertoDoFim) {
      this.quantidadeItensVisiveis += this.itensPorLote;
    }
  }

  // =====================================================
  // CARRINHO
  // =====================================================

  adicionarAoCarrinho(produto: Produto): void {
    this.carrinhoService.adicionarProduto({
      id: produto.id,
      tipo: produto.tipo,
      nome: produto.nome,
      descricao: produto.descricao,
      preco: produto.preco,
      imagem: produto.imagem,
      quantidade: 1,
    });

    this.mostrarToast(produto.nome);
  }

  // =====================================================
  // TOAST
  // =====================================================

  toasts: { id: number; nome: string }[] = [];
  readonly toastDuracaoMs = 4000;

  private proximoToastId = 0;
  private toastTimer?: ReturnType<typeof setTimeout>;

  trackToast(_: number, toast: { id: number }): number {
    return toast.id;
  }

  private mostrarToast(nome: string): void {
    clearTimeout(this.toastTimer);

    this.toasts = [{ id: ++this.proximoToastId, nome }];

    this.toastTimer = setTimeout(() => this.fecharToast(), this.toastDuracaoMs);
  }

  fecharToast(): void {
    clearTimeout(this.toastTimer);
    this.toasts = [];
  }

  ngOnDestroy(): void {
    clearTimeout(this.toastTimer);
  }

  // =====================================================
  // QUANTIDADE DO CARRINHO
  // =====================================================

  get quantidadeCarrinho(): number {
    return this.carrinhoService
      .getProdutos()
      .reduce((total, produto) => total + produto.quantidade, 0);
  }
}