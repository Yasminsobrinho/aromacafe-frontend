// Importa o Injectable para podermos criar um serviço do Angular
import { Injectable } from '@angular/core';

// Define quais informações cada produto do carrinho possui
export interface ProdutoCarrinho {
  // id do produto no banco e se é comida ou bebida.
  // São opcionais para não quebrar carrinhos antigos, mas
  // o back precisa deles para aceitar o pedido.
  id?: string;
  tipo?: 'food' | 'drink';
  nome: string;
  descricao: string;
  preco: number;
  imagem: string;
  quantidade: number;
}

export type NovoProdutoCarrinho = Omit<ProdutoCarrinho, 'quantidade'> & {
  _id?: string;
  quantidade?: number;
};

// Calcula o desconto de um cupom.
// IMPORTANTE: as regras abaixo precisam ser iguais às do back
// (back: src/pedidos/cupons.ts). O valor que vale é o do servidor.
export function calcularDescontoCupom(codigo: string | null | undefined, subtotal: number): number {
  const cupom = (codigo ?? '').trim().toUpperCase();

  if (cupom === 'AROMA10') {
    return Math.round(subtotal * 0.1 * 100) / 100;
  }

  if (cupom === 'CAFE5') {
    return Math.min(5, subtotal);
  }

  return 0;
}

// Diz que esse serviço poderá ser usado em qualquer parte da aplicação
@Injectable({
  providedIn: 'root',
})
export class CarrinhoService {
  // Lista que guarda os produtos que estão no carrinho
  private produtos: ProdutoCarrinho[] = [];

  // Guarda o valor do desconto aplicado
  private desconto: number = 0;

  // Guarda o código do cupom aplicado (ex.: AROMA10).
  // O back usa esse código para calcular o desconto de verdade.
  private cupom: string = '';

  // Construtor do serviço
  constructor() {
    // Verifica se o código está sendo executado no navegador
    // O localStorage só existe no navegador
    if (typeof window !== 'undefined') {
      // Se estiver no navegador, carrega os produtos salvos
      this.carregarCarrinho();
    }
  }

  // =========================================================
  // ADICIONAR PRODUTO
  // =========================================================

  adicionarProduto(produto: NovoProdutoCarrinho): void {
    // O id vem do banco (_id). Aceita "id" ou "_id".
    const id: string | undefined = produto.id ?? produto._id;
    const quantidade = produto.quantidade ?? 1;

    // O tipo diz se é comida (food) ou bebida (drink)
    const tipo: 'food' | 'drink' | undefined =
      produto.tipo === 'food' || produto.tipo === 'drink' ? produto.tipo : undefined;

    // Procura se o produto já existe no carrinho.
    // Primeiro pelo id + tipo; se não achar, pelo nome
    // (carrinhos antigos não tinham id).
    let produtoExistente = id
      ? this.produtos.find((item) => item.id === id && item.tipo === tipo)
      : undefined;

    if (!produtoExistente) {
      produtoExistente = this.produtos.find(
        (item) => item.nome === produto.nome && (!id || !item.id),
      );
    }

    // Se o produto já estiver no carrinho...
    if (produtoExistente) {
      // Se ele era de um carrinho antigo (sem id), completa os dados
      if (id && !produtoExistente.id) {
        produtoExistente.id = id;
        produtoExistente.tipo = tipo;
      }

      // Apenas aumenta a quantidade
      produtoExistente.quantidade += quantidade;

      // Salva novamente o carrinho
      this.salvarCarrinho();

      return;
    }

    // Cria um novo produto para colocar no carrinho
    const novoProduto: ProdutoCarrinho = {
      id,
      tipo,
      nome: produto.nome,
      descricao: produto.descricao,
      preco: produto.preco,
      imagem: produto.imagem,
      quantidade,
    };

    // Adiciona o novo produto à lista
    this.produtos.push(novoProduto);

    // Salva o carrinho no localStorage
    this.salvarCarrinho();
  }

  // =========================================================
  // PEGAR PRODUTOS
  // =========================================================

  getProdutos(): ProdutoCarrinho[] {
    // Retorna todos os produtos que estão no carrinho
    return this.produtos;
  }

  // =========================================================
  // AUMENTAR QUANTIDADE
  // =========================================================

  aumentarQuantidade(produto: ProdutoCarrinho): void {
    // Aumenta a quantidade do produto em 1
    produto.quantidade++;

    // Salva a alteração
    this.salvarCarrinho();
  }

  // =========================================================
  // DIMINUIR QUANTIDADE
  // =========================================================

  diminuirQuantidade(produto: ProdutoCarrinho): void {
    // Só diminui se a quantidade for maior que 1
    if (produto.quantidade > 1) {
      // Diminui a quantidade em 1
      produto.quantidade--;

      // Salva a alteração
      this.salvarCarrinho();
    }
  }

  // =========================================================
  // REMOVER PRODUTO
  // =========================================================

  removerProduto(produto: ProdutoCarrinho): void {
    // Cria uma nova lista sem o produto que foi removido
    this.produtos = this.produtos.filter((item) => item !== produto);

    // Salva a nova lista
    this.salvarCarrinho();
  }

  // =========================================================
  // CALCULAR TOTAL DOS PRODUTOS
  // =========================================================

  getTotal(): number {
    // Soma o preço de cada produto multiplicado pela quantidade
    return this.produtos.reduce((total, produto) => total + produto.preco * produto.quantidade, 0);
  }

  // =========================================================
  // LIMPAR CARRINHO
  // =========================================================

  limparCarrinho(): void {
    // Esvazia a lista de produtos
    this.produtos = [];

    // Zera o desconto e o cupom
    this.desconto = 0;
    this.cupom = '';

    // Atualiza o localStorage
    this.salvarCarrinho();
  }

  // =========================================================
  // DEFINIR DESCONTO
  // =========================================================

  // "cupom" é o código aplicado (ex.: AROMA10). É opcional
  // para continuar funcionando como antes.
  definirDesconto(desconto: number, cupom: string = ''): void {
    // Guarda o valor do desconto
    this.desconto = desconto;

    // Guarda o código do cupom, sem espaços e em maiúsculas
    this.cupom = cupom.trim().toUpperCase();
  }

  // =========================================================
  // PEGAR DESCONTO
  // =========================================================

  getDesconto(): number {
    // Se tem cupom, calcula de novo em cima do total atual
    // (assim o valor sempre bate com o do servidor)
    if (this.cupom) {
      return calcularDescontoCupom(this.cupom, this.getTotal());
    }

    // Retorna o desconto atual
    return this.desconto;
  }

  // =========================================================
  // PEGAR CUPOM
  // =========================================================

  getCupom(): string {
    // Retorna o código do cupom aplicado (vazio se não tem)
    return this.cupom;
  }

  // =========================================================
  // SALVAR CARRINHO
  // =========================================================

  private salvarCarrinho(): void {
    // Verifica se estamos no navegador
    if (typeof window === 'undefined') {
      return;
    }

    // Transforma a lista de produtos em texto
    // para poder guardar no localStorage
    const produtosString = JSON.stringify(this.produtos);

    // Guarda os produtos no navegador
    localStorage.setItem('carrinho', produtosString);
  }

  // =========================================================
  // CARREGAR CARRINHO
  // =========================================================

  private carregarCarrinho(): void {
    // Verifica se estamos no navegador
    if (typeof window === 'undefined') {
      return;
    }

    // Procura no navegador se existe um carrinho salvo
    const produtosSalvos = localStorage.getItem('carrinho');

    // Se encontrou produtos salvos...
    if (produtosSalvos) {
      try {
        // Converte o texto salvo novamente para uma lista
        const dados: ProdutoCarrinho[] = JSON.parse(produtosSalvos);
        if (!Array.isArray(dados)) return;

        this.produtos = dados
          .filter((produto) => produto && typeof produto.nome === 'string' && Number.isFinite(produto.preco))
          .map((produto) => ({
            ...produto,
            quantidade: Number.isInteger(produto.quantidade) && produto.quantidade > 0
              ? produto.quantidade
              : 1,
          }));
      } catch (erro) {
        // Caso o conteúdo esteja corrompido,
        // começa com o carrinho vazio
        this.produtos = [];
      }
    }
  }
}
