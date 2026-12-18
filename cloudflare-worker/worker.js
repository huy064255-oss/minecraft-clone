// Cloudflare Worker: GitHub OAuth Code-to-Token Proxy for VoxelCraft
// Deploy with: npx wrangler deploy
// Set secrets with:
//   npx wrangler secret put GITHUB_CLIENT_ID
//   npx wrangler secret put GITHUB_CLIENT_SECRET

const ALLOWED_ORIGINS = [
  'https://huy064255-oss.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
];

function corsHeaders(origin) {
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(JSON.stringify({ ok: true, service: 'voxelcraft-github-oauth' }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (request.method === 'GET' && url.pathname === '/oauth/config') {
      return new Response(JSON.stringify({ clientId: env.GITHUB_CLIENT_ID || '' }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (request.method !== 'POST' || url.pathname !== '/oauth/token') {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    try {
      const { code, redirect_uri } = await request.json();
      if (!code) {
        return new Response(JSON.stringify({ error: 'Missing OAuth code' }), {
          status: 400,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }

      const ghRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: env.GITHUB_CLIENT_ID,
          client_secret: env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri,
        }),
      });

      const data = await ghRes.json();
      if (data.error || !data.access_token) {
        return new Response(
          JSON.stringify({ error: data.error_description || data.error || 'OAuth exchange failed' }),
          { status: 400, headers: { ...headers, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ access_token: data.access_token }), {
        status: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message || 'Server error' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }
  },
};
