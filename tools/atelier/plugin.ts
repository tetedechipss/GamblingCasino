// Serveur de l'atelier PNJ, branché sur le serveur de développement de Vite.
// `apply: 'serve'` : n'existe qu'avec `npm run dev` / `npm run npc`, jamais dans la version en ligne (npm run build).
// Il n'accepte que les requêtes venant de cet ordinateur.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { ecrirePatron, lirePatron } from './patron-files.ts';
import { listNpcs, saveNpc, supprimerNpc, type SavePayload } from './files.ts';
import { ecrirePrix, lirePrix } from './prix-files.ts';

const API = '/api/atelier/clients';
const API_PRIX = '/api/atelier/prix';
const API_PATRON = '/api/atelier/patron';
const MAX_BODY = 4 * 1024 * 1024;

function isLocal(req: IncomingMessage): boolean {
  const a = req.socket.remoteAddress ?? '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('trop gros'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function known(root: string): { jeux: string[]; comportements: string[] } {
  const ids = (file: string) => (JSON.parse(readFileSync(join(root, 'src', 'content', file), 'utf8')) as { id: string }[]).map((x) => x.id);
  return { jeux: ids('equipment.json'), comportements: ids('comportements.json') };
}

export function atelierPnj(): Plugin {
  let root = process.cwd();
  return {
    name: 'atelier-pnj',
    apply: 'serve',
    configResolved(cfg) {
      root = cfg.root;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (url === '/atelier' || url === '/atelier/') {
          res.statusCode = 302;
          res.setHeader('Location', `/tools/atelier/${(req.url ?? '').includes('?') ? '?' + (req.url ?? '').split('?')[1] : ''}`);
          res.end();
          return;
        }
        if (url === API_PATRON) {
          if (!isLocal(req)) return send(res, 403, { ok: false, erreurs: ["L'atelier ne s'utilise que depuis cet ordinateur."] });
          if (req.method === 'GET') return send(res, 200, lirePatron(root));
          if (req.method !== 'POST') return send(res, 405, { ok: false, erreurs: ['Méthode non prise en charge.'] });
          readBody(req).then(
            (text) => {
              let payload: unknown;
              try {
                payload = JSON.parse(text);
              } catch {
                return send(res, 400, { ok: false, erreurs: ['Requête illisible.'] });
              }
              const r = ecrirePatron(root, payload);
              send(res, r.ok ? 200 : 400, r);
            },
            () => send(res, 413, { ok: false, erreurs: ['Requête trop grosse.'] }),
          );
          return;
        }
        if (url === API_PRIX) {
          if (!isLocal(req)) return send(res, 403, { ok: false, erreurs: ["L'atelier ne s'utilise que depuis cet ordinateur."] });
          if (req.method === 'GET') {
            try {
              return send(res, 200, lirePrix(root));
            } catch (e) {
              return send(res, 500, { ok: false, erreurs: [`prix.json est illisible (${(e as Error).message}).`] });
            }
          }
          if (req.method !== 'POST') return send(res, 405, { ok: false, erreurs: ['Méthode non prise en charge.'] });
          readBody(req).then(
            (text) => {
              let payload: unknown;
              try {
                payload = JSON.parse(text);
              } catch {
                return send(res, 400, { ok: false, erreurs: ['Requête illisible.'] });
              }
              const r = ecrirePrix(root, payload);
              if (r.ok) server.config.logger.info('Atelier : prix enregistrés dans src/content/prix.json', { timestamp: true });
              send(res, r.ok ? 200 : 400, r);
            },
            () => send(res, 413, { ok: false, erreurs: ['Requête trop grosse.'] }),
          );
          return;
        }
        if (url !== API) return next();
        if (!isLocal(req)) return send(res, 403, { ok: false, erreurs: ["L'atelier ne s'utilise que depuis cet ordinateur."] });
        if (req.method === 'GET') return send(res, 200, listNpcs(root));
        if (req.method === 'DELETE') {
          readBody(req).then(
            (text) => {
              let id: unknown;
              try {
                id = (JSON.parse(text) as { id?: unknown }).id;
              } catch {
                return send(res, 400, { ok: false, erreurs: ['Requête illisible.'] });
              }
              const r = supprimerNpc(root, id);
              if (r.ok) server.config.logger.info(`Atelier PNJ : client « ${String(id)} » supprimé (copie dans .corbeille-atelier)`, { timestamp: true });
              send(res, r.ok ? 200 : 400, r);
            },
            () => send(res, 413, { ok: false, erreurs: ['Requête trop grosse.'] }),
          );
          return;
        }
        if (req.method !== 'POST') return send(res, 405, { ok: false, erreurs: ['Méthode non prise en charge.'] });
        readBody(req).then(
          (text) => {
            let payload: SavePayload;
            try {
              payload = JSON.parse(text) as SavePayload;
            } catch {
              return send(res, 400, { ok: false, erreurs: ['Requête illisible.'] });
            }
            const r = saveNpc(root, payload, known(root));
            if (r.ok) server.config.logger.info(`Atelier PNJ : client « ${payload.id} » enregistré dans ${r.dossier}`, { timestamp: true });
            send(res, r.ok ? 200 : 400, r);
          },
          () => send(res, 413, { ok: false, erreurs: ['Image trop lourde.'] }),
        );
      });
    },
  };
}
