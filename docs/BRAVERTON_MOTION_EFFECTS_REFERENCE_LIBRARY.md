# Braverton Motion & Website Effects Reference Library

These are two user-provided creative reference lists for premium and animated website work. Treat them as a menu of techniques, not a requirement to use every effect.

## Reference 1 — 9 Website Effects AI Struggles to Build

1. **Fluid simulation** — Cursor-reactive smoke or liquid background, typically using a WebGL shader.
2. **Image trail** — Images appear and fade behind the pointer, using JavaScript and GSAP.
3. **Scroll 3D** — A 3D object or scene moves and rotates in response to scrolling, using Three.js or another 3D renderer with scroll-linked animation.
4. **3D carousel** — Slides arranged in a rotating 3D ring or stack, using Three.js or CSS 3D transforms.
5. **Mask reveal** — Text or imagery uncovered by a moving mask, using CSS clip-path and GSAP.
6. **Halftone shader** — An image rendered as a dot pattern using a WebGL fragment shader.
7. **Text scramble** — Characters shuffle and resolve into the final text using JavaScript.
8. **Ripple** — Water-like distortion spreads from a pointer or click, commonly using a WebGL shader.
9. **Hover preview** — Hovering a menu item reveals a related image beside it using CSS and JavaScript.

## Reference 2 — 20 Motion Design Effects

1. **Zoom through** — Camera zooms into or through an element to enter the next scene.
2. **Pop-in** — Element scales in quickly with a small bounce.
3. **Liquid transition** — Fluid, blobby wipe between scenes or sections.
4. **Count-up** — Number animates from zero to its final value.
5. **Particles** — Dots or sparks drift, burst, or form shapes.
6. **Mask transition** — A moving shape or wipe reveals the next scene.
7. **Kinetic typography** — Text moves, scales, and animates in sync with its message.
8. **Shape morph** — One shape smoothly transforms into another.
9. **Parallax** — Layers move at different speeds to create depth.
10. **Glitch** — Brief digital distortion, RGB split, and jitter.
11. **Burst** — Radial burst of lines, shapes, or particles for emphasis.
12. **Shape transition** — Shapes expand or slide to cover the screen and switch scenes.
13. **Typewriter** — Text appears one character at a time.
14. **Motion trail** — A moving object leaves a fading trail.
15. **Flip** — Card or element rotates on its axis to reveal its reverse side.
16. **Liquid motion** — Smooth, fluid, gently wobbly movement of elements.
17. **Line draw** — SVG strokes animate as if being drawn, typically with stroke-dashoffset.
18. **Overshoot** — Element moves slightly past its target, then settles back.
19. **Light sweep** — A shine or glare passes across an element.
20. **Impact shake** — Brief shake gives an action visual weight.

## Implementation rules

- When the user asks for a premium or animated website, suggest a small number of relevant effects from both references; explain why they suit the specific design.
- Implement **one effect at a time**, not all 29 in one prompt or commit. Confirm the first effect's quality and performance before layering another.
- Name the implementation library or technique explicitly: Three.js, GSAP, OGL, CSS, WebGL, or vanilla JavaScript, as appropriate.
- Keep each effect self-contained, reusable, and production-ready. Include cleanup for event listeners, animation frames, observers, and GPU resources.
- Make effects responsive and mobile-friendly. Use reduced particle counts, lower shader resolution, pointer-event fallbacks, or a static alternative on weak devices.
- Respect prefers-reduced-motion; provide a meaningful non-motion state rather than forcing animation.
- Explain briefly how the effect works before presenting code.
- Prefer purposeful motion that supports hierarchy and usability. Avoid stacking competing effects, harming readability, or making navigation harder.
- Measure performance and avoid unnecessary GPU/CPU work. Pause or degrade effects when off-screen or when the tab is hidden where practical.

**Total catalog: 29 distinct effects** (9 website effects + 20 motion design effects).

Source: User-provided creative references and implementation preferences. These are design guidance, not claims of independent benchmarking or guaranteed AI difficulty.
