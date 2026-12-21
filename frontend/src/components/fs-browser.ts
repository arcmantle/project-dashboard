import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { api } from '../api';
import type { FileSystemEntry } from '../types';

@customElement('fs-browser')
export class FsBrowser extends LitElement {
  @property({ type: String }) mode: 'folder' | 'file' = 'folder';
  @property({ type: String }) initialPath = '';

  @state() private currentPath = '';
  @state() private parentPath: string | null = null;
  @state() private homePath = '';
  @state() private entries: FileSystemEntry[] = [];
  @state() private filter = '';
  @state() private loading = false;
  @state() private error = '';

  static styles = css`
    :host {
      display: block;
    }

    .browser {
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-default);
      border-radius: 8px;
      overflow: hidden;
    }

    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      background: var(--bg-topbar);
      border-bottom: 1px solid var(--border-subtle);
    }

    .nav-btn {
      background: var(--bg-btn);
      color: var(--text-primary);
      border: 1px solid var(--border-default);
      border-radius: 5px;
      padding: 4px 9px;
      font-size: 12px;
      cursor: pointer;
    }

    .nav-btn:hover:not(:disabled) {
      background: var(--bg-btn-hover);
    }

    .nav-btn:disabled {
      opacity: 0.4;
      cursor: default;
    }

    .path-text {
      flex: 1;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      direction: rtl;
      text-align: left;
    }

    .filter-row {
      padding: 8px 10px;
      border-bottom: 1px solid var(--border-subtle);
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .filter-input {
      flex: 1;
      background: var(--bg-input);
      border: 1px solid var(--border-default);
      border-radius: 5px;
      color: var(--text-primary);
      padding: 6px 10px;
      font-size: 13px;
      outline: none;
    }

    .filter-input:focus {
      border-color: #4f8cff;
    }

    .select-current {
      background: var(--accent);
      color: var(--on-accent);
      border: none;
      border-radius: 5px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }

    .select-current:hover {
      background: var(--accent-hover);
    }

    .list {
      max-height: 240px;
      overflow-y: auto;
    }

    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 12px;
      border-bottom: 1px solid var(--border-subtle);
      cursor: pointer;
      font-size: 13px;
      color: var(--text-primary);
    }

    .row:hover {
      background: var(--bg-option-hover);
    }

    .row-main {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .row-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .badge {
      font-size: 10px;
      padding: 2px 6px;
      border-radius: 4px;
      background: #272c36;
      color: #93c5fd;
      flex-shrink: 0;
    }

    .badge.ws {
      background: #2a2438;
      color: #d8b4fe;
    }

    .pick-btn {
      background: transparent;
      color: #8ab4ff;
      border: 1px solid #334361;
      border-radius: 4px;
      padding: 2px 8px;
      font-size: 11px;
      cursor: pointer;
      flex-shrink: 0;
    }

    .pick-btn:hover {
      background: #253450;
    }

    .status {
      padding: 18px;
      text-align: center;
      font-size: 13px;
      color: #8a92a3;
    }

    .error {
      color: #f87171;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    void this.load(this.initialPath || null);
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('mode') && this.currentPath) {
      void this.load(this.currentPath);
    }
  }

  private async load(path: string | null) {
    this.loading = true;
    this.error = '';
    try {
      const res = await api.listFs(path, this.mode);
      this.currentPath = res.currentPath;
      this.parentPath = res.parentPath;
      this.homePath = res.homePath;
      this.entries = res.entries;
      this.filter = '';
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Failed to list directory.';
    } finally {
      this.loading = false;
    }
  }

  private pickPath(fullPath: string) {
    const clean = fullPath.replace(/[\\/]+$/, '');
    const base = clean.split(/[\\/]/).pop() || clean;
    const name = base.endsWith('.code-workspace')
      ? base.slice(0, -'.code-workspace'.length)
      : base;

    this.dispatchEvent(
      new CustomEvent('path-selected', {
        detail: { path: fullPath, name },
        bubbles: true,
        composed: true
      })
    );
  }

  render() {
    const term = this.filter.trim().toLowerCase();
    const filtered = term
      ? this.entries.filter((e) => e.name.toLowerCase().includes(term))
      : this.entries;

    return html`
      <div class="browser">
        <div class="toolbar">
          <button
            type="button"
            class="nav-btn"
            ?disabled=${!this.parentPath || this.loading}
            @click=${() => this.load(this.parentPath)}
          >
            Up
          </button>
          <button
            type="button"
            class="nav-btn"
            ?disabled=${!this.homePath || this.loading}
            @click=${() => this.load(this.homePath)}
          >
            Home
          </button>
          <span class="path-text" title=${this.currentPath === '__drives__' ? 'Drives' : this.currentPath}>
            ${this.currentPath === '__drives__' ? 'Drives' : this.currentPath}
          </span>
        </div>

        <div class="filter-row">
          <input
            class="filter-input"
            type="text"
            placeholder="Filter items in this folder..."
            .value=${this.filter}
            @input=${(e: Event) => {
              this.filter = (e.target as HTMLInputElement).value;
            }}
          />
          ${this.mode === 'folder' && this.currentPath && this.currentPath !== '__drives__'
            ? html`
                <button
                  type="button"
                  class="select-current"
                  @click=${() => this.pickPath(this.currentPath)}
                >
                  Use This Folder
                </button>
              `
            : null}
        </div>

        <div class="list">
          ${this.loading
            ? html`<div class="status">Loading...</div>`
            : this.error
              ? html`<div class="status error">${this.error}</div>`
              : filtered.length === 0
                ? html`<div class="status">No matching items.</div>`
                : filtered.map(
                    (entry) => html`
                      <div
                        class="row"
                        @click=${() => {
                          if (entry.isDirectory) {
                            void this.load(entry.fullPath);
                          } else {
                            this.pickPath(entry.fullPath);
                          }
                        }}
                      >
                        <div class="row-main">
                          <span>${entry.isDirectory ? '📁' : '📄'}</span>
                          <span class="row-name">${entry.name}</span>
                          ${entry.isGitRepo ? html`<span class="badge">git</span>` : null}
                          ${entry.isWorkspaceFile
                            ? html`<span class="badge ws">workspace</span>`
                            : null}
                        </div>
                        ${this.mode === 'folder' && entry.isDirectory
                          ? html`
                              <button
                                type="button"
                                class="pick-btn"
                                @click=${(e: Event) => {
                                  e.stopPropagation();
                                  this.pickPath(entry.fullPath);
                                }}
                              >
                                Select
                              </button>
                            `
                          : !entry.isDirectory
                            ? html`
                                <button
                                  type="button"
                                  class="pick-btn"
                                  @click=${(e: Event) => {
                                    e.stopPropagation();
                                    this.pickPath(entry.fullPath);
                                  }}
                                >
                                  Select
                                </button>
                              `
                            : null}
                      </div>
                    `
                  )}
        </div>
      </div>
    `;
  }
}
