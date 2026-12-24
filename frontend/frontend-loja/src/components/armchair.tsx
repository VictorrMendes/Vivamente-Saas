import type { SVGProps } from "react";

/** Poltrona da marca. Decorativa. */
export function Armchair({ color = "#a96244", shade = "#8d4e36", ...svg }: SVGProps<SVGSVGElement> & { shade?: string }) {
  const arm = <><path d="M44 302C40 266 92 264 97 298L108 400C110 416 101 422 89 422H72C59 422 53 411 51 393Z" fill={color} /><path d="M97 298L108 400C110 416 101 422 89 422L80 300Z" opacity=".08" /></>;
  return (
    <svg viewBox="36 196 312 276" aria-hidden="true" {...svg}>
      <path d="M110 418l-6 40h9l9-40zM274 418l6 40h-9l-9-40z" fill="#5c3520" opacity=".45" />
      <path d="M80 416h17l-9 52h-9zM304 416h-17l9 52h9z" fill="#6e3f27" />
      <path d="M72 345V278C72 228 108 204 150 204h84c42 0 78 24 78 74v67z" fill={shade} />
      <rect x="92" y="354" width="200" height="44" rx="20" fill={color} />
      <rect x="78" y="388" width="228" height="34" rx="15" fill={shade} />
      {arm}
      <g transform="matrix(-1 0 0 1 384 0)">{arm}</g>
    </svg>
  );
}
