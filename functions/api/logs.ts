// POST /api/logs: the grown-ups' menu's Send logs. Kept in the LOGS KV namespace (bind it on the
// Pages project, preview and production) for logs.upload.keepDays; write-only, by design.
import { logsEndpoint } from '@qcfailed/kit/logs/endpoint';
import { logs, logsSchema } from '../../src/data/logs';

export const onRequest = logsEndpoint(logsSchema.parse(logs).upload);
