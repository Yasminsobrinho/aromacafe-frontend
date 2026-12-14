
import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';

const mercadoPagoPublicKey = (
  environment as { mercadoPagoPublicKey: string }
).mercadoPagoPublicKey;

declare global {
  interface Window {
    MercadoPago?: any;
  }
}

@Injectable({
  providedIn: 'root'
})
export class MercadoPagoService {
  private carregamento?: Promise<any>;

  constructor(
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  carregar(): Promise<any> {
    if (!isPlatformBrowser(this.platformId)) {
      return Promise.reject(
        new Error('Mercado Pago só pode ser carregado no navegador.')
      );
    }

    if (this.carregamento) {
      return this.carregamento;
    }

    this.carregamento = new Promise((resolve, reject) => {
      if (window.MercadoPago) {
        resolve(
          new window.MercadoPago(mercadoPagoPublicKey)
        );
        return;
      }

      const script = document.createElement('script');

      script.src = 'https://sdk.mercadopago.com/js/v2';
      script.async = true;

      script.onload = () => {
        if (!window.MercadoPago) {
          reject(new Error('Não foi possível carregar o Mercado Pago.'));
          return;
        }

        resolve(
          new window.MercadoPago(mercadoPagoPublicKey)
        );
      };

      script.onerror = () => {
        this.carregamento = undefined;
        reject(new Error('Falha ao carregar a biblioteca do Mercado Pago.'));
      };

      document.head.appendChild(script);
    });

    return this.carregamento;
  }
}
