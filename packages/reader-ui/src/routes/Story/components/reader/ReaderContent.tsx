// src/components/reader/ReaderContent.tsx

import type { ParagraphStyle } from "@novelsync/story-data-client";
import React, { useMemo } from "react";
import { ChapterModel, RenderMark } from "../../../../types/IReader.js";
import { READER_FONTS } from "../../constants/readerThemes.js";
import {
  ChapterContentRenderer,
  type ParagraphCommentsView,
} from "./ChapterContentRenderer.js";

interface ReaderContentProps {
  title: string;
  model: ChapterModel;
  marks: RenderMark[];
  activeMarkRef: React.RefObject<HTMLElement | null>;
  /** Ref onto the content body only (excludes the title) for selection offsets. */
  containerRef: React.RefObject<HTMLDivElement | null>;
  fontSize: number;
  fontFamily: keyof typeof READER_FONTS;
  lineHeight: number;
  textAlign: "left" | "justify";
  paragraphStyle?: ParagraphStyle;
  onWordClick: (word: string, x: number, y: number) => void;
  onHighlightClick: (id: string, x: number, y: number) => void;
  paragraphComments?: ParagraphCommentsView;
  /** Shown after the chapter text, e.g. the link to comments on earlier text. */
  footer?: React.ReactNode;
}

const ReaderContentBase: React.FC<ReaderContentProps> = ({
  title,
  model,
  marks,
  activeMarkRef,
  containerRef,
  fontSize,
  fontFamily,
  lineHeight,
  textAlign,
  paragraphStyle,
  onWordClick,
  onHighlightClick,
  paragraphComments,
  footer,
}) => {
  const contentStyle = useMemo(
    () => ({
      fontSize: `${fontSize}px`,
      fontFamily: READER_FONTS[fontFamily],
      lineHeight,
      textAlign,
    }),
    [fontSize, fontFamily, lineHeight, textAlign],
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-[calc(3.25rem_+_env(safe-area-inset-top))] pb-[calc(8rem_+_env(safe-area-inset-bottom))]">
      <div className="py-8">
        {title && (
          <h1
            data-tour="reader-title"
            className="text-2xl sm:text-3xl md:text-4xl font-bold mb-8 text-center text-current"
          >
            {title}
          </h1>
        )}

        {/* Chapter Content (selection offsets are measured against this div) */}
        <div ref={containerRef} style={contentStyle}>
          <ChapterContentRenderer
            model={model}
            marks={marks}
            paragraphStyle={paragraphStyle}
            activeMarkRef={activeMarkRef}
            onWordClick={onWordClick}
            onHighlightClick={onHighlightClick}
            paragraphComments={paragraphComments}
          />
        </div>
        {footer}
      </div>
    </div>
  );
};

export const ReaderContent = React.memo(ReaderContentBase);
