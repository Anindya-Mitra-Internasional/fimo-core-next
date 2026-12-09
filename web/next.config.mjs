const api = process.env.API_INTERNAL_URL || 'http://127.0.0.1:3001';
export default {
  experimental: { authInterrupts: true, cpus: 2 },
  async rewrites() { return [{source:'/api/buses/:path*',destination:api+'/api/buses/:path*'}]; }
};
