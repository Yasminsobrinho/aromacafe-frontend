import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, retry, throwError, timer } from 'rxjs';

export const INTERVALO_ACOMPANHAMENTO_MS = 30_000;

// Resposta de GET /api/delivery/quote
export interface CotacaoEntrega {
  atendida: boolean;
  motivo?: string;
  zona?: { id: string; nome: string };
  bairro?: string;
  subtotal: number;
  taxa: number;
  freteGratis: boolean;
  faltaParaFreteGratis: number;
  pedidoMinimo: number;
  pedidoMinimoOk: boolean;
  faltaParaMinimo: number;
  previsaoMin?: number;
  total: number;
  podeFinalizar: boolean;
}

export interface ItemNovoPedido {
  produtoId: string;
  tipo: 'food' | 'drink';
  quantidade: number;
}

// Corpo de POST /api/pedidos
export interface NovoPedido {
  nome: string;
  email: string;
  telefone: string;
  receberWhatsApp?: boolean;
  tipoEntrega: 'entrega' | 'retirada';
  cep?: string;
  endereco?: string;
  numero?: string;
  bairro?: string;
  complemento?: string;
  formaPagamento: string;
  tipoCartao?: 'credito' | 'debito';
  valorTroco?: number;
  cupom?: string;
  itens: ItemNovoPedido[];
}

// Resposta de POST /api/pedidos
export interface PedidoCriado {
  numero: number;
  total: number;
  desconto: number;
  subtotal: number;
  taxaEntrega: number;
  previsaoMinutos?: number;
  codigoAcompanhamento: string;
  chaveResumo?: string;
}

export interface DadosPagamento {
  numeroPedido: number;
  codigoAcompanhamento: string;
  token?: string;
  tentativaAnterior?: number;
  paymentMethodId?: string;
  paymentTypeId?: string;
  installments?: number;
}

export interface RespostaPagamento {
  orderId: string;
  tentativa: number;
  paymentId?: string;
  status: string;
  statusDetail?: string;
  pix?: {
    qrCode?: string;
    qrCodeBase64?: string;
    ticketUrl?: string;
  };
}

export type StatusPagamento = 'pendente' | 'aprovado' | 'recusado' | 'cancelado' | 'estornado';

export interface AcompanhamentoPagamento {
  codigo: string;
  numero: number;
  status: string;
  formaPagamento: string;
  statusPagamento: StatusPagamento;
  tentativaPagamento: number;
  tipoCartao: 'credito' | 'debito' | null;
}

export interface ResumoAcompanhamento extends AcompanhamentoPagamento {
  tipoEntrega: 'entrega' | 'retirada';
  previsaoEm: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class PedidosApiService {
  constructor(private http: HttpClient) {}

  // Calcula o frete e confere se a região é atendida.
  // "subtotal" é o valor dos produtos já com o desconto.
  cotarFrete(dados: {
    cep?: string;
    bairro?: string;
    subtotal: number;
  }): Observable<CotacaoEntrega> {
    let params = new HttpParams().set('subtotal', dados.subtotal.toFixed(2));

    if (dados.cep) {
      params = params.set('cep', dados.cep);
    }

    if (dados.bairro) {
      params = params.set('bairro', dados.bairro);
    }

    return this.http.get<CotacaoEntrega>('/api/delivery/quote', { params });
  }

  // Envia o pedido para o back (o servidor recalcula preços, desconto e frete).
  criarPedido(pedido: NovoPedido): Observable<PedidoCriado> {
    return this.http.post<PedidoCriado>('/api/pedidos', pedido);
  }

  criarPagamento(dados: DadosPagamento): Observable<RespostaPagamento> {
    return this.http.post<RespostaPagamento>('/api/payments', dados).pipe(
      retry({
        count: 1,
        delay: (erro) =>
          erro.status === 0 || erro.status >= 500
            ? timer(1500)
            : throwError(() => erro),
      }),
    );
  }

  acompanharPagamento(codigo: string): Observable<ResumoAcompanhamento> {
    return this.http.get<ResumoAcompanhamento>(
      `/api/pedidos/acompanhar/${encodeURIComponent(codigo)}`,
    );
  }
}
