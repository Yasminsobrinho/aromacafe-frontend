import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { PedidoEmAcompanhamento } from '../../core/services/pedido-em-acompanhamento';
import { SuportePainelService } from '../../shared/suporte/suporte-painel.service';
import { Acompanhar } from './acompanhar';

describe('Acompanhamento do pedido', () => {
  it('pede confirmação, usa a chave privada e mostra o estorno após o cancelamento', async () => {
    const codigo = 'AC-CANCELAR';
    const rota = `/api/pedidos/acompanhar/${codigo}`;
    const { fixture } = await render(Acompanhar, { providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ codigo }) } } },
      { provide: PedidoEmAcompanhamento, useValue: { chaveDoResumo: () => 'chave-ficticia' } },
    ] });
    const http = TestBed.inject(HttpTestingController);
    const pedido = { codigo, numero: 10002, cliente: 'Joana', tipoEntrega: 'entrega', status: 'recebido',
      statusLabel: 'Pedido recebido', statusPagamento: 'aprovado', formaPagamento: 'Pix',
      podeCancelar: true, eventos: [], itens: [], subtotal: 30, total: 36, desconto: 0, taxaEntrega: 6 };
    http.expectOne(rota).flush(pedido);
    fixture.detectChanges();
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar pedido' }));
    http.expectNone(`${rota}/cancelar`);
    await fireEvent.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }));
    const cancelar = http.expectOne({ url: `${rota}/cancelar`, method: 'PATCH' });
    expect(cancelar.request.headers.get('X-Chave-Resumo')).toBe('chave-ficticia');
    cancelar.flush({ ...pedido, status: 'cancelado', statusLabel: 'Cancelado', statusPagamento: 'estornado', podeCancelar: false });
    fixture.detectChanges();
    expect(screen.getByText('Estorno confirmado pelo Mercado Pago')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
    http.verify();
  });

  it('carrega a preferência e salva as duas escolhas sem enviar uma notificação', async () => {
    const codigo = 'AC-7K2M9Q';
    const rota = `/api/pedidos/acompanhar/${codigo}`;
    const { fixture } = await render(Acompanhar, {
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ codigo }) } },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    http.expectOne({ url: rota, method: 'GET' }).flush({
      codigo,
      numero: 10001,
      cliente: 'Joana',
      tipoEntrega: 'entrega',
      status: 'preparando',
      statusLabel: 'Em preparo',
      statusPagamento: 'aprovado',
      receberWhatsApp: false,
      previsaoEm: null,
      eventos: [],
      itens: [],
      subtotal: 30,
      desconto: 0,
      taxaEntrega: 5,
      total: 35,
    });
    fixture.detectChanges();

    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeTruthy();
    expect(screen.getByText('Cardápio', { selector: 'a' }).getAttribute('href')).toBe('/cardapio');
    expect(screen.getByRole('heading', { name: 'Resumo do pedido' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Falar com a loja' }));
    expect(TestBed.inject(SuportePainelService).aberto()).toBe(true);

    const escolha = screen.getByRole('checkbox', {
      name: /atualizações deste pedido pelo WhatsApp/,
    }) as HTMLInputElement;
    expect(escolha.checked).toBe(false);
    for (const receberWhatsApp of [true, false]) {
      fireEvent.click(escolha);
      const pedido = http.expectOne({ url: `${rota}/whatsapp`, method: 'PATCH' });
      expect(pedido.request.body).toEqual({ receberWhatsApp });
      pedido.flush({ receberWhatsApp });
      fixture.detectChanges();
      expect(escolha.checked).toBe(receberWhatsApp);
      expect(screen.getByText('Preferência salva.')).toBeTruthy();
    }
    http.verify();
  }, 30_000);
});
