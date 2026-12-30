import type {ReactNode} from "react";

interface GuideHeaderProps {
  illustration: "parcel" | "medal" | "shop";
  children: ReactNode;
}

export function GuideHeader({illustration, children}: GuideHeaderProps) {
  return (
    <header className="warm-stage relative flex items-center justify-between gap-5 overflow-hidden p-5 sm:p-8">
      <div className="min-w-0 max-sm:[&_h1]:pr-16">{children}</div>
      <svg
        viewBox="0 0 180 128"
        className="w-19 shrink-0 max-sm:absolute max-sm:top-2 max-sm:right-2 sm:w-40"
        aria-hidden="true"
      >
        <circle cx="90" cy="67" r="58" fill="#ffbf74" opacity=".24" />
        <circle cx="90" cy="67" r="46" fill="#ffb466" opacity=".38" />
        <path fill="#ed805d" d="m25 42 2 8 8 2-8 2-2 8-2-8-8-2 8-2Zm113-30 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" />
        <path stroke="#45988e" strokeWidth="3" strokeLinecap="round" d="M20 102h140m-120 8h64m9 0h20" />
        {illustration === "parcel" ? (
          <g>
            <path fill="#1e5264" d="m47 45 43 16 43-16v42l-43 16-43-16Z" />
            <path fill="#318e87" d="m47 45 43 16v42L47 87Z" />
            <path fill="#16384b" d="m47 45 43-16 43 16-43 16Z" />
            <path fill="#f2644c" d="m47 45 43 16-17 15-43-17Zm43 16 43-16 17 14-43 17Z" />
            <path fill="#fff3d6" d="M85 15h10v18h11L90 51 74 33h11Z" />
          </g>
        ) : illustration === "medal" ? (
          <g>
            <path fill="#cd483c" d="m75 55 30 10-20 41-11-15-19 3Z" />
            <path fill="#fa7854" d="m105 55-30 10 20 41 11-15 19 3Z" />
            <circle cx="90" cy="49" r="32" fill="#ffae50" stroke="#fff1bb" strokeWidth="5" />
            <circle cx="90" cy="49" r="23" fill="#277a79" />
            <path d="m78 49 8 8 16-17" fill="none" stroke="#fff9df" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : (
          <g>
            <path fill="#246b6a" d="M47 43h86v59H47Z" />
            <path fill="#fff3d6" d="M55 65h38v25H55Zm46 0h22v37h-22Z" />
            <path fill="#22394c" d="M105 69h14v33h-14Z" />
            <path fill="#f2644c" d="M51 28h78l12 23a10 10 0 0 1-20 0H59a10 10 0 0 1-20 0Z" />
            <path fill="#fff3d6" d="M67 28h15l-2 23a10.5 10.5 0 0 1-21 0Zm31 0h15l8 23a10.5 10.5 0 0 1-21 0Z" />
            <path fill="#f2644c" d="M80 51h20a10 10 0 0 1-20 0Z" />
          </g>
        )}
      </svg>
    </header>
  );
}
