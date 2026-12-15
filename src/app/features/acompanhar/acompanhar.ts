import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { INTERVALO_ACOMPANHAMENTO_MS, type StatusPagamento } from '../../core/services/pedidos-api.service';
import { PedidoEmAcompanhamento } from '../../core/services/pedido-em-acompanhamento';
import { Menu } from '../home/home/pginicial/menu/menu';
import { SuportePainelService } from '../../shared/suporte/suporte-painel.service';

interface EventoPedido {
  status: string;
  label: string;
  nota: string | null;
  em: string;
}

interface ItemAcompanhamento {
  nome: string;
  quantidade: number;
  preco: number;
}

// Resposta de GET /api/pedidos/acompanhar/:codigo
interface Acompanhamento {
  codigo: string;
  numero: number;
  cliente: string;
  dadosCliente?: {
    nome: string;
    endereco?: string;
    numero?: string;
    complemento?: string;
    bairro?: string;
    cep?: string;
  };
  receberWhatsApp?: boolean;
  tipoEntrega: 'entrega' | 'retirada';
  status: string;
  statusLabel: string;
  statusPagamento: StatusPagamento;
  podeCancelar?: boolean;
  cancelamentoPendente?: boolean;
  formaPagamento?: string;
  tipoCartao?: 'credito' | 'debito' | null;
  previsaoEm: string | null;
  eventos: EventoPedido[];
  itens: ItemAcompanhamento[];
  subtotal: number;
  desconto: number;
  taxaEntrega: number;
  total: number;
}

type EstadoEtapa = 'feita' | 'atual' | 'pendente';

const STATUS_FINAIS = ['entregue', 'cancelado'];

@Component({
  selector: 'app-acompanhar',
  imports: [Menu, RouterLink],
  templateUrl: './acompanhar.html',
  styleUrl: './acompanhar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Acompanhar implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly pedidoEmAcompanhamento = inject(PedidoEmAcompanhamento);
  readonly suportePainel = inject(SuportePainelService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly noNavegador = isPlatformBrowser(inject(PLATFORM_ID));

  readonly codigo = this.route.snapshot.paramMap.get('codigo');
  private readonly urlPedido = `/api/pedidos/acompanhar/${encodeURIComponent(this.codigo ?? '')}`;

  readonly pedido = signal<Acompanhamento | null>(null);
  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly receberWhatsApp = signal(false);
  readonly salvandoPreferencia = signal(false);
  readonly mensagemPreferencia = signal('');
  readonly erroPreferencia = signal(false);
  readonly confirmandoCancelamento = signal(false);
  readonly cancelando = signal(false);
  readonly erroCancelamento = signal('');

  readonly encerrado = computed(() => {
    const p = this.pedido();
    return !!p && STATUS_FINAIS.includes(p.status);
  });

  readonly rotuloFinal = computed(() =>
    this.pedido()?.tipoEntrega === 'retirada' ? 'Retirado' : 'Entregue',
  );

  readonly situacao = computed(() => {
    const p = this.pedido();
    if (p?.status === 'aguardando_pagamento') {
      if (p.statusPagamento === 'recusado') return 'Pagamento recusado';
      if (p.statusPagamento === 'cancelado') return 'Pagamento cancelado ou expirado';
    }
    if (p?.status === 'entregue') return this.rotuloFinal();
    return p?.statusLabel ?? '';
  });

  readonly mensagemPedido = computed(() => {
    const p = this.pedido();
    if (!p) return '';

    switch (p.status) {
      case 'aguardando_pagamento':
        return p.statusPagamento === 'pendente'
          ? 'estamos aguardando a confirmação do pagamento.'
          : 'seu pedido ainda aguarda um pagamento confirmado.';
      case 'recebido':
        return 'recebemos seu pedido.';
      case 'preparando':
        return 'já estamos preparando tudo com carinho.';
      case 'pronto':
        return p.tipoEntrega === 'retirada'
          ? 'seu pedido está pronto para retirada.'
          : 'seu pedido está pronto e aguarda a saída para entrega.';
      case 'saiu_para_entrega':
        return 'seu pedido está a caminho.';
      case 'entregue':
        return p.tipoEntrega === 'retirada' ? 'seu pedido foi retirado na loja.' : 'seu pedido foi entregue.';
      case 'cancelado':
        return 'seu pedido foi cancelado.';
      default:
        return '';
    }
  });

  readonly descricaoPagamento = computed(() => {
    const p = this.pedido();
    if (!p) return '';
    if (p.status === 'cancelado' && p.statusPagamento === 'cancelado') return 'Nenhuma cobrança realizada';

    if (p.formaPagamento === 'Dinheiro') {
      return p.tipoEntrega === 'retirada' ? 'Em dinheiro na retirada' : 'Em dinheiro na entrega';
    }

    const situacoes = {
      aprovado: 'Confirmado pelo Mercado Pago',
      pendente: 'Aguardando confirmação',
      recusado: 'Pagamento recusado',
      cancelado: 'Pagamento cancelado ou expirado',
      estornado: 'Estorno confirmado pelo Mercado Pago',
    };
    return situacoes[p.statusPagamento];
  });

  readonly formaDePagamento = computed(() => {
    const p = this.pedido();
    if (p?.formaPagamento === 'Cartão') {
      if (p.tipoCartao === 'credito') return 'Cartão de crédito';
      if (p.tipoCartao === 'debito') return 'Cartão de débito';
    }
    return p?.formaPagamento;
  });

  // A linha do tempo combina as próximas etapas com as datas já registradas.
  readonly etapas = computed(() => {
    const p = this.pedido();
    if (!p) return [];
    if (p.status === 'cancelado') {
      return p.eventos.map((evento) => ({
        ...evento,
        estado: (evento.status === 'cancelado' ? 'atual' : 'feita') as EstadoEtapa,
      }));
    }

    const entrega = p.tipoEntrega === 'entrega';
    const lista = [
      { status: 'recebido', label: 'Pedido recebido' },
      { status: 'preparando', label: 'Em preparo' },
      { status: 'pronto', label: entrega ? 'Pronto' : 'Pronto para retirada' },
      ...(entrega ? [{ status: 'saiu_para_entrega', label: 'Saiu para entrega' }] : []),
      { status: 'entregue', label: this.rotuloFinal() },
    ];
    const porStatus = new Map(p.eventos.map((evento) => [evento.status, evento]));
    const atual = lista.findIndex((e) => e.status === p.status);
    return lista.map((e, i) => {
      let estado: EstadoEtapa = 'pendente';
      if (p.status === 'entregue' || i < atual) estado = 'feita';
      else if (i === atual) estado = 'atual';
      const evento = porStatus.get(e.status);
      return { ...e, estado, em: evento?.em, nota: evento?.nota };
    });
  });

  ngOnInit(): void {
    // Só busca no navegador (no servidor do SSR não há como resolver /api)
    if (!this.codigo || !this.noNavegador) return;

    this.carregar(true);
    const timer = setInterval(() => {
      if (!this.encerrado() && !this.erro() && !this.cancelando()) this.carregar(false);
    }, INTERVALO_ACOMPANHAMENTO_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  private carregar(primeiraVez: boolean): void {
    if (primeiraVez) this.carregando.set(true);
    const chave = this.codigo && this.pedidoEmAcompanhamento.chaveDoResumo(this.codigo);

    this.http
      .get<Acompanhamento>(this.urlPedido, {
        headers: chave ? { 'X-Chave-Resumo': chave } : undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          if (this.pedido()?.status === 'cancelado' && p.status !== 'cancelado') return;
          if (primeiraVez) this.receberWhatsApp.set(p.receberWhatsApp === true);
          this.pedido.set(p);
          this.erro.set(null);
          this.carregando.set(false);
        },
        error: (e: HttpErrorResponse) => {
          this.carregando.set(false);
          // numa atualização automática que falhou, mantém o que já está na tela
          if (!primeiraVez && this.pedido()) return;
          this.erro.set(
            e.status === 404
              ? 'Não encontramos esse pedido. Confira o código e tente de novo.'
              : 'Não foi possível carregar agora. Tente novamente em instantes.',
          );
        },
      });
  }

  abrirCancelamento(): void {
    this.erroCancelamento.set('');
    this.confirmandoCancelamento.set(true);
  }

  cancelarPedido(): void {
    if (!this.pedido()?.podeCancelar || this.cancelando() || !this.codigo) return;
    const chave = this.pedidoEmAcompanhamento.chaveDoResumo(this.codigo);
    if (!chave) return;

    this.cancelando.set(true);
    this.erroCancelamento.set('');
    this.http.patch<Acompanhamento>(`${this.urlPedido}/cancelar`, {}, {
      headers: { 'X-Chave-Resumo': chave },
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (pedido) => {
        this.pedido.set(pedido);
        this.cancelando.set(false);
        this.confirmandoCancelamento.set(false);
      },
      error: (erro: HttpErrorResponse) => {
        this.cancelando.set(false);
        this.erroCancelamento.set(typeof erro.error?.message === 'string'
          ? erro.error.message
          : 'Não foi possível confirmar o cancelamento. Tente novamente ou fale com a loja.');
        this.carregar(false);
      },
    });
  }

  salvarPreferencia(receberWhatsApp: boolean): void {
    if (!this.pedido() || this.salvandoPreferencia()) return;

    const anterior = this.receberWhatsApp();
    this.receberWhatsApp.set(receberWhatsApp);
    this.salvandoPreferencia.set(true);
    this.mensagemPreferencia.set('');
    this.erroPreferencia.set(false);

    this.http
      .patch<{ receberWhatsApp: boolean }>(`${this.urlPedido}/whatsapp`, { receberWhatsApp })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preferencia) => {
          this.receberWhatsApp.set(preferencia.receberWhatsApp);
          this.mensagemPreferencia.set('Preferência salva.');
          this.salvandoPreferencia.set(false);
        },
        error: () => {
          this.receberWhatsApp.set(anterior);
          this.mensagemPreferencia.set('Não foi possível salvar. Tente novamente.');
          this.erroPreferencia.set(true);
          this.salvandoPreferencia.set(false);
        },
      });
  }

  buscar(valor: string): void {
    const codigo = valor.trim().toUpperCase();
    if (codigo) void this.router.navigate(['/acompanhar', codigo]);
  }

  brl(valor: number): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
  }

  hora(iso: string): string {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
}
