
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import {
  CarrinhoService,
  ProdutoCarrinho
} from '../carrinho/carrinho/carrinho.service';

import { CepService } from '../../core/services/cep.service';
import { AuthService } from '../../core/services/auth.service';

interface RespostaPedido {
  id: string;
  numero: number;
  total: number;
  desconto: number;
  status: string;
  createdAt: string;
}

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './checkout.html',
  styleUrl: './checkout.css'
})
export class Checkout {
  constructor(
    private carrinhoService: CarrinhoService,
    private cepService: CepService,
    private http: HttpClient,
    private authService: AuthService
  ) {}

  enviando = false;

  get produtos(): ProdutoCarrinho[] {
    return this.carrinhoService.getProdutos();
  }

  // DADOS DO CLIENTE
  nome = '';
  email = '';
  telefone = '';
  cep = '';
  endereco = '';
  numero = '';
  bairro = '';
  complemento = '';

  // PAGAMENTO
  formaPagamento = '';
  tipoCartao = '';

  // DADOS DO CARTÃO
  numeroCartao = '';
  nomeCartao = '';
  validadeCartao = '';
  cvvCartao = '';

  // TROCO
  precisaTroco: boolean | null = null;
  valorTroco = 0;

  // MENSAGENS
  mensagemErro = '';

  // DESCONTO
  get desconto(): number {
    return this.carrinhoService.getDesconto();
  }

  // SUBTOTAL
  get subtotal(): number {
    return this.produtos.reduce(
      (soma, produto) =>
        soma + produto.preco * produto.quantidade,
      0
    );
  }

  // TOTAL
  get total(): number {
    return Math.max(0, this.subtotal - this.desconto);
  }

  // CONFIRMAÇÃO
  pedidoFinalizado = false;
  numeroPedido = 0;
  totalPedido = 0;
  descontoPedido = 0;

  // BUSCAR CEP
  buscarCep(): void {
    const cepLimpo = this.cep.replace(/\D/g, '');

    if (!cepLimpo) {
      return;
    }

    if (cepLimpo.length !== 8) {
      this.mensagemErro = 'Digite um CEP válido com 8 números.';
      return;
    }

    this.mensagemErro = '';

    this.cepService.buscarCep(cepLimpo).subscribe({
      next: (dados) => {
        if (dados.erro) {
          this.mensagemErro =
            'CEP não encontrado. Confira o número digitado.';
          return;
        }

        this.endereco = dados.logradouro || '';
        this.bairro = dados.bairro || '';
        this.mensagemErro = '';
      },
      error: () => {
        this.mensagemErro =
          'Não foi possível consultar o CEP. Tente novamente.';
      }
    });
  }

  // FORMATAR CARTÃO
  formatarCartao(): void {
    const numeros = this.numeroCartao
      .replace(/\D/g, '')
      .slice(0, 16);

    this.numeroCartao = numeros.replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  // FORMATAR VALIDADE
  formatarValidade(): void {
    const numeros = this.validadeCartao
      .replace(/\D/g, '')
      .slice(0, 4);

    this.validadeCartao = numeros.length > 2
      ? numeros.slice(0, 2) + '/' + numeros.slice(2)
      : numeros;
  }

  // FORMATAR CVV
  formatarCVV(): void {
    this.cvvCartao = this.cvvCartao
      .replace(/\D/g, '')
      .slice(0, 4);
  }

  // COPIAR PIX
  copiarPix(): void {
    if (!navigator.clipboard) {
      this.mensagemErro =
        'Seu navegador não permite copiar automaticamente.';
      return;
    }

    navigator.clipboard.writeText('aromacafe@gmail.com')
      .then(() => alert('Chave Pix copiada!'))
      .catch(() => {
        this.mensagemErro = 'Não foi possível copiar a chave Pix.';
      });
  }

  // VALIDAR VALIDADE DO CARTÃO
  private validadeCartaoValida(): boolean {
    if (!/^\d{2}\/\d{2}$/.test(this.validadeCartao)) {
      return false;
    }

    const [mes, ano] = this.validadeCartao.split('/').map(Number);

    if (mes < 1 || mes > 12) {
      return false;
    }

    const agora = new Date();
    const anoAtual = agora.getFullYear() % 100;
    const mesAtual = agora.getMonth() + 1;

    return ano > anoAtual ||
      (ano === anoAtual && mes >= mesAtual);
  }

  // FINALIZAR PEDIDO
  async finalizarPedido(): Promise<void> {
    if (this.enviando || this.pedidoFinalizado) {
      return;
    }

    this.mensagemErro = '';

    // CARRINHO
    if (this.produtos.length === 0) {
      this.mensagemErro = 'Seu carrinho está vazio!';
      return;
    }

    // NOME
    if (this.nome.trim().length < 3) {
      this.mensagemErro = 'Digite um nome válido.';
      return;
    }

    // EMAIL
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      this.email.trim()
    );

    if (!emailValido) {
      this.mensagemErro = 'Informe um e-mail válido.';
      return;
    }

    // TELEFONE
    const telefoneLimpo = this.telefone.replace(/\D/g, '');

    if (telefoneLimpo.length < 10 || telefoneLimpo.length > 11) {
      this.mensagemErro = 'Informe um telefone válido com DDD.';
      return;
    }

    // CEP
    const cepLimpo = this.cep.replace(/\D/g, '');

    if (cepLimpo && cepLimpo.length !== 8) {
      this.mensagemErro = 'Digite um CEP válido.';
      return;
    }

    // ENDEREÇO
    if (this.endereco.trim().length < 3) {
      this.mensagemErro = 'Digite um endereço válido.';
      return;
    }

    // NÚMERO
    if (!this.numero.trim()) {
      this.mensagemErro = 'Digite o número do endereço.';
      return;
    }

    // BAIRRO
    if (this.bairro.trim().length < 3) {
      this.mensagemErro = 'Digite um bairro válido.';
      return;
    }

    // PAGAMENTO
    if (!this.formaPagamento) {
      this.mensagemErro = 'Escolha uma forma de pagamento.';
      return;
    }

    // VALIDAÇÃO DO CARTÃO
    if (this.formaPagamento === 'Cartão') {
      if (!this.tipoCartao) {
        this.mensagemErro = 'Escolha crédito ou débito.';
        return;
      }

      if (this.nomeCartao.trim().length < 3) {
        this.mensagemErro = 'Informe o nome impresso no cartão.';
        return;
      }

      if (this.numeroCartao.replace(/\D/g, '').length !== 16) {
        this.mensagemErro =
          'Informe um número de cartão com 16 dígitos.';
        return;
      }

      if (!this.validadeCartaoValida()) {
        this.mensagemErro = 'Informe uma validade de cartão válida.';
        return;
      }

      if (!/^\d{3,4}$/.test(this.cvvCartao)) {
        this.mensagemErro = 'Informe um CVV válido.';
        return;
      }
    }

    // TROCO
    if (
      this.formaPagamento === 'Dinheiro' &&
      this.precisaTroco === null
    ) {
      this.mensagemErro = 'Informe se precisa de troco.';
      return;
    }

    if (
      this.formaPagamento === 'Dinheiro' &&
      this.precisaTroco === true &&
      (
        !Number.isFinite(this.valorTroco) ||
        this.valorTroco <= this.total
      )
    ) {
      this.mensagemErro =
        'O valor para o troco deve ser maior que o total do pedido.';
      return;
    }

    // VERIFICAR TOKEN
    const token = this.authService.getToken();

    if (!token) {
      this.mensagemErro =
        'Sua sessão expirou. Faça login novamente.';
      return;
    }

    // VALIDAR PRODUTOS
    const itensInvalidos = this.produtos.some((produto) =>
      !produto.id ||
      !/^[a-fA-F0-9]{24}$/.test(produto.id) ||
      !['food', 'drink'].includes(produto.tipo || '') ||
      !Number.isInteger(produto.quantidade) ||
      produto.quantidade < 1
    );

    if (itensInvalidos) {
      this.mensagemErro =
        'Um ou mais produtos não possuem identificação válida no banco de dados. Atualize o cardápio e adicione os produtos novamente.';
      return;
    }

    // MONTAR OS ITENS
    const itens = this.produtos.map((produto) => ({
      produtoId: produto.id!,
      tipo: produto.tipo!,
      quantidade: produto.quantidade
    }));

    // MONTAR OS DADOS DO PEDIDO
    const pedido = {
      nome: this.nome.trim(),
      email: this.email.trim(),
      telefone: telefoneLimpo,
      cep: cepLimpo || undefined,
      endereco: this.endereco.trim(),
      numero: this.numero.trim(),
      bairro: this.bairro.trim(),
      complemento: this.complemento.trim() || undefined,
      formaPagamento: this.formaPagamento,
      tipoCartao:
        this.formaPagamento === 'Cartão'
          ? this.tipoCartao
          : undefined,
      valorTroco:
        this.formaPagamento === 'Dinheiro' &&
        this.precisaTroco === true
          ? Number(this.valorTroco)
          : undefined,
      itens
    };

    // ENVIAR AO BACKEND
    this.enviando = true;

    try {
      const resposta = await firstValueFrom(
        this.http.post<RespostaPedido>(
          '/api/orders',
          pedido,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        )
      );

      // GUARDAR A RESPOSTA REAL DO SERVIDOR
      this.numeroPedido = resposta.numero;
      this.totalPedido = resposta.total;
      this.descontoPedido = resposta.desconto;

      // CONFIRMAR SOMENTE APÓS SUCESSO
      this.pedidoFinalizado = true;

      // LIMPAR CARRINHO APÓS SALVAR
      this.carrinhoService.limparCarrinho();

      // LIMPAR DADOS SENSÍVEIS DO FORMULÁRIO
      this.numeroCartao = '';
      this.nomeCartao = '';
      this.validadeCartao = '';
      this.cvvCartao = '';

    } catch (erro) {
      console.error('Erro ao criar pedido:', erro);

      if (erro instanceof HttpErrorResponse) {
        if (erro.status === 401) {
          this.mensagemErro =
            'Sua sessão expirou ou não é válida. Faça login novamente.';
        } else if (erro.status === 400) {
          this.mensagemErro =
            erro.error?.message ||
            'Os dados do pedido são inválidos. Confira os campos e produtos.';
        } else if (erro.status === 404) {
          this.mensagemErro =
            'Um dos produtos não foi encontrado no cardápio. Atualize o carrinho.';
        } else {
          this.mensagemErro =
            erro.error?.message ||
            'Não foi possível registrar o pedido. Tente novamente.';
        }
      } else {
        this.mensagemErro =
          'Não foi possível conectar ao servidor.';
      }

    } finally {
      this.enviando = false;
    }
  }
}
