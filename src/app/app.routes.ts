import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth.guard';


export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  {
    path: 'home',
    loadComponent: () => import('./features/home/home/home').then((m) => m.Home),
  },
  {
    path: 'cardapio',
    loadComponent: () =>
      import('./features/cardapio/cardapio/cardapio').then((m) => m.CardapioComponent),
  },

  {
    path: 'carrinho',
    loadComponent: () => import('./features/carrinho/carrinho/carrinho').then((m) => m.Carrinho),
  },

  {
    path: 'checkout',
    loadComponent: () => import('./features/checkout/checkout').then((m) => m.Checkout),
    canActivate: [authGuard], //bloqueia acesso sem login
  },

  {
    path: 'login',
    loadComponent: () => import('./features/login/login/login').then((m) => m.Login),
  },

  {
    path: 'sobre',
    loadComponent: () =>
      import('./features/home/home/pginicial/sobre/sobre').then((m) => m.Sobre),
  },

  {
    path: 'contatos',
    loadComponent: () => import('./features/contatos/contatos').then((m) => m.Contatos),
  },

  {
    path: 'localizacao',
    loadComponent: () =>
      import('./features/home/home/pginicial/local/local').then((m) => m.Local),
  },

  {
    path: 'spotify',
    loadComponent: () =>
      import('./features/home/home/pginicial/playlist/playlist').then((m) => m.Playlist),
  },

  {
    path: 'avaliacoes',
    loadComponent: () =>
      import('./features/home/home/pginicial/avaliacoes/avaliacoes').then((m) => m.Avaliacoes),
  },
  {
    path: 'usuario',
    loadComponent: () => import('./features/perfil-usuario/user-profile.component').then((m) => m.UserProfileComponent),
    title: 'Perfil do usuário',
  },
  {
    path: 'admin-login',
    loadComponent: () =>
      import('./features/perfil-usuario/admin-login.component').then((m) => m.AdminLoginComponent),
    title: 'Login do administrador',
  },
  {
    path: 'admin/painel',
    loadComponent: () => import('./features/perfil-usuario/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
    canActivate: [adminGuard],
    title: 'Painel administrativo',
  },
  {
    path: 'admin',
    loadComponent: () =>
      import('./features/perfil-usuario/admin-profile.component').then((m) => m.AdminProfileComponent),
    canActivate: [adminGuard],
    title: 'Perfil do administrador',
  },
    // Acompanhamento do pedido (público: o cliente chega pelo link enviado na mensagem)
  {
    path: 'acompanhar',
    loadComponent: () => import('./features/acompanhar/acompanhar').then((m) => m.Acompanhar),
    title: 'Acompanhar pedido',
  },
  {
    path: 'acompanhar/:codigo',
    loadComponent: () => import('./features/acompanhar/acompanhar').then((m) => m.Acompanhar),
    title: 'Acompanhar pedido',
  },
  { path: '**', redirectTo: 'home' },
];
