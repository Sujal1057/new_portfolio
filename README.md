# Sujal Portfolio (buildwithsujal.me)

Official portfolio of **Sujal** — Motion Designer & Creative Generalist, deployed live at [buildwithsujal.me](https://buildwithsujal.me). Built with **Vite**, **Vanilla CSS**, **WebGL puppet physics**, **Catmull-Rom spline ribbons**, and **interactive 3D cards**.

---

## 🌟 Key Features & Architectural Highlights

1. **Pixel-Perfect Visual & Motion Fidelity**:
   - Matching Blue color palette: `--paper: #F4F4F2`, `--sheet: #FFFFFF`, `--sun: #2563EB` (Royal Blue), `--sun-deep: #1D4ED8`, `--sun-light: #93C5FD`, `--ink: #462615`, `--ink-soft: #7A6457`.
   - Typography: **Gaegu** Google Font with local TTF offline font fallbacks in `public/fonts/`.
   - Responsive breakpoints across Desktop (`>= 1100px`), Tablet (`761px - 1099px`), and Phone (`<= 760px`).

2. **Intro Logo Reveal**:
   - Fixed curtain overlay with pop animation that smoothly lifts to reveal the hero section.

3. **Catmull-Rom Dynamic Blue Ribbon Path**:
   - Programmatically measures character poses, hero portrait, and cards down the page.
   - Generates smooth Catmull-Rom cubic Béziers in an SVG overlay.
   - Animates stroke dashoffset with scroll position.
   - Animated wind gust strands that swoosh and curl along the ribbon.

4. **WebGL Swaying Puppet Meshes**:
   - Custom vertex shader with 24x36 grid mesh deformation.
   - Gentle organic breathing, hip-pinning, and swaying physics on 3D character poses.

5. **Cursor Repulsion Floating Props**:
   - Floating 3D clay stickers (`fl-code`, `fl-cube`, `fl-coil`, `fl-terminal`, `ic-layers`, `ic-wheel`, `ic-pen`, `ic-crop`, `fl-monstera`, etc.).
   - Cursor proximity deflection and spring tilt physics on mouse move.

6. **Selected Works Grid ("things i've made")**:
   - 2×2 project cards showcasing `dev portfolio`, `kanverse`, `class management`, and `epj java login` with interactive modal previews.

7. **3D Playing Cards Services Deck ("what i can make for you")**:
   - 3D flip card animations showing services (`websites & apps`, `ui / ux design`, `3d & motion`, `creative coding`, `video editing`).
   - Hover flip on desktop, tap flip on mobile touch screens with click-outside auto-close.

8. **Interactive Light Switch**:
   - Toggleable lamp bulb prop with realistic glow radial gradient and click micro-animation.

9. **Responsive Glassmorphism Navigation & Menu**:
   - Floating pill navigation bar with "work with me" button.
   - Accessible mobile hamburger menu drawer with escape key and click-outside dismissal.

10. **Resources Holding Page (`resources.html`)**:
    - Animated self-drawing SVG swoosh with back-home navigation.

---

## 🚀 Getting Started

### Run Development Server
```bash
npm run dev
```

### Build for Production
```bash
npm run build
```
Build output is generated into `dist/`.
