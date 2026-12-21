import { LitElement, css, html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { api } from '../api';
import type { FileSystemEntry, FileSystemListResponse } from '../types';

interface BrowserColumn {
  path: string;
  parentPath: string | null;
  entries: FileSystemEntry[];
  selectedPath: string | null;
}

const LAST_BROWSE_KEY = 'pd-last-browse-root';

@customElement('fs-browser')
export class FsBrowser extends LitElement {
  @property({ type: String }) mode: 'folder' | 'file' = 'folder';
  @property({ type: String }) initialPath = '';

  @state() private columns: BrowserColumn[] = [];
  @state() private homePath = '';
  @state() private selectedPath = '';
  @state() private filter = '';
  @state() private error = '';

  @query('.columns') private columnsEl?: HTMLDivElement;

  private cache = new Map<string, FileSystemListResponse>();
  private requestSeq = 0;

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
      flex-shrink: 0;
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
      font-size: 12px;
      outline: none;
    }

    .filter-input:focus {
      border-color: var(--accent);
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
      flex-shrink: 0;
    }

    .select-current:hover {
      background: var(--accent-hover);
    }

    .columns {
      display: flex;
      height: 250px;
      overflow-x: auto;
      overflow-y: hidden;
      scroll-behavior: smooth;
    }

    .column {
      flex: 0 0 calc(100% / 3);
      min-width: 190px;
      height: 100%;
      overflow-y: auto;
      border-right: 1px solid var(--border-subtle);
      display: flex;
      flex-direction: column;
    }

    .column:last-child {
      border-right: none;
    }

    .column-empty {
      padding: 16px 12px;
      font-size: 12px;
      color: var(--text-faint);
      text-align: center;
      margin: auto 0;
    }

    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 10px;
      cursor: pointer;
      font-size: 12.5px;
      color: var(--text-primary);
      border-bottom: 1px solid transparent;
      user-select: none;
      flex-shrink: 0;
    }

    .row:hover {
      background: var(--bg-option-hover);
    }

    .row.selected {
      background: var(--bg-option-selected);
      color: var(--text-primary);
      font-weight: 500;
    }

    .row-main {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex: 1;
    }

    .row-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .row-right {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .badge {
      font-size: 9.5px;
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--bg-pill);
      color: var(--accent);
      border: 1px solid var(--border-subtle);
    }

    .badge.ws {
      color: #c084fc;
    }

    .chevron {
      font-size: 11px;
      color: var(--text-faint);
    }

    .error {
      padding: 10px 12px;
      font-size: 12px;
      color: #fca5a5;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    const savedRoot = localStorage.getItem(LAST_BROWSE_KEY);
    const startPath = this.initialPath || savedRoot || null;
    void this.loadRoot(startPath);
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('mode') && this.columns.length > 0) {
      const rootPath = this.columns[0].path;
      void this.loadRoot(rootPath);
    }
  }

  private async fetchDir(path: string | null): Promise<FileSystemListResponse> {
    const key = `${this.mode}:${path ?? '__default__'}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }
    const res = await api.listFs(path, this.mode);
    this.cache.set(`${this.mode}:${res.currentPath}`, res);
    if (!path) {
      this.cache.set(key, res);
    }
    return res;
  }

  private async loadRoot(path: string | null, preselectChild?: string) {
    const seq = ++this.requestSeq;
    this.error = '';
    try {
      const res = await this.fetchDir(path);
      if (seq !== this.requestSeq) return;
      this.homePath = res.homePath;
      localStorage.setItem(LAST_BROWSE_KEY, res.currentPath);

      const firstCol: BrowserColumn = {
        path: res.currentPath,
        parentPath: res.parentPath,
        entries: res.entries,
        selectedPath: preselectChild ?? null
      };

      if (preselectChild) {
        const childRes = await this.fetchDir(preselectChild);
        if (seq !== this.requestSeq) return;
        this.columns = [
          firstCol,
          {
            path: childRes.currentPath,
            parentPath: childRes.parentPath,
            entries: childRes.entries,
            selectedPath: null
          }
        ];
      } else {
        this.columns = [firstCol];
      }

      this.selectedPath = preselectChild ?? res.currentPath;
      this.scrollColumnsToEnd();
    } catch (e) {
      if (seq !== this.requestSeq) return;
      this.error = e instanceof Error ? e.message : 'Failed to list directory.';
    }
  }

  private async onRowClick(colIndex: number, entry: FileSystemEntry) {
    // Keep columns 0..colIndex completely stable (no flicker!) and highlight the clicked row.
    const nextCols = this.columns.slice(0, colIndex + 1).map((col, idx) =>
      idx === colIndex ? { ...col, selectedPath: entry.fullPath } : col
    );
    this.columns = nextCols;
    this.selectedPath = entry.fullPath;

    if (entry.isDirectory) {
      // Remember the parent column path so reopening the dialog shows the same sibling list.
      localStorage.setItem(LAST_BROWSE_KEY, nextCols[0].path);

      if (this.mode === 'folder') {
        this.emitSelection(entry.fullPath);
      }

      const seq = ++this.requestSeq;
      try {
        const childRes = await this.fetchDir(entry.fullPath);
        if (seq !== this.requestSeq) return;
        this.columns = [
          ...nextCols,
          {
            path: childRes.currentPath,
            parentPath: childRes.parentPath,
            entries: childRes.entries,
            selectedPath: null
          }
        ];
        this.scrollColumnsToEnd();
      } catch (e) {
        if (seq !== this.requestSeq) return;
        this.error = e instanceof Error ? e.message : 'Failed to open directory.';
      }
    } else {
      this.emitSelection(entry.fullPath);
    }
  }

  private scrollColumnsToEnd() {
    requestAnimationFrame(() => {
      if (this.columnsEl) {
        this.columnsEl.scrollLeft = this.columnsEl.scrollWidth;
      }
    });
  }

  private emitSelection(fullPath: string) {
    if (!fullPath || fullPath === '__drives__') return;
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

  private goUp() {
    const first = this.columns[0];
    if (!first?.parentPath) return;
    void this.loadRoot(first.parentPath, first.path);
  }

  render() {
    const firstCol = this.columns[0];
    const displayPath =
      this.selectedPath === '__drives__'
        ? 'Drives'
        : this.selectedPath || firstCol?.path || '';
    const term = this.filter.trim().toLowerCase();

    // Always render at least 3 column slots so the 3-column Miller grid never jumps in width.
    const visibleSlots = Math.max(3, this.columns.length);

    return html`
      <div class="browser">
        <div class="toolbar">
          <button
            type="button"
            class="nav-btn"
            ?disabled=${!firstCol?.parentPath}
            @click=${this.goUp}
          >
            Up
          </button>
          <button
            type="button"
            class="nav-btn"
            ?disabled=${!this.homePath}
            @click=${() => this.loadRoot(this.homePath)}
          >
            Home
          </button>
          <span class="path-text" title=${displayPath}>${displayPath}</span>
        </div>

        <div class="filter-row">
          <input
            class="filter-input"
            type="text"
            placeholder="Filter visible columns..."
            .value=${this.filter}
            @input=${(e: Event) => {
              this.filter = (e.target as HTMLInputElement).value;
            }}
          />
          ${this.mode === 'folder' && displayPath && displayPath !== 'Drives'
            ? html`
                <button
                  type="button"
                  class="select-current"
                  @click=${() => this.emitSelection(this.selectedPath || firstCol?.path || '')}
                >
                  Use Selected
                </button>
              `
            : null}
        </div>

        ${this.error ? html`<div class="error">${this.error}</div>` : null}

        <div class="columns">
          ${Array.from({ length: visibleSlots }, (_, colIndex) => {
            const col = this.columns[colIndex];
            if (!col) {
              return html`
                <div class="column">
                  <div class="column-empty">
                    ${colIndex === 0 ? 'Loading...' : 'Select a folder to preview'}
                  </div>
                </div>
              `;
            }

            const entries = term
              ? col.entries.filter((e) => e.name.toLowerCase().includes(term))
              : col.entries;

            return html`
              <div class="column">
                ${entries.length === 0
                  ? html`<div class="column-empty">Empty folder</div>`
                  : entries.map(
                      (entry) => html`
                        <div
                          class="row ${col.selectedPath === entry.fullPath ? 'selected' : ''}"
                          title=${entry.fullPath}
                          @click=${() => this.onRowClick(colIndex, entry)}
                        >
                          <div class="row-main">
                            <span>${entry.isDirectory ? '📁' : '📄'}</span>
                            <span class="row-name">${entry.name}</span>
                          </div>
                          <span class="row-right">
                            ${entry.isGitRepo ? html`<span class="badge">git</span>` : null}
                            ${entry.isWorkspaceFile
                              ? html`<span class="badge ws">ws</span>`
                              : null}
                            ${entry.isDirectory ? html`<span class="chevron">›</span>` : null}
                          </span>
                        </div>
                      `
                    )}
              </div>
            `;
          })}
        </div>
      </div>
    `;
  }
}
