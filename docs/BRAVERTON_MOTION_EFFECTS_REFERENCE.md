# Braverton Motion & Website Effects Reference

This reference is part of Braverton's website-engineering knowledge base. Use it when a user asks for a premium, animated, interactive, or motion-led website.

## How Bram must use this reference

- Before implementation, briefly suggest the effects that fit the brief from both catalogs. Do not force effects into a product where they harm clarity, performance, or accessibility.
- Implement **one effect at a time**. Explain the effect in a short paragraph before presenting or applying its code.
- Name the implementation library or technique explicitly: **Three.js, GSAP, OGL, CSS, or vanilla JavaScript**. Use the smallest suitable dependency set.
- Keep each effect self-contained, reusable, and production-ready. Include cleanup for listeners, animation frames, observers, and GPU resources.
- Design for touch and small screens. Use a reduced-complexity or static fallback on weak devices and when WebGL is unavailable.
- Respect `prefers-reduced-motion`; provide a meaningful non-animated presentation rather than simply hiding important content.
- Avoid unnecessary continuous animation, large textures, excessive GPU work, cursor-only interactions, and motion that blocks navigation or reading.
- Never claim a library or effect works in the target preview until the generated project declares the dependency and its preview/build has verified it.
- Do not implement all 29 effects in one pass. Select one effect, implement it, validate it, and then ask which effect should come next.

## Reference 1 — 9 Website Effects AI Struggles to Build

1. **Fluid simulation** — Background reacts to pointer movement like smoke or liquid, typically using a WebGL shader.
2. **Image trail** — Images appear behind the pointer and fade away, using JavaScript and GSAP.
3. **Scroll 3D** — A 3D object or scene moves and rotates as the user scrolls, using Three.js or another scroll-linked 3D technique.
4. **3D carousel** — Slides rotate in a 3D ring or stack, using Three.js or CSS 3D transforms.
5. **Mask reveal** — Text or images are uncovered through a moving mask, using CSS `clip-path` and GSAP.
6. **Halftone shader** — An image is rendered as a dot pattern using a WebGL fragment shader.
7. **Text scramble** — Characters shuffle before settling into the intended text, using JavaScript.
8. **Ripple** — A water-like distortion spreads from a pointer position or click, using a WebGL shader or a lightweight CSS/Canvas alternative.
9. **Hover preview** — Hovering or focusing a menu item reveals a related image beside it, using CSS and JavaScript.

## Reference 2 — 20 Motion Design Effects

1. **Zoom through** — Camera zooms into or through an element to reach the next scene.
2. **Pop-in** — An element scales up quickly with a small bounce as it appears.
3. **Liquid transition** — A fluid, blobby wipe transitions between scenes or sections.
4. **Count-up** — A number animates from a starting value to its final value.
5. **Particles** — Small dots or sparks drift, burst, or form shapes.
6. **Mask transition** — A shape or moving mask reveals the next scene.
7. **Kinetic typography** — Text moves, scales, or animates in sync with its message.
8. **Shape morph** — One shape smoothly transforms into another.
9. **Parallax** — Layers move at different speeds to create depth.
10. **Glitch** — A brief digital distortion with restrained RGB split or jitter.
11. **Burst** — Lines, shapes, or particles radiate outward for emphasis.
12. **Shape transition** — Shapes expand or slide to cover the screen and reveal another scene.
13. **Typewriter** — Text appears one character at a time.
14. **Motion trail** — A moving object leaves a fading trail behind it.
15. **Flip** — A card or element rotates on its axis to reveal its reverse side.
16. **Liquid motion** — Elements move with smooth, fluid, gently wobbly motion.
17. **Line draw** — SVG strokes animate as if being drawn, commonly with `stroke-dashoffset`.
18. **Overshoot** — An element moves slightly beyond its target, then settles.
19. **Light sweep** — A shine or glare passes across an element.
20. **Impact shake** — A brief, restrained shake gives an action visual weight.

## Selection guidance

- Prefer subtle parallax, mask reveals, line drawing, kinetic typography, and restrained pop-ins for polished marketing pages.
- Use count-up only for verified metrics; never animate invented customer, revenue, or usage numbers.
- Use hover previews only when an equivalent focus/tap interaction exists.
- Use image trails, fluid simulations, halftone shaders, ripples, and particles only when they reinforce the brand and remain performant.
- Use zoom-through, liquid transitions, shape morphs, and 3D carousels sparingly; preserve orientation, navigation, and page context.
- Use typewriter and text scramble only for short, non-critical decorative copy; never animate essential instructions in a way that delays access.
- Avoid glitch and impact shake for routine interactions or accessibility-sensitive content.

## Implementation acceptance checklist

- [ ] One effect is implemented per iteration.
- [ ] Library/technique is named and dependencies are declared by the generated project.
- [ ] Effect has a clear purpose and does not interfere with core tasks.
- [ ] Mobile/touch fallback is implemented.
- [ ] `prefers-reduced-motion` is respected.
- [ ] WebGL/device capability fallback is provided where applicable.
- [ ] Event listeners, observers, animation frames, and GPU resources are cleaned up.
- [ ] No invented metrics or fake trust signals are animated.
- [ ] Preview/build and interaction checks are reported from actual results.
