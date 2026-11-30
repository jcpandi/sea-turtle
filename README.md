# Oceanic — Sea Turtles

A one-page, scroll-driven story about the life of a sea turtle. A real-time 3D turtle swims continuously and travels to each section as you scroll, then settles over the white sand of a coral reef at the bottom of the page.

## Features

- **Procedural 3D turtle** ([turtle.js](turtle.js)), built with Three.js with no model files: textured shell with scutes, scaled skin, eyes, nostrils, and flippers that stroke while it swims.
- **Scroll-driven path** ([app.js](app.js)): position, size and heading are computed from the scroll position alone, so scrolling back reverses the journey and the turtle turns around.
- **Full-screen sections** on one continuous ocean gradient that gets deeper as you scroll.
- **Reef footer** ([seabed.js](seabed.js)): a photorealistic reef background with swaying kelp and seagrass.
- **Responsive** for desktop, tablet and phone. With *reduce motion* turned on, or without WebGL, a still image of the turtle is shown in each section instead.

## Run locally

ES modules need a local web server (opening `index.html` directly won't work):

```bash
python -m http.server 5178
```

Then open http://localhost:5178. Three.js and the Inter font load from public CDNs.

Debug views: add `?inspect` (whole turtle) or `?inspect=head` (head close-up) to the URL.

## Credits

Personal project of JCPandi. The turtle fallback image, reef background, kelp and seagrass were generated with Figma AI.
