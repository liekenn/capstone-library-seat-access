# Homepage photograph

- **Subject:** Reference shelves of the Adam Kurniawan Library with a framed portrait above the “Reference” sign.
- **Source:** Adam Kurniawan Library official website (supplied by the team).
- **Processing:** 7 px white strip trimmed at the top, 1 px at the bottom, 2 px at the right; no other cropping. Exported as JPG/WebP
  (`public/images/adam-kurniawan-library*.{jpg,webp}`), plus a centre crop for mobile that keeps the portrait and the sign.
- **Permission:** **Republication permission has NOT been confirmed.** Attribution alone does not establish permission. The photo
  also shows a portrait painting of a real person.
- **Before public deployment:** obtain written permission from the library (including for the portrait), or replace the four image
  files with your own photo using the same file names. No code change is needed.

# Background and preview photographs (`public/images/hd/`)

- **Source:** Adam Kurniawan Library official website (library.president.ac.id) and photos supplied by the team. **Permission status is the same as above: not confirmed.**
- **Processing:** real photographs only, no generated imagery.
  - `red-tables`, `slide-red-tables`, `group`: the website's flat colour overlay was reversed mathematically, and its caption text was removed by
    combining several captures of the same photo in which the caption sits in different places. Only a few remaining pixels were retouched.
  - `individual`, `cubicle`, `sofa`, `reference`, `shelves*`: cropped, white balance, contrast and sharpness corrected.
    The browser edge and colour specks (`sofa`) were removed.
- **Not changed:** people, furniture and permanent signs that are part of the rooms.
- **HD versions:** exported at 2560x1440 (backdrops) and 2880x1152 (area banners). The sources are smaller, so detail was reconstructed with
  Real-ESRGAN (`realesr-general-x4v3`) and blended with a plain resize. Visible faces were left out of the reconstruction.
- **Computer Area:** `computer*` shows the Reference desk photo supplied by the team; it replaced the earlier `with-pc` photo.
- **Homepage slideshow:** `slide-*`, five photos at 3 seconds each (`src/components/home/HeroSlides.jsx`). `slide-portrait` and `portrait-wall` come from the portrait photo supplied by the team.
