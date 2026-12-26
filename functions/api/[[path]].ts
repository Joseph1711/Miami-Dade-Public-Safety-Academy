import { handleApiRequest } from '../../src/server/router';
import type { WorkerEnv } from '../../src/server/env';

interface PagesContext {
  request: Request;
  env: WorkerEnv;
}

export const onRequest = async (context: PagesContext): Promise<Response> => {
  return handleApiRequest(context.request, context.env);
};
