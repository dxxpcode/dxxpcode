import { useId, useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "./ui/button";
import { dialogTabTarget } from "../lib/dialog-navigation";
import { cn } from "../lib/utils";

export function DesktopDialog({
  title, className, children, onClose, onEscape, returnFocusRef, activeKey, navigation = false, escapeHint = "Close", chromeless = false, modeless = false, draggable = false,
}: {
  title: string;
  className?: string;
  children: ReactNode;
  onClose: () => void;
  onEscape?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  activeKey?: string;
  navigation?: boolean;
  escapeHint?: string;
  chromeless?: boolean;
  modeless?: boolean;
  draggable?: boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLElement>(null);
  const dragOffset = useRef({ x: 0, y: 0 });
  const dragState = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number; left: number; top: number; width: number; height: number } | null>(null);
  const previousFocus = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.contains(document.activeElement)) {
      (node.querySelector<HTMLElement>("input:not(:disabled), button:not(:disabled)") ?? node).focus();
    }
    const previous = previousFocus.current;
    return () => {
      requestAnimationFrame(() => {
        // A selection may already have focused the composer or opened another dialog.
        if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) return;
        (previous?.isConnected ? previous : returnFocusRef?.current)?.focus({ preventScroll: true });
      });
    };
  }, [returnFocusRef]);

  useLayoutEffect(() => {
    if (activeKey === undefined) return;
    const rows = dialog.current?.querySelectorAll<HTMLElement>('[data-active="true"]');
    rows?.[rows.length - 1]?.scrollIntoView({ block: "nearest" });
  }, [activeKey]);

  return createPortal(
    <div className={cn("sesspal", modeless && "sesspal-modeless")} onMouseDown={(event) => {
      if (!modeless && event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialog} className={cn("desktop-dialog sesspal-dialog", className)}
        role="dialog" aria-modal={modeless ? undefined : true} aria-label={chromeless ? title : undefined} aria-labelledby={chromeless ? undefined : id} tabIndex={-1}
        onPointerDown={(event) => {
          if (!draggable || event.button !== 0 || !(event.target instanceof HTMLElement)) return;
          if (!event.target.closest("[data-dialog-drag-handle]") || event.target.closest("button, input, select, textarea, a, label, [contenteditable]")) return;
          const rect = event.currentTarget.getBoundingClientRect();
          dragState.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            baseX: dragOffset.current.x,
            baseY: dragOffset.current.y,
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          const state = dragState.current;
          if (!state || state.pointerId !== event.pointerId) return;
          const desiredLeft = state.left + event.clientX - state.startX;
          const desiredTop = state.top + event.clientY - state.startY;
          const minLeft = 120 - state.width;
          const maxLeft = Math.max(minLeft, window.innerWidth - 120);
          const maxTop = Math.max(8, window.innerHeight - 80);
          const left = Math.min(maxLeft, Math.max(minLeft, desiredLeft));
          const top = Math.min(maxTop, Math.max(8, desiredTop));
          dragOffset.current = { x: state.baseX + left - state.left, y: state.baseY + top - state.top };
          event.currentTarget.style.transform = `translate(${dragOffset.current.x}px, ${dragOffset.current.y}px)`;
        }}
        onPointerUp={(event) => {
          if (dragState.current?.pointerId === event.pointerId) dragState.current = null;
        }}
        onPointerCancel={(event) => {
          if (dragState.current?.pointerId === event.pointerId) dragState.current = null;
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            (onEscape ?? onClose)();
          } else if (!modeless && event.key === "Tab") {
            const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
              'a[href], button, input, select, textarea, [tabindex]'
            )).filter((node) => node.tabIndex >= 0 && !node.matches(":disabled") && node.getClientRects().length > 0);
            const index = nodes.indexOf(document.activeElement as HTMLElement);
            const target = dialogTabTarget(index, nodes.length, event.shiftKey);
            if (target !== null || !nodes.length) {
              event.preventDefault();
              (nodes[target ?? 0] ?? event.currentTarget).focus();
            }
          }
        }}>
        {!chromeless && (
          <header className="dialog-head">
            <h2 id={id} className="dialog-title">{title}</h2>
            <Button type="button" variant="ghost" size="icon" className="dialog-close"
              aria-label={`Close ${title}`} onClick={onClose}>
              <X size={14} aria-hidden="true" />
            </Button>
          </header>
        )}
        {children}
        {navigation && <footer className="dialog-footer">
          <span><kbd>↑ ↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Select</span>
          <span><kbd>Esc</kbd> {escapeHint}</span>
        </footer>}
      </section>
    </div>,
    document.body,
  );
}
