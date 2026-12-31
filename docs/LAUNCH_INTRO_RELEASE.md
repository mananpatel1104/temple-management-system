# HD transparent devotional launch intro

This frontend-only update uses the specifically approved 1122×1402 portrait
of Ghanshyam Maharaj with the dimple, royal pagh and realistic pink lotus.
The primary WebP is losslessly encoded. Two original full-resolution
image-generated keyframes are masked to the moving areas: mouth, eyelids
and lotus. The rest of the portrait stays unchanged. The effect is layered
2D keyframe motion (gentle petal turn, blink and approximate mouth
articulation), not a physically rigged 3D rotation or exact phoneme lip sync.
There is no video/GIF or rectangular artwork background.

The 4.5-second intro has an original synthetic spoken Gujarati greeting,
“જય શ્રી સ્વામિનારાયણ”, in a short conversational passage (~1.8s of speech).
The separate MP3 and alpha WebP assets are included in the PWA precache.
Browsers permitting audio autoplay play it automatically. Others show Hear
greeting, which restarts the 4.5-second composition once with audio. A
reduced-motion device sees the static approved artwork, without animation
or automatic audio. Skip exits immediately, and the presentation does not
replay on internal navigation, reload or authentication callbacks.
The on-screen credit always says Created by Manan Patel in English.

## Verify

Run lint, type-check, unit tests, and build. Open the existing configured
testing app in a fresh incognito tab. Confirm the transparent edges,
creator credit, subtle petal turn, blink, mouth motion and app transition.
Test the Hear greeting button, Skip, reload and real-device pronunciation.
No database, secrets, backend, storage or production deployment changes.

Superseded for the current intro duration and recording by [Heranj Satsang release](HERANJ_SATSANG_RELEASE.md).
