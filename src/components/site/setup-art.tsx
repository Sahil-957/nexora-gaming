/**
 * The two ways to play at the venue, drawn in code as flat cartoons: a couch
 * in front of a TV and console, and a racing sim rig. Generic drawings made
 * for this project; they are illustrations, not photos of the venue.
 */

const OUTLINE = { stroke: "var(--drop)", strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round" } as const;

export function CouchArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 250" className={className} role="img" aria-label="A couch facing a TV with a games console">
      {/* floor and rug */}
      <ellipse cx="215" cy="222" rx="190" ry="20" fill="var(--volt-soft)" />
      {/* TV */}
      <rect x="22" y="26" width="170" height="104" rx="10" fill="var(--drop)" {...OUTLINE} />
      <rect x="32" y="36" width="150" height="84" rx="5" fill="var(--grape)" />
      <path d="M32 100 80 70l34 22 30-30 38 34v19a5 5 0 0 1-5 5H37a5 5 0 0 1-5-5z" fill="var(--volt)" opacity="0.9" />
      <circle cx="150" cy="58" r="10" fill="var(--sun)" />
      <path d="M107 130v20M70 152h74" fill="none" {...OUTLINE} />
      {/* TV unit */}
      <rect x="14" y="152" width="230" height="46" rx="8" fill="var(--paper)" {...OUTLINE} />
      <path d="M90 152v46M168 152v46" fill="none" stroke="var(--drop)" strokeWidth="3" />
      {/* console: a white tower with a dark core and a strip of light */}
      <path d="M206 78c10-6 26-6 34 0v74h-34z" fill="var(--paper)" {...OUTLINE} />
      <rect x="218" y="80" width="10" height="72" fill="var(--drop)" />
      <path d="M223 92v36" stroke="var(--sky)" strokeWidth="3" strokeLinecap="round" />
      {/* couch */}
      <rect x="236" y="120" width="170" height="66" rx="20" fill="var(--volt)" {...OUTLINE} />
      <rect x="222" y="150" width="34" height="62" rx="14" fill="var(--volt)" {...OUTLINE} />
      <rect x="386" y="150" width="30" height="62" rx="14" fill="var(--volt)" {...OUTLINE} />
      <rect x="250" y="166" width="142" height="42" rx="12" fill="var(--volt-soft)" {...OUTLINE} />
      <path d="M321 168v38" stroke="var(--drop)" strokeWidth="3" />
      <rect x="262" y="134" width="44" height="36" rx="10" fill="var(--sun)" {...OUTLINE} transform="rotate(-8 284 152)" />
      <rect x="338" y="134" width="44" height="36" rx="10" fill="var(--coral)" {...OUTLINE} transform="rotate(7 360 152)" />
      <path d="M244 212v12M398 212v12" {...OUTLINE} />
      {/* controller resting on the seat */}
      <g transform="translate(296 176) scale(0.26)">
        <path
          d="M52 18h96c22 0 36 14 42 40l8 38c4 20-6 30-18 30-10 0-17-6-23-16l-9-15H52l-9 15c-6 10-13 16-23 16-12 0-22-10-18-30l8-38c6-26 20-40 42-40z"
          fill="var(--paper)"
          stroke="var(--drop)"
          strokeWidth="14"
          strokeLinejoin="round"
        />
        <path d="M50 42h12v10h10v12H62v10H50V64H40V52h10z" fill="var(--drop)" />
        <circle cx="146" cy="44" r="8" fill="var(--mint)" />
        <circle cx="163" cy="59" r="8" fill="var(--coral)" />
        <circle cx="129" cy="59" r="8" fill="var(--volt)" />
        <circle cx="146" cy="74" r="8" fill="var(--sky)" />
      </g>
    </svg>
  );
}

export function RacingArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 250" className={className} role="img" aria-label="A racing simulator seat with a steering wheel and screen">
      <ellipse cx="215" cy="222" rx="190" ry="20" fill="var(--volt-soft)" />
      {/* chequered flag */}
      <path d="M352 30v96" {...OUTLINE} />
      <g>
        <rect x="354" y="30" width="52" height="38" fill="var(--paper)" {...OUTLINE} />
        <path d="M354 30h13v9.5h-13zM380 30h13v9.5h-13zM367 39.5h13V49h-13zM393 39.5h13V49h-13zM354 49h13v9.5h-13zM380 49h13v9.5h-13zM367 58.5h13V68h-13zM393 58.5h13V68h-13z" fill="var(--drop)" />
      </g>
      {/* screen with a road on it */}
      <rect x="20" y="40" width="168" height="104" rx="10" fill="var(--drop)" {...OUTLINE} />
      <rect x="30" y="50" width="148" height="84" rx="5" fill="var(--sky)" />
      <path d="M30 104h148v25a5 5 0 0 1-5 5H35a5 5 0 0 1-5-5z" fill="var(--mint)" />
      <path d="M92 134 100 98h8l8 36z" fill="var(--drop)" />
      <path d="M104 104v6M104 116v8" stroke="var(--paper)" strokeWidth="2" />
      <circle cx="150" cy="70" r="9" fill="var(--sun)" />
      <path d="M104 144v30" {...OUTLINE} />
      {/* rig frame */}
      <path d="M60 206h300M104 174h70l30 32" fill="none" {...OUTLINE} strokeWidth={6} />
      <path d="M70 206v14M350 206v14" {...OUTLINE} />
      {/* wheel post and steering wheel */}
      <path d="M196 206 214 132" {...OUTLINE} strokeWidth={6} />
      <circle cx="218" cy="118" r="30" fill="var(--paper)" {...OUTLINE} strokeWidth={7} />
      <circle cx="218" cy="118" r="9" fill="var(--coral)" {...OUTLINE} />
      <path d="M190 112h20M226 112h20M218 127v20" {...OUTLINE} />
      {/* pedals */}
      <path d="M150 206l8-22h14l-4 22z" fill="var(--paper)" {...OUTLINE} />
      {/* bucket seat */}
      <path d="M300 70c18-6 36 6 36 28l-6 80h-44l-4-76c-1-16 6-28 18-32z" fill="var(--coral)" {...OUTLINE} />
      <path d="M306 84c8-3 16 2 16 12l-3 44h-18l-2-42c0-7 3-12 7-14z" fill="var(--paper)" opacity="0.55" />
      <path d="M262 166h78a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10h-70a12 12 0 0 1-12-12v-14a10 10 0 0 1 4-14z" fill="var(--coral)" {...OUTLINE} />
      <path d="M280 104h-10M336 104h10" {...OUTLINE} />
    </svg>
  );
}
