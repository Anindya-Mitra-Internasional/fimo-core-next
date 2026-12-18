const api = process.env.API_INTERNAL_URL || 'http://127.0.0.1:3001';
export default {
  experimental: { authInterrupts: true, cpus: 2, useTypeScriptCli: false, serverActions:{bodySizeLimit:'6mb'} },
  async rewrites() { return ['cms','public/cms','preferences','operasional','dashboard','admin','auth','buses','bookings','branding','notifications','spm','claim'].map(module=>({source:'/api/'+module+'/:path*',destination:api+'/api/'+module+'/:path*'})); }
};
