// Keep the horizon anchored cleanly on mobile (top) and desktop (bottom-right).
export function Harbor() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 680 360"
      className="harbor pointer-events-none absolute top-0 right-0 w-full md:top-auto md:bottom-0 md:w-[57%]"
      fill="var(--navy)"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="var(--zenith)" />
          <stop offset=".38" stopColor="var(--sky)" />
          <stop offset=".84" stopColor="var(--sunset)" />
          <stop offset="1" stopColor="#ffd296" />
        </linearGradient>
        <radialGradient id="halo">
          <stop stopColor="#ffdb90" stopOpacity=".85" />
          <stop offset="1" stopColor="#ffb271" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="var(--sun)" />
          <stop offset=".5" stopColor="#f2644c" />
          <stop offset="1" stopColor="#e64b44" />
        </linearGradient>
        <linearGradient id="sea" x2="0" y2="1">
          <stop stopColor="var(--tide)" />
          <stop offset=".55" stopColor="var(--sea)" />
          <stop offset="1" stopColor="var(--deep)" />
        </linearGradient>
        <radialGradient id="glitter" cy="0" r=".5">
          <stop stopColor="#ffc989" />
          <stop offset="1" stopColor="#ff9d6b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beam">
          <stop stopColor="#ffdc8b" stopOpacity="0" />
          <stop offset="1" stopColor="#ffeaab" stopOpacity=".7" />
        </linearGradient>
        <path id="gull" d="M0 0Q6 -1 11 3Q14 -3 22 -4Q15 0 11 6Q6 2 0 0" />
        <path id="pine" d="M0 0l-7 23 4-2-8 17 5-2-9 16 14-3v9h3v-9l13 3-8-17 5 3-9-18 5 3Z" />
        <g id="grove">
          <use href="#pine" transform="translate(0 21) scale(.7)" />
          <use href="#pine" x="14" />
          <use href="#pine" transform="translate(25 12) scale(.85)" />
          <use href="#pine" transform="translate(37 29) scale(.55)" />
        </g>
        <g id="sloop">
          <path fill="#fff6d9" d="M0 0v63h-32Q-9 35 0 0" />
          <path fill="#ff9467" d="M4 10v53h23Q21 42 4 10" />
          <path d="M-36 68h70l-9 7h-50Z" />
          <path stroke="var(--navy)" strokeWidth="1.5" d="M1-5v74" />
          <path d="M1-4l-14 3 14 2Z" fill="#ea5343" />
        </g>
      </defs>

      <path fill="url(#sky)" d="M0 0h680v250H0z" />
      <circle cx="337" cy="186" r="181" fill="url(#halo)" />
      <circle cx="337" cy="186" r="90" fill="url(#sun)" />
      <g className="hidden dark:block" fill="#fff3d6">
        <path d="M194 60l1 5 5 1-5 1-1 5-1-5-5-1 5-1Zm231-30 1 4 4 1-4 1-1 4-1-4-4-1 4-1Zm188 53 1 6 5 1-5 1-1 6-1-6-5-1 5-1Z" />
        {[124, 159, 218, 247, 279, 313, 347, 391, 437, 478, 548, 579, 607, 654].map((x, i) => (
          <circle key={x} cx={x} cy={15 + ((i * 43) % 81)} r={i % 3 === 0 ? 1.5 : 1} />
        ))}
        <path fill="url(#beam)" d="M524 87 264 42v68l260-16Z" />
      </g>
      <g fill="var(--cloud)">
        <path d="M0 126h314l-40-3-14-4-31 1-15-6-22 1-25-9-12 1-20-6-27 9-29 1-26 8Zm349 25h143l-24-3-20-1-20-4-19 3-24 1Z" />
        <path d="M535 129h145V99l-32 5-16-1-35 17-20-1ZM60 164h221l-36-3-43-1-17-6-30-2-29 8ZM301 81h84l-22-3-24 1Z" />
      </g>
      <g className="dark:fill-[#ffe8ce]">
        <use href="#gull" transform="translate(191 89) rotate(12)" />
        <use href="#gull" transform="translate(225 65) scale(.72)" />
        <use href="#gull" transform="translate(248 94) scale(.48)" />
        <use href="#gull" transform="translate(405 104) rotate(-8) scale(.56)" />
      </g>

      {/* Layers of headlands across the bay */}
      <path fill="var(--far)" d="M0 145l68 4 40 23 29-4 41 18 32-8 46 16 17-1 35 13 31 2 45-13 13 2 58-25 17 4 42-17 86 4 80-29v117H0Z" />
      <path fill="var(--ridge)" d="M0 150l98 27 46 8 33 17 23-4 45 20 33-5 38 9 48 7 64-21 27-3 65-19 70 3 90-24v86H0Z" />
      <path fill="var(--coast)" d="M0 177l83 7 41 23 42 3 19 6 26 3 56 17 34 3 39 9H0Zm332 71 62-17 27-1 45-18 49-3 165-35v74Z" />
      <g fill="var(--deep)">
        <use href="#grove" transform="translate(116 191) scale(.63)" />
        <use href="#grove" transform="translate(145 206) scale(.45)" />
        <path d="M0 185l80 17 37 22 26-2 29 6 26 12 50 8H0Z" />
      </g>
      <path fill="url(#sea)" d="M0 247h680v113H0z" />
      <path fill="url(#glitter)" d="M140 247h394v208H140z" />
      <g fill="none" strokeLinecap="round">
        <path stroke="var(--tide)" strokeWidth="2" d="M70 267h66m15 0h39m7-12h67m5 0h25m105 8h65M96 290h105m7 0h10m47-11h22m85 8h89m29 0h42m-95 30h90m-324 3h55m8 0h22m26 25h46m-144-5h57m122-6h36" />
        <path stroke="#fff1bd" strokeWidth="2.5" d="M269 249h124m-98 5h47m10 0h17m-67 7h82m-94 5h25m7 0h33m-36 7h47m-64 6h46m9 0h15m-53 8h45m-57 8h33m-7 9h27m-44 10h19m9 14h12" />
        <path stroke="var(--deep)" strokeWidth="3" d="M35 311h109m12 0h16m29-8h51m-36 6h26m-12 7h24m-142 21h64m201-35h39m-1-18h44m-4 14h70m-63 32h96m-204 13h37" />
      </g>
      <use href="#sloop" transform="translate(226 218) scale(1.05)" />
      <use href="#sloop" transform="translate(400 224) scale(.43)" />

      {/* Keeper's cottage, striped lighthouse and lantern */}
      <use href="#grove" transform="translate(458 190) scale(.75)" />
      <use href="#grove" transform="translate(563 159) scale(1.1)" />
      <path fill="#fff0cf" d="M467 233v-25l12-13h39v38Z" />
      <path fill="#d8523e" d="m463 209 15-17h39v17h-25l-13-12-11 12Z" />
      <path d="M492 210h20v22h-20Zm-17 5h6v10h-6Zm26-25h5v10h-5Z" />
      <path fill="#fff4db" d="M498 228l12-117h28l13 118Z" />
      <path fill="#f2644c" d="M506 151h36l4 34h-44Z" />
      <path fill="#342951" opacity=".28" d="M527 111h11l13 118h-19Z" />
      <path d="M520 129h5v10h-5Zm-2 33h5v10h-5Zm-3 63v-19a5 5 0 0 1 10 0v19Zm-14-124h46l-9 12h-28Z" />
      <path fill="#ffd296" d="M512 79h24v22h-24Z" />
      <path stroke="var(--navy)" strokeWidth="2" fill="none" d="M512 101V79h24v22m-16-22v22m8-22v22m-26 0v-9h44v9m-40-9v9m36-9v9m-18-34V53" />
      <path d="m506 80 18-14 18 14Z" />
      <circle cx="524" cy="90" r="22" fill="url(#halo)" />
      <circle cx="524" cy="90" r="4" fill="#fffcdb" />

      {/* Sunlit rock, pines and reflected shadow */}
      <path fill="var(--deep)" d="m417 267 18-10 14-17 28-13 42-8 27 2 34-18 100-16v127l-33-11-23-1-18-10-76-10-30-9Z" />
      <path fill="#faab76" d="m424 264 26-24 30-13 41-8-38 17-22 2-8 13Zm44-8 19-15 28-9-19 10Z" />
      <path d="m414 268 45-12 19-3 28-16 27-5 30-15 32-7 30-19 55-18v187H571l-20-13 64-6-81-8-29-12-52-6 17-8 87-6-46-7 22-6-46-3 12-9Z" />
      <use href="#grove" transform="translate(618 108) scale(1.85)" />
      <use href="#grove" transform="translate(578 168) scale(1.04)" />
      <path fill="var(--sea)" d="m506 258 49-25-14 14 53-19-59 27 4-7Zm-1 64 56-9 33 8-34-2Zm87-46 51-27-26 20Z" />
      <path fill="var(--deep)" d="M0 360v-39l79-17 67 17 27 16 25 2 22 12 67 9Z" />
      <use href="#grove" transform="translate(84 268) scale(1.2)" fill="var(--deep)" />
    </svg>
  );
}
