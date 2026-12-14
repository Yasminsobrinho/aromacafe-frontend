import { ChangeDetectorRef, Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

const STATUS_PEDIDO = {
  aguardando_pagamento: 'Aguardando pagamento', recebido: 'Recebido', preparando: 'Em preparo',
  pronto: 'Pronto', saiu_para_entrega: 'Saiu para entrega', entregue: 'Entregue', cancelado: 'Cancelado',
};

type StatusPedido = keyof typeof STATUS_PEDIDO;
interface PedidoPainel {
  numero: number;
  cliente?: { nome: string };
  createdAt: string;
  total: number;
  status: StatusPedido;
  tipoEntrega?: 'entrega' | 'retirada';
}
interface DashboardResumo { pedidosHoje: number; vendasHoje: number; vendasMes: number; totalPedidos: number; pedidosRecentes: PedidoPainel[]; }
interface Lista<T> { total: number; data: T[]; }

@Component({
  selector: 'app-admin-dashboard', standalone: true,
  imports: [CommonModule, CurrencyPipe, DatePipe, RouterLink],
  template: `
    <main class="admin-dashboard">
      <header class="topo"><div><span class="selo">AROMA CAFÉ · ADMINISTRAÇÃO</span><h1>Painel administrativo</h1><p>Acompanhe pedidos, vendas e estoque da cafeteria.</p></div><a routerLink="/admin">Meu perfil</a></header>
      @if (erro) { <div class="aviso erro">{{ erro }}</div> }
      @if (carregando) { <div class="aviso">Carregando informações...</div> }
      @if (resumo) {
        <section class="cards">
          <article class="card"><span>Pedidos hoje</span><strong>{{ resumo.pedidosHoje }}</strong></article>
          <article class="card"><span>Vendas de hoje</span><strong>{{ resumo.vendasHoje | currency:'BRL' }}</strong></article>
          <article class="card"><span>Vendas do mês</span><strong>{{ resumo.vendasMes | currency:'BRL' }}</strong></article>
          <article class="card"><span>Total de pedidos</span><strong>{{ resumo.totalPedidos }}</strong></article>
        </section>
        <section class="bloco"><div class="titulo"><h2>Pedidos recentes</h2><button (click)="carregar()">Atualizar</button></div>
          @if (resumo.pedidosRecentes.length) { <div class="tabela-wrap"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Data</th><th>Total</th><th>Status</th><th>Atualizar status</th></tr></thead><tbody>
            @for (pedido of resumo.pedidosRecentes; track pedido.numero) {
              <tr>
                <td>#{{ pedido.numero }}</td><td>{{ pedido.cliente?.nome }}</td><td>{{ pedido.createdAt | date:'dd/MM/yy HH:mm' }}</td><td>{{ pedido.total | currency:'BRL' }}</td>
                <td><span class="status">{{ rotuloStatus(pedido, pedido.status) }}</span></td>
                <td>
                  @if (proximosStatus(pedido); as opcoes) {
                    @if (opcoes.length) {
                      <select #status [attr.aria-label]="'Atualizar status do pedido ' + pedido.numero" (change)="atualizarStatus(pedido.numero, status.value); status.value = ''">
                        <option value="">Selecione</option>
                        @for (opcao of opcoes; track opcao) {
                          <option [value]="opcao">{{ rotuloStatus(pedido, opcao) }}</option>
                        }
                      </select>
                    } @else { — }
                  }
                </td>
              </tr>
            }
          </tbody></table></div> } @else { <p>Nenhum pedido registrado ainda.</p> }
        </section>
      }
      <section class="bloco"><div class="titulo"><h2>Produtos com estoque baixo</h2><span class="contador">{{ estoque?.total ?? 0 }} alerta(s)</span></div>
        @if (estoque?.data?.length) { <div class="tabela-wrap"><table><thead><tr><th>Produto</th><th>Categoria</th><th>Estoque atual</th><th>Mínimo</th><th>Novo estoque</th></tr></thead><tbody>
          @for (produto of estoque!.data; track produto.id) { <tr><td>{{ produto.nome }}</td><td>{{ produto.tipo === 'food' ? 'Comida' : 'Bebida' }}</td><td>{{ produto.estoque }}</td><td>{{ produto.estoqueMinimo }}</td><td><input #qtd type="number" min="0" [value]="produto.estoque"/><button class="mini" (click)="salvarEstoque(produto, qtd.value)">Salvar</button></td></tr> }
        </tbody></table></div> } @else { <p>Nenhum produto em nível crítico. Para ativar o controle, cadastre a quantidade inicial dos produtos.</p> }
      </section>
      <section class="bloco"><div class="titulo"><h2>Controle de estoque dos produtos</h2><span class="contador">{{ produtos?.total ?? 0 }} produto(s)</span></div>
        @if (produtos?.data?.length) { <div class="tabela-wrap"><table><thead><tr><th>Produto</th><th>Tipo</th><th>Estoque atual</th><th>Estoque mínimo</th><th>Salvar</th></tr></thead><tbody>
          @for (produto of produtos!.data; track produto.id) { <tr><td>{{ produto.nome }}</td><td>{{ produto.tipo === 'food' ? 'Comida' : 'Bebida' }}</td><td><input #estoqueAtual type="number" min="0" [value]="produto.estoque ?? 0"/></td><td><input #minimo type="number" min="0" [value]="produto.estoqueMinimo"/></td><td><button class="mini" (click)="salvarEstoqueCompleto(produto, estoqueAtual.value, minimo.value)">Atualizar</button></td></tr> }
        </tbody></table></div> } @else { <p>Não há produtos cadastrados.</p> }
      </section>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:#140b06;color:#f3e9db;padding:32px 5%;font-family:Arial,sans-serif}.admin-dashboard{max-width:1250px;margin:auto}.topo{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:28px}.selo{color:#dcb783;letter-spacing:2px;font-size:12px}.topo h1{margin:8px 0;color:#dcb783;font-size:clamp(28px,4vw,42px)}.topo p,.bloco p{color:#cdbba6}.topo a,.titulo button,.mini{background:#c9a06a;color:#140b06;border:0;border-radius:8px;padding:11px 16px;text-decoration:none;font-weight:bold;cursor:pointer}.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:22px}.card,.bloco{background:#1f120b;border:1px solid #6e5035;border-radius:14px;padding:20px}.card span{display:block;color:#cdbba6;font-size:14px}.card strong{display:block;color:#dcb783;font-size:28px;margin-top:12px}.bloco{margin:18px 0}.titulo{display:flex;align-items:center;justify-content:space-between;gap:12px}.titulo h2{color:#dcb783}.contador,.status{background:#3c291b;color:#e8c99e;padding:6px 10px;border-radius:20px;font-size:12px}.tabela-wrap{overflow:auto}table{width:100%;border-collapse:collapse;min-width:760px}th,td{text-align:left;padding:13px 10px;border-bottom:1px solid #493322}th{color:#dcb783;font-size:13px}td{font-size:14px}select,input{background:#140b06;color:#f3e9db;border:1px solid #8c6a46;border-radius:6px;padding:8px;max-width:110px}.mini{padding:8px 10px;margin-left:6px}.aviso{padding:14px;margin-bottom:15px;border-radius:8px;background:#302216}.erro{color:#ffb2a8;border:1px solid #a34b40}@media(max-width:850px){.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.topo{align-items:flex-start;flex-direction:column}}@media(max-width:480px){.cards{grid-template-columns:1fr}}
  `],
})
export class AdminDashboardComponent implements OnInit {
  private http = inject(HttpClient);
  private platformId = inject(PLATFORM_ID);
  private cdr = inject(ChangeDetectorRef);
  resumo: DashboardResumo | null = null;
  estoque: Lista<any> | null = null;
  produtos: Lista<any> | null = null;
  carregando = true;
  erro = '';
  private headers() { return new HttpHeaders({ Authorization: `Bearer ${localStorage.getItem('aroma_admin_token') ?? ''}` }); }
  ngOnInit() { if (isPlatformBrowser(this.platformId)) this.carregar(); }

  rotuloStatus(pedido: PedidoPainel, status: StatusPedido): string {
    if (pedido.tipoEntrega === 'retirada') {
      if (status === 'pronto') return 'Pronto para retirada';
      if (status === 'entregue') return 'Retirado';
    }
    return STATUS_PEDIDO[status] ?? status;
  }

  proximosStatus(pedido: PedidoPainel): StatusPedido[] {
    switch (pedido.status) {
      case 'recebido': return ['preparando', 'cancelado'];
      case 'preparando': return ['pronto', 'cancelado'];
      case 'pronto': return [pedido.tipoEntrega === 'retirada' ? 'entregue' : 'saiu_para_entrega', 'cancelado'];
      case 'saiu_para_entrega': return ['entregue', 'cancelado'];
      default: return [];
    }
  }
  carregar() {
    this.carregando = true; this.erro = '';
    const options = { headers: this.headers() };
    this.http.get<DashboardResumo>('/api/admin/dashboard', options).pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: v => { this.resumo = v; this.carregando = false; }, error: () => { this.erro = 'Não foi possível carregar o painel. Confira o backend e o login administrativo.'; this.carregando = false; } });
    this.http.get<Lista<any>>('/api/admin/estoque-baixo', options).pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: v => this.estoque = v, error: () => this.erro = 'Não foi possível consultar o estoque.' });
    this.http.get<Lista<any>>('/api/admin/produtos', options).pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: v => this.produtos = v, error: () => this.erro = 'Não foi possível consultar os produtos.' });
  }
  atualizarStatus(numero: number, status: string) {
    if (!status) return;
    this.http.patch(`/api/admin/pedidos/${numero}/status`, { status }, { headers: this.headers() }).pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: () => this.carregar(), error: () => this.erro = 'Não foi possível atualizar o status do pedido.' });
  }
  salvarEstoque(produto: any, valor: string) {
    const estoque = Number(valor);
    if (!Number.isInteger(estoque) || estoque < 0) { this.erro = 'Informe uma quantidade inteira válida.'; return; }
    this.http.patch(`/api/admin/produtos/${produto.tipo}/${produto.id}/estoque`, { estoque }, { headers: this.headers() }).subscribe({ next: () => this.carregar(), error: () => this.erro = 'Não foi possível atualizar o estoque.' });
  }
  salvarEstoqueCompleto(produto: any, valor: string, minimo: string) {
    const estoque = Number(valor); const estoqueMinimo = Number(minimo);
    if (!Number.isInteger(estoque) || estoque < 0 || !Number.isInteger(estoqueMinimo) || estoqueMinimo < 0) { this.erro = 'Informe quantidades inteiras válidas.'; return; }
    this.http.patch(`/api/admin/produtos/${produto.tipo}/${produto.id}/estoque`, { estoque, estoqueMinimo }, { headers: this.headers() }).subscribe({ next: () => this.carregar(), error: () => this.erro = 'Não foi possível atualizar o estoque.' });
  }

}
