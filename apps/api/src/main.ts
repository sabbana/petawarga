import 'reflect-metadata';
import { loadWorkspaceEnv } from './common/config/load-env';

loadWorkspaceEnv();

import { createConfiguredNestApp } from './app-factory';

async function bootstrap(): Promise<void> {
  const { app, config } = await createConfiguredNestApp();
  await app.listen(config.apiPort, '127.0.0.1');
}

void bootstrap();
