import { Location, formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, PRIMARY_OUTLET, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, exhaustMap, filter, of, switchMap, takeWhile, timer } from 'rxjs';
import { PedidoEmAcompanhamento } from '../../core/services/pedido-em-acompanhamento';
import {
  INTERVALO_ACOMPANHAMENTO_MS,
  PedidosApiService,
  ResumoAcompanhamento,
} from '../../core/services/pedidos-api.service';

@Component({
  selector: 'app-atalho-pedido',
  imports: [RouterLink],
  templateUrl: './atalho-pedido.html',
  styleUrl: './atalho-pedido.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AtalhoPedido {
  private readonly api = inject(PedidosApiService);
  private readonly acompanhamento = inject(PedidoEmAcompanhamento);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly naPaginaDeAcompanhamento = signal(this.ehPaginaDeAcompanhamento(this.router.url));
  private readonly prontoParaConsultar = signal(false);
  private readonly codigo = computed(() =>
    this.prontoParaConsultar() ? this.acompanhamento.codigo() : null,
  );
  private entregueAberto: string | null = null;

  private readonly resumo = toSignal(
    toObservable(this.codigo).pipe(
      switchMap((codigo) =>
        codigo
          ? timer(0, INTERVALO_ACOMPANHAMENTO_MS).pipe(
              exhaustMap(() =>
                this.api.acompanharPagamento(codigo).pipe(
                  catchError((erro: HttpErrorResponse) => {
                    if (erro.status === 404) this.acompanhamento.dispensar(codigo);
                    return EMPTY;
                  }),
                ),
              ),
              takeWhile(
                (pedido) => pedido.status !== 'entregue' && pedido.status !== 'cancelado',
                true,
              ),
            )
          : of(null),
      ),
    ),
  );

  readonly atalho = computed(() => {
    if (this.naPaginaDeAcompanhamento()) return null;
    const pedido = this.resumo();
    return pedido && pedido.codigo === this.codigo() ? apresentar(pedido) : null;
  });

  constructor() {
    afterNextRender(() => this.prontoParaConsultar.set(true));
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((evento) => {
        this.naPaginaDeAcompanhamento.set(this.ehPaginaDeAcompanhamento(evento.urlAfterRedirects));
        if (this.entregueAberto && !this.estaNoPedido(this.entregueAberto)) {
          this.acompanhamento.dispensar(this.entregueAberto);
          this.entregueAberto = null;
        }

        const estado = this.location.getState() as { pedidoEntregueAberto?: string };
        const codigo = estado?.pedidoEntregueAberto;
        if (codigo && codigo === this.acompanhamento.codigo() && this.estaNoPedido(codigo)) {
          this.entregueAberto = codigo;
        }
      });
  }

  private ehPaginaDeAcompanhamento(url: string): boolean {
    const rota = this.router.parseUrl(url).root.children[PRIMARY_OUTLET];
    return rota?.segments[0]?.path === 'acompanhar';
  }

  private estaNoPedido(codigo: string): boolean {
    return this.router.isActive(this.router.createUrlTree(['/acompanhar', codigo]), {
      paths: 'exact',
      queryParams: 'ignored',
      matrixParams: 'ignored',
      fragment: 'ignored',
    });
  }
}

function apresentar(pedido: ResumoAcompanhamento) {
  const retirada = pedido.tipoEntrega === 'retirada';
  const total = retirada ? 4 : 5;
  const hora = pedido.previsaoEm ? formatDate(pedido.previsaoEm, 'HH:mm', 'en-US') : null;
  const previsao = hora
    ? retirada
      ? `Retirada até ${hora}`
      : `Chega até ${hora}`
    : 'Toque para acompanhar';
  const fases: Record<string, { etapa: number; titulo: string; detalhe: string }> = {
    aguardando_pagamento: {
      etapa: 1,
      titulo:
        pedido.statusPagamento === 'recusado'
          ? 'Pagamento recusado'
          : pedido.statusPagamento === 'cancelado'
            ? 'Pagamento expirado'
            : 'Aguardando pagamento',
      detalhe: 'Toque para ver o pedido',
    },
    recebido: { etapa: 1, titulo: 'Pedido recebido', detalhe: 'Toque para acompanhar' },
    preparando: { etapa: 2, titulo: 'Em preparo', detalhe: previsao },
    pronto: {
      etapa: 3,
      titulo: retirada ? 'Pronto para retirada' : 'Pronto',
      detalhe: retirada ? 'Pode buscar na loja' : 'Esperando o entregador',
    },
    saiu_para_entrega: { etapa: 4, titulo: 'Saiu para entrega', detalhe: previsao },
    entregue: { etapa: total, titulo: retirada ? 'Retirado' : 'Entregue', detalhe: 'Bom apetite!' },
    cancelado: { etapa: 0, titulo: 'Pedido cancelado', detalhe: 'Toque para ver o pedido' },
  };
  const fase = fases[pedido.status];
  if (!fase) return null;

  return {
    ...fase,
    total,
    codigo: pedido.codigo,
    entregue: pedido.status === 'entregue',
    progresso: (fase.etapa / total) * 100,
  };
}
