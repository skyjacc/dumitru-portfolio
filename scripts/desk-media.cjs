/** One set of crops and responsive candidates for the image build, preload and desk. */
'use strict';
// CSS crops keep the original transparent source files intact.
const deskCrops = {
  laptop: [1254, 1254, 71, 17, 1104, 1229],
  notebook: [1254, 1254, 107, 15, 1011, 1226],
  phone: [1254, 1254, 324, 34, 606, 1205],
  airpods: [1254, 1254, 26, 3, 1198, 1242],
  pack: [1254, 1254, 193, 2, 877, 1235],
  lighter: [1254, 1254, 377, 0, 498, 1252],
  pen: [1254, 1254, 495, 0, 285, 1254],
  receipt: [1254, 1254, 246, 4, 757, 1238],
  scissors: [1254, 1254, 85, 18, 1085, 1235],
};
// Match the unrotated bitmap width, including the transparent crop margin.
// Browser selection retains enough source pixels for high-density displays.
const deskSizes = (name) => {
  const ratio = deskCrops[name][0] / deskCrops[name][4],
    n = (v) => (v * ratio).toFixed(3);
  const scene = (percent, heightCap, max) =>
    `min(${n(percent)}vw, ${n(Math.min(percent * 1.85, heightCap || Infinity))}svh, ${n(Math.min(percent * 22.8, max || Infinity))}px)`;
  const phone = {
    notebook: 25,
    phone: 13,
    airpods: 23,
    laptop: 58,
    pack: 12,
    lighter: 4.5,
    pen: 4,
    receipt: 10,
    scissors: 18,
  };
  const shortPhone = {
    notebook: 23,
    phone: 10.5,
    airpods: 22,
    laptop: 48,
    pack: 10,
    lighter: 3.5,
    pen: 3,
    receipt: 9,
    scissors: 15,
  };
  const landscape = {
    notebook: 11,
    phone: 5.2,
    airpods: 12,
    laptop: 25,
    pack: 5,
    lighter: 1.8,
    pen: 1.5,
    receipt: 4,
    scissors: 9,
  };
  const tablet = {
    notebook: 17,
    phone: 8.5,
    airpods: 18,
    laptop: 32,
    pack: 8.5,
    lighter: 3,
    pen: 2.5,
    receipt: 7,
    scissors: 12,
  };
  const shortDesktop = {
    notebook: 13,
    phone: 6,
    airpods: 15,
    laptop: 25,
    pack: 6.2,
    lighter: 2.6,
    pen: 1.7,
    receipt: 5,
    scissors: 10,
  };
  const desktop = {
    notebook: 17,
    phone: 7.6,
    airpods: 16.5,
    laptop: 25.5,
    pack: 7.3,
    lighter: 2.6,
    pen: 2.15,
    receipt: 6.8,
    scissors: 13,
  };
  return [
    `(orientation: landscape) and (min-width: 520px) and (max-width: 1000px) and (max-height: 520px) ${name === 'laptop' ? `min(${n(25)}vw, ${n(39)}svh)` : `${n(landscape[name])}vw`}`,
    `(max-width: 680px) and (max-height: 700px) ${n(shortPhone[name])}vw`,
    `(max-width: 680px) ${n(phone[name])}vw`,
    `(max-height: 520px) ${scene(shortDesktop[name], name === 'laptop' ? 35 : 0)}`,
    `(max-width: 1000px) ${scene(tablet[name], name === 'laptop' ? 38 : 0)}`,
    scene(desktop[name], name === 'laptop' ? 41 : 0, name === 'laptop' ? 520 : 0),
  ].join(', ');
};
const sourceWidths = {
  laptop: [256, 384, 512, 768, 1024, 1254],
  notebook: [160, 256, 384, 512, 768, 1024],
  phone: [160, 256, 384, 512, 768, 1024, 1254],
  airpods: [128, 192, 256, 384, 512, 768],
  scissors: [96, 160, 256, 384, 512, 768],
  pack: [96, 160, 256, 384, 512],
  pen: [96, 160, 256, 384, 512],
  lighter: [96, 160, 256, 384, 512],
  receipt: [96, 160, 256, 384, 512],
};
const deskAsset = (name, w) => '/assets/studio/' + name + '-' + w + '.webp';
const deskSrcset = (name) => sourceWidths[name].map((w) => deskAsset(name, w) + ' ' + w + 'w').join(', ');

const media = Object.fromEntries(
  Object.keys(deskCrops).map((name) => [
    name,
    {
      crop: deskCrops[name],
      sizes: deskSizes(name),
      srcset: deskSrcset(name),
      src: deskAsset(name, 384),
    },
  ])
);
// The square image contains a narrow phone (606 × 1205 inside 1254 × 1254).
// Estimate the full image, including its transparent margins, at reading size.
media.phone.focusSizes =
  '(orientation: landscape) and (max-height: 520px) min(100vw, 165svh, 781px), min(190vw, 90svh, 781px)';
module.exports = { media, sourceWidths };
