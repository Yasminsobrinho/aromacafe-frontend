
import { Injectable } from '@angular/core';

// Identifica se o produto é uma comida ou uma bebida.
export type TipoProduto = 'food' | 'drink';

// Define as informações de cada produto armazenado no carrinho.
export interface ProdutoCarrinho {
  id?: string;
  tipo?: TipoProduto;
  nome: string;
  descricao: string;
  preco: number;
  imagem: string;
  quantidade: number;
}

// Produto recebido de outras telas antes de entrar no carrinho.
// A quantidade é opcional porque será definida automaticamente.
export type NovoProdutoCarrinho = Omit<ProdutoCarrinho, 'quantidade'> & {
  quantidade?: number;
};

@Injectable({
  providedIn: 'root',
})
export class CarrinhoService {
  private produtos: ProdutoCarrinho[] = [];
  private desconto: number = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      this.carregarCarrinho();
    }
  }

  // Adiciona um produto ao carrinho.
  adicionarProduto(produto: NovoProdutoCarrinho): void {
    const quantidade = produto.quantidade ?? 1;

    // Verifica se o produto já existe no carrinho.
    const produtoExistente = this.produtos.find(
      (item) =>
        item.id === produto.id &&
        item.tipo === produto.tipo &&
        item.nome === produto.nome,
    );

    // Se já existir, aumenta sua quantidade.
    if (produtoExistente) {
      produtoExistente.quantidade += quantidade;
      this.salvarCarrinho();
      return;
    }

    // Cria um novo produto com quantidade inicial.
    const novoProduto: ProdutoCarrinho = {
      id: produto.id,
      tipo: produto.tipo,
      nome: produto.nome,
      descricao: produto.descricao,
      preco: produto.preco,
      imagem: produto.imagem,
      quantidade,
    };

    this.produtos.push(novoProduto);
    this.salvarCarrinho();
  }

  // Retorna todos os produtos do carrinho.
  getProdutos(): ProdutoCarrinho[] {
    return this.produtos;
  }

  // Aumenta a quantidade de um produto.
  aumentarQuantidade(produto: ProdutoCarrinho): void {
    produto.quantidade++;
    this.salvarCarrinho();
  }

  // Diminui a quantidade de um produto.
  diminuirQuantidade(produto: ProdutoCarrinho): void {
    if (produto.quantidade > 1) {
      produto.quantidade--;
      this.salvarCarrinho();
    }
  }

  // Remove um produto do carrinho.
  removerProduto(produto: ProdutoCarrinho): void {
    this.produtos = this.produtos.filter((item) => item !== produto);
    this.salvarCarrinho();
  }

  // Calcula o valor total dos produtos.
  getTotal(): number {
    return this.produtos.reduce(
      (total, produto) => total + produto.preco * produto.quantidade,
      0,
    );
  }

  // Limpa todos os produtos do carrinho.
  limparCarrinho(): void {
    this.produtos = [];
    this.desconto = 0;
    this.salvarCarrinho();
  }

  // Define o desconto do carrinho.
  definirDesconto(desconto: number): void {
    this.desconto = desconto;
  }

  // Retorna o desconto atual.
  getDesconto(): number {
    return this.desconto;
  }

  // Salva os produtos no armazenamento local.
  private salvarCarrinho(): void {
    if (typeof window === 'undefined') {
      return;
    }

    localStorage.setItem('carrinho', JSON.stringify(this.produtos));
  }

  // Recupera os produtos salvos anteriormente.
  private carregarCarrinho(): void {
    if (typeof window === 'undefined') {
      return;
    }

    const produtosSalvos = localStorage.getItem('carrinho');

    if (produtosSalvos) {
      try {
        const dados: ProdutoCarrinho[] = JSON.parse(produtosSalvos);

        this.produtos = Array.isArray(dados)
          ? dados.filter(
              (produto) =>
                produto &&
                typeof produto.nome === 'string' &&
                typeof produto.preco === 'number',
            ).map((produto) => ({
              ...produto,
              quantidade:
                Number.isInteger(produto.quantidade) && produto.quantidade > 0
                  ? produto.quantidade
                  : 1,
            }))
          : [];
      } catch {
        this.produtos = [];
      }
    }
  }
}
