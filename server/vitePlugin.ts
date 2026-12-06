import type { Plugin } from 'vite';
import { resolveReportsDir } from './env.ts';
import { createApiMiddleware } from './httpHandler.ts';
import { ReportsStore } from './reportsStore.ts';

export function aiWireReportsPlugin(projectRoot: string): Plugin {
  let store: ReportsStore | null = null;

  return {
    name: 'ai-wire-reports-api',
    configureServer(server) {
      const reportsDir = resolveReportsDir(projectRoot);
      store = new ReportsStore(reportsDir);
      store.startWatching();
      server.middlewares.use(createApiMiddleware(store, projectRoot));
      server.httpServer?.once('close', () => {
        store?.close();
        store = null;
      });
      // Friendly startup hint
      console.log(`\n  [ai-wire-reader] Watching reports directory: ${reportsDir}`);
    },
  };
}
