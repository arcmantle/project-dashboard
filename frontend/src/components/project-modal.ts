import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { api } from '../api';
import {
  ACCENT_COLORS,
  type EditorConfig,
  type ProjectGroup,
  type ProjectType,
  type ProjectView,
  type SshHostEntry
} from '../types';
import './fs-browser';
import './pd-select';

type PickerMode = 'folder' | 'workspace' | 'manual' | 'ssh';

@customElement('project-modal')
export class ProjectModal extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ type: Array }) groups: ProjectGroup[] = [];
  @property({ type: Array }) editors: EditorConfig[] = [];
  @property({ type: String }) defaultGroupId = '';
  @property({ type: Object }) editingProject: ProjectView | null = null;

  @state() private mode: PickerMode = 'folder';
  @state() private manualType: ProjectType = 'folder';
  @state() private name = '';
  @state() private nameTouched = false;
  @state() private path = '';
  @state() private sshHost = '';
  @state() private groupId = '';
  @state() private color = ACCENT_COLORS[0];
  @state() private editorId = '';
  @state() private sshHosts: SshHostEntry[] = [];
  @state() private error = '';
  @state() private saving = false;

  static styles = css`
    :host {
      display: block;
    }

    .backdrop {
      position: fixed;
      inset: 0;
      background: var(--bg-backdrop);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 100;
      padding: 16px;
    }

    .dialog {
      width: 100%;
      max-width: 780px;
      max-height: 90vh;
      overflow-y: auto;
      background: var(--bg-surface);
      border: 1px solid var(--border-default);
      border-radius: 10px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
      color: var(--text-primary);
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      border-bottom: 1px solid var(--border-subtle);
    }

    .header h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 500;
    }

    .close-btn {
      background: transparent;
      border: none;
      color: var(--text-muted);
      font-size: 20px;
      cursor: pointer;
      line-height: 1;
      padding: 2px 6px;
    }

    .close-btn:hover {
      color: var(--text-primary);
    }

    .body {
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .type-list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }

    .type-btn {
      text-align: left;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-default);
      border-radius: 7px;
      padding: 10px 12px;
      color: var(--text-secondary);
      cursor: pointer;
      font-size: 13px;
      transition: border-color 0.12s ease, background-color 0.12s ease;
    }

    .type-btn:hover {
      background: var(--bg-option-hover);
    }

    .type-btn.active {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--text-primary);
    }

    .type-sub {
      display: block;
      font-size: 11px;
      color: var(--text-muted);
      margin-top: 2px;
    }

    .type-btn.active .type-sub {
      color: var(--text-secondary);
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    label {
      font-size: 12px;
      color: var(--text-muted);
    }

    input {
      background: var(--bg-input);
      border: 1px solid var(--border-default);
      border-radius: 6px;
      color: var(--text-primary);
      padding: 8px 10px;
      font-size: 13px;
      outline: none;
      width: 100%;
    }

    input:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--focus-ring);
    }

    .swatches {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }

    .swatch {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      border: 2px solid transparent;
      cursor: pointer;
      padding: 0;
    }

    .swatch.active {
      border-color: var(--text-primary);
      transform: scale(1.1);
    }

    .ssh-chips {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .chip {
      background: var(--bg-btn);
      border: 1px solid var(--border-default);
      border-radius: 999px;
      color: var(--text-secondary);
      font-size: 12px;
      padding: 3px 10px;
      cursor: pointer;
    }

    .chip:hover {
      background: var(--bg-btn-hover);
      border-color: #4f8cff;
    }

    .error {
      color: #fca5a5;
      background: #3d1c20;
      border: 1px solid #7f2932;
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 12px;
    }

    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding: 14px 20px;
      border-top: 1px solid var(--border-subtle);
    }

    .btn {
      border-radius: 6px;
      padding: 8px 14px;
      font-size: 13px;
      cursor: pointer;
      border: 1px solid var(--border-default);
      background: var(--bg-btn);
      color: var(--text-primary);
    }

    .btn:hover {
      background: var(--bg-btn-hover);
    }

    .btn.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--on-accent);
      font-weight: 600;
    }

    .btn.primary:hover:not(:disabled) {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: default;
    }
  `;

  updated(changed: Map<string, unknown>) {
    if (changed.has('open') && this.open) {
      this.initializeForm();
      void this.loadSshHosts();
    }
  }

  private initializeForm() {
    this.error = '';
    this.saving = false;

    if (this.editingProject) {
      const p = this.editingProject;
      this.mode = p.type === 'ssh' ? 'ssh' : 'manual';
      this.manualType = p.type;
      this.name = p.name;
      this.nameTouched = true;
      this.path = p.path;
      this.sshHost = p.sshHost ?? '';
      this.groupId = p.groupId;
      this.color = p.color || ACCENT_COLORS[0];
      this.editorId = p.editorId ?? '';
    } else {
      this.mode = 'folder';
      this.manualType = 'folder';
      this.name = '';
      this.nameTouched = false;
      this.path = '';
      this.sshHost = '';
      this.groupId = this.defaultGroupId || this.groups[0]?.id || '';
      this.color = ACCENT_COLORS[0];
      this.editorId = '';
    }
  }

  private async loadSshHosts() {
    try {
      this.sshHosts = await api.listSshHosts();
    } catch {
      this.sshHosts = [];
    }
  }

  private getEffectiveType(): ProjectType {
    if (this.mode === 'folder') return 'folder';
    if (this.mode === 'workspace') return 'workspace';
    if (this.mode === 'ssh') return 'ssh';
    return this.manualType;
  }

  private onPathSelected(e: CustomEvent<{ path: string; name: string }>) {
    this.path = e.detail.path;
    if (!this.nameTouched || !this.name.trim()) {
      this.name = e.detail.name;
    }
  }

  private close() {
    this.dispatchEvent(new CustomEvent('close', { bubbles: true, composed: true }));
  }

  private async submit(e: Event) {
    e.preventDefault();
    this.error = '';

    const type = this.getEffectiveType();
    const trimmedPath = this.path.trim();
    const trimmedHost = this.sshHost.trim();
    let trimmedName = this.name.trim();

    if (!trimmedPath) {
      this.error = 'Path is required.';
      return;
    }

    if (type === 'ssh' && !trimmedHost) {
      this.error = 'SSH host is required for SSH targets.';
      return;
    }

    if (!trimmedName) {
      const clean = trimmedPath.replace(/[\\/]+$/, '');
      const base = clean.split(/[\\/]/).pop() || trimmedHost || 'Project';
      trimmedName = base.endsWith('.code-workspace')
        ? base.slice(0, -'.code-workspace'.length)
        : base;
    }

    this.saving = true;
    try {
      const payload = {
        groupId: this.groupId || this.groups[0]?.id || 'default',
        name: trimmedName,
        type,
        path: trimmedPath,
        sshHost: type === 'ssh' ? trimmedHost : null,
        color: this.color,
        editorId: this.editorId || null
      };

      if (this.editingProject) {
        await api.updateProject(this.editingProject.id, payload);
      } else {
        await api.createProject(payload);
      }

      this.dispatchEvent(new CustomEvent('saved', { bubbles: true, composed: true }));
      this.close();
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Failed to save project.';
    } finally {
      this.saving = false;
    }
  }

  render() {
    if (!this.open) {
      return null;
    }

    const effectiveType = this.getEffectiveType();

    return html`
      <div class="backdrop" @click=${(e: Event) => e.target === e.currentTarget && this.close()}>
        <form class="dialog" @submit=${this.submit}>
          <div class="header">
            <h2>${this.editingProject ? 'Edit Project' : 'Add Project'}</h2>
            <button type="button" class="close-btn" @click=${this.close}>×</button>
          </div>

          <div class="body">
            <div class="field">
              <label>Project Type</label>
              <div class="type-list">
                <button
                  type="button"
                  class="type-btn ${this.mode === 'folder' ? 'active' : ''}"
                  @click=${() => {
                    this.mode = 'folder';
                  }}
                >
                  Folder Project
                  <span class="type-sub">Browse and select a local folder</span>
                </button>
                <button
                  type="button"
                  class="type-btn ${this.mode === 'workspace' ? 'active' : ''}"
                  @click=${() => {
                    this.mode = 'workspace';
                  }}
                >
                  Workspace or File Project
                  <span class="type-sub">Select a .code-workspace or file</span>
                </button>
                <button
                  type="button"
                  class="type-btn ${this.mode === 'manual' ? 'active' : ''}"
                  @click=${() => {
                    this.mode = 'manual';
                  }}
                >
                  Enter manually
                  <span class="type-sub">Type or paste any path</span>
                </button>
                <button
                  type="button"
                  class="type-btn ${this.mode === 'ssh' ? 'active' : ''}"
                  @click=${() => {
                    this.mode = 'ssh';
                  }}
                >
                  SSH Target
                  <span class="type-sub">Remote host and folder path</span>
                </button>
              </div>
            </div>

            ${this.mode === 'folder' || this.mode === 'workspace'
              ? html`
                  <fs-browser
                    .mode=${this.mode === 'folder' ? 'folder' : 'file'}
                    .initialPath=${this.path}
                    @path-selected=${this.onPathSelected}
                  ></fs-browser>
                `
              : null}
            ${this.mode === 'manual'
              ? html`
                  <div class="field">
                    <label>Target Kind</label>
                    <pd-select
                      ariaLabel="Target Kind"
                      .value=${this.manualType}
                      .options=${[
                        { value: 'folder', label: 'Folder' },
                        { value: 'workspace', label: 'Workspace or File' },
                        { value: 'ssh', label: 'SSH Target' }
                      ]}
                      @change=${(e: CustomEvent<{ value: string }>) => {
                        this.manualType = e.detail.value as ProjectType;
                      }}
                    ></pd-select>
                  </div>
                `
              : null}
            ${effectiveType === 'ssh'
              ? html`
                  <div class="field">
                    <label>SSH Host (from ~/.ssh/config or user@host)</label>
                    <input
                      type="text"
                      placeholder="e.g. prod-box or ubuntu@10.0.0.5"
                      .value=${this.sshHost}
                      @input=${(e: Event) => {
                        this.sshHost = (e.target as HTMLInputElement).value;
                      }}
                    />
                    ${this.sshHosts.length > 0
                      ? html`
                          <div class="ssh-chips">
                            ${this.sshHosts.map(
                              (h) => html`
                                <button
                                  type="button"
                                  class="chip"
                                  title=${[h.user, h.hostName].filter(Boolean).join('@')}
                                  @click=${() => {
                                    this.sshHost = h.alias;
                                  }}
                                >
                                  ${h.alias}
                                </button>
                              `
                            )}
                          </div>
                        `
                      : null}
                  </div>
                `
              : null}

            <div class="field">
              <label>${effectiveType === 'ssh' ? 'Remote Path' : 'Path'}</label>
              <input
                type="text"
                placeholder=${effectiveType === 'ssh'
                  ? '/home/user/projects/my-app'
                  : '/Users/you/Developer/my-project'}
                .value=${this.path}
                @input=${(e: Event) => {
                  this.path = (e.target as HTMLInputElement).value;
                }}
              />
            </div>

            <div class="row-2">
              <div class="field">
                <label>Card Name</label>
                <input
                  type="text"
                  placeholder="Auto-filled from folder name"
                  .value=${this.name}
                  @input=${(e: Event) => {
                    this.name = (e.target as HTMLInputElement).value;
                    this.nameTouched = this.name.trim().length > 0;
                  }}
                />
              </div>

              <div class="field">
                <label>Group</label>
                <pd-select
                  ariaLabel="Group"
                  .value=${this.groupId}
                  .options=${this.groups.map((g) => ({ value: g.id, label: g.name }))}
                  @change=${(e: CustomEvent<{ value: string }>) => {
                    this.groupId = e.detail.value;
                  }}
                ></pd-select>
              </div>
            </div>

            <div class="row-2">
              <div class="field">
                <label>Card Accent Color</label>
                <div class="swatches">
                  ${ACCENT_COLORS.map(
                    (c) => html`
                      <button
                        type="button"
                        class="swatch ${this.color === c ? 'active' : ''}"
                        style="background-color: ${c}"
                        @click=${() => {
                          this.color = c;
                        }}
                      ></button>
                    `
                  )}
                </div>
              </div>

              <div class="field">
                <label>Editor Override</label>
                <pd-select
                  ariaLabel="Editor Override"
                  .value=${this.editorId}
                  .options=${[
                    { value: '', label: 'Use default editor' },
                    ...this.editors.map((ed) => ({ value: ed.id, label: ed.name }))
                  ]}
                  @change=${(e: CustomEvent<{ value: string }>) => {
                    this.editorId = e.detail.value;
                  }}
                ></pd-select>
              </div>
            </div>

            ${this.error ? html`<div class="error">${this.error}</div>` : null}
          </div>

          <div class="footer">
            <button type="button" class="btn" @click=${this.close}>Cancel</button>
            <button type="submit" class="btn primary" ?disabled=${this.saving}>
              ${this.saving ? 'Saving...' : this.editingProject ? 'Save Changes' : 'Add Project'}
            </button>
          </div>
        </form>
      </div>
    `;
  }
}
