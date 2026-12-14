import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SuportePainelService {
  readonly aberto = signal(false);

  abrir(): void {
    this.aberto.set(true);
  }
}
