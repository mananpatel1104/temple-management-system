# Heranj Satsang — launch greeting on mobile
Incremental frontend-only patch for the consolidated release (f70e8bf). No changes to the approved local portrait, motion images, voice recording, PWA identity, Supabase settings or database.

> The later animated-intro settings cleanup removes the audio player and animation options from More; the launch-screen fallback remains.

## Changes and expected behavior
- The operating system's reduced-motion preference controls movement only, not the greeting. Accessibility remains respected: a static devotional portrait is intentional if reduced motion is enabled.
- Playback begins using the same-origin MP3 in the installed app scope; there is a complete-asset blob fallback if a media/range request fails. This keeps the existing private-data-excluding service worker policy. A browser can still deny audible autoplay, including on a user's first visit.
- The Hear greeting button is immediately present until audio actually plays. Its click starts the audio directly in the gesture handler. Loading is not a prerequisite for the button to appear.
- The standard visual pass stays three seconds. If audio starts more than 300ms into the pass, or the user taps to listen, a single new three-second visual pass starts when playback actually begins. Consequently a slow first load, or an explicit replay, can keep the intro visible longer (less than six seconds total under normal foreground scheduling). No indefinite wait for broken media; Skip and auth/deep-link bypass still work. The app never plays audio after the intro has been dismissed.
- Compatible mask prefixes and a whole-portrait/halo animation fallback protect older browsers from unmasked duplicate layers; the two original motion assets receive high fetch priority, and the gentle whole-portrait reveal begins when the portrait actually loads.
- More → About the app contains a native local audio player for the original greeting so a user can listen later even if autoplay was blocked or the short splash was missed. No new recording, no third-party host.

## Local acceptance
Test on an affected phone and one phone that already plays the greeting. Open a fresh ordinary tab, then launch the installed app after the update; verify the animation and full phrase where autoplay is allowed. On a new browser that blocks autoplay, tap Hear greeting, then test the same original phrase with the player under More. Repeat with Reduce motion/Remove animations enabled: the image is static but audio can still play, by a tap if autoplay is blocked. Verify Skip, three-second ordinary timing, navigation, limited late replay, low connectivity/missing asset, media volume, and recovery URLs. Do not disable accessibility settings merely to make sound work.

This is a frontend-only hotfix. Apply the patch on the latest consolidated release; run lint, type-check, tests and build, then test local and affected devices before publishing through the existing Pages workflow. No SQL, database reset, Edge deploy or account changes are required.
