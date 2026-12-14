import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { request as solicitarHttp } from 'node:http';
import { request as solicitarHttps } from 'node:https';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

const backendUrl = new URL(process.env['BACKEND_URL'] || 'http://localhost:3000');

// O navegador usa a mesma origem para cardápio, autenticação, checkout e painel.
app.use('/api', (req, res) => {
  const solicitar = backendUrl.protocol === 'https:' ? solicitarHttps : solicitarHttp;
  const { connection: _connection, ...headers } = req.headers;
  const destino = solicitar(backendUrl, {
    path: req.originalUrl,
    method: req.method,
    headers: { ...headers, host: backendUrl.host },
    timeout: 20_000,
  }, (resposta) => {
    const { connection: _connection, ...cabecalhos } = resposta.headers;
    res.writeHead(resposta.statusCode ?? 502, cabecalhos);
    resposta.on('error', () => res.destroy());
    resposta.pipe(res);
  });
  destino.on('timeout', () => destino.destroy(new Error('Tempo limite do backend')));
  destino.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.status(502).json({ message: 'Não foi possível conectar ao servidor NestJS.' });
  });
  res.on('close', () => {
    if (!res.writableEnded) destino.destroy();
  });
  req.pipe(destino);
});
/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
