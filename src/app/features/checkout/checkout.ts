import { Component, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Subscription, timer, exhaustMap, catchError, EMPTY } from 'rxjs';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MercadoPagoService } from '../../core/services/mercado-pago';
import { PedidoEmAcompanhamento } from '../../core/services/pedido-em-acompanhamento';

import { CarrinhoService, ProdutoCarrinho } from '../carrinho/carrinho/carrinho.service';

import { CepService } from '../../core/services/cep.service';

import {
  CotacaoEntrega,
  NovoPedido,
  PedidosApiService,
  RespostaPagamento,
} from '../../core/services/pedidos-api.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './checkout.html',
  // checkout-extra.css tem só o visual das partes novas (entrega/retirada e frete)
  styleUrls: ['./checkout.css', './checkout-extra.css'],
})
export class Checkout implements OnDestroy {
  constructor(
    private carrinhoService: CarrinhoService,
    private cepService: CepService,
    private pedidosApi: PedidosApiService,
    private mercadoPago: MercadoPagoService,
    private cdr: ChangeDetectorRef,
    private pedidoEmAcompanhamento: PedidoEmAcompanhamento,
  ) {}

  // PRODUTOS DO CARRINHO
  get produtos(): ProdutoCarrinho[] {
    return this.carrinhoService.getProdutos();
  }

  // ENTREGA OU RETIRADA
  tipoEntrega: 'entrega' | 'retirada' = 'entrega';

  // SELECIONAR FORMA DE PAGAMENTO
  async aoSelecionarPagamento(forma: string): Promise<void> {
    this.formaPagamento = forma;
    this.mensagemErro = '';

    if (forma !== 'Cartão') {
      if (this.brickController) {
        await this.brickController.unmount();
        this.brickController = undefined;
      }

      return;
    }
  }

  // CARREGAR FORMULÁRIO DO MERCADO PAGO

  async montarBrick(total: number): Promise<void> {
    try {
      if (this.brickController) {
        await this.brickController.unmount();
        this.brickController = undefined;
      }

      const mp = await this.mercadoPago.carregar();
      const bricksBuilder = mp.bricks();

      this.brickController = await bricksBuilder.create(
        'cardPayment',
        'cardPaymentBrick_container',
        {
          initialization: {
            amount: total,
            payer: {
              email: this.email.trim(),
            },
          },

          callbacks: {
            onReady: () => {
              this.mensagemErro = '';
              this.cdr.markForCheck();
            },

            onSubmit: async (
              formData: { token: string; payment_method_id: string; payment_type_id?: string; installments: number },
              additionalData?: { bin?: string },
            ) => {
              if (this.pagamentoEmProcessamento || this.componenteDestruido) {
                throw new Error('Pagamento já solicitado.');
              }
              this.pagamentoEmProcessamento = true;
              let tipo = formData.payment_type_id;
              try {
                if (!tipo && additionalData?.bin) {
                  const meios = await mp.getPaymentMethods({ bin: additionalData.bin });
                  tipo = meios.results?.find(
                    (meio: { id: string }) => meio.id === formData.payment_method_id,
                  )?.payment_type_id;
                }
                if (tipo !== 'credit_card' && tipo !== 'debit_card') {
                  throw new Error('Não foi possível identificar o tipo de cartão.');
                }
              } catch {
                this.mensagemErro = 'Não foi possível identificar o tipo de cartão. Confira os dados e tente novamente.';
                throw new Error(this.mensagemErro);
              } finally {
                this.pagamentoEmProcessamento = false;
                this.cdr.markForCheck();
              }
              return new Promise<void>((resolve, reject) => {
                if (
                  this.pagamentoEmProcessamento ||
                  this.respostaPagamento ||
                  this.aguardandoConfirmacao ||
                  this.pagamentoRecusado ||
                  this.preparandoNovaTentativa ||
                  this.pedidoFinalizado ||
                  this.componenteDestruido
                ) {
                  reject(new Error('Pagamento já solicitado.'));
                  return;
                }

                this.pagamentoEmProcessamento = true;
                this.mensagemErro = '';
                this.cdr.markForCheck();

                this.pedidosApi
                  .criarPagamento({
                    numeroPedido: this.numeroPedido,
                    codigoAcompanhamento: this.codigoAcompanhamento,
                    token: formData.token,
                    paymentMethodId: formData.payment_method_id,
                    paymentTypeId: tipo,
                    tentativaAnterior: this.tentativaAnterior,
                    installments: formData.installments,
                  })
                  .subscribe({
                    next: (resposta) => {
                      this.pagamentoEmProcessamento = false;
                      this.respostaPagamento = resposta;

                      this.iniciarConsultaPagamento();
                      this.cdr.markForCheck();

                      resolve();
                    },

                    error: (erro: HttpErrorResponse) => {
                      this.pagamentoEmProcessamento = false;

                      if (erro.status === 0 || erro.status === 409 || erro.status >= 500) {
                        this.mensagemErro =
                          'Não foi possível confirmar o resultado do pagamento. Aguarde a verificação antes de tentar novamente.';

                        this.iniciarConsultaPagamento();
                      } else {
                        this.mensagemErro = this.mensagemDoServidor(erro);
                      }

                      this.cdr.markForCheck();
                      reject(erro);
                    },
                  });
              });
            },

            onError: () => {
              this.mensagemErro ||= 'Não foi possível carregar ou enviar o formulário de cartão.';
              this.cdr.markForCheck();
            },
          },
        },
      );
    } catch {
      this.pagamentoEmProcessamento = false;
      this.mensagemErro = 'Erro ao carregar o Mercado Pago. Tente novamente.';
      this.cdr.markForCheck();
    }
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

  // TROCO
  precisaTroco: boolean | null = null;
  valorTroco = 0;

  // MENSAGEM DE ERRO
  mensagemErro = '';

  // FRETE (resposta do servidor)
  cotacao: CotacaoEntrega | null = null;
  cotando = false;

  // Conta as consultas de frete para ignorar respostas atrasadas
  private consultaFrete = 0;

  // ENVIANDO O PEDIDO
  enviando = false;

  // CONTROLE DO PAGAMENTO
  pedidoCriado = false;
  pagamentoEmProcessamento = false;
  respostaPagamento: RespostaPagamento | null = null;
  pedidoCancelado = false;
  aguardandoConfirmacao = false;
  pagamentoRecusado = false;
  preparandoNovaTentativa = false;

  private brickController: any;
  private consultaPagamento?: Subscription;
  private componenteDestruido = false;

  // DESCONTO
  get desconto(): number {
    return this.carrinhoService.getDesconto();
  }

  // SUBTOTAL
  get subtotal(): number {
    return this.produtos.reduce((soma, produto) => soma + produto.preco * produto.quantidade, 0);
  }

  // PRODUTOS MENOS O DESCONTO (base do frete grátis e do pedido mínimo)
  get subtotalComDesconto(): number {
    return Math.max(0, this.subtotal - this.desconto);
  }

  // TAXA DE ENTREGA (0 na retirada, com frete grátis ou sem região confirmada)
  get taxaEntrega(): number {
    if (this.tipoEntrega === 'entrega' && this.cotacao?.atendida) {
      return this.cotacao.taxa;
    }

    return 0;
  }

  // TOTAL
  get total(): number {
    return Math.round((this.subtotalComDesconto + this.taxaEntrega) * 100) / 100;
  }

  // CONFIRMAÇÃO (valores que vieram do servidor)
  pedidoFinalizado = false;
  numeroPedido = 0;
  totalPedido = 0;
  descontoPedido = 0;
  taxaEntregaPedido = 0;
  previsaoPedido: number | null = null;
  codigoAcompanhamento = '';
  private tentativaAnterior?: number;
  tipoEntregaPedido: 'entrega' | 'retirada' = 'entrega';

  // TROCAR ENTREGA / RETIRADA
  trocarTipoEntrega(tipo: 'entrega' | 'retirada'): void {
    this.tipoEntrega = tipo;
    this.mensagemErro = '';
    this.atualizarFrete();
  }

  // CALCULAR FRETE
  // Pergunta ao servidor se a região é atendida e quanto custa a entrega.
  atualizarFrete(): void {
    const consulta = ++this.consultaFrete;
    this.cotacao = null;
    this.cotando = false;
    if (this.tipoEntrega !== 'entrega') {
      return;
    }

    const cepLimpo = this.cep.replace(/\D/g, '');
    const bairro = this.bairro.trim();

    if (!/^\d{5}-?\d{3}$/.test(this.cep)) {
      return;
    }

    this.cotando = true;

    this.pedidosApi
      .cotarFrete({
        cep: cepLimpo,
        bairro: bairro || undefined,
        subtotal: this.subtotalComDesconto,
      })
      .subscribe({
        next: (cotacao) => {
          // Ignora respostas de consultas antigas
          if (consulta !== this.consultaFrete) {
            return;
          }

          this.cotacao = cotacao;
          this.cotando = false;
          this.cdr.markForCheck();
        },
        error: () => {
          if (consulta !== this.consultaFrete) {
            return;
          }

          this.cotacao = null;
          this.cotando = false;
          this.mensagemErro = 'Não foi possível calcular o frete agora. Tente novamente.';
          this.cdr.markForCheck();
        },
      });
  }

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
        if (this.tipoEntrega !== 'entrega' || this.cep.replace(/\D/g, '') !== cepLimpo) return;
        if (dados.erro) {
          this.mensagemErro = 'CEP não encontrado. Confira o número digitado.';
          this.cdr.markForCheck();
          return;
        }

        this.endereco = dados.logradouro || '';
        this.bairro = dados.bairro || '';
        this.mensagemErro = '';

        // Com o CEP e o bairro preenchidos, já calcula o frete
        this.atualizarFrete();
        this.cdr.markForCheck();
      },
      error: () => {
        if (this.tipoEntrega !== 'entrega' || this.cep.replace(/\D/g, '') !== cepLimpo) return;
        this.mensagemErro = 'Não foi possível consultar o CEP. Tente novamente.';

        // Mesmo sem o ViaCEP, o servidor consegue calcular pelo CEP
        this.atualizarFrete();
        this.cdr.markForCheck();
      },
    });
  }

  // COPIAR CHAVE PIX
  async copiarPix(): Promise<void> {
    const codigoPix = this.respostaPagamento?.pix?.qrCode;

    if (!codigoPix) {
      this.mensagemErro = 'Código Pix ainda não disponível.';
      return;
    }

    try {
      await navigator.clipboard.writeText(codigoPix);
      this.mensagemErro = '';
    } catch {
      this.mensagemErro = 'Não foi possível copiar o código Pix.';
    }
  }

  // TRANSFORMAR O ERRO DO SERVIDOR EM UMA MENSAGEM PARA O CLIENTE
  private mensagemDoServidor(erro: HttpErrorResponse): string {
    if (erro.status === 0) {
      return 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.';
    }

    if (erro.status === 404) {
      return 'Um dos itens do carrinho não está mais disponível. Remova-o e tente de novo.';
    }

    // Mensagens em português escritas pelo back (cupom, região, mínimo...)
    const mensagem = erro.error?.message;

    if (typeof mensagem === 'string' && erro.status < 500) {
      return mensagem;
    }

    if (erro.status < 500) {
      return 'Confira os dados informados e tente novamente.';
    }

    return 'Não foi possível finalizar o pedido agora. Tente novamente em instantes.';
  }

  // FINALIZAR PEDIDO
  finalizarPedido(): void {
    this.mensagemErro = '';

    if (this.enviando || this.pedidoCriado) {
      return;
    }

    const entrega = this.tipoEntrega === 'entrega';

    // CARRINHO
    if (this.produtos.length === 0) {
      this.mensagemErro = 'Seu carrinho está vazio!';
      return;
    }

    // ITENS PRECISAM TER ID E TIPO
    if (this.produtos.some((produto) => !produto.id || !produto.tipo)) {
      this.mensagemErro =
        'Alguns itens do seu carrinho estão desatualizados. Remova-os e adicione de novo pelo cardápio.';
      return;
    }

    // NOME
    if (this.nome.trim().length < 3) {
      this.mensagemErro = 'Digite um nome válido.';
      return;
    }

    // EMAIL
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim());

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

    if (entrega && !/^\d{5}-?\d{3}$/.test(this.cep)) {
      this.mensagemErro = 'Digite um CEP válido.';
      return;
    }

    // ENDEREÇO (só na entrega)
    if (entrega) {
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

      // FRETE
      if (this.cotando) {
        this.mensagemErro = 'Calculando o frete, tente de novo em um instante.';
        return;
      }

      if (!this.cotacao) {
        this.atualizarFrete();
        this.mensagemErro = 'Aguarde a confirmação do frete para finalizar.';
        return;
      }

      if (!this.cotacao.atendida) {
        this.mensagemErro = this.cotacao.motivo || 'Ainda não entregamos nessa região.';
        return;
      }

      if (!this.cotacao.podeFinalizar) {
        this.mensagemErro = this.cotacao.motivo || 'O pedido não atingiu o mínimo para entrega.';
        return;
      }
    }

    // PAGAMENTO
    if (!this.formaPagamento) {
      this.mensagemErro = 'Escolha uma forma de pagamento.';
      return;
    }

    // TROCO
    if (this.formaPagamento === 'Dinheiro' && this.precisaTroco === null) {
      this.mensagemErro = 'Informe se precisa de troco.';
      return;
    }

    if (
      this.formaPagamento === 'Dinheiro' &&
      this.precisaTroco === true &&
      (!Number.isFinite(this.valorTroco) || this.valorTroco <= this.total)
    ) {
      this.mensagemErro = 'O valor para o troco deve ser maior que o total do pedido.';
      return;
    }

    // MONTAR O PEDIDO QUE VAI PARA O SERVIDOR
    const cupom = this.carrinhoService.getCupom();

    const pedido: NovoPedido = {
      nome: this.nome.trim(),
      email: this.email.trim(),
      telefone: telefoneLimpo,
      tipoEntrega: this.tipoEntrega,
      cep: entrega ? cepLimpo : undefined,
      endereco: entrega ? this.endereco.trim() : undefined,
      numero: entrega ? this.numero.trim() : undefined,
      bairro: entrega ? this.bairro.trim() : undefined,
      complemento: entrega ? this.complemento.trim() || undefined : undefined,
      formaPagamento: this.formaPagamento,
      valorTroco:
        this.formaPagamento === 'Dinheiro' && this.precisaTroco === true
          ? this.valorTroco
          : undefined,
      cupom: cupom || undefined,
      itens: this.produtos.map((produto) => ({
        produtoId: produto.id as string,
        tipo: produto.tipo as 'food' | 'drink',
        quantidade: produto.quantidade,
      })),
    };

    this.enviando = true;

    this.pedidosApi.criarPedido(pedido).subscribe({
      next: (resposta) => {
        this.numeroPedido = resposta.numero;
        this.totalPedido = resposta.total;
        this.descontoPedido = resposta.desconto;
        this.taxaEntregaPedido = resposta.taxaEntrega;
        this.previsaoPedido = resposta.previsaoMinutos ?? null;
        this.codigoAcompanhamento = resposta.codigoAcompanhamento;
        this.pedidoEmAcompanhamento.registrar(resposta.codigoAcompanhamento, resposta.chaveResumo);
        this.tipoEntregaPedido = this.tipoEntrega;

        this.pedidoCriado = true;
        this.enviando = false;

        this.cdr.detectChanges();

        // PAGAMENTO COM CARTÃO
        if (pedido.formaPagamento === 'Cartão') {
          void this.montarBrick(resposta.total);
          return;
        }

        // PAGAMENTO VIA PIX
        if (pedido.formaPagamento === 'Pix') {
          this.gerarPagamentoPix();
          return;
        }

        // PAGAMENTO EM DINHEIRO
        this.pedidoFinalizado = true;
        this.carrinhoService.limparCarrinho();
        this.cdr.markForCheck();
      },

      error: (erro: HttpErrorResponse) => {
        this.enviando = false;
        this.mensagemErro = this.mensagemDoServidor(erro);
        this.cdr.markForCheck();
      },
    });
  }

  gerarPagamentoPix(): void {
    if (
      !this.pedidoCriado ||
      this.formaPagamento !== 'Pix' ||
      this.pagamentoEmProcessamento ||
      this.respostaPagamento?.pix?.qrCode ||
      this.pagamentoRecusado ||
      this.pedidoFinalizado ||
      this.componenteDestruido
    ) {
      return;
    }

    this.pagamentoEmProcessamento = true;
    this.mensagemErro = '';

    this.cdr.markForCheck();

    this.pedidosApi
      .criarPagamento({
        numeroPedido: this.numeroPedido,
        codigoAcompanhamento: this.codigoAcompanhamento,
        tentativaAnterior: this.tentativaAnterior,
      })
      .subscribe({
        next: (resposta) => {
          this.pagamentoEmProcessamento = false;
          this.respostaPagamento = resposta;

          this.iniciarConsultaPagamento();

          if (resposta.status === 'action_required' && !resposta.pix?.qrCode) {
            this.mensagemErro = 'O Mercado Pago não retornou o código Pix.';
          }

          this.cdr.markForCheck();
        },

        error: (erro: HttpErrorResponse) => {
          this.pagamentoEmProcessamento = false;

          if (erro.status === 0 || erro.status === 409 || erro.status >= 500) {
            this.mensagemErro =
              'Não foi possível confirmar a geração do Pix. Aguarde a verificação antes de tentar novamente.';

            this.iniciarConsultaPagamento();
          } else {
            this.mensagemErro = this.mensagemDoServidor(erro);
          }

          this.cdr.markForCheck();
        },
      });
  }

  // TENTAR PAGAMENTO NOVAMENTE
  async tentarPagamentoNovamente(): Promise<void> {
    if (
      !this.pedidoCriado ||
      !this.pagamentoRecusado ||
      this.pedidoFinalizado ||
      this.pagamentoEmProcessamento ||
      this.aguardandoConfirmacao ||
      this.preparandoNovaTentativa ||
      this.componenteDestruido
    ) {
      return;
    }

    this.preparandoNovaTentativa = true;
    this.mensagemErro = '';

    try {
      this.pararConsultaPagamento();

      this.respostaPagamento = null;
      this.pagamentoRecusado = false;
      this.tipoCartao = '';

      // NOVA TENTATIVA COM CARTÃO
      if (this.formaPagamento === 'Cartão') {
        await this.montarBrick(this.totalPedido);

        if (!this.brickController) {
          this.pagamentoRecusado = true;
        }

        return;
      }

      // NOVA TENTATIVA VIA PIX
      if (this.formaPagamento === 'Pix') {
        this.gerarPagamentoPix();
      }
    } catch {
      this.pagamentoRecusado = true;

      this.mensagemErro = 'Não foi possível preparar uma nova tentativa de pagamento.';
    } finally {
      this.preparandoNovaTentativa = false;
      this.cdr.markForCheck();
    }
  }

  // CONSULTAR AUTOMATICAMENTE O STATUS DO PAGAMENTO
  private iniciarConsultaPagamento(): void {
    if (
      this.componenteDestruido ||
      !this.codigoAcompanhamento ||
      this.pedidoFinalizado ||
      this.consultaPagamento
    ) {
      return;
    }

    this.aguardandoConfirmacao = true;

    this.consultaPagamento = timer(0, 5000)
      .pipe(
        exhaustMap(() =>
          this.pedidosApi
            .acompanharPagamento(this.codigoAcompanhamento)
            .pipe(catchError(() => EMPTY)),
        ),
      )
      .subscribe((resposta) => {
        if (resposta.status === 'cancelado') {
          this.pararConsultaPagamento();
          this.pedidoCancelado = true;
          this.pagamentoRecusado = false;
          this.respostaPagamento = null;
          this.mensagemErro = 'Este pedido foi cancelado. Confira os detalhes no acompanhamento.';
          this.cdr.markForCheck();
          return;
        }

        // PAGAMENTO APROVADO
        if (resposta.statusPagamento === 'aprovado') {
          this.pararConsultaPagamento();

          if (resposta.tipoCartao === 'credito') {
            this.tipoCartao = 'Crédito';
          } else if (resposta.tipoCartao === 'debito') {
            this.tipoCartao = 'Débito';
          }

          if (this.brickController) {
            void Promise.resolve()
              .then(() => this.brickController.unmount())
              .catch(() => {})
              .finally(() => {
                this.brickController = undefined;
              });
          }

          this.mensagemErro = '';
          this.pedidoFinalizado = true;
          this.carrinhoService.limparCarrinho();
          this.cdr.markForCheck();

          return;
        }

        // PAGAMENTO RECUSADO
        if (resposta.statusPagamento === 'recusado') {
          this.tentativaAnterior = resposta.tentativaPagamento;
          this.pararConsultaPagamento();

          this.pagamentoRecusado = true;

          this.mensagemErro = 'Seu pagamento foi recusado. Você pode tentar novamente.';
          this.cdr.markForCheck();

          return;
        }

        // PAGAMENTO CANCELADO
        if (resposta.statusPagamento === 'cancelado') {
          this.tentativaAnterior = resposta.tentativaPagamento;
          this.pararConsultaPagamento();
          this.pagamentoRecusado = true;

          this.mensagemErro =
            'Seu pagamento foi cancelado ou expirou. Você pode solicitar uma nova tentativa.';
          this.cdr.markForCheck();

          return;
        }
      });
  }

  // INTERROMPER AS CONSULTAS
  private pararConsultaPagamento(): void {
    this.consultaPagamento?.unsubscribe();
    this.consultaPagamento = undefined;
    this.aguardandoConfirmacao = false;
  }

  // LIMPAR RECURSOS AO SAIR DA PÁGINA
  ngOnDestroy(): void {
    this.componenteDestruido = true;
    this.pararConsultaPagamento();

    if (this.brickController) {
      const controller = this.brickController;
      this.brickController = undefined;

      void Promise.resolve()
        .then(() => controller.unmount())
        .catch(() => {});
    }
  }
}
