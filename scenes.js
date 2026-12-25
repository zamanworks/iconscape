// Every scene, shared by the home page's gliding rows and the Scenes page's grid, and the enlarged view both open.
// In dark mode every scene is shown at night.
const IMG = "img/";
const CHECKOUT = { // scene id → Polar checkout link
  amber: "https://buy.polar.sh/polar_cl_4bxbAaAXsxQIUtGZbxvpihHPf8Tx0kdJ3rhip21wtue",
  blossom: "https://buy.polar.sh/polar_cl_X9YNV8jDPD0aDZSGpDffukmL8lnqdOMVGGb0O3GPzv2",
  cinder: "https://buy.polar.sh/polar_cl_WRuX9arBlFzec3n6aDtq3iow7qc0uqIllonFg2Eg3RB",
  claycourt: "https://buy.polar.sh/polar_cl_guH7deGJ5nQbgme70EFkAg8TksIwmHX6eee9v2fQ3VG",
  dogpark: "https://buy.polar.sh/polar_cl_russwSQPn3HfwFyUgTotiEYZjBPFs1QgPnoZ7477OTI",
  dunes: "https://buy.polar.sh/polar_cl_AQMtkJx1AmiV7sMcrnqPxChiCbEnQ6TZ2JUSl3VLsjG",
  fireside: "https://buy.polar.sh/polar_cl_If3xeKVZa8MjcxazgtQ8lCDfj82p7oNbwV8NK1iMRJv",
  forest: "https://buy.polar.sh/polar_cl_AiBygulVdqVBxDEj3Y9dVw7IbGzm3peOwxuk43l1CXi",
  frost: "https://buy.polar.sh/polar_cl_41rHDqINLsf20AVK04IcpTjVwL0S9lKqWYbqf3e1EKv",
  hardcourt: "https://buy.polar.sh/polar_cl_LiOSQM4n5hCFYCQa0zodQpUhJEowPBA7aOgNF0WVaTG",
  map: "https://buy.polar.sh/polar_cl_QMp4eG8VXJfqA1UUkwyydMj42F0tnJmN9JDLF0bafPl",
  pinewood: "https://buy.polar.sh/polar_cl_MpR74xXJKsWkoU1ozgOkQNqPHaQVzTPCtTE3C1P1D3z",
  slopes: "https://buy.polar.sh/polar_cl_wXDY4e9YJ05W84mJLc9toiXsNVHhKORqaZwSM1d9S9i",
  topo: "https://buy.polar.sh/polar_cl_aZP8GMm0tS0w3m4YpfrxmqMxeMneTwWGPEX5v1kjh55",
  zengarden: "https://buy.polar.sh/polar_cl_hMSynrajUUaV4VqruSxdzG1nzWaTekzR2oHT13cZJmy",
  curves: "https://buy.polar.sh/polar_cl_NFVcbsCXp9xTmwfivuoO3vqed9mcZk5mdLJpR3UgE0c",
  glasscurves: "https://buy.polar.sh/polar_cl_kABxoYzwKD7gKyQkG4nrqfRcmPrx7HaNHSe9W3i1Q7h",
  silk: "https://buy.polar.sh/polar_cl_yUGZOab19VQqZdT64tFvpm4EZLz652Vm9iR232nArUI",
  facets: "https://buy.polar.sh/polar_cl_0NuQNf9hgP2OVsFZY2TM9STHARhK9lIhIeKCR4a8JoP",
  hexglow: "https://buy.polar.sh/polar_cl_kacbg9GdypobzOTcrGaIzofOisu1aA1NUJsw50sgVz2",
  wallpaper: "https://buy.polar.sh/polar_cl_iIypwbXadSeP5T9Ox6WmUU48aO3Gc1gicnZla4EuTPm",
  strips: "https://buy.polar.sh/polar_cl_zW7idhzc35ZKK9FaMzAeSQ8vpV8nWBc9ROdCx1L5ZCf",
  neonstrips: "https://buy.polar.sh/polar_cl_pThOGVrf7J8H7c8B0TueK3F06VZvLio2BZEou1FCcdS",
  paperwaves: "https://buy.polar.sh/polar_cl_j6jWj3MUAiadfNYDb9UhpTeyG5eruD81HTZ5U2apA2f",
  neonwaves: "https://buy.polar.sh/polar_cl_fFb4V26wHrpdrMCqi2i1cVXaTBgz3npilw1zk3Fmhba",
  contours: "https://buy.polar.sh/polar_cl_R89QinqB0ZP6OyEzFd4FyTG9yxIEBCZfumVJv394lqD",
  circuit: "https://buy.polar.sh/polar_cl_5rpXXH07NopJAFDnTvky0Fi0mgBIYsY95fPIC1D4N5f",
  camo: "https://buy.polar.sh/polar_cl_34VNa3dtTVMrw6NZXLWgfVnvrzXnLfz4KBf4q37m5zs"
};

const SCENES = [
  ["lagoon", "Lagoon", "Clear water over coral gardens, sandy islands", true],
  ["meadow", "Cloud Meadow", "Clouds drifting over a sunny field", true],
  ["metro", "Metro", "Skyscraper rooftops above the city", true],
  ["arcs", "Arcs", "Soft arcs of light that part around your icons", true],
  ["blossom", "Blossom Pond", "Cherry-blossom canopies over a deep, quiet koi pond", false],
  ["amber", "Amberwood", "Maple treetops around a hayfield, just after the harvest", false],
  ["forest", "Forest", "Sunny clearings in a deep, many-treed wood", false],
  ["slopes", "Slopes", "Skiers, snowboarders, and a gondola above a snowy mountain village", false],
  ["pinewood", "Pinewood Lake", "Pine-ringed islands on a quiet lake", false],
  ["claycourt", "Clay Court", "Tennis on sun-baked clay", false],
  ["hardcourt", "Hardcourt", "Blue basketball courts and packed bleachers", false],
  ["dunes", "Dunes", "Sandstone mesas in a rippled desert", false],
  ["frost", "Frostland", "Whales pass beneath glowing ice on a quiet polar sea", false],
  ["cinder", "Cinder", "Basalt plateaus in a sea of lava", false],
  ["topo", "Topograph", "Your icons as hilltops on a contour map", false],
  ["dogpark", "Dog Park", "Dogs at play on a sunny park lawn", false],
  ["fireside", "Fireside", "A cozy cabin living room at Christmas, with an advent calendar for every day of December", false],
  ["zengarden", "Zen Garden", "A raked garden in layered cut paper, with a cat asleep in the sand", false],
  ["map", "Map", "An inked map of your home region, or your own neighborhood street by street", false],
  ["wallpaper", "Your Wallpaper", "Your own live macOS wallpaper with your icons set into it, in seven styles", false],
  ["strips", "Diagonal Strips", "Slanted paper sheets, light to dark, that slide apart for your icons", false],
  ["neonstrips", "Neon Strips", "Dark slanted sheets with neon edges that part around your icons", false],
  ["paperwaves", "Paper Waves", "Wavy layers of cut paper that flow around your icons", false],
  ["neonwaves", "Neon Waves", "Dark wavy layers lit in neon, flowing around your icons", false],
  ["contours", "Contours", "A bold two-color topo map whose lines swirl around your icons", false],
  ["circuit", "Circuit", "A dense circuit board, with your icons as its chips", false],
  ["camo", "Camo", "Camouflage that flows around your icons", false],
  ["curves", "Flowing Curves", "Layered contour bands that bend around your icons", false],
  ["glasscurves", "Glass Curves", "Curves in layers of liquid glass over a vivid gradient", false],
  ["silk", "Silk", "Satin folds that swell around your icons", false],
  ["facets", "Facets", "A low-poly field that rises into crystal under your icons", false],
  ["hexglow", "Hex Glow", "Hexagon tiles whose seams glow around your icons", false]
];

const darkMode = matchMedia("(prefers-color-scheme: dark)");
const stillMotion = matchMedia("(prefers-reduced-motion: reduce)");
const MEDIA = "?v=16";   // bump when the stills and loops are re-rendered, so browsers don't keep the old ones
const thumbSrc = id => `${IMG}thumbs/${id}${darkMode.matches ? "-night" : ""}.jpg${MEDIA}`;
const fullSrc = id => `${IMG}${id}${darkMode.matches ? "-night" : ""}.jpg${MEDIA}`;
const loopSrc = (id, hd) => `${IMG}loops${hd ? "-hd" : ""}/${id}${darkMode.matches ? "-night" : ""}.mp4${MEDIA}`;

// The enlarged view: the scene's sharp loop with its name rising in underneath.
const lb = document.getElementById("lightbox"), lbImg = lb.querySelector("img"), lbVid = lb.querySelector("video"), lbCap = lb.querySelector("figcaption");
let cur = 0, lastFocus = null;
function openLB(i) {
  cur = (i + SCENES.length) % SCENES.length;
  const [id, name, blurb, free] = SCENES[cur];
  lb.classList.remove("show");
  lbImg.src = fullSrc(id); lbImg.alt = `${name} scene`;
  if (!stillMotion.matches) { lbVid.src = loopSrc(id, true); lbVid.play().catch(() => {}); } else stopLB();
  const buy = CHECKOUT[id];
  lbCap.querySelector("b").textContent = name;
  lbCap.querySelector("span").innerHTML = `${blurb} · ${free ? "Free" : (buy ? `<a href="${buy}">Buy for $2</a>` : "$2")}`;
  if (lb.hidden) { lastFocus = document.activeElement; lb.hidden = false; lb.querySelector(".lb-close").focus(); }
  requestAnimationFrame(() => requestAnimationFrame(() => lb.classList.add("show")));
}
function stopLB() { lbVid.pause(); lbVid.removeAttribute("src"); lbVid.load(); }
function closeLB() { lb.hidden = true; lb.classList.remove("show"); stopLB(); lastFocus && lastFocus.focus(); }
lb.querySelector(".lb-close").onclick = closeLB;
lb.querySelector(".lb-prev").onclick = () => openLB(cur - 1);
lb.querySelector(".lb-next").onclick = () => openLB(cur + 1);
lb.addEventListener("click", e => { if (e.target === lb) closeLB(); });
document.addEventListener("keydown", e => {
  if (lb.hidden) return;
  if (e.key === "Escape") closeLB();
  if (e.key === "ArrowLeft") openLB(cur - 1);
  if (e.key === "ArrowRight") openLB(cur + 1);
});
