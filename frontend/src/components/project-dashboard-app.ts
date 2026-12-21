import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api } from '../api';
import type { EditorConfig, ProjectGroup, ProjectView } from '../types';
import './project-card';
import './project-modal';
import './editors-modal';
import './pd-select';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

@customElement('project-dashboard-app')
export class ProjectDashboardApp extends LitElement {
  @state() private groups: ProjectGroup[] = [];
  @state() private projects: ProjectView[] = [];
  @state() private editors: EditorConfig[] = [];
  @state() private defaultEditorId = 'vscode';
  @state() private search = '';
  @state() private loading = true;

  @state() private projectModalOpen = false;
  @state() private projectModalGroupId = '';
  @state() private editingProject: ProjectView | null = null;

  @state() private editorsModalOpen = false;

  @state() private addingGroup = false;
  @state() private newGroupName = '';
  @state() private renamingGroupId: string | null = null;
  @state() private renamingGroupName = '';

  @state() private toastMessage = '';
  @state() private toastError = false;
  @state() private installPrompt: BeforeInstallPromptEvent | null = null;
  @state() private theme: 'dark' | 'light' =
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

  private toastTimer: number | null = null;

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      background: var(--bg-app);
      color: var(--text-primary);
    }

    .topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      background: var(--bg-topbar);
      border-bottom: 1px solid var(--border-topbar);
      padding: 12px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    @media (display-mode: window-controls-overlay) {
      .topbar {
        min-height: max(env(titlebar-area-height, 44px), 44px);
        padding-top: 6px;
        padding-bottom: 6px;
        padding-left: calc(env(titlebar-area-x, 0px) + 14px);
        padding-right: calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 14px);
        flex-wrap: nowrap;
        -webkit-app-region: drag;
        app-region: drag;
      }

      .controls,
      .controls * {
        -webkit-app-region: no-drag;
        app-region: no-drag;
      }
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 16px;
      font-weight: 500;
      color: var(--text-primary);
    }

    .brand-icon {
      width: 20px;
      height: 20px;
      color: var(--text-secondary);
    }

    .controls {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .editor-select {
      width: auto;
      min-width: 220px;
    }

    .btn {
      background: var(--bg-btn);
      color: var(--text-primary);
      border: 1px solid var(--border-default);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 13px;
      cursor: pointer;
    }

    .btn:hover {
      background: var(--bg-btn-hover);
    }

    .theme-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
    }

    .theme-btn svg {
      width: 16px;
      height: 16px;
    }

    .btn.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--on-accent);
      font-weight: 600;
    }

    .btn.primary:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
    }

    .main {
      max-width: 1400px;
      margin: 0 auto;
      padding: 24px 28px 64px;
    }

    .search-wrap {
      position: relative;
      max-width: 440px;
      margin-bottom: 28px;
    }

    .search-icon {
      position: absolute;
      left: 14px;
      top: 50%;
      transform: translateY(-50%);
      width: 16px;
      height: 16px;
      color: var(--text-muted);
      pointer-events: none;
    }

    .search-input {
      width: 100%;
      background: var(--bg-search);
      border: 1px solid var(--border-default);
      border-radius: 999px;
      color: var(--text-primary);
      padding: 10px 16px 10px 40px;
      font-size: 14px;
      outline: none;
      transition: border-color 0.15s ease;
    }

    .search-input:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--focus-ring);
    }

    .group {
      margin-bottom: 32px;
    }

    .group-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }

    .group-toggle {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: transparent;
      border: none;
      color: var(--text-secondary);
      font-size: 20px;
      font-weight: 400;
      cursor: pointer;
      padding: 2px 4px;
    }

    .group-toggle:hover {
      color: var(--text-primary);
    }

    .chevron {
      display: inline-block;
      font-size: 14px;
      transition: transform 0.15s ease;
      color: var(--text-muted);
    }

    .chevron.collapsed {
      transform: rotate(-90deg);
    }

    .group-count {
      font-size: 12px;
      color: var(--text-faint);
      margin-left: 4px;
    }

    .group-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      opacity: 0.75;
      transition: opacity 0.12s ease;
    }

    .group:hover .group-actions {
      opacity: 1;
    }

    .small-btn {
      background: transparent;
      border: 1px solid transparent;
      border-radius: 5px;
      color: var(--text-muted);
      padding: 4px 8px;
      font-size: 12px;
      cursor: pointer;
    }

    .small-btn:hover {
      background: var(--bg-btn);
      border-color: var(--border-default);
      color: var(--text-primary);
    }

    .small-btn.danger:hover {
      background: #471d23;
      border-color: #7c2d37;
      color: #fecaca;
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 16px;
    }

    .empty-group {
      border: 1px dashed var(--border-default);
      border-radius: 6px;
      padding: 26px;
      text-align: center;
      color: var(--text-muted);
      font-size: 13px;
    }

    .new-group-btn {
      background: transparent;
      border: none;
      color: var(--text-muted);
      font-size: 20px;
      font-weight: 400;
      cursor: pointer;
      padding: 6px 2px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .new-group-btn:hover {
      color: var(--text-primary);
    }

    .inline-form {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .inline-input {
      background: var(--bg-input);
      border: 1px solid var(--accent);
      border-radius: 6px;
      color: var(--text-primary);
      padding: 6px 10px;
      font-size: 15px;
      outline: none;
    }

    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: var(--bg-toast);
      border: 1px solid var(--border-strong);
      color: #edf2f8;
      padding: 10px 16px;
      border-radius: 8px;
      font-size: 13px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      z-index: 200;
    }

    .toast.error {
      background: #3f1b20;
      border-color: #8f343d;
      color: #fecaca;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    void this.loadDashboard();
    window.addEventListener('beforeinstallprompt', this.onBeforeInstallPrompt);
    window.addEventListener('keydown', this.onKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('beforeinstallprompt', this.onBeforeInstallPrompt);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private onBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    this.installPrompt = e as BeforeInstallPromptEvent;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') {
      this.projectModalOpen = false;
      this.editorsModalOpen = false;
      this.addingGroup = false;
      this.renamingGroupId = null;
    }
  };

  private toggleTheme() {
    this.theme = this.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = this.theme;
    localStorage.setItem('pd-theme', this.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', this.theme === 'light' ? '#f0f4f9' : '#0f141d');
    }
  }

  private async installApp() {
    if (!this.installPrompt) return;
    await this.installPrompt.prompt();
    await this.installPrompt.userChoice;
    this.installPrompt = null;
  }

  private showToast(message: string, isError = false) {
    this.toastMessage = message;
    this.toastError = isError;
    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastMessage = '';
    }, 3400);
  }

  private async loadDashboard() {
    try {
      const data = await api.getDashboard();
      this.groups = data.groups;
      this.projects = data.projects;
      this.editors = data.editors;
      this.defaultEditorId = data.defaultEditorId;
    } catch (e) {
      this.showToast(e instanceof Error ? e.message : 'Failed to load dashboard.', true);
    } finally {
      this.loading = false;
    }
  }

  private getEditorName(editorId: string | null): string {
    const id = editorId || this.defaultEditorId;
    return this.editors.find((e) => e.id === id)?.name ?? 'VS Code';
  }

  private async onDefaultEditorChange(e: CustomEvent<{ value: string }>) {
    const nextId = e.detail.value;
    this.defaultEditorId = nextId;
    try {
      await api.updateSettings({ defaultEditorId: nextId });
      this.showToast(`Default editor set to ${this.getEditorName(nextId)}.`);
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to update editor.', true);
    }
  }

  private openAddModal(groupId?: string) {
    this.editingProject = null;
    this.projectModalGroupId = groupId || this.groups[0]?.id || '';
    this.projectModalOpen = true;
  }

  private openEditModal(project: ProjectView) {
    this.editingProject = project;
    this.projectModalGroupId = project.groupId;
    this.projectModalOpen = true;
  }

  private async handleOpenProject(e: CustomEvent<{ project: ProjectView }>) {
    const project = e.detail.project;
    try {
      const res = await api.openProject(project.id);
      this.showToast(`Opened "${res.project}" in ${res.editor}.`);
    } catch (err) {
      const typed = err as Error & { fallbackUri?: string };
      if (typed.fallbackUri) {
        window.location.href = typed.fallbackUri;
        this.showToast(`Opening "${project.name}" via URI link.`);
      } else {
        this.showToast(typed.message || 'Failed to open project.', true);
      }
    }
  }

  private async handleDeleteProject(e: CustomEvent<{ project: ProjectView }>) {
    const project = e.detail.project;
    if (!window.confirm(`Remove "${project.name}" from the dashboard?`)) {
      return;
    }
    try {
      await api.deleteProject(project.id);
      await this.loadDashboard();
      this.showToast(`Removed "${project.name}".`);
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to remove project.', true);
    }
  }

  private async toggleGroup(group: ProjectGroup) {
    try {
      await api.updateGroup(group.id, { collapsed: !group.collapsed });
      this.groups = this.groups.map((g) =>
        g.id === group.id ? { ...g, collapsed: !g.collapsed } : g
      );
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to update group.', true);
    }
  }

  private async createGroup(e: Event) {
    e.preventDefault();
    const name = this.newGroupName.trim();
    if (!name) return;
    try {
      await api.createGroup(name);
      this.newGroupName = '';
      this.addingGroup = false;
      await this.loadDashboard();
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to create group.', true);
    }
  }

  private async submitRenameGroup(e: Event, groupId: string) {
    e.preventDefault();
    const name = this.renamingGroupName.trim();
    if (!name) return;
    try {
      await api.updateGroup(groupId, { name });
      this.renamingGroupId = null;
      await this.loadDashboard();
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to rename group.', true);
    }
  }

  private async deleteGroup(group: ProjectGroup) {
    const count = this.projects.filter((p) => p.groupId === group.id).length;
    const msg =
      count > 0
        ? `Delete group "${group.name}" and its ${count} project card(s)?`
        : `Delete group "${group.name}"?`;
    if (!window.confirm(msg)) return;
    try {
      await api.deleteGroup(group.id);
      await this.loadDashboard();
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to delete group.', true);
    }
  }

  private filterProjects(groupId: string): ProjectView[] {
    const term = this.search.trim().toLowerCase();
    return this.projects.filter((p) => {
      if (p.groupId !== groupId) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.path.toLowerCase().includes(term) ||
        (p.sshHost?.toLowerCase().includes(term) ?? false) ||
        (p.gitBranch?.toLowerCase().includes(term) ?? false)
      );
    });
  }

  render() {
    const hasSearch = this.search.trim().length > 0;

    return html`
      <header class="topbar">
        <div class="brand">
          <svg class="brand-icon" viewBox="0 0 24 24" fill="currentColor">
            <rect x="2" y="2" width="5" height="5" rx="1"></rect>
            <rect x="9.5" y="2" width="5" height="5" rx="1"></rect>
            <rect x="17" y="2" width="5" height="5" rx="1"></rect>
            <rect x="2" y="9.5" width="5" height="5" rx="1"></rect>
            <rect x="9.5" y="9.5" width="5" height="5" rx="1"></rect>
            <rect x="17" y="9.5" width="5" height="5" rx="1"></rect>
            <rect x="2" y="17" width="5" height="5" rx="1"></rect>
            <rect x="9.5" y="17" width="5" height="5" rx="1"></rect>
            <rect x="17" y="17" width="5" height="5" rx="1"></rect>
          </svg>
          <span>Project Dashboard</span>
        </div>

        <div class="controls">
          <pd-select
            class="editor-select"
            ariaLabel="Default editor"
            prefix="Open in:"
            .value=${this.defaultEditorId}
            .options=${this.editors.map((ed) => ({ value: ed.id, label: ed.name }))}
            @change=${this.onDefaultEditorChange}
          ></pd-select>

          <button type="button" class="btn" @click=${() => (this.editorsModalOpen = true)}>
            Editors
          </button>

          <button
            type="button"
            class="btn theme-btn"
            title=${this.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label=${this.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            @click=${this.toggleTheme}
          >
            ${this.theme === 'dark'
              ? html`
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="4"></circle>
                    <path
                      d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
                    ></path>
                  </svg>
                `
              : html`
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                  </svg>
                `}
          </button>

          ${this.installPrompt
            ? html`
                <button type="button" class="btn" @click=${this.installApp}>Install App</button>
              `
            : null}

          <button type="button" class="btn primary" @click=${() => this.openAddModal()}>
            + Add Project
          </button>
        </div>
      </header>

      <main class="main">
        <div class="search-wrap">
          <svg
            class="search-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="11" cy="11" r="7"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            class="search-input"
            type="search"
            placeholder="Search projects, paths, branches, SSH hosts..."
            .value=${this.search}
            @input=${(e: Event) => {
              this.search = (e.target as HTMLInputElement).value;
            }}
          />
        </div>

        ${this.loading
          ? html`<div class="empty-group">Loading projects...</div>`
          : html`
              ${this.groups.map((group) => {
                const items = this.filterProjects(group.id);
                if (hasSearch && items.length === 0) {
                  return null;
                }

                return html`
                  <section class="group">
                    <div class="group-header">
                      ${this.renamingGroupId === group.id
                        ? html`
                            <form
                              class="inline-form"
                              @submit=${(e: Event) => this.submitRenameGroup(e, group.id)}
                            >
                              <input
                                class="inline-input"
                                type="text"
                                .value=${this.renamingGroupName}
                                @input=${(e: Event) => {
                                  this.renamingGroupName = (e.target as HTMLInputElement).value;
                                }}
                              />
                              <button type="submit" class="btn primary">Save</button>
                              <button
                                type="button"
                                class="btn"
                                @click=${() => (this.renamingGroupId = null)}
                              >
                                Cancel
                              </button>
                            </form>
                          `
                        : html`
                            <button
                              type="button"
                              class="group-toggle"
                              @click=${() => this.toggleGroup(group)}
                            >
                              <span class="chevron ${group.collapsed ? 'collapsed' : ''}">▾</span>
                              <span>${group.name}</span>
                              <span class="group-count">(${items.length})</span>
                            </button>
                          `}

                      <div class="group-actions">
                        <button
                          type="button"
                          class="small-btn"
                          @click=${() => this.openAddModal(group.id)}
                        >
                          + Project
                        </button>
                        <button
                          type="button"
                          class="small-btn"
                          @click=${() => {
                            this.renamingGroupId = group.id;
                            this.renamingGroupName = group.name;
                          }}
                        >
                          Rename
                        </button>
                        ${this.groups.length > 1
                          ? html`
                              <button
                                type="button"
                                class="small-btn danger"
                                @click=${() => this.deleteGroup(group)}
                              >
                                Delete
                              </button>
                            `
                          : null}
                      </div>
                    </div>

                    ${!group.collapsed || hasSearch
                      ? items.length > 0
                        ? html`
                            <div class="cards-grid">
                              ${items.map(
                                (project) => html`
                                  <project-card
                                    .project=${project}
                                    .editorName=${this.getEditorName(project.editorId)}
                                    @open-project=${this.handleOpenProject}
                                    @edit-project=${(e: CustomEvent<{ project: ProjectView }>) =>
                                      this.openEditModal(e.detail.project)}
                                    @delete-project=${this.handleDeleteProject}
                                  ></project-card>
                                `
                              )}
                            </div>
                          `
                        : html`
                            <div class="empty-group">
                              No projects in "${group.name}". Click <strong>+ Project</strong> to
                              register a folder, workspace file, or SSH target.
                            </div>
                          `
                      : null}
                  </section>
                `;
              })}
              ${this.addingGroup
                ? html`
                    <form class="inline-form" @submit=${this.createGroup}>
                      <input
                        class="inline-input"
                        type="text"
                        placeholder="Group name..."
                        .value=${this.newGroupName}
                        @input=${(e: Event) => {
                          this.newGroupName = (e.target as HTMLInputElement).value;
                        }}
                      />
                      <button type="submit" class="btn primary">Create</button>
                      <button
                        type="button"
                        class="btn"
                        @click=${() => {
                          this.addingGroup = false;
                          this.newGroupName = '';
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  `
                : html`
                    <button
                      type="button"
                      class="new-group-btn"
                      @click=${() => {
                        this.addingGroup = true;
                      }}
                    >
                      <span>+</span>
                      <span>New Group</span>
                    </button>
                  `}
            `}
      </main>

      <project-modal
        .open=${this.projectModalOpen}
        .groups=${this.groups}
        .editors=${this.editors}
        .defaultGroupId=${this.projectModalGroupId}
        .editingProject=${this.editingProject}
        @close=${() => {
          this.projectModalOpen = false;
          this.editingProject = null;
        }}
        @saved=${() => this.loadDashboard()}
      ></project-modal>

      <editors-modal
        .open=${this.editorsModalOpen}
        .editors=${this.editors}
        .defaultEditorId=${this.defaultEditorId}
        @close=${() => {
          this.editorsModalOpen = false;
        }}
        @saved=${() => {
          void this.loadDashboard();
          this.showToast('Editor settings saved.');
        }}
      ></editors-modal>

      ${this.toastMessage
        ? html`<div class="toast ${this.toastError ? 'error' : ''}">${this.toastMessage}</div>`
        : null}
    `;
  }
}
