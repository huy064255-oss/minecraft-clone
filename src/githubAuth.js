import { GITHUB_OAUTH_CONFIG } from './config.js';

const GH_SESSION_KEY = 'voxelcraft_github_session_v1';
const GH_OAUTH_CFG_KEY = 'voxelcraft_github_oauth_cfg_v1';
const GH_OAUTH_STATE_KEY = 'voxelcraft_github_oauth_state';

export class GitHubAuth {
  constructor() {
    this.user = null; // { login, name, avatarUrl, htmlUrl, authenticated }
    this.loadSession();
  }

  getOAuthConfig() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(GH_OAUTH_CFG_KEY) || '{}');
    } catch {
      saved = {};
    }
    return {
      clientId: GITHUB_OAUTH_CONFIG.clientId || saved.clientId || '',
      proxyUrl: GITHUB_OAUTH_CONFIG.proxyUrl || saved.proxyUrl || '',
    };
  }

  saveOAuthConfig(clientId, proxyUrl) {
    localStorage.setItem(
      GH_OAUTH_CFG_KEY,
      JSON.stringify({
        clientId: (clientId || '').trim(),
        proxyUrl: (proxyUrl || '').trim(),
      })
    );
  }

  loadSession() {
    try {
      const raw = localStorage.getItem(GH_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.login && parsed.authenticated === true) {
          this.user = parsed;
        } else {
          localStorage.removeItem(GH_SESSION_KEY);
        }
      }
    } catch {
      this.user = null;
    }
  }

  saveSession() {
    if (this.user) {
      localStorage.setItem(GH_SESSION_KEY, JSON.stringify(this.user));
    } else {
      localStorage.removeItem(GH_SESSION_KEY);
    }
  }

  async startOAuthLogin() {
    let { clientId, proxyUrl } = this.getOAuthConfig();
    if (!proxyUrl) {
      throw new Error('Missing Cloudflare Worker OAuth proxy URL.');
    }

    if (!clientId) {
      const configUrl = proxyUrl.replace(/\/oauth\/token\/?$/, '/oauth/config');
      const res = await fetch(configUrl);
      if (res.ok) {
        const data = await res.json();
        clientId = data.clientId || '';
      }
    }

    if (!clientId) {
      throw new Error('OAuth Client ID not configured on Worker yet.');
    }

    const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(GH_OAUTH_STATE_KEY, state);

    const redirectUri = window.location.origin + window.location.pathname;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'read:user gist',
      state,
    });

    window.location.href = `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleOAuthCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!code) return null;

    const expectedState = sessionStorage.getItem(GH_OAUTH_STATE_KEY);
    sessionStorage.removeItem(GH_OAUTH_STATE_KEY);

    // Clean ?code=...&state=... from URL bar
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);

    if (!expectedState || state !== expectedState) {
      throw new Error('OAuth state mismatch. Please try signing in again.');
    }

    const { proxyUrl } = this.getOAuthConfig();
    if (!proxyUrl) {
      throw new Error('Missing Cloudflare Worker OAuth proxy URL.');
    }

    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, redirect_uri: cleanUrl }),
    });

    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(data.error || `OAuth token exchange failed (${res.status}).`);
    }

    return this.loginWithToken(data.access_token);
  }

  async loginWithToken(token) {
    const clean = (token || '').trim();
    if (!clean) throw new Error('Enter a GitHub Personal Access Token.');

    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${clean}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub rejected token (${res.status}).`);
    }
    const data = await res.json();
    this.user = {
      login: data.login,
      name: data.name || data.login,
      avatarUrl: data.avatar_url,
      htmlUrl: data.html_url,
      token: clean,
      authenticated: true,
    };
    this.saveSession();
    return this.user;
  }

  getToken() {
    return this.user?.token || null;
  }

  logout() {
    this.user = null;
    this.saveSession();
  }
}
