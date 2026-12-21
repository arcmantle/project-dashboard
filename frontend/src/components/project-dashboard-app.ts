import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api } from '../api';
import type { EditorConfig, ProjectGroup, ProjectView } from '../types';
import './project-card';
import './project-modal';
import './editors-modal';
import './pd-select';
import './pd-tooltip';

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

  @state() private draggedGroupId: string | null = null;
  @state() private dragOverGroupId: string | null = null;
  @state() private dragOverGroupPosition: 'before' | 'after' | null = null;
  @state() private draggedProjectId: string | null = null;
  @state() private dragOverProjectId: string | null = null;
  @state() private dragOverDropGroupId: string | null = null;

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
      padding: 20px 24px 48px;
    }

    .search-wrap {
      position: relative;
      max-width: 380px;
      margin-bottom: 22px;
    }

    .search-icon {
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      width: 15px;
      height: 15px;
      color: var(--text-muted);
      pointer-events: none;
    }

    .search-input {
      width: 100%;
      background: var(--bg-search);
      border: 1px solid var(--border-default);
      border-radius: 8px;
      color: var(--text-primary);
      padding: 8px 14px 8px 36px;
      font-size: 13px;
      outline: none;
      transition: border-color 0.15s ease;
    }

    .search-input:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--focus-ring);
    }

    .group {
      position: relative;
      margin-bottom: 24px;
      transition: opacity 0.14s ease;
    }

    .group.dragging {
      opacity: 0.45;
    }

    .group.group-drop-before::before,
    .group.group-drop-after::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      height: 2px;
      background: var(--accent);
      pointer-events: none;
    }

    .group.group-drop-before::before {
      top: -12px;
    }

    .group.group-drop-after::after {
      bottom: -16px;
    }

    .group-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
    }

    .group-left {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .drag-handle {
      color: var(--text-faint);
      cursor: grab;
      padding: 4px 4px;
      font-size: 14px;
      line-height: 1;
      user-select: none;
      opacity: 0.55;
      transition: opacity 0.12s ease, color 0.12s ease;
    }

    .group-header:hover .drag-handle {
      opacity: 1;
      color: var(--text-muted);
    }

    .drag-handle:active {
      cursor: grabbing;
    }

    .group-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: transparent;
      border: none;
      color: var(--text-secondary);
      font-size: 15px;
      font-weight: 600;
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
      grid-template-columns: repeat(auto-fill, minmax(285px, 1fr));
      gap: 12px;
      border-radius: 8px;
      transition: outline-color 0.12s ease;
    }

    .cards-grid.card-drop-zone {
      outline: 2px dashed var(--accent);
      outline-offset: 6px;
    }

    .card-slot {
      border-radius: 8px;
      transition: opacity 0.14s ease, transform 0.12s ease, box-shadow 0.12s ease;
      cursor: grab;
    }

    .card-slot:active {
      cursor: grabbing;
    }

    .card-slot.dragging {
      opacity: 0.4;
    }

    .card-slot.drop-target {
      box-shadow: 0 0 0 2px var(--accent);
    }

    .empty-group {
      border: 1px dashed var(--border-default);
      border-radius: 6px;
      padding: 26px;
      text-align: center;
      color: var(--text-muted);
      font-size: 13px;
      transition: border-color 0.12s ease, background-color 0.12s ease;
    }

    .empty-group.card-drop-zone {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--text-primary);
    }

    .new-group-btn {
      background: transparent;
      border: none;
      color: var(--text-muted);
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      padding: 6px 4px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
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
      meta.setAttribute('content', this.theme === 'light' ? '#ffffff' : '#141b27');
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
    if (!window.confirm(`Remove "${project.name}" from the dashboard? Local files are not affected.`)) {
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

  private clearDragState() {
    this.draggedGroupId = null;
    this.dragOverGroupId = null;
    this.dragOverGroupPosition = null;
    this.draggedProjectId = null;
    this.dragOverProjectId = null;
    this.dragOverDropGroupId = null;
  }

  private onGroupDragStart(e: DragEvent, groupId: string) {
    this.draggedGroupId = groupId;
    this.draggedProjectId = null;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', `group:${groupId}`);
    }
  }

  private onGroupDragOver(e: DragEvent, targetGroupId: string) {
    if (!this.draggedGroupId) return;
    e.preventDefault();
    if (this.draggedGroupId === targetGroupId) {
      this.dragOverGroupId = null;
      this.dragOverGroupPosition = null;
      return;
    }

    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const pos: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    this.dragOverGroupId = targetGroupId;
    this.dragOverGroupPosition = pos;
  }

  private onGroupDragLeave(e: DragEvent, targetGroupId: string) {
    const current = e.currentTarget as HTMLElement;
    const related = e.relatedTarget as Node | null;
    if (related && current.contains(related)) return;
    if (this.dragOverGroupId === targetGroupId) {
      this.dragOverGroupId = null;
      this.dragOverGroupPosition = null;
    }
  }

  private async onGroupDrop(e: DragEvent, targetGroupId: string) {
    if (!this.draggedGroupId) return;
    e.preventDefault();
    const draggedId = this.draggedGroupId;
    const position = this.dragOverGroupPosition ?? 'before';
    this.clearDragState();

    if (draggedId === targetGroupId) return;

    const ordered = [...this.groups];
    const fromIdx = ordered.findIndex((g) => g.id === draggedId);
    if (fromIdx < 0) return;

    const [moved] = ordered.splice(fromIdx, 1);
    const targetIdx = ordered.findIndex((g) => g.id === targetGroupId);
    if (targetIdx < 0) return;

    const insertIdx = position === 'after' ? targetIdx + 1 : targetIdx;
    ordered.splice(insertIdx, 0, moved);
    this.groups = ordered.map((g, idx) => ({ ...g, order: idx }));

    try {
      await api.reorderGroups(this.groups.map((g) => g.id));
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to reorder groups.', true);
      await this.loadDashboard();
    }
  }

  private onProjectDragStart(e: DragEvent, projectId: string) {
    e.stopPropagation();
    this.draggedProjectId = projectId;
    this.draggedGroupId = null;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', `project:${projectId}`);
    }
  }

  private onProjectDragOver(e: DragEvent, targetProject: ProjectView) {
    if (!this.draggedProjectId) return;
    e.preventDefault();
    e.stopPropagation();
    if (this.draggedProjectId === targetProject.id) {
      this.dragOverProjectId = null;
      this.dragOverDropGroupId = null;
      return;
    }
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    this.dragOverProjectId = targetProject.id;
    this.dragOverDropGroupId = null;
  }

  private onProjectDragLeave(e: DragEvent, targetProjectId: string) {
    const current = e.currentTarget as HTMLElement;
    const related = e.relatedTarget as Node | null;
    if (related && current.contains(related)) return;
    if (this.dragOverProjectId === targetProjectId) {
      this.dragOverProjectId = null;
    }
  }

  private onGroupProjectsDragOver(e: DragEvent, groupId: string) {
    if (!this.draggedProjectId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    this.dragOverDropGroupId = groupId;
  }

  private onGroupProjectsDragLeave(e: DragEvent, groupId: string) {
    const current = e.currentTarget as HTMLElement;
    const related = e.relatedTarget as Node | null;
    if (related && current.contains(related)) return;
    if (this.dragOverDropGroupId === groupId) {
      this.dragOverDropGroupId = null;
    }
  }

  private async onProjectDropOnCard(e: DragEvent, targetProject: ProjectView) {
    if (!this.draggedProjectId || this.draggedProjectId === targetProject.id) return;
    e.preventDefault();
    e.stopPropagation();
    const draggedId = this.draggedProjectId;
    this.clearDragState();
    await this.moveProject(draggedId, targetProject.groupId, targetProject.id);
  }

  private async onProjectDropOnGroup(e: DragEvent, targetGroupId: string) {
    if (!this.draggedProjectId) return;
    e.preventDefault();
    const draggedId = this.draggedProjectId;
    this.clearDragState();
    await this.moveProject(draggedId, targetGroupId, null);
  }

  private async moveProject(
    draggedId: string,
    targetGroupId: string,
    beforeProjectId: string | null
  ) {
    const dragged = this.projects.find((p) => p.id === draggedId);
    if (!dragged) return;

    const sourceGroupId = dragged.groupId;
    const byGroup = new Map<string, ProjectView[]>();
    for (const g of this.groups) {
      byGroup.set(
        g.id,
        this.projects
          .filter((p) => p.groupId === g.id && p.id !== draggedId)
          .sort((a, b) => a.order - b.order)
      );
    }

    const targetList = byGroup.get(targetGroupId) ?? [];
    const updatedDragged: ProjectView = { ...dragged, groupId: targetGroupId };
    if (beforeProjectId) {
      const insertAt = targetList.findIndex((p) => p.id === beforeProjectId);
      if (insertAt >= 0) {
        targetList.splice(insertAt, 0, updatedDragged);
      } else {
        targetList.push(updatedDragged);
      }
    } else {
      targetList.push(updatedDragged);
    }
    byGroup.set(targetGroupId, targetList);

    const nextProjects: ProjectView[] = [];
    const affectedGroupIds = new Set<string>([sourceGroupId, targetGroupId]);
    const payload: Array<{ groupId: string; projectIds: string[] }> = [];

    for (const g of this.groups) {
      const list = (byGroup.get(g.id) ?? []).map((p, idx) => ({ ...p, order: idx }));
      nextProjects.push(...list);
      if (affectedGroupIds.has(g.id)) {
        payload.push({ groupId: g.id, projectIds: list.map((p) => p.id) });
      }
    }

    this.projects = nextProjects;

    try {
      await api.reorderProjects(payload);
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Failed to reorder projects.', true);
      await this.loadDashboard();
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

          <pd-tooltip text="Configure editors">
            <button type="button" class="btn" @click=${() => (this.editorsModalOpen = true)}>
              Editors
            </button>
          </pd-tooltip>

          <pd-tooltip
            .text=${this.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            <button
              type="button"
              class="btn theme-btn"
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
          </pd-tooltip>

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

                const groupDropClass =
                  this.dragOverGroupId === group.id
                    ? this.dragOverGroupPosition === 'after'
                      ? 'group-drop-after'
                      : 'group-drop-before'
                    : '';

                return html`
                  <section
                    class="group ${this.draggedGroupId === group.id ? 'dragging' : ''} ${groupDropClass}"
                    @dragover=${(e: DragEvent) => this.onGroupDragOver(e, group.id)}
                    @dragleave=${(e: DragEvent) => this.onGroupDragLeave(e, group.id)}
                    @drop=${(e: DragEvent) => this.onGroupDrop(e, group.id)}
                    @dragend=${this.clearDragState}
                  >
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
                            <div class="group-left">
                              <pd-tooltip text="Drag to reorder group">
                                <span
                                  class="drag-handle"
                                  draggable="true"
                                  @dragstart=${(e: DragEvent) => this.onGroupDragStart(e, group.id)}
                                >
                                  ⋮⋮
                                </span>
                              </pd-tooltip>
                              <button
                                type="button"
                                class="group-toggle"
                                @click=${() => this.toggleGroup(group)}
                              >
                                <span class="chevron ${group.collapsed ? 'collapsed' : ''}">▾</span>
                                <span>${group.name}</span>
                                <span class="group-count">(${items.length})</span>
                              </button>
                            </div>
                          `}

                      <div class="group-actions">
                        <pd-tooltip text="Add project to group">
                          <button
                            type="button"
                            class="small-btn"
                            @click=${() => this.openAddModal(group.id)}
                          >
                            + Project
                          </button>
                        </pd-tooltip>
                        <pd-tooltip text="Rename group">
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
                        </pd-tooltip>
                        ${this.groups.length > 1
                          ? html`
                              <pd-tooltip text="Delete group">
                                <button
                                  type="button"
                                  class="small-btn danger"
                                  @click=${() => this.deleteGroup(group)}
                                >
                                  Delete
                                </button>
                              </pd-tooltip>
                            `
                          : null}
                      </div>
                    </div>

                    ${!group.collapsed || hasSearch
                      ? items.length > 0
                        ? html`
                            <div
                              class="cards-grid ${this.dragOverDropGroupId === group.id
                                ? 'card-drop-zone'
                                : ''}"
                              @dragover=${(e: DragEvent) =>
                                this.onGroupProjectsDragOver(e, group.id)}
                              @dragleave=${(e: DragEvent) =>
                                this.onGroupProjectsDragLeave(e, group.id)}
                              @drop=${(e: DragEvent) => this.onProjectDropOnGroup(e, group.id)}
                            >
                              ${items.map(
                                (project) => html`
                                  <div
                                    class="card-slot ${this.draggedProjectId === project.id
                                      ? 'dragging'
                                      : ''} ${this.dragOverProjectId === project.id
                                      ? 'drop-target'
                                      : ''}"
                                    draggable="true"
                                    @dragstart=${(e: DragEvent) =>
                                      this.onProjectDragStart(e, project.id)}
                                    @dragover=${(e: DragEvent) =>
                                      this.onProjectDragOver(e, project)}
                                    @dragleave=${(e: DragEvent) =>
                                      this.onProjectDragLeave(e, project.id)}
                                    @drop=${(e: DragEvent) =>
                                      this.onProjectDropOnCard(e, project)}
                                    @dragend=${this.clearDragState}
                                  >
                                    <project-card
                                      .project=${project}
                                      .editorName=${this.getEditorName(project.editorId)}
                                      @open-project=${this.handleOpenProject}
                                      @edit-project=${(e: CustomEvent<{ project: ProjectView }>) =>
                                        this.openEditModal(e.detail.project)}
                                      @delete-project=${this.handleDeleteProject}
                                    ></project-card>
                                  </div>
                                `
                              )}
                            </div>
                          `
                        : html`
                            <div
                              class="empty-group ${this.dragOverDropGroupId === group.id
                                ? 'card-drop-zone'
                                : ''}"
                              @dragover=${(e: DragEvent) =>
                                this.onGroupProjectsDragOver(e, group.id)}
                              @dragleave=${(e: DragEvent) =>
                                this.onGroupProjectsDragLeave(e, group.id)}
                              @drop=${(e: DragEvent) => this.onProjectDropOnGroup(e, group.id)}
                            >
                              No projects in "${group.name}". Click <strong>+ Project</strong> or
                              drag a project card here.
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
