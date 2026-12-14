import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CepService } from '../../core/services/cep.service';
import { PedidoEmAcompanhamento } from '../../core/services/pedido-em-acompanhamento';
import {
  AcompanhamentoPagamento,
  PedidosApiService,
} from '../../core/services/pedidos-api.service';
import { CarrinhoService } from '../carrinho/carrinho/carrinho.service';
import { Checkout } from './checkout';

describe('Checkout', () => {
  it('cota a entrega e só confirma o pedido Pix após a aprovação', async () => {
    const codigo = 'AC-ABCDEF';
    const produtoId = '507f1f77bcf86cd799439011';
    const acompanhamento = new Subject<AcompanhamentoPagamento>();
    const registrarAtalho = vi.fn();
    const carrinhoService = new CarrinhoService();
    carrinhoService.adicionarProduto({
      id: produtoId,
      tipo: 'food',
      nome: 'Café Expresso',
      descricao: 'Café',
      preco: 30,
      imagem: 'cafe.jpg',
    });
    const api = {
      cotarFrete: vi.fn().mockReturnValue(
        of({
          atendida: true,
          podeFinalizar: true,
          taxa: 6,
          previsaoMin: 35,
          total: 36,
        }),
      ),
      criarPedido: vi.fn().mockReturnValue(
        of({
          numero: 10001,
          subtotal: 30,
          desconto: 0,
          taxaEntrega: 6,
          total: 36,
          codigoAcompanhamento: codigo,
          chaveResumo: 'chave-privada-de-teste',
        }),
      ),
      criarPagamento: vi.fn().mockReturnValue(
        of({
          orderId: 'ord_1',
          tentativa: 1,
          status: 'action_required',
          pix: { qrCode: 'pix-teste' },
        }),
      ),
      acompanharPagamento: vi.fn().mockReturnValue(acompanhamento),
    };
    await render(Checkout, {
      providers: [
        provideRouter([]),
        { provide: CarrinhoService, useValue: carrinhoService },
        { provide: PedidosApiService, useValue: api },
        { provide: PedidoEmAcompanhamento, useValue: { registrar: registrarAtalho } },
        { provide: CepService, useValue: { buscarCep: vi.fn() } },
      ],
    });

    for (const [campo, valor] of [
      ['Nome completo', 'João Silva'],
      ['E-mail', 'joao@example.com'],
      ['Telefone', '21999999999'],
      ['CEP', '20040-020'],
      ['Endereço', 'Rua das Flores'],
      ['Número', '100'],
      ['Bairro', 'Centro'],
    ]) {
      fireEvent.input(screen.getByLabelText(campo), { target: { value: valor } });
    }
    fireEvent.click(screen.getByRole('radio', { name: /Pix/ }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar pedido/ }));

    expect(api.cotarFrete).toHaveBeenCalledWith(
      expect.objectContaining({ cep: '20040020', subtotal: 30 }),
    );
    expect(api.criarPedido).toHaveBeenCalledWith(
      expect.objectContaining({
        itens: [{ produtoId, tipo: 'food', quantidade: 1 }],
      }),
    );
    expect(api.criarPagamento).toHaveBeenCalledWith(
      expect.objectContaining({
        numeroPedido: 10001,
        codigoAcompanhamento: codigo,
      }),
    );
    expect(await screen.findByText('pix-teste')).toBeTruthy();
    expect(registrarAtalho).toHaveBeenCalledExactlyOnceWith(codigo, 'chave-privada-de-teste');
    expect(screen.queryByText('Pedido realizado com sucesso!')).toBeNull();

    await vi.waitFor(() => expect(api.acompanharPagamento).toHaveBeenCalledWith(codigo));
    acompanhamento.next({
      codigo,
      numero: 10001,
      status: 'recebido',
      formaPagamento: 'Pix',
      statusPagamento: 'aprovado',
      tentativaPagamento: 1,
      tipoCartao: null,
    });
    expect(await screen.findByText('Pedido realizado com sucesso!')).toBeTruthy();
    expect(carrinhoService.getProdutos()).toHaveLength(0);
  }, 30_000);
});
