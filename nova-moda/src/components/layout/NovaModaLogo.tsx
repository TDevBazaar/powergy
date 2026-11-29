"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

interface NovaModaMarkProps {
  className?: string;
}

/** Emblema vectorial oficial de NOVA MODA (monograma editorial NM + estrella Nova). */
export function NovaModaMark({ className }: NovaModaMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `nm-bg-${uid}`;
  const goldId = `nm-gold-${uid}`;
  const creamId = `nm-cream-${uid}`;

  return (
    <svg
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0", className)}
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="64"
          y1="40"
          x2="448"
          y2="472"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#352B20" />
          <stop offset="55%" stopColor="#221C15" />
          <stop offset="100%" stopColor="#15100B" />
        </linearGradient>
        <linearGradient
          id={goldId}
          x1="120"
          y1="88"
          x2="396"
          y2="424"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#EBD0AF" />
          <stop offset="50%" stopColor="#C89F74" />
          <stop offset="100%" stopColor="#9C734B" />
        </linearGradient>
        <linearGradient
          id={creamId}
          x1="120"
          y1="140"
          x2="392"
          y2="390"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="100%" stopColor="#EDE1D0" />
        </linearGradient>
      </defs>

      <circle cx="256" cy="256" r="244" fill={`url(#${bgId})`} />
      <circle
        cx="256"
        cy="256"
        r="224"
        stroke={`url(#${goldId})`}
        strokeWidth="6"
        strokeOpacity="0.92"
      />
      <circle
        cx="256"
        cy="256"
        r="209"
        stroke={`url(#${goldId})`}
        strokeWidth="2"
        strokeOpacity="0.48"
      />
      <path
        d="M256 76 C259 102 266 109 292 112 C266 115 259 122 256 148 C253 122 246 115 220 112 C246 109 253 102 256 76 Z"
        fill={`url(#${goldId})`}
      />
      <path
        d="M116 355 V185 C116 181 119 178 123 178 H137 C141 178 144 180 146 184 L210 301 V185 C210 181 213 178 217 178 H227 C231 178 234 181 234 185 V355 C234 359 231 362 227 362 H214 C210 362 207 360 205 356 L140 237 V355 C140 359 137 362 133 362 H123 C119 362 116 359 116 355 Z"
        fill={`url(#${creamId})`}
      />
      <path
        d="M256 355 V185 C256 181 259 178 263 178 H277 C281 178 284 180 286 184 L326 286 L366 184 C368 180 371 178 375 178 H389 C393 178 396 181 396 185 V355 C396 359 393 362 389 362 H379 C375 362 372 359 372 355 V236 L335 326 C333 330 330 332 326 332 C322 332 319 330 317 326 L280 236 V355 C280 359 277 362 273 362 H263 C259 362 256 359 256 355 Z"
        fill={`url(#${goldId})`}
      />
      <line
        x1="176"
        y1="402"
        x2="236"
        y2="402"
        stroke={`url(#${goldId})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeOpacity="0.75"
      />
      <path
        d="M256 394 L264 402 L256 410 L248 402 Z"
        fill={`url(#${creamId})`}
      />
      <line
        x1="276"
        y1="402"
        x2="336"
        y2="402"
        stroke={`url(#${goldId})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeOpacity="0.75"
      />
    </svg>
  );
}
