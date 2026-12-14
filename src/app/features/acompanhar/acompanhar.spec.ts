import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { SuportePainelService } from '../../shared/suporte/suporte-painel.service';
import { Acompanhar } from './acompanhar';

describe('Acompanhamento do pedido', () => {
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
