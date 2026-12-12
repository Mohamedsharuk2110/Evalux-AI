import React from 'react';

/**
 * AnimatedBackground
 * Static, cool paper-white academic graph-paper canvas (#F5F7FA canvas + #E4E9EF 48px SVG grid).
 * Full-viewport, fixed, pointer-events-none, z-0, zero gradients or decorative orbs.
 */
export default function AnimatedBackground() {
  return (
    <div
      className="lg-background-root fixed inset-0 pointer-events-none select-none overflow-hidden z-0"
      aria-hidden="true"
    />
  );
}
