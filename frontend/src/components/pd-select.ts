import { LitElement, css, html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';

export interface SelectOption {
  value: string;
  label: string;
}

@customElement('pd-select')
export class PdSelect extends LitElement {
  @property({ type: Array }) options: SelectOption[] = [];
  @property({ type: String }) value = '';
  @property({ type: String }) placeholder = 'Select...';
  @property({ type: String }) prefix = '';
  @property({ type: String }) ariaLabel = '';

  @state() private isOpen = false;
  @state() private activeIndex = -1;

  @query('.trigger') private triggerEl!: HTMLButtonElement;
  @query('.menu') private menuEl!: HTMLDivElement;

  static styles = css`
    :host {
      display: inline-block;
      width: 100%;
    }

    .trigger {
      anchor-name: --pd-select-trigger;
      width: 100%;
      display: inline-flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: var(--bg-input);
      border: 1px solid var(--border-default);
      border-radius: 6px;
      color: var(--text-primary);
      padding: 7px 10px;
      font-size: 13px;
      font-family: inherit;
      line-height: 1.3;
      cursor: pointer;
      text-align: left;
      outline: none;
      transition: border-color 0.14s ease, background-color 0.14s ease;
    }

    .trigger:hover {
      background: var(--bg-card-hover);
      border-color: var(--border-strong);
    }

    .trigger:focus-visible,
    .trigger[aria-expanded='true'] {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--focus-ring);
    }

    .trigger-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }

    .prefix {
      color: var(--text-muted);
      margin-right: 4px;
    }

    .chevron {
      flex-shrink: 0;
      width: 14px;
      height: 14px;
      color: var(--text-muted);
      transition: transform 0.14s ease;
    }

    .trigger[aria-expanded='true'] .chevron {
      transform: rotate(180deg);
      color: var(--text-primary);
    }

    .menu {
      position: fixed;
      inset: auto;
      position-anchor: --pd-select-trigger;
      top: anchor(bottom);
      left: anchor(left);
      min-width: anchor-size(width);
      max-width: min(360px, calc(100vw - 16px));
      max-height: 260px;
      overflow-y: auto;
      margin: 4px 0 0;
      padding: 4px;
      background: var(--bg-popover);
      border: 1px solid var(--border-default);
      border-radius: 8px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
      color: var(--text-primary);
      position-try-fallbacks: flip-block, flip-inline;
    }

    .menu:not(:popover-open) {
      display: none;
    }

    .option {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: transparent;
      border: none;
      border-radius: 5px;
      color: var(--text-secondary);
      padding: 7px 10px;
      font-size: 13px;
      font-family: inherit;
      text-align: left;
      cursor: pointer;
    }

    .option:hover,
    .option.active {
      background: var(--bg-option-hover);
      color: var(--text-primary);
    }

    .option.selected {
      background: var(--bg-option-selected);
      color: var(--text-primary);
    }

    .option.selected.active {
      background: var(--bg-option-selected-hover);
    }

    .option-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .check {
      flex-shrink: 0;
      width: 14px;
      height: 14px;
      color: var(--accent);
    }
  `;

  private get selectedOption(): SelectOption | undefined {
    return this.options.find((opt) => opt.value === this.value);
  }

  private applyFallbackPosition() {
    if (typeof CSS !== 'undefined' && CSS.supports('anchor-name', '--a')) {
      return;
    }
    if (!this.triggerEl || !this.menuEl) return;
    const rect = this.triggerEl.getBoundingClientRect();
    this.menuEl.style.top = `${rect.bottom + 4}px`;
    this.menuEl.style.left = `${rect.left}px`;
    this.menuEl.style.minWidth = `${rect.width}px`;
  }

  private openMenu() {
    if (!this.menuEl || this.isOpen) return;
    this.applyFallbackPosition();
    const selectedIdx = this.options.findIndex((o) => o.value === this.value);
    this.activeIndex = selectedIdx >= 0 ? selectedIdx : 0;
    this.menuEl.showPopover();
  }

  private closeMenu(restoreFocus = false) {
    if (!this.menuEl || !this.isOpen) return;
    this.menuEl.hidePopover();
    if (restoreFocus) {
      this.triggerEl?.focus();
    }
  }

  private toggleMenu() {
    if (this.isOpen) {
      this.closeMenu(false);
    } else {
      this.openMenu();
    }
  }

  private onPopoverToggle(e: ToggleEvent) {
    this.isOpen = e.newState === 'open';
    if (!this.isOpen) {
      this.activeIndex = -1;
    }
  }

  private selectOption(opt: SelectOption) {
    const changed = this.value !== opt.value;
    this.value = opt.value;
    this.closeMenu(true);
    if (changed) {
      this.dispatchEvent(
        new CustomEvent('change', {
          detail: { value: opt.value },
          bubbles: true,
          composed: true
        })
      );
    }
  }

  private onTriggerKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.isOpen) {
        this.openMenu();
        return;
      }
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      const len = this.options.length;
      if (len > 0) {
        this.activeIndex = (this.activeIndex + delta + len) % len;
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (this.isOpen && this.activeIndex >= 0 && this.options[this.activeIndex]) {
        e.preventDefault();
        this.selectOption(this.options[this.activeIndex]);
      }
    } else if (e.key === 'Escape' && this.isOpen) {
      e.preventDefault();
      e.stopPropagation();
      this.closeMenu(true);
    }
  }

  private onMenuKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.closeMenu(true);
    }
  }

  render() {
    const label = this.selectedOption?.label ?? this.placeholder;

    return html`
      <button
        type="button"
        class="trigger"
        aria-haspopup="listbox"
        aria-expanded=${String(this.isOpen)}
        aria-label=${this.ariaLabel || label}
        @click=${this.toggleMenu}
        @keydown=${this.onTriggerKeyDown}
      >
        <span class="trigger-text">
          ${this.prefix ? html`<span class="prefix">${this.prefix}</span>` : null}${label}
        </span>
        <svg class="chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M5 7.5L10 12.5L15 7.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <div
        class="menu"
        popover="auto"
        role="listbox"
        @toggle=${this.onPopoverToggle}
        @keydown=${this.onMenuKeyDown}
      >
        ${this.options.map((opt, idx) => {
          const selected = opt.value === this.value;
          const active = idx === this.activeIndex;
          return html`
            <button
              type="button"
              role="option"
              aria-selected=${String(selected)}
              class="option ${selected ? 'selected' : ''} ${active ? 'active' : ''}"
              @mouseenter=${() => {
                this.activeIndex = idx;
              }}
              @click=${() => this.selectOption(opt)}
            >
              <span class="option-label">${opt.label}</span>
              ${selected
                ? html`
                    <svg
                      class="check"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.2"
                    >
                      <path
                        d="M4.5 10.5L8.2 14.2L15.5 6.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  `
                : null}
            </button>
          `;
        })}
      </div>
    `;
  }
}
