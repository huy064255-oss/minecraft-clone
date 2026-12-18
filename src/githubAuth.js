// GitHub profile login via GitHub REST API (compatible with static GitHub Pages)

const GH_SESSION_KEY = 'voxelcraft_github_session_v1';

export class GitHubAuth {
  constructor() {
    this.user = null; // { login, name, avatarUrl, htmlUrl, authenticated }
    this.loadSession();
  }

  loadSession() {
    try {
      const raw = localStorage.getItem(GH_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.login) {
          this.user = parsed;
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
      authenticated: true,
    };
    this.saveSession();
    return this.user;
  }

  async loginWithUsername(username) {
    const clean = (username || '').trim().replace(/^@/, '');
    if (!clean) throw new Error('Enter a GitHub username.');

    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) {
      throw new Error(`GitHub user "${clean}" not found (${res.status}).`);
    }
    const data = await res.json();
    this.user = {
      login: data.login,
      name: data.name || data.login,
      avatarUrl: data.avatar_url,
      htmlUrl: data.html_url,
      authenticated: false,
    };
    this.saveSession();
    return this.user;
  }

  logout() {
    this.user = null;
    this.saveSession();
  }
}
