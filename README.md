# Dev Gothi — Photo & Drone

Static site plus one small serverless function for comments. GSAP, ScrollTrigger and Lenis load from cdnjs / unpkg.

## Deploy on Vercel
1. Drag this folder into vercel.com/new (framework preset "Other", no build command).
2. Comments: in the project, open Storage → Create → Blob (choose public access) → connect it to this project, then redeploy.
   That adds BLOB_READ_WRITE_TOKEN. Until it's connected, the comments section says "Comments open soon".
3. To remove a comment: Storage → your Blob store → delete its file under comments/.

## Editing
- `js/main.js`, top: `PHOTOS` (captions, shape, crop focus), `WHEEL` (photos on the first page: half-circle on wide screens, orbit around the card on phones; the phone copies are in `img/xs`).
- `PICKS` = cards rising over "Selected work", in order. `ALL` / `CAT` = the "All photos" gallery and its filters.
- Drone video: `video/drone-reel.mp4` + `video/poster.jpg`.
- Run locally: `python3 -m http.server 8000` (comments then save in your own browser only).
