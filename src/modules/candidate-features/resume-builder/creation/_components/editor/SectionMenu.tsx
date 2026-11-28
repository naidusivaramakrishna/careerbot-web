import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Equal, Eye, EyeOff, LayoutTemplate, Pencil, SlidersHorizontal, SquarePen, Trash2 } from "lucide-react";

/** What the "=" menu of a section row offers. An option without a handler is not shown. */
export interface SectionMenuConfig {
  /** Open the section for editing (the same as clicking its row). */
  onEdit?: () => void;
  /** Stop showing the section on the resume without deleting its content. */
  onHide?: () => void;
  /** Show a disabled section again. When given, the button is an eye that does this at once, with no menu. */
  onUnhide?: () => void;
  /**
   * Give the section a new name in the editor list. Returns a message when the name is refused, otherwise null.
   * An empty name goes back to the default one.
   */
  onRename?: (name: string) => string | null;
  onGoToTemplates?: () => void;
  onGoToStyle?: () => void;
}

interface Props extends SectionMenuConfig {
  /** The name the row shows now (the rename dialog starts from it). */
  title: string;
  /** Ask to delete the section; omitted for a section that cannot be deleted. */
  onDelete?: () => void;
  disabled?: boolean;
}

const MENU_WIDTH = 208;
/** The height the button's hint needs under it. */
const HINT_ROOM = 28;
const MAX_TITLE_LENGTH = 60;

/**
 * The "=" button of a section row, the popup it opens, and the rename dialog. On a disabled section the button is an
 * eye that enables the section when clicked.
 */
const SectionMenu: React.FC<Props> = ({ title, onEdit, onHide, onUnhide, onRename, onGoToTemplates, onGoToStyle, onDelete, disabled }) => {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const hintId = useId();
  // The hint ("More Options", or "Enable Section" on the eye) is centred just below the button (above it at the bottom of the window) while the pointer or the
  // keyboard is on it. The browser's own title text waits about a second; this shows at once. It is placed on the page,
  // not in the row, which would cut it off.
  const [hint, setHint] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const showHint = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const above = rect.bottom + HINT_ROOM > window.innerHeight;
    setHint({ top: above ? rect.top - 4 : rect.bottom + 4, left: rect.left + rect.width / 2, above });
  };
  const hideHint = useCallback(() => setHint(null), []);
  // It does not follow its button when the page moves under it
  useEffect(() => {
    if (!hint) return;
    window.addEventListener("scroll", hideHint, true);
    return () => window.removeEventListener("scroll", hideHint, true);
  }, [hint, hideHint]);

  const close = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  // Place the popup under the button, its right edge on the button's; above it when there is no room below.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const height = menuRef.current?.offsetHeight ?? 0;
    const below = rect.bottom + 6;
    const top = below + height > window.innerHeight - 8 && rect.top - 6 - height > 8 ? rect.top - 6 - height : below;
    setPosition({ top, left: Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)) });
  }, [open]);

  useEffect(() => {
    if (!open) { setPosition(null); return; }
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); close(true); return; }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
      if (items.length === 0) return;
      event.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
      items[next].focus();
    };
    // The popup is placed once: a scroll or a resize would leave it away from its row.
    const onMove = () => close();
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, close]);

  useEffect(() => {
    if (open && position) menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, position !== null]);

  const choose = (action?: () => void) => (event: React.MouseEvent) => {
    event.stopPropagation();
    close();
    action?.();
  };

  const startRename = (event: React.MouseEvent) => {
    event.stopPropagation();
    close();
    setDraft(title);
    setRenameError(null);
    setRenaming(true);
  };

  const saveRename = () => {
    const error = onRename?.(draft) ?? null;
    if (error) { setRenameError(error); return; }
    setRenaming(false);
  };

  const itemClass = "flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-gray-800 hover:bg-[#eaf1fb] focus:bg-[#eaf1fb] focus:outline-none";
  const iconClass = "shrink-0 text-[#1d4fa8]";
  const option = { type: "button", role: "menuitem", className: itemClass } as const;
  const disabledSection = Boolean(onUnhide);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={disabledSection ? `Enable ${title}` : `Options for ${title}`}
        aria-describedby={hint && !open ? hintId : undefined}
        onMouseEnter={showHint}
        onMouseLeave={hideHint}
        onFocus={showHint}
        onBlur={hideHint}
        aria-haspopup={disabledSection ? undefined : "menu"}
        aria-expanded={disabledSection ? undefined : open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          hideHint();
          if (onUnhide) onUnhide();
          else setOpen((value) => !value);
        }}
        // A press on the button is not a press on the row: the row's own press starts a drag.
        onMouseDown={(event) => event.stopPropagation()}
        className={`flex h-6 w-6 items-center justify-center rounded border transition-colors ${
          open ? "border-[#c9d6ea] bg-[#eaf1fb] text-[#1d4fa8]" : `border-transparent hover:border-[#c9d6ea] hover:bg-[#f3f6fb] ${disabledSection ? "text-[#1d4fa8]" : "text-gray-700"}`
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {disabledSection ? <Eye size={16} aria-hidden="true" /> : <Equal size={16} aria-hidden="true" />}
      </button>

      {hint && !open && !disabled && typeof document !== "undefined" && createPortal(
        <div
          role="tooltip"
          id={hintId}
          style={{ position: "fixed", top: hint.top, left: hint.left, transform: `translate(-50%, ${hint.above ? "-100%" : "0"})`, zIndex: 9991 }}
          // A thin border and no background colour; the blur keeps the row lines under it from crossing the words
          className="pointer-events-none whitespace-nowrap rounded border border-[#c9d6ea] px-2 py-0.5 text-xs font-medium text-gray-700 backdrop-blur-md"
        >
          {disabledSection ? "Enable Section" : "More Options"}
        </div>,
        document.body,
      )}

      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`${title} options`}
          style={{ position: "fixed", top: position?.top ?? 0, left: position?.left ?? 0, width: MENU_WIDTH, zIndex: 9990, visibility: position ? "visible" : "hidden" }}
          className="overflow-hidden rounded-lg border border-[#e3e9f2] bg-white py-1 shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          {onEdit && (
            <button {...option} onClick={choose(onEdit)}>
              <SquarePen size={15} className={iconClass} aria-hidden="true" />Edit Section
            </button>
          )}
          {onHide && (
            <button type="button" role="menuitem" className={itemClass} onClick={choose(onHide)}>
              <EyeOff size={15} className={iconClass} aria-hidden="true" />Disable Section
            </button>
          )}
          {onRename && (
            <button {...option} onClick={startRename}>
              <Pencil size={15} className={iconClass} aria-hidden="true" />Rename
            </button>
          )}
          {onGoToTemplates && (
            <button {...option} onClick={choose(onGoToTemplates)}>
              <LayoutTemplate size={15} className={iconClass} aria-hidden="true" />Go to Templates
            </button>
          )}
          {onGoToStyle && (
            <button {...option} onClick={choose(onGoToStyle)}>
              <SlidersHorizontal size={15} className={iconClass} aria-hidden="true" />Go to Style &amp; Layouts
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-[#d64550] hover:bg-red-50 focus:bg-red-50 focus:outline-none"
              onClick={choose(onDelete)}
            >
              <Trash2 size={15} className="shrink-0" aria-hidden="true" />Delete Section
            </button>
          )}
        </div>,
        document.body,
      )}

      {renaming && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-center justify-center" onClick={(event) => event.stopPropagation()}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setRenaming(false)} />
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Rename section"
            className="relative w-[90%] max-w-sm rounded-lg bg-white p-6 shadow-xl"
            onSubmit={(event) => { event.preventDefault(); saveRename(); }}
            onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setRenaming(false); } }}
          >
            <h3 className="mb-1 text-lg font-semibold text-gray-900">Rename section</h3>
            <p className="mb-4 text-[13px] text-gray-600">Leave it empty to go back to the default name.</p>
            <input
              autoFocus
              value={draft}
              maxLength={MAX_TITLE_LENGTH}
              onChange={(event) => { setDraft(event.target.value); setRenameError(null); }}
              aria-label="Section name"
              aria-invalid={renameError ? true : undefined}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-[14px] text-gray-900 outline-none focus:border-[#1d4fa8] focus:ring-1 focus:ring-[#1d4fa8]"
            />
            {renameError && <p role="alert" className="mt-2 text-[13px] text-red-600">{renameError}</p>}
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setRenaming(false)} className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#1d4fa8] px-4 py-2 font-medium text-white hover:bg-[#173f86]">
                Save
              </button>
            </div>
          </form>
        </div>,
        document.body,
      )}
    </>
  );
};

export default SectionMenu;
