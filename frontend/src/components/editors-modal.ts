import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { api } from '../api';
import type { EditorConfig } from '../types';

@customElement('editors-modal')
export class EditorsModal extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ type: Array }) editors: EditorConfig[] = [];
  @property({ type: String }) defaultEditorId = 'vscode';

  @state() private draftEditors: EditorConfig[] = [];
  @state() private draftDefaultId = 'vscode';
  @state() private saving = false;
  @state() private error = '';

  static styles = css`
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
      max-width: 640px;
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
    }

    .body {
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .hint {
      font-size: 12px;
      color: var(--text-muted);
      margin: 0;
    }

    .editor-card {
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-default);
      border-radius: 8px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .editor-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }

    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }

    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11px;
      color: var(--text-muted);
    }

    input[type='text'] {
      background: var(--bg-input);
      border: 1px solid var(--border-default);
      border-radius: 5px;
      color: var(--text-primary);
      padding: 6px 8px;
      font-size: 12px;
      outline: none;
    }

    input[type='text']:focus {
      border-color: #4f8cff;
    }

    .radio-label {
      flex-direction: row;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--text-primary);
      cursor: pointer;
    }

    .remove-btn {
      background: transparent;
      border: 1px solid #4c262c;
      color: #f87171;
      border-radius: 5px;
      padding: 3px 8px;
      font-size: 11px;
      cursor: pointer;
    }

    .add-btn {
      align-self: flex-start;
      background: var(--bg-btn);
      border: 1px dashed var(--border-strong);
      color: var(--accent);
      border-radius: 6px;
      padding: 7px 12px;
      font-size: 12px;
      cursor: pointer;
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

    .btn.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--on-accent);
      font-weight: 600;
    }

    .error {
      color: #fca5a5;
      font-size: 12px;
    }
  `;

  updated(changed: Map<string, unknown>) {
    if (changed.has('open') && this.open) {
      this.draftEditors = this.editors.map((e) => ({ ...e }));
      this.draftDefaultId = this.defaultEditorId;
      this.error = '';
    }
  }

  private updateField(index: number, key: keyof EditorConfig, value: string | boolean) {
    this.draftEditors = this.draftEditors.map((ed, i) =>
      i === index ? { ...ed, [key]: value } : ed
    );
  }

  private addEditor() {
    const id = `editor-${Date.now().toString(36)}`;
    this.draftEditors = [
      ...this.draftEditors,
      {
        id,
        name: 'Custom Editor',
        command: 'code',
        folderArgs: '{path}',
        workspaceArgs: '{path}',
        sshArgs: '--remote ssh-remote+{host} {path}',
        supportsSsh: true
      }
    ];
  }

  private removeEditor(index: number) {
    if (this.draftEditors.length <= 1) return;
    const removed = this.draftEditors[index];
    this.draftEditors = this.draftEditors.filter((_, i) => i !== index);
    if (this.draftDefaultId === removed.id) {
      this.draftDefaultId = this.draftEditors[0].id;
    }
  }

  private close() {
    this.dispatchEvent(new CustomEvent('close', { bubbles: true, composed: true }));
  }

  private async save() {
    this.error = '';
    this.saving = true;
    try {
      await api.updateSettings({
        defaultEditorId: this.draftDefaultId,
        editors: this.draftEditors
      });
      this.dispatchEvent(new CustomEvent('saved', { bubbles: true, composed: true }));
      this.close();
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Failed to save editor settings.';
    } finally {
      this.saving = false;
    }
  }

  render() {
    if (!this.open) return null;

    return html`
      <div class="backdrop" @click=${(e: Event) => e.target === e.currentTarget && this.close()}>
        <div class="dialog">
          <div class="header">
            <h2>Editors</h2>
            <button type="button" class="close-btn" @click=${this.close}>×</button>
          </div>
          <div class="body">
            <p class="hint">
              Configure CLI commands used to open projects. Use <code>{path}</code> and
              <code>{host}</code> placeholders in arguments.
            </p>

            ${this.draftEditors.map(
              (ed, idx) => html`
                <div class="editor-card">
                  <div class="editor-top">
                    <label class="radio-label">
                      <input
                        type="radio"
                        name="defaultEditor"
                        .checked=${this.draftDefaultId === ed.id}
                        @change=${() => {
                          this.draftDefaultId = ed.id;
                        }}
                      />
                      Default editor
                    </label>
                    ${this.draftEditors.length > 1
                      ? html`
                          <button
                            type="button"
                            class="remove-btn"
                            @click=${() => this.removeEditor(idx)}
                          >
                            Remove
                          </button>
                        `
                      : null}
                  </div>
                  <div class="grid">
                    <label>
                      Display Name
                      <input
                        type="text"
                        .value=${ed.name}
                        @input=${(e: Event) =>
                          this.updateField(idx, 'name', (e.target as HTMLInputElement).value)}
                      />
                    </label>
                    <label>
                      CLI Command
                      <input
                        type="text"
                        .value=${ed.command}
                        @input=${(e: Event) =>
                          this.updateField(idx, 'command', (e.target as HTMLInputElement).value)}
                      />
                    </label>
                    <label>
                      Folder / Workspace Args
                      <input
                        type="text"
                        .value=${ed.folderArgs}
                        @input=${(e: Event) => {
                          const v = (e.target as HTMLInputElement).value;
                          this.updateField(idx, 'folderArgs', v);
                          this.updateField(idx, 'workspaceArgs', v);
                        }}
                      />
                    </label>
                    <label>
                      SSH Args
                      <input
                        type="text"
                        .value=${ed.sshArgs}
                        @input=${(e: Event) =>
                          this.updateField(idx, 'sshArgs', (e.target as HTMLInputElement).value)}
                      />
                    </label>
                  </div>
                </div>
              `
            )}

            <button type="button" class="add-btn" @click=${this.addEditor}>+ Add Editor</button>
            ${this.error ? html`<div class="error">${this.error}</div>` : null}
          </div>
          <div class="footer">
            <button type="button" class="btn" @click=${this.close}>Cancel</button>
            <button type="button" class="btn primary" ?disabled=${this.saving} @click=${this.save}>
              ${this.saving ? 'Saving...' : 'Save Editors'}
            </button>
          </div>
        </div>
      </div>
    `;
  }
}
