import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ProjectView } from '../types';
import './pd-tooltip';

@customElement('project-card')
export class ProjectCard extends LitElement {
  @property({ type: Object }) project!: ProjectView;
  @property({ type: String }) editorName = 'VS Code';

  static styles = css`
    :host {
      display: block;
      height: 100%;
    }

    .card {
      position: relative;
      background: var(--bg-card);
      border-radius: 8px;
      overflow: hidden;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 9px;
      padding: 14px 14px 11px;
      height: 100%;
      box-sizing: border-box;
      border: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-card);
      transition: transform 0.12s ease, border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
      user-select: none;
    }

    .header-block {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .card:hover {
      background: var(--bg-card-hover);
      border-color: var(--border-strong);
      box-shadow: var(--shadow-card-hover);
      transform: translateY(-1px);
    }

    .card:active {
      transform: translateY(0);
    }

    .card.missing {
      opacity: 0.65;
    }

    .accent {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
    }

    .card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
    }

    .title-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }

    .actions {
      position: absolute;
      top: 10px;
      right: 10px;
      display: flex;
      gap: 4px;
      padding-left: 8px;
      background: linear-gradient(90deg, transparent, var(--bg-card-hover) 24%);
      opacity: 0;
      transition: opacity 0.12s ease;
      z-index: 2;
    }

    .card:hover .actions,
    .card:focus-within .actions {
      opacity: 1;
    }

    .icon-btn {
      background: var(--bg-btn);
      color: var(--text-secondary);
      border: 1px solid var(--border-default);
      border-radius: 4px;
      width: 22px;
      height: 22px;
      font-size: 12px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
    }

    .icon-btn:hover {
      background: var(--bg-btn-hover);
      color: var(--text-primary);
    }

    .icon-btn.danger:hover {
      background: #5c2329;
      border-color: #8f343d;
      color: #fecaca;
    }

    .title {
      font-size: 15px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--text-primary);
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .meta {
      display: flex;
      align-items: center;
      color: var(--text-muted);
      font-size: 12px;
      min-width: 0;
    }

    .meta-icon {
      flex-shrink: 0;
      width: 15px;
      height: 15px;
      color: var(--text-muted);
    }

    .path {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      direction: rtl;
      text-align: left;
      width: 100%;
    }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-top: auto;
      padding-top: 8px;
      border-top: 1px solid var(--border-subtle);
      min-width: 0;
    }

    .branch-info {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
      flex: 1 1 auto;
      color: var(--text-secondary);
      font-size: 11.5px;
      font-weight: 500;
    }

    .branch-icon {
      flex-shrink: 0;
      width: 12px;
      height: 12px;
      opacity: 0.75;
    }

    .branch-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }

    .status-pills {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .pill {
      background: var(--bg-pill);
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      padding: 1px 6px;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: var(--text-secondary);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .pill.warn {
      border-color: #7c2d12;
      color: #fca5a5;
    }
  `;

  private formatDisplayPath(): string {
    return this.project.type === 'ssh' && this.project.sshHost
      ? `${this.project.sshHost}:${this.project.path}`
      : this.project.path;
  }

  private renderTypeIcon() {
    if (this.project.type === 'ssh') {
      return html`
        <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="4" width="18" height="14" rx="2"></rect>
          <path d="M8 21h8M12 18v3M7 9l3 2.5L7 14M12 14h5"></path>
        </svg>
      `;
    }

    if (this.project.isGitRepo) {
      return html`
        <svg class="meta-icon" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M21.62 11.11l-8.73-8.73a1.3 1.3 0 0 0-1.84 0L9.22 4.21l2.32 2.32a1.54 1.54 0 0 1 1.95 1.96l2.24 2.24a1.54 1.54 0 1 1-.92.87l-2.09-2.09v5.5a1.55 1.55 0 1 1-1.27-.04V9.39a1.54 1.54 0 0 1-.84-2.02L8.32 5.08 2.38 11.02a1.3 1.3 0 0 0 0 1.84l8.73 8.73a1.3 1.3 0 0 0 1.84 0l8.67-8.64a1.3 1.3 0 0 0 0-1.84z"
          />
        </svg>
      `;
    }

    if (this.project.type === 'workspace') {
      return html`
        <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
        </svg>
      `;
    }

    return html`
      <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
      </svg>
    `;
  }

  render() {
    const fullTooltip =
      this.project.type === 'ssh' && this.project.sshHost
        ? `Open ${this.project.sshHost}:${this.project.path} in ${this.editorName}`
        : `Open ${this.project.path} in ${this.editorName}`;

    return html`
      <div
        class="card ${this.project.exists ? '' : 'missing'}"
        role="button"
        tabindex="0"
        title=${fullTooltip}
        @click=${() =>
          this.dispatchEvent(
            new CustomEvent('open-project', {
              detail: { project: this.project },
              bubbles: true,
              composed: true
            })
          )}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.dispatchEvent(
              new CustomEvent('open-project', {
                detail: { project: this.project },
                bubbles: true,
                composed: true
              })
            );
          }
        }}
      >
        <div class="accent" style="background-color: ${this.project.color || '#d6ad4f'}"></div>

        <div class="actions">
          <pd-tooltip text="Edit project">
            <button
              type="button"
              class="icon-btn"
              aria-label="Edit project"
              @click=${(e: Event) => {
                e.stopPropagation();
                this.dispatchEvent(
                  new CustomEvent('edit-project', {
                    detail: { project: this.project },
                    bubbles: true,
                    composed: true
                  })
                );
              }}
            >
              ✎
            </button>
          </pd-tooltip>
          <pd-tooltip text="Remove from dashboard">
            <button
              type="button"
              class="icon-btn danger"
              aria-label="Remove from dashboard"
              @click=${(e: Event) => {
                e.stopPropagation();
                this.dispatchEvent(
                  new CustomEvent('delete-project', {
                    detail: { project: this.project },
                    bubbles: true,
                    composed: true
                  })
                );
              }}
            >
              ×
            </button>
          </pd-tooltip>
        </div>

        <div class="header-block">
          <div class="card-top">
            <div class="title-wrap">
              ${this.renderTypeIcon()}
              <div class="title" title=${this.project.name}>${this.project.name}</div>
            </div>
          </div>

          <div class="meta">
            <span class="path" title=${this.formatDisplayPath()}>
              <bdi>${this.formatDisplayPath()}</bdi>
            </span>
          </div>
        </div>

        ${this.project.gitBranch || !this.project.exists || this.project.type === 'ssh'
          ? html`
              <div class="footer">
                ${this.project.gitBranch
                  ? html`
                      <span class="branch-info" title=${this.project.gitBranch}>
                        <svg
                          class="branch-icon"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <line x1="6" y1="3" x2="6" y2="15"></line>
                          <circle cx="18" cy="6" r="3"></circle>
                          <circle cx="6" cy="18" r="3"></circle>
                          <path d="M18 9a9 9 0 0 1-9 9"></path>
                        </svg>
                        <span class="branch-name">${this.project.gitBranch}</span>
                      </span>
                    `
                  : null}
                ${this.project.type === 'ssh' || !this.project.exists
                  ? html`
                      <span class="status-pills">
                        ${this.project.type === 'ssh' ? html`<span class="pill">SSH</span>` : null}
                        ${!this.project.exists ? html`<span class="pill warn">Missing</span>` : null}
                      </span>
                    `
                  : null}
              </div>
            `
          : null}
      </div>
    `;
  }
}
