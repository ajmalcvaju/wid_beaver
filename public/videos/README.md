# WildBeaver Hero Video Directory

Drop your hero video file here to automatically replace the hero poster image on the homepage:

- Primary MP4 path: `public/videos/hero-video.mp4`
- Optional WebM path (recommended for faster mobile loading): `public/videos/hero-video.webm`
- Poster fallback image: `public/images/hero-poster.jpg`

The hero video component (`src/components/home/HeroSection.tsx`) automatically plays muted, looped, and inline on mobile while strictly preserving the reference hero dimensions. You can also update video URLs in `src/config/site.ts` or via the Admin Dashboard (`/admin`).
