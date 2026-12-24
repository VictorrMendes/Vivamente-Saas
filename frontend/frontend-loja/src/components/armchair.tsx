import type { SVGProps } from "react";
import { chairMarkup, closedBookMarkup } from "@vivamente/design/avatar";

/** Poltrona da marca. Decorativa. As cores vêm sempre de constantes do código. */
export function Armchair({ color = "#a96244", shade = "#8d4e36", book = false, ...svg }: SVGProps<SVGSVGElement> & { shade?: string; book?: boolean }) {
  return <svg viewBox="36 196 312 276" aria-hidden="true" {...svg} dangerouslySetInnerHTML={{ __html: chairMarkup(color, shade) + (book ? closedBookMarkup : "") }} />;
}
