import type { KeyboardEvent } from "react";

/** Enter sends; Shift+Enter is a new line. An IME still composing keeps its Enter. */
export const isSubmitKey = (e: KeyboardEvent) =>
  e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing;
