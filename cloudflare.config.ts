// Hosting on Cloudflare: `node src/build.mjs`, then `npx cf@1.4.0 deploy ./dist`.
export default {
  worker: {
    name: 'nereus',
    compatibilityDate: '2026-12-01',
    domains: ['nereusmensahgyasi.com', 'www.nereusmensahgyasi.com'],
    workersDev: true,
  },
};
