import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, linkedSignal } from '@angular/core';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class PedidoEmAcompanhamento {
  private readonly auth = inject(AuthService);
  private readonly navegador = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly chave = computed(() => {
    const email = this.auth.usuarioLogado()?.email.trim().toLowerCase();
    return email ? `aroma_pedido_acompanhamento:${email}` : null;
  });

  private readonly referencia = linkedSignal(() => {
    const chave = this.chave();
    if (!this.navegador || !chave) return null;
    try {
      return localStorage.getItem(chave);
    } catch {
      return null;
    }
  });

  readonly codigo = this.referencia.asReadonly();

  registrar(codigo: string, chaveResumo?: string): void {
    const chave = this.chave();
    if (!this.navegador || !chave || !codigo) return;

    this.referencia.set(codigo);
    if (chaveResumo) {
      try {
        sessionStorage.setItem(`${chave}:resumo:${codigo}`, chaveResumo);
      } catch {
        // A consulta pública continua disponível sem armazenamento de sessão.
      }
    }
    try {
      localStorage.setItem(chave, codigo);
    } catch {
      // O atalho ainda funciona durante a sessão quando o navegador bloqueia o armazenamento.
    }
  }

  chaveDoResumo(codigo: string): string | null {
    const chave = this.chave();
    if (!this.navegador || !chave) return null;
    try {
      return sessionStorage.getItem(`${chave}:resumo:${codigo.trim().toUpperCase()}`);
    } catch {
      return null;
    }
  }

  dispensar(codigo: string): void {
    const chave = this.chave();
    if (!chave || this.codigo() !== codigo) return;

    this.referencia.set(null);
    try {
      // Uma outra aba pode ter registrado um pedido mais recente.
      if (localStorage.getItem(chave) === codigo) localStorage.removeItem(chave);
    } catch {
      // A sessão atual já esqueceu o código.
    }
  }
}
