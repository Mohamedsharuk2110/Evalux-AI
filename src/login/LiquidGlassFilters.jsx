import React from 'react';

/**
 * LiquidGlassFilters
 * Zero-dimension inline SVG filters for optical refraction effects.
 *
 * #liquid-glass: feTurbulence + feDisplacementMap (scale: 8)
 *   Applied via `backdrop-filter: url(#liquid-glass)` on Chromium browsers
 *   to create Apple-style lens edge distortion.
 *
 * #liquid-glass-rim: Ultra-subtle rim diffraction filter for decorative highlights.
 */
export default function LiquidGlassFilters() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{
        position: 'absolute',
        width: 0,
        height: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <defs>
        <filter id="liquid-glass" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.02 0.02"
            numOctaves="2"
            seed="5"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="8"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id="liquid-glass-rim" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035 0.035"
            numOctaves="2"
            seed="9"
            result="rimNoise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="rimNoise"
            scale="3"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
