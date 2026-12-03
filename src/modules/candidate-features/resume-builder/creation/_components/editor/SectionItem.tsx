import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, ChevronUp, Trash2 } from "lucide-react";
import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { toast } from "sonner";
import { deleteResumeSection } from "@/modules/candidate-features/resume-core/doors/resumeApi"; // ✅ Import the delete API
import SectionMenu, { type SectionMenuConfig } from "./SectionMenu";
import Collapse from "./Collapse";

/** A delete whose turn came after another resume was opened (see inTurn). */
class DeleteNotMade extends Error {}

interface Props {
  title: string;
  icon: React.ReactNode;
  ai: boolean;
  dragHandleProps?: DraggableProvidedDragHandleProps | null;
  isActive: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onDeleteAsync?: () => Promise<void>; // overrides built-in API call for custom sections
  disableDelete?: boolean;
  isDragging?: boolean;
  /** A section the user hid: greyed out and labelled "(hidden)"; the row does not open, only its eye button works (it enables the section). */
  hidden?: boolean;
  resumeId?: string;
  sectionKey?: string;
  /** Called once the delete has been persisted (after the success toast). */
  onDeleted?: () => void;
  /**
   * Runs the delete in its turn among the editor's other saves (its save line), so their requests reach the server in
   * order. `stillOpen`: whether the resume open when the delete was asked for is still the one the provider holds.
   */
  inSaveLine?: (task: (stillOpen?: () => boolean) => Promise<void>) => Promise<void>;
  /** Inline editor shown inside the card while the section is open. */
  children?: React.ReactNode;
  /** What the card shows, expanded, while its editor is closed (Personal Info: the filled details). */
  summary?: React.ReactNode;
  /**
   * The "=" menu of the row (edit, hide, rename, templates, style, delete). When given, Delete is an option of the menu
   * and the delete icon is no longer drawn beside the row.
   */
  menu?: SectionMenuConfig;
}

const SectionItem: React.FC<Props> = ({
  title,
  icon,
  ai,
  dragHandleProps,
  isActive,
  onToggle,
  onDelete,
  onDeleteAsync,
  disableDelete,
  isDragging,
  hidden,
  resumeId,
  sectionKey,
  onDeleted,
  inSaveLine = (task) => task(),
  children,
  summary,
  menu,
}) => {
  const [hovered, setHovered] = useState(false);
  const [deleteHovered, setDeleteHovered] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const [isDeleting, setIsDeleting] = useState(false); // ✅ NEW: Loading state
  const [showConfirmModal, setShowConfirmModal] = useState(false); // ✅ NEW: Confirmation modal state
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  // A delete waits for its turn in the save line: it then runs with this row's latest handlers (the row's data, and
  // the section it is in the list, may have changed while it waited)
  const latest = useRef({ onDelete, onDeleteAsync, onDeleted });
  latest.current = { onDelete, onDeleteAsync, onDeleted };
  // A delete whose turn comes after another resume was opened is not made: nothing was changed yet, and the handlers
  // would act on the resume open now. Which resume is open is the save line's answer (the provider's): this row's own
  // props stop following it once the editor unmounts, which another resume loading does. (A row drawn again in another
  // place, with a new key, still deletes.) Resolves to that answer, for what the delete changes after it is answered.
  const inTurn = async (task: () => Promise<void>) => {
    let open = () => true;
    await inSaveLine(async (stillOpen = open) => {
      open = stillOpen;
      if (!open()) throw new DeleteNotMade();
      await task();
    });
    return open;
  };
  const notMade = (error: unknown) => {
    if (!(error instanceof DeleteNotMade)) return false;
    closeConfirm();
    toast.error("The section was not deleted: another resume was opened.");
    return true;
  };

  const handleHeaderClick = () => {
    if (isDragging || hidden) return;
    onToggle();
  };

  const showSummary = !isActive && !hidden && Boolean(summary);
  const expanded = isActive || showSummary;

  // The icon is not offered while the dialog is open, so it cannot be clicked behind it.
  const showDelete = !menu && !disableDelete && hovered && !isActive && !showConfirmModal;

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    openConfirm(); // ✅ Show confirmation modal instead of deleting immediately
  };

  const handleConfirmDelete = async () => {
    // Custom sections provide their own async delete handler
    if (onDeleteAsync) {
      try {
        setIsDeleting(true);
        const stillOpen = await inTurn(() => (latest.current.onDeleteAsync ?? onDeleteAsync)());
        closeConfirm();
        toast.success("Section deleted successfully.");
        // Another resume opened while it was sent keeps its preview as it is
        if (stillOpen()) latest.current.onDeleted?.();
      } catch (error) {
        if (notMade(error)) return;
        alert("Failed to delete section. Please try again.");
      } finally {
        setIsDeleting(false);
      }
      return;
    }

    if (!resumeId || !sectionKey) {
      // Nothing can be sent: close the dialog and say so, instead of leaving it open with a button that does nothing.
      closeConfirm();
      toast.error("This section cannot be deleted right now. Please reload the resume and try again.");
      return;
    }

    try {
      setIsDeleting(true);
      const stillOpen = await inTurn(() => deleteResumeSection(resumeId, sectionKey));
      // Deleted on its resume; another resume opened while it was sent keeps its own rows
      const sameResume = stillOpen();
      if (sameResume) latest.current.onDelete();
      closeConfirm();
      toast.success("Section deleted successfully.");
      if (sameResume) latest.current.onDeleted?.();
    } catch (error) {
      if (notMade(error)) return;
      alert("Failed to delete section. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  // The dialog is a portal, but React still counts it as part of this card: moving the pointer from the card onto
  // the dialog never fires the card's mouse-leave. So the hover state cannot be trusted once the dialog is open or
  // has closed (AB#3249). When it closes, ask the browser where the pointer really is (`:hover` is true only while the
  // pointer is over the row itself, and the dialog is not a DOM child of the row); a browser does not always send a
  // fresh mouse-enter after the dialog unmounts, so the first real move over the row also sets it (see onMouseMove).
  const openConfirm = () => {
    setHovered(false);
    setDeleteHovered(false);
    setShowConfirmModal(true);
  };
  const closeConfirm = () => {
    let overRow = false;
    try {
      overRow = Boolean(rowRef.current?.matches(":hover"));
    } catch {
      overRow = false;
    }
    setHovered(overRow);
    setDeleteHovered(false);
    setShowConfirmModal(false);
  };
  const handleCancelDelete = () => closeConfirm();

  // Update tooltip position when hovering
  useEffect(() => {
    if (deleteHovered && deleteButtonRef.current) {
      const rect = deleteButtonRef.current.getBoundingClientRect();
      setTooltipPosition({
        top: rect.bottom + 5,
        left: rect.left + rect.width / 2,
      });
    }
  }, [deleteHovered]);

  return (
    <div
      ref={rowRef}
      className="group relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onMouseMove={(e) => {
        // A move that React delivers from the dialog (a portal child of this card in React's tree) is not a move over
        // the row. A real move over the row sets the hover that a missing mouse-enter left unset.
        if (hovered || showConfirmModal) return;
        if (rowRef.current?.contains(e.target as Node)) setHovered(true);
      }}
    >
      <div className="flex items-stretch gap-2">
        <div className="flex-1 relative min-w-0">
          <div
            className={`overflow-hidden rounded-lg border transition-colors ${
              hidden ? "border-[#edf1f7] bg-[#fcfdff]" : expanded ? "border-[#bcd0ee] bg-white" : "border-[#e3e9f2] bg-white hover:border-[#c9d6ea]"
            }${showSummary ? " !overflow-visible" : ""}`}
          >
            {/* Header */}
            {/* The whole header is the drag handle: press anywhere on it and drag; a plain click still opens the section */}
            <div
              {...(dragHandleProps || {})}
              className={`flex items-center justify-between px-3.5 py-2 relative ${hidden ? "cursor-default" : "cursor-pointer"} ${
                expanded ? "bg-[#eaf1fb] rounded-t-lg" : ""
              }`}
              onClick={handleHeaderClick}
            >
              {/* Left Section: Icon + Title */}
              <div className="flex items-center gap-3 min-w-0" aria-disabled={hidden || undefined}>
                <div
                  className={`flex items-center justify-center w-5 h-5 shrink-0 ${
                    hidden ? "text-gray-400" : expanded ? "text-[#1d4fa8]" : "text-gray-800"
                  }`}
                >
                  {icon}
                </div>

                <span
                  className={`text-[13px] font-semibold truncate transition-colors duration-200 ${
                    hidden ? "text-gray-400" : expanded ? "text-[#1d4fa8]" : "text-gray-900"
                  }`}
                >
                  {hidden ? `${title} (hidden)` : title}
                </span>
              </div>

              {/* Right Section: Menu + Chevron */}
              <div className="flex items-center gap-2 shrink-0">
                {menu && (
                  <SectionMenu
                    {...menu}
                    title={title}
                    // Not while the section is open for editing, as the delete icon was not: close it first
                    onDelete={disableDelete || isActive ? undefined : openConfirm}
                    disabled={isDeleting}
                  />
                )}

                <div className={hidden ? "text-gray-300" : expanded ? "text-[#1d4fa8]" : "text-gray-800"}>
                  {isActive ? <ChevronUp size={16} /> : showSummary ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </div>
              </div>
            </div>

            {/* The list slides open and closed; the open form replaces it at once */}
            {!isActive && !hidden && (
              <Collapse open={showSummary}>
                {showSummary ? <div className="border-t border-[#d7e3f6] px-4 py-3.5">{summary}</div> : null}
              </Collapse>
            )}

            {/* Inline editor */}
            {isActive && children && (
              <div className="editor-form-in border-t border-[#d7e3f6] bg-white px-4 py-4">{children}</div>
            )}
          </div>
        </div>

        {/* Delete Button */}
        {showDelete && (
          <div className="mt-2.5">
            <button
              ref={deleteButtonRef}
              onClick={handleDelete}
              onMouseEnter={() => setDeleteHovered(true)}
              onMouseLeave={() => setDeleteHovered(false)}
              disabled={isDeleting}
              className={`w-6 h-6 flex justify-center items-center bg-gray-300 hover:bg-red-100 transition-all duration-200 rounded ${
                isDeleting ? "opacity-50 cursor-not-allowed" : ""
              }`}
              aria-label="Delete section"
            >
              <Trash2 
                className={`text-gray-700 hover:text-[#c45d65] ${isDeleting ? "animate-pulse" : ""}`} 
                size={16} 
              />
            </button>
          </div>
        )}
      </div>

      {/* Tooltip - Rendered via Portal outside sidebar */}
      {deleteHovered && typeof window !== 'undefined' && createPortal(
        <div
          className="fixed px-3 py-1.5 bg-gray-900 text-white text-xs font-medium rounded whitespace-nowrap shadow-xl pointer-events-none"
          style={{
            top: `${tooltipPosition.top}px`,
            left: `${tooltipPosition.left}px`,
            transform: 'translateX(-50%)',
            zIndex: 9999,
          }}
        >
          {isDeleting ? "Deleting..." : "Delete"}
        </div>,
        document.body
      )}

      {/* ✅ Confirmation Modal with Blur Background */}
      {showConfirmModal && typeof window !== 'undefined' && createPortal(
        <div className="fixed inset-0 flex items-center justify-center z-[10000]">
          {/* Blur Background */}
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={isDeleting ? undefined : handleCancelDelete}
          />

          {/* Modal */}
          <div className="relative bg-white rounded-lg shadow-xl p-6 max-w-sm w-[90%]">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Delete Section?</h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this section? This action cannot be undone.
            </p>

            {/* Buttons */}
            <div className="flex gap-3 justify-end">
              <button
                onClick={handleCancelDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-lg bg-red-500 text-white font-medium hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete'
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default SectionItem;






