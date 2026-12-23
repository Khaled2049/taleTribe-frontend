// src/components/reader/HighlightMenu.tsx

import React from "react";
import { MessageSquare } from "lucide-react";
import { usePopoverPosition } from "../../../../hooks/usePopoverPosition.js";
import { Highlight } from "../../../../types/IReader.js";
import { HIGHLIGHT_COLORS } from "../../constants/readerThemes.js";

interface HighlightMenuProps {
  position: { x: number; y: number };
  onSelectColor: (color: Highlight["color"]) => void;
  /** Comments on the paragraph holding the selection; absent where it has none. */
  onComment?: () => void;
}

export const HighlightMenu: React.FC<HighlightMenuProps> = ({
  position,
  onSelectColor,
  onComment,
}) => {
  const { ref, style } = usePopoverPosition(position);
  const colors: Array<{ color: Highlight["color"]; label: string }> = [
    { color: "yellow", label: "Yellow" },
    { color: "green", label: "Green" },
    { color: "blue", label: "Blue" },
    { color: "pink", label: "Pink" },
  ];

  return (
    <div
      ref={ref}
      data-highlight-menu
      className="fixed z-50 bg-white dark:bg-gray-800 rounded-lg shadow-2xl border border-gray-200 dark:border-gray-700 p-2 flex gap-2"
      style={style}
    >
      {colors.map(({ color, label }) => (
        <button
          key={color}
          onClick={() => onSelectColor(color)}
          className={`w-8 h-8 rounded transition-colors ${HIGHLIGHT_COLORS[color]}`}
          title={`${label} highlight`}
          aria-label={`Highlight in ${label.toLowerCase()}`}
        />
      ))}
      {onComment && (
        <button
          data-cy="selection-comment"
          onClick={onComment}
          className="ml-1 flex h-8 items-center gap-1 rounded border-l border-gray-200 pl-2 pr-1 font-ui text-xs text-gray-700 dark:border-gray-700 dark:text-gray-200"
          title="Comment on this paragraph"
        >
          <MessageSquare size={16} />
          Comment
        </button>
      )}
    </div>
  );
};
