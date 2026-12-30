// The sun echoes the Flatport mark. The ink and paper follow the page theme.
export function Harbor() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 540 280"
      className="pointer-events-none w-full text-[#414848] dark:text-[#d2cebf]"
      fill="currentColor"
    >
      <defs>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#ffd2ae" />
          <stop offset=".55" stopColor="#fd7c5c" />
          <stop offset="1" stopColor="#e45f4c" />
        </linearGradient>
        <linearGradient id="mist">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".21" stopColor="white" />
          <stop offset=".92" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="coast">
          <rect width="540" height="280" fill="url(#mist)" />
        </mask>
        <pattern
          id="etch"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(34)"
        >
          <path d="M0 0V4" stroke="currentColor" strokeWidth="1.4" />
        </pattern>
        <path id="gull" d="M0 0Q6 -1 10 3Q13 -3 21 -4Q14 -1 10 6Q6 2 0 0" />
        <path
          id="cliff"
          d="m276 212 18-4 9-5 12-1 9-7 9-2 16-13 15-4 4-5 15 1 6-4 18 1 12 6 14 1 12 7 19 3 10 9 14 2 6 6 43 9Z"
        />
      </defs>
      <g mask="url(#coast)">
        <circle cx="268" cy="137" r="82" fill="url(#sun)" />
        <g fill="var(--canvas)">
          <path d="M111 104h135l-31-2-9-3-22 1-16-3-15 4Z M313 125h99l-55-4-15 2Z M172 153h142l-127-4Z" />
        </g>
        <g opacity=".65">
          <use href="#gull" transform="translate(117 107) rotate(13)" />
          <use href="#gull" transform="translate(147 86) scale(.7)" />
          <use href="#gull" transform="translate(163 119) scale(.46)" />
          <use href="#gull" transform="translate(326 63) scale(.58)" />
        </g>
        <path
          fill="var(--canvas)"
          d="m0 148 65-10 28 9 24-3 44 16 17-1 43 16 20-3 42 12 68-18 63-12 71-12 55 5v74H0Z"
        />
        <path
          opacity=".09"
          d="m0 148 65-10 28 9 24-3 44 16 17-1 43 16 20-3 42 12 68-18 63-12 71-12 55 5v58H0Z"
        />
        <path
          opacity=".22"
          d="m0 177 47-18 19 1 8-3 47 18 28 3 37 13 12-1 24 6 42 6H0Zm260 26 59-12 15-8 58 3 87-21 26-10 35 3v45Z"
        />
        <path opacity=".4" d="m0 183 47-6 19 3 29 1 18 8 15 1 13 6 17 3 20 5H0Z" />
        <g stroke="currentColor" fill="none" strokeLinecap="round">
          <path
            opacity=".4"
            d="M0 204h540M30 209h64m7 0h35m11 0h80m11 0h44M20 216h106m13 0h32m8 0h138m10 0h151M48 225h59m21 0h68m24 0h72m9 0h139M62 236h93m56 0h104m41 0h70M99 250h96m75 0h41"
          />
          <path
            opacity=".7"
            d="M82 213h66m57 0h36m101 6h112m-144 2h46M93 221h38m26 0h9m12 0h39M162 231h67m62 0h25m21 0h48m-145 11h42m-117 0h31m9 0h10m-30 17h22m12 0h42"
          />
          <path
            stroke="#fd7c5c"
            d="M251 208h38m-45 4h32m-16 8h47m-73 3h40m-23 6h32m-40 4h21m17 5h15m-33 6h14"
          />
        </g>
        {/* Sloop */}
        <path d="M158 211h48l-6 5h-36Zm26-55v51h-25q15-17 25-51Zm3 7 16 44h-16Z" />
        <path d="M185 153v60m-20 6h34m-22 4h13" stroke="currentColor" />
        <path d="m185 154-11 3 11 1Z" fill="#e45f4c" />
        {/* Keeper's cottage and lantern */}
        <g stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <path fill="var(--canvas)" d="M347 181v-22l11-10h25v31Z" />
          <path d="M344 160l13-13h25v13Z" />
          <path d="M354 168h3v7h-3Zm10 0h3v4h-3Z" />
          <path fill="var(--canvas)" d="m371 177 8-82h22l9 82Z" />
          <path fill="url(#etch)" stroke="none" d="m389 96 6 79h15l-9-79Z" />
          <path fill="#e45f4c" stroke="none" d="M379 100h22l2 20h-26Z" />
          <path d="M386 130h2v6h-2Zm-1 26h5v13h-5Z" />
          <path d="M373 89h34l-6 8h-22Z" />
          <path fill="#fd7c5c" d="M381 72h18v16h-18Z" />
          <path d="M387 72v16m7-16v16m-20 1v-7h32v7m-6-2v-5m-20 5v-5m10-18V53" />
          <path d="m377 72 13-10 13 10Z" />
        </g>
        <use href="#cliff" fill="var(--canvas)" />
        <use href="#cliff" fill="url(#etch)" />
        <path d="m272 213 30-8 23-2 15-7 16-2 17-10 20-3-8 5 17-5 8-12 23 8-10 4 21 2 14 8-13 1 26 3 10 8 25 3 24 7Z" />
        <path
          d="m378 201 21-12-12 10 24-6-31 11 8-6-19 7Zm49-17-10 6 21-6Zm-5 21 16-9 31 7-31-4Z"
          fill="var(--canvas)"
          opacity=".72"
        />
      </g>
    </svg>
  );
}
