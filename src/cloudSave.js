// Cloud world & inventory sync backed by a private GitHub Gist

const GIST_DESCRIPTION = 'VoxelCraft Cloud Saves';
const GIST_FILENAME = 'voxelcraft-cloud-saves.json';
const GIST_ID_KEY = 'voxelcraft_cloud_gist_id_v1';

export class CloudSaveSync {
  constructor() {
    this.gistId = localStorage.getItem(GIST_ID_KEY) || null;
    this.syncing = false;
    this.debounceTimer = null;
  }

  clearCache() {
    this.gistId = null;
    localStorage.removeItem(GIST_ID_KEY);
    clearTimeout(this.debounceTimer);
  }

  async findExistingGist(token) {
    if (this.gistId) {
      const check = await fetch(`https://api.github.com/gists/${this.gistId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
        },
      });
      if (check.ok) return check.json();
      this.gistId = null;
      localStorage.removeItem(GIST_ID_KEY);
    }

    const res = await fetch('https://api.github.com/gists?per_page=50', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub Gists error (${res.status})`);
    }
    const list = await res.json();
    const match = list.find(
      (g) => g.description === GIST_DESCRIPTION || (g.files && g.files[GIST_FILENAME])
    );
    if (!match) return null;

    this.gistId = match.id;
    localStorage.setItem(GIST_ID_KEY, match.id);

    const detailRes = await fetch(`https://api.github.com/gists/${match.id}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    return detailRes.ok ? detailRes.json() : null;
  }

  async pull(token) {
    const gist = await this.findExistingGist(token);
    if (!gist || !gist.files?.[GIST_FILENAME]?.content) {
      return null;
    }
    try {
      const parsed = JSON.parse(gist.files[GIST_FILENAME].content);
      return {
        worlds: Array.isArray(parsed.worlds) ? parsed.worlds : [],
        inventories: parsed.inventories && typeof parsed.inventories === 'object' ? parsed.inventories : {},
      };
    } catch {
      return null;
    }
  }

  async push(token, payload) {
    this.syncing = true;
    try {
      const body = {
        description: GIST_DESCRIPTION,
        public: false,
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(payload),
          },
        },
      };

      const url = this.gistId
        ? `https://api.github.com/gists/${this.gistId}`
        : 'https://api.github.com/gists';
      const method = this.gistId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        throw new Error(`Cloud save failed (${res.status})`);
      }

      const data = await res.json();
      this.gistId = data.id;
      localStorage.setItem(GIST_ID_KEY, data.id);
      return true;
    } finally {
      this.syncing = false;
    }
  }

  schedulePush(getToken, getPayload, onDone, onError, delayMs = 2000) {
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(async () => {
      const token = getToken();
      if (!token) return;
      try {
        await this.push(token, getPayload());
        onDone?.();
      } catch (err) {
        onError?.(err);
      }
    }, delayMs);
  }
}
