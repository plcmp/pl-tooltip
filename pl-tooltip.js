import { css, html, TemplateInstance } from 'polylib';
import { PlPopover } from '@plcmp/pl-popover';
import { debounce } from '@plcmp/utils';

const shiftX = 8, shiftY = 8;
const popupDelay = 500;

export class PlTooltip extends PlPopover {
    templateContext = [];

    static properties = {
        text: { type: String },
        target: { type: Object },
        followCursor: { type: Boolean },
        contentTemplate: { type: Object },
        keepHover: { type: Boolean }
    };

    static template = html`<div id="outerBox" part="outerBox"><slot></slot></div>`;
    static css = css`
        :host {
            position: absolute;
            display: none;
            z-index: 100; 
            border: 0;
            padding: 0;
            inset: unset;
        }
        :host([visible]) {
            display: block;
        }
        #outerBox {
            background: black;
            color: white;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 12px;
            max-width: 310px;
        }
    `;

    constructor(tooltipTpl, templateCtx) {
        super();
        this.tooltipTpl = tooltipTpl;
        if (templateCtx) this.templateContext = templateCtx;
    }

    connectedCallback() {
        this.topLayer = true;
        super.connectedCallback();

        if (!this.keepHover) this.style['pointer-events'] = 'none';

        if (!this.tooltipTpl) {
            const templateElement = [...this.childNodes].find(n => n.nodeType === document.COMMENT_NODE && n.textContent.startsWith('tpl:'));
            this.tooltipTpl = templateElement?._tpl ?? html`[[text]]`;
            this.templateContext = templateElement?._hctx ?? [];
        }

        const target = this.target ?? this.parentElement;
        target?.addEventListener('mouseenter', event => this.onMouseEnter(event));
    }

    onMouseEnter(event, contexts) {
        const target = event.target;
        const abortController = new AbortController();

        const onLeave = (event) => {
            const leaveTo = event.toElement || event.relatedTarget;

            if (!this.keepHover || !(leaveTo === this || leaveTo === target)) {
                this.hide();
                abortController.abort();
                target._entered = false;
            }
        };
        const onMouseMove = (event) => {
            if (this.visible) {
                if (this.followCursor) {
                    this.refitToMouseEvent(event);
                }
            } else {
                delayShow(event);
            }
        };

        /** @type { (event?: MouseEvent) => void } */
        const delayShow = debounce((event) => {
            if (!abortController.signal.aborted) {
                this.show(target, contexts);
                if (this.followCursor && event) {
                    this.refitToMouseEvent(event);
                }
            }
        }, popupDelay);

        if (!target._entered) {
            const { signal } = abortController;
            event.target.addEventListener('mouseleave', onLeave, { signal });
            this.addEventListener('mouseleave', onLeave, { signal });
            event.target.addEventListener('mousemove', onMouseMove, { signal });
            target._entered = true;
            delayShow();
        }
    }

    refitToMouseEvent(event) {
        const { clientX: x, clientY: y } = event;
        const point = new DOMPoint(x + shiftX, y + shiftY);
        this.reFit(point);
    }

    hasContentBoxSize() {
        const prevDisplay = this.style.display;
        const prevVisibility = this.style.visibility;
        this.style.display = 'block';
        this.style.visibility = 'hidden';

        try {
            const style = getComputedStyle(this.$.outerBox);
            const contentWidth = this.$.outerBox.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
            const contentHeight = this.$.outerBox.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
            return contentWidth > 0 || contentHeight > 0;
        } finally {
            this.style.display = prevDisplay;
            this.style.visibility = prevVisibility;
        }
    }

    show(node, useContext) {
        if (this._stampedTemplateInstance && this.usedContext !== useContext) {
            this._stampedTemplateInstance.detach();
            // ensure remove stamped template
            this.$.outerBox.replaceChildren();
            this._stampedTemplateInstance = null;
        }

        if (!this._stampedTemplateInstance) {
            const templateInstance = new TemplateInstance(this.tooltipTpl);
            let context = [...this.templateContext, this];
            if (useContext) context = context.concat(...useContext);
            templateInstance.attach(this.$.outerBox, null, context);

            this.usedContext = useContext;
            this._stampedTemplateInstance = templateInstance;
        }

        if (!this.hasContentBoxSize()) {
            return;
        }

        super.show(node);
    }

    hide() {
        super.hide();
    }
}

export function createTooltip(tooltipTpl, useContext) {
    return new PlTooltip(tooltipTpl, useContext);
}

customElements.define('pl-tooltip', PlTooltip);
