import { Bold, Italic, List, ListOrdered, Underline } from "lucide-react";
import { useRef, useEffect } from "react";
import { setSafeInnerHTML } from "@/modules/foundation/utils/doors/setSafeInnerHTML";

interface RichTextEditorProps {
    value: string;
    onChange: (content: string) => void;
    placeholder?: string;
    minHeight?: string;
    disabled?: boolean;
    className?: string;
    error?: boolean;
    required?: boolean;
}

export default function RichTextEditor({
    value,
    onChange,
    placeholder = "Enter your text here...",
    minHeight = "150px",
    disabled = false,
    className = "",
    error = false,
    required = false,
}: RichTextEditorProps) {
    const editorRef = useRef<HTMLDivElement>(null);

    // Update editor content when value changes externally (e.g., from AI generation)
    useEffect(() => {
        if (editorRef.current && document.activeElement !== editorRef.current) {
            setSafeInnerHTML(editorRef.current, value || '');
        }
    }, [value]);

    const handleContentChange = () => {
        if (editorRef.current) {
            const content = editorRef.current.innerHTML;
            onChange(content);
        }
    };

    const toggleBold = () => {
        if (disabled) return;
        document.execCommand('bold', false);
        editorRef.current?.focus();
    };

    const toggleItalic = () => {
        if (disabled) return;
        document.execCommand('italic', false);
        editorRef.current?.focus();
    };

    const toggleUnderline = () => {
        if (disabled) return;
        document.execCommand('underline', false);
        editorRef.current?.focus();
    };

    const insertBulletList = () => {
        if (disabled) return;
        document.execCommand('insertUnorderedList', false);
        editorRef.current?.focus();
    };

    const insertNumberedList = () => {
        if (disabled) return;
        document.execCommand('insertOrderedList', false);
        editorRef.current?.focus();
    };

    return (
        <div className={`rich-text-editor-wrapper ${className}`}>
            {/* Toolbar */}
            <div className={`border rounded-t-lg p-2 flex gap-1 ${error ? 'border-red-400 bg-red-50' : 'bg-gray-50 border-neutral-200'} ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
                <button
                    type="button"
                    onClick={toggleBold}
                    className="p-2 hover:bg-gray-200 rounded transition"
                    title="Bold (Ctrl+B)"
                    disabled={disabled}
                >
                    <Bold className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={toggleItalic}
                    className="p-2 hover:bg-gray-200 rounded transition"
                    title="Italic (Ctrl+I)"
                    disabled={disabled}
                >
                    <Italic className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={toggleUnderline}
                    className="p-2 hover:bg-gray-200 rounded transition"
                    title="Underline (Ctrl+U)"
                    disabled={disabled}
                >
                    <Underline className="w-4 h-4" />
                </button>
                <div className="w-px bg-gray-300 mx-1"></div>
                <button
                    type="button"
                    onClick={insertBulletList}
                    className="p-2 hover:bg-gray-200 rounded transition"
                    title="Bullet List"
                    disabled={disabled}
                >
                    <List className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={insertNumberedList}
                    className="p-2 hover:bg-gray-200 rounded transition"
                    title="Numbered List"
                    disabled={disabled}
                >
                    <ListOrdered className="w-4 h-4" />
                </button>
            </div>

            {/* Editor Content */}
            <div
                ref={editorRef}
                contentEditable={!disabled}
                role="textbox"
                aria-multiline="true"
                aria-required={required || undefined}
                aria-invalid={error || undefined}
                onInput={handleContentChange}
                className={`border border-t-0 rounded-b-lg p-3 text-sm focus:outline-none focus:ring-2 editor-content ${error ? 'border-red-400 bg-red-50 focus:ring-red-300' : 'border-neutral-200 bg-white focus:ring-neutral-500'}`}
                style={{ minHeight }}
                data-placeholder={placeholder}
                suppressContentEditableWarning
            />
        </div>
    );
}
