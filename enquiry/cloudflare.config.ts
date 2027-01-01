// The contact form's receiver. Publish from this folder: `npm ci`, then `npx cf deploy`.
// inbox.txt holds the address enquiries go to. It is kept out of git because the repository is public.
import { readFileSync } from 'node:fs';
import { bindings, defineConfig, triggers } from 'cf/config';

const inbox = readFileSync(new URL('./inbox.txt', import.meta.url), 'utf8').trim();

export default defineConfig({
  worker: {
    name: 'nereus-enquiry',
    compatibilityDate: '2026-12-01',
    entrypoint: './worker.js',
    workersDev: false,
    triggers: [triggers.fetch({ pattern: 'nereusmensahgyasi.com/api/enquiry', zone: 'nereusmensahgyasi.com' })],
    env: {
      INBOX: bindings.text(inbox),
      EMAIL: bindings.sendEmail({ destinationAddress: inbox }),
      LIMIT: bindings.rateLimit({ namespace: '4101', simple: { limit: 5, period: 60 } }),
    },
  },
});
