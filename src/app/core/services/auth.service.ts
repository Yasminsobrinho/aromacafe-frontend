
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

interface Usuario {
  id?: string;
  nascimento: string;
  endereco: string;
  nome: string;
  email: string;
  foto?: string;
  provedor?: 'email' | 'google' | 'apple';
  role?: string;
}

interface DadosPerfil {
  nome: string;
  nascimento: string;
  endereco: string;
}

interface RespostaAuth {
  token: string;
  usuario: {
    id: string;
    nome: string;
    email: string;
    role: string;
  };
}

interface DadosCadastro {
  nome: string;
  email: string;
  senha: string;
  nascimento: string;
  endereco: {
    cep: string;
    rua: string;
    numero: string;
    complemento?: string;
    bairro: string;
    cidade: string;
    estado: string;
  };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly STORAGE_KEY = 'aroma_usuario';
  private readonly PERFIS_KEY = 'aroma_perfis';
  private readonly TOKEN_KEY = 'aroma_token';

  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);

  usuarioLogado = signal<Usuario | null>(this.recuperarDoStorage());

  private recuperarDoStorage(): Usuario | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }

    try {
      const dados = localStorage.getItem(this.STORAGE_KEY);
      return dados ? JSON.parse(dados) as Usuario : null;
    } catch {
      return null;
    }
  }

  private chavePerfil(email: string): string {
    return email.trim().toLowerCase();
  }

  private lerPerfis(): Record<string, DadosPerfil> {
    if (!isPlatformBrowser(this.platformId)) {
      return {};
    }

    try {
      return JSON.parse(
        localStorage.getItem(this.PERFIS_KEY) ?? '{}'
      ) ?? {};
    } catch {
      return {};
    }
  }

  private gravarPerfis(perfis: Record<string, DadosPerfil>): void {
    if (!isPlatformBrowser(this.platformId)) return;

    localStorage.setItem(
      this.PERFIS_KEY,
      JSON.stringify(perfis)
    );
  }

  private salvarUsuario(usuario: Usuario): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(
        this.STORAGE_KEY,
        JSON.stringify(usuario)
      );
    }

    this.usuarioLogado.set(usuario);
  }

  private salvarSessao(
    resposta: RespostaAuth,
    nascimento = '',
    endereco = ''
  ): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(this.TOKEN_KEY, resposta.token);
    }

    const usuario: Usuario = {
      id: resposta.usuario.id,
      nome: resposta.usuario.nome,
      email: resposta.usuario.email,
      role: resposta.usuario.role,
      nascimento,
      endereco,
      provedor: 'email',
    };

    this.salvarUsuario(usuario);

    const perfis = this.lerPerfis();

    perfis[this.chavePerfil(usuario.email)] = {
      nome: usuario.nome,
      nascimento,
      endereco,
    };

    this.gravarPerfis(perfis);
  }

  getToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }

    return localStorage.getItem(this.TOKEN_KEY);
  }

  async login(email: string, senha: string): Promise<boolean> {
    try {
      const resposta = await firstValueFrom(
        this.http.post<RespostaAuth>('/api/auth/login', {
          email: email.trim().toLowerCase(),
          senha,
        })
      );

      const perfil = this.lerPerfis()[
        this.chavePerfil(email)
      ];

      this.salvarSessao(
        resposta,
        perfil?.nascimento ?? '',
        perfil?.endereco ?? ''
      );

      return true;
    } catch (erro) {
      console.error('Erro no login:', erro);
      return false;
    }
  }

  async cadastrar(dados: DadosCadastro): Promise<boolean> {
    try {
      const resposta = await firstValueFrom(
        this.http.post<RespostaAuth>('/api/auth/register', {
          nome: dados.nome.trim(),
          email: dados.email.trim().toLowerCase(),
          senha: dados.senha,
          dataNascimento: dados.nascimento,
          endereco: dados.endereco,
        })
      );

      const enderecoTexto =
        `${dados.endereco.rua}, ${dados.endereco.numero}` +
        `${dados.endereco.complemento
          ? ' - ' + dados.endereco.complemento
          : ''}` +
        ` - ${dados.endereco.bairro}, ${dados.endereco.cidade} - ${dados.endereco.estado}`;

      this.salvarSessao(
        resposta,
        dados.nascimento,
        enderecoTexto
      );

      return true;
    } catch (erro) {
      console.error('Erro no cadastro:', erro);
      return false;
    }
  }

  private decodificarToken(token: string): any {
    const partes = token.split('.');

    if (partes.length !== 3) {
      throw new Error('Token inválido');
    }

    const payloadBase64 = partes[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    const base64Completo = payloadBase64.padEnd(
      payloadBase64.length +
      ((4 - (payloadBase64.length % 4)) % 4),
      '='
    );

    const bytes = Uint8Array.from(
      atob(base64Completo),
      caractere => caractere.charCodeAt(0)
    );

    return JSON.parse(
      new TextDecoder().decode(bytes)
    );
  }

  loginComGoogle(credentialJwt: string): boolean {
    try {
      if (
        !credentialJwt ||
        !isPlatformBrowser(this.platformId)
      ) {
        return false;
      }

      const payload = this.decodificarToken(credentialJwt);

      if (!payload.email) {
        return false;
      }

      this.salvarUsuario({
        nome: payload.name ?? payload.email.split('@')[0],
        email: payload.email,
        foto: payload.picture,
        provedor: 'google',
        nascimento: '',
        endereco: '',
      });

      return true;
    } catch {
      return false;
    }
  }

  loginComApple(
    idToken: string,
    nomeRecebido?: string
  ): boolean {
    try {
      if (
        !idToken ||
        !isPlatformBrowser(this.platformId)
      ) {
        return false;
      }

      const payload = this.decodificarToken(idToken);

      if (!payload.email) {
        return false;
      }

      this.salvarUsuario({
        nome:
          nomeRecebido ||
          payload.name ||
          payload.email.split('@')[0],
        email: payload.email,
        provedor: 'apple',
        nascimento: '',
        endereco: '',
      });

      return true;
    } catch {
      return false;
    }
  }

  atualizarPerfil(
    dados: Partial<
      Pick<Usuario, 'nome' | 'email' | 'nascimento' | 'endereco'>
    >
  ): void {
    const atual = this.usuarioLogado();

    if (!atual) return;

    const atualizado: Usuario = {
      ...atual,
      ...dados,
    };

    const perfis = this.lerPerfis();

    const chaveAntiga = this.chavePerfil(atual.email);
    const chaveNova = this.chavePerfil(atualizado.email);

    if (chaveAntiga !== chaveNova) {
      delete perfis[chaveAntiga];
    }

    perfis[chaveNova] = {
      nome: atualizado.nome,
      nascimento: atualizado.nascimento,
      endereco: atualizado.endereco,
    };

    this.gravarPerfis(perfis);
    this.salvarUsuario(atualizado);
  }

  excluirConta(): void {
    const atual = this.usuarioLogado();

    if (isPlatformBrowser(this.platformId)) {
      if (atual) {
        const perfis = this.lerPerfis();

        delete perfis[
          this.chavePerfil(atual.email)
        ];

        this.gravarPerfis(perfis);
      }

      localStorage.removeItem(this.STORAGE_KEY);
      localStorage.removeItem(this.TOKEN_KEY);
    }

    this.usuarioLogado.set(null);
  }

  logout(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(this.STORAGE_KEY);
      localStorage.removeItem(this.TOKEN_KEY);
    }

    this.usuarioLogado.set(null);
  }

  get estaLogado(): boolean {
    return this.usuarioLogado() !== null;
  }
}
