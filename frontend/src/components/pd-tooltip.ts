import { LitElement, css, html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';

@customElement('pd-tooltip')
export class PdTooltip extends LitElement {
  @property({ type: String }) text = '';
  @property({ type: Number }) delay = 220;

  @query('.anchor') private anchorEl!: HTMLSpanElement;
  @query('.tip') private tipEl!: HTMLDivElement;

  private showTimer: number | null = null;

  static styles = css`
    :host {
      display: inline-flex;
    }

    .anchor {
      anchor-name: --pd-tip-anchor;
      display: inline-flex;
      align-items: center;
    }

    .tip {
      position: fixed;
      inset: auto;
      position-anchor: --pd-tip-anchor;
      bottom: calc(anchor(top) + 6px);
      left: anchor(center);
      translate: -50% 0;
      margin: 0;
      padding: 4px 8px;
      background: var(--bg-popover);
      color: var(--text-primary);
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      font-size: 11.5px;
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
      pointer-events: none;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
      position-try-fallbacks: flip-block, flip-inline;
    }

    .tip:not(:popover-open) {
      display: none;
    }
  `;

  disconnectedCallback() {
    super.disconnectedCallback();
    this.hideNow();
  }

  private applyFallbackPosition() {
    if (typeof CSS !== 'undefined' && CSS.supports('anchor-name', '--a')) {
      return;
    }
    if (!this.anchorEl || !this.tipEl) return;
    const rect = this.anchorEl.getBoundingClientRect();
    this.tipEl.style.left = `${rect.left + rect.width / 2}px`;
    this.tipEl.style.top = `${Math.max(8, rect.top - 32)}px`;
    this.tipEl.style.bottom = 'auto';
  }

  private scheduleShow = () => {
    if (!this.text) return;
    this.cancelTimer();
    this.showTimer = window.setTimeout(() => {
      if (!this.tipEl) return;
      this.applyFallbackPosition();
      try {
        if (!this.tipEl.matches(':popover-open')) {
          this.tipEl.showPopover();
        }
      } catch {
        // Ignore if element is detached.
      }
    }, this.delay);
  };

  private hideNow = () => {
    this.cancelTimer();
    if (!this.tipEl) return;
    try {
      if (this.tipEl.matches(':popover-open')) {
        this.tipEl.hidePopover();
      }
    } catch {
      // Ignore if element is detached.
    }
  };

  private cancelTimer() {
    if (this.showTimer !== null) {
      window.clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  render() {
    return html`
      <span
        class="anchor"
        @mouseenter=${this.scheduleShow}
        @mouseleave=${this.hideNow}
        @focusin=${this.scheduleShow}
        @focusout=${this.hideNow}
        @pointerdown=${this.hideNow}
      >
        <slot></slot>
      </span>
      <div class="tip" popover="manual" role="tooltip">${this.text}</div>
    `;
  }
}
