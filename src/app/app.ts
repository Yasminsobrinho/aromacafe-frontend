import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Suporte } from './shared/suporte/suporte';
import { AtalhoPedido } from './shared/atalho-pedido/atalho-pedido';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Suporte, AtalhoPedido],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly title = signal('cafeteria');
}
