import React from "react";

export function Logo() {
  return (
    <svg
      width="39"
      height="40"
      viewBox="0 0 40 40"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinejoin="round"
    >
      <rect
        x="5"
        y="6"
        width="24"
        height="29"
        rx="4"
        transform="rotate(-14 17 20)"
        fill="white"
      />
      <rect
        x="12"
        y="6"
        width="24"
        height="30"
        rx="4"
        transform="rotate(10 24 21)"
        fill="#ff7037"
      />
      <path
        d="M25 11q-1 8 6 10-7-1-10 7 1-7-5-10 7 1 9-7"
        fill="white"
        stroke="none"
      />
    </svg>
  );
}

export function Folder() {
  return (
    <svg
      className="folder"
      viewBox="0 0 200 132"
      fill="none"
      stroke="#25221e"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse cx="102" cy="118" rx="65" ry="5" stroke="none" fill="#eae3d6" />
      <g transform="rotate(-6 100 72)">
        <path
          d="M44 105L39 41Q38 35 44 35L75 35Q79 35 83 43L143 43Q150 43 149 51L147 109Z"
          fill="#ee5620"
        />
        <g transform="rotate(17 104 59)">
          <path d="M73 93V17Q73 12 78 12H123L140 29V93Z" fill="#fffcf5" />
          <path d="M123 12V28H140M85 39H122M85 48H130M85 57H104" />
        </g>
        <path
          d="M46 109L51 64Q52 58 59 58L92 58Q97 58 101 53Q104 49 109 49L158 49Q165 49 163 56L154 109Q153 115 146 115H52Q45 115 44 107L40 63"
          fill="#ff833e"
        />
        <path d="M58 65H91M110 55H154" stroke="#ffb87b" strokeWidth="3" />
        <path
          d="M105 65Q104 84 122 85Q104 86 99 104Q100 87 83 85Q101 82 105 65Z"
          fill="#fff9e8"
        />
      </g>
      <path d="M22 58l-11-4m15-6-8-9m17 2-3-11M169 89l12 3m-15 6 8 8" />
      <path
        d="M166 10Q165 24 153 25Q165 26 166 40Q168 26 179 25Q167 23 166 10Z"
        fill="#ffcb49"
        strokeWidth="2"
      />
      <path
        d="M23 78Q22 87 14 88Q22 89 23 98Q24 90 32 88Q24 87 23 78Z"
        fill="#ffc843"
        strokeWidth="2"
      />
    </svg>
  );
}
export function Subject({ i }) {
  return (
    <svg
      width="60"
      height="60"
      viewBox="0 0 64 64"
      fill="none"
      stroke="#28231f"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {i === 0 ? (
        <g>
          <path d="M31 37Q8 39 7 17Q29 15 31 37" fill="#97cb76" />
          <path d="M34 30Q31 9 56 6Q58 31 34 30" fill="#b1dc85" />
          <path d="M29 53Q30 30 48 15M31 42Q25 31 15 24M18 54Q30 49 42 54M25 58h10" />
          <path d="M13 9l2 3m6-7v5m25 27v8m-4-4h8" />
        </g>
      ) : i === 1 ? (
        <g transform="rotate(-26 32 32)">
          <circle cx="32" cy="32" r="20" fill="#bba5f2" />
          <path
            d="M19 17q10 6 26 0M13 24q13 7 38 0M16 43q16 5 32 0"
            stroke="#8462be"
          />
          <path
            d="M12 28C-23 35 13 42 48 38Q77 34 52 28L52 32Q66 33 31 34Q0 34 12 32Z"
            fill="#ffcd63"
          />
          <path d="M12 6v9m-4-4h8M51 46v8m-4-4h8M57 16v4m-2-2h4" />
        </g>
      ) : (
        <g fill="#ffa7ad">
          <path d="M31 13Q22 4 16 16Q6 17 8 29Q1 37 11 44Q11 54 22 51Q31 59 34 49Q43 56 48 47Q61 46 55 33Q61 22 50 19Q48 6 37 12Q34 10 31 13Z" />
          <path
            d="M31 13C35 21 29 26 33 30S31 42 34 49M16 16q-1 10 7 8M8 29q7-5 11 3m-8 12q2-6 9-5m2 12q-3-7 4-9m0-12q4 6-3 8m27-19q-10-2-9 8m14 6q-9 1-9-5m2 19q1-8-7-8m-3-8 3 3M6 12l4 2m45-4-3 4M29 3v3"
            fill="none"
          />
        </g>
      )}
    </svg>
  );
}
