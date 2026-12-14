import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Telas que dependem de login/localStorage
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'admin/painel', renderMode: RenderMode.Client },
  { path: 'admin-login', renderMode: RenderMode.Client },
  { path: 'usuario', renderMode: RenderMode.Client },

  // Rota dinâmica de acompanhamento do pedido
  { path: 'acompanhar/:codigo', renderMode: RenderMode.Client },

  // Demais páginas
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
