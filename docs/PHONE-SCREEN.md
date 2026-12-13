# About and Contact inside the paper phone

The Instagram-inspired screen belongs to the existing paper-phone object, not to a new page overlay. It uses Dumitru's local avatar and six existing photographs, confirmed work description and location. His personal note describes the photographs he likes: night streets, a lone light, sea sunsets and friends in the frame. The blue check beside the handle follows his supplied Instagram screenshot and is decorative. It has no invented follower/like counts, personal favorites or AI-production copy.

## Navigation

- About opens the profile. Contact opens the contact screen through the same phone approach.
- Switching About ↔ Contact while the phone is enlarged changes only its HTML content. The desk and phone keep their position.
- Profile photographs open in the phone. Arrows and horizontal swipes change the selected photograph manually. Inner Back restores the profile's scroll position.
- The bottom paper-plane opens Contact. Email and Instagram are actual destinations; email-copy reports success only after copying. There is no message-submission backend.
- Inner Back/Escape from a photo or Contact returns to the profile. The profile's Back, the global Back and a completed blank-space tap outside the phone close to Home.
- Header sections retain their toggle behavior. The active About/Contact control is reflected in the page title and `aria-current`.
- Work/Process remain separate scenes. The articulated character remains confined to Work and open projects.

## Reference study

[Kernjosh](https://webdesign.kernjosh.com/) was inspected in the live browser and in the supplied local mirror. Its About view is an iOS Notes-style page inside the same physical phone as Contact. The local bundle is `assets/main-CwptEoZ4.js`, function `ou`; appearance is in `assets/styles-BSGglFK2.css`.

The reference phone approaches in 850 ms; screen content starts appearing after 467.5 ms. Closing first dims the screen for 180 ms and then returns the prop over 700 ms. Switching About/Contact does not move the phone: a 160 ms fade-out precedes a 240 ms reveal of the other screen. The browser confirmed identical 405×750 phone bounds before/after this switch at 1440×900.

The supplied mirror contains inline About media, not an internal photo lightbox. The requested selectable photo gallery and Instagram-style profile are original additions to this portfolio. Reference biography, portraits, pets and form implementation were not copied into the project.

## Integration boundary

`entry-flow.js` owns the `about` scene and its history. The outside Back action exits the phone even after an inner return from Contact. The browser's own Back and Forward retain the individual page visits. `studio-about.js` owns `profile`, `photo` and `contact`, publishing `portfolio:phoneview` with `{view}`. `portfolio-ui.js` measures the safe area and updates the shared header for EN, RO and RU.

`studio-composition.js` keeps a fixed `.desk-phone-slot` on the desk. Before the trip it lays out `.desk-phone` at its final reading width, shrinks it to its starting pose and animates the transform to unit scale. The final translation is aligned to the device pixel grid. In short landscape viewports the prop turns 90 degrees while the contents remain upright. Text is laid out at its actual reading size. There is no reciprocal scale on the inner screen.

A single moving phone uses Web Animations with a 420 ms entrance and 350 ms return. A change of destination or viewport samples the current pose before cancelling the animation. Multiple moving objects and browsers without `Element.animate` use the frame loop. The live screen appears after arrival with a 135 ms opacity change. It hides when the return starts. The Contact sheet animates within the phone, reversing from its current position on interruption. Reduced motion skips the trips and reveals.

The paper frame and its two overlays use the same local [v4 cutout](../site/hero/desk/v4/SOURCE.md). The square master is 1254 × 1254 and includes a 606 × 1205 phone. Responsive source selection accounts for the square's empty margins. The camera is opaque. The glass uses `mix-blend-mode: lighten` at 26% opacity only while the screen is visible. Both turn with the phone. The original source limits frame detail on high-density screens.

Opening About prepares the avatar and six responsive WebP previews at 256 or 352 pixels. Contact and Home do not request the profile images on their own. An opened photograph loads its full local file. The 150-pixel avatar is capped at 50 CSS pixels on displays of at least 2.5 dppx. The photographs use their original colours.

Save the profile scroll offset before hiding its footer for a photo. The taller photo area can otherwise cause Chromium to clamp the outgoing profile's scroll offset. Restore the footer geometry and saved offset before focusing the returning profile. A fresh phone opening still starts at the top; the Profile/Photos footer buttons deliberately choose their own scroll target.

## Verification

The [phone tests](../qa/motion-2026-12-13/phone_checks.py) cover layout, rotation, image selection and interrupted or reduced motion. The [navigation tests](../qa/motion-2026-12-13/nav_checks.py) cover history and the selected tab. The [image comparison](../qa/motion-2026-12-13/clarity.py) checks text and photos after arrival against a direct visit. The [earlier integration review](../qa/phone-integration/README.md) records the first version. Browser emulation does not establish physical iPhone performance.
