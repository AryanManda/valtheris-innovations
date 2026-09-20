const year = document.getElementById("year");
if (year) year.textContent = String(new Date().getFullYear());

const revealEls = document.querySelectorAll(
  ".mission, .approach-intro, .approach-steps li, .network-intro, .sectors .section-body, .contact"
);
revealEls.forEach((el) => el.classList.add("reveal"));

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      revealObserver.unobserve(entry.target);
    });
  },
  { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
);

if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  revealEls.forEach((el) => revealObserver.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add("is-visible"));
}

const canvas = document.getElementById("network-map");
const ctx = canvas?.getContext("2d");

const LOCATIONS = [
  {
    id: "houston",
    name: "Houston",
    lon: -95.3698,
    lat: 29.7604,
    color: "#6eb6ff",
    labelY: 20,
  },
  {
    id: "midland",
    name: "Midland",
    lon: -102.0779,
    lat: 31.9973,
    color: "#7dffb3",
    labelY: -14,
  },
  {
    id: "dallas",
    name: "Dallas",
    lon: -96.797,
    lat: 32.7767,
    color: "#c29bff",
    labelY: -14,
  },
];

const LINKS = [
  ["houston", "midland"],
  ["midland", "dallas"],
  ["dallas", "houston"],
];

const AMBIENT = [
  { lon: -122.4194, lat: 37.7749 },
  { lon: -74.006, lat: 40.7128 },
  { lon: -87.6298, lat: 41.8781 },
  { lon: -0.1276, lat: 51.5072 },
  { lon: 2.3522, lat: 48.8566 },
  { lon: 13.405, lat: 52.52 },
  { lon: 139.6917, lat: 35.6895 },
  { lon: 126.978, lat: 37.5665 },
  { lon: 151.2093, lat: -33.8688 },
  { lon: 103.8198, lat: 1.3521 },
  { lon: 55.2708, lat: 25.2048 },
  { lon: -46.6333, lat: -23.5505 },
  { lon: 18.4241, lat: -33.9249 },
  { lon: 77.209, lat: 28.6139 },
];

let landDots = [];
let animationId = 0;
let startTime = 0;
let viewW = 0;
let viewH = 0;

function project(lon, lat, width, height) {
  const padX = width * 0.015;
  const padY = height * 0.08;
  return {
    x: padX + ((lon + 180) / 360) * (width - padX * 2),
    y: padY + ((90 - lat) / 180) * (height - padY * 2),
  };
}

function resizeCanvas() {
  if (!canvas || !ctx) return;
  const rect = canvas.getBoundingClientRect();
  viewW = rect.width;
  viewH = rect.height;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(viewW * dpr));
  canvas.height = Math.max(1, Math.floor(viewH * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function pathRing(offCtx, ring, width, height) {
  if (!ring?.length) return;
  const first = project(ring[0][0], ring[0][1], width, height);
  offCtx.moveTo(first.x, first.y);
  for (let i = 1; i < ring.length; i++) {
    const p = project(ring[i][0], ring[i][1], width, height);
    offCtx.lineTo(p.x, p.y);
  }
  offCtx.closePath();
}

function drawGeometry(offCtx, geometry, width, height) {
  const { type, coordinates } = geometry;
  if (type === "Polygon") {
    offCtx.beginPath();
    for (const ring of coordinates) pathRing(offCtx, ring, width, height);
    offCtx.fill("evenodd");
  } else if (type === "MultiPolygon") {
    for (const polygon of coordinates) {
      offCtx.beginPath();
      for (const ring of polygon) pathRing(offCtx, ring, width, height);
      offCtx.fill("evenodd");
    }
  }
}

function buildLandDots(geojson, width, height) {
  const off = document.createElement("canvas");
  off.width = Math.max(1, Math.floor(width));
  off.height = Math.max(1, Math.floor(height));
  const offCtx = off.getContext("2d", { willReadFrequently: true });
  offCtx.fillStyle = "#fff";

  const features = geojson.features || [geojson];
  for (const feature of features) {
    if (feature.geometry) drawGeometry(offCtx, feature.geometry, width, height);
  }

  const { data } = offCtx.getImageData(0, 0, off.width, off.height);
  const gap = width < 700 ? 5 : 4;
  const dots = [];
  for (let y = 0; y < off.height; y += gap) {
    for (let x = 0; x < off.width; x += gap) {
      if (data[(y * off.width + x) * 4 + 3] > 10) {
        dots.push({ x, y });
      }
    }
  }
  return dots;
}

function drawArc(a, b, t) {
  const p1 = project(a.lon, a.lat, viewW, viewH);
  const p2 = project(b.lon, b.lat, viewW, viewH);
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  // Texas cities sit close on a world map — exaggerate arc height for legibility
  const lift = Math.max(70, dist * 1.8);
  const cx = mx;
  const cy = my - lift;

  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
  ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.15 * Math.sin(t * 1.3)})`;
  ctx.lineWidth = 1.15;
  ctx.stroke();

  const u = ((t * 0.28 + dist * 0.001) % 1 + 1) % 1;
  const px =
    (1 - u) * (1 - u) * p1.x + 2 * (1 - u) * u * cx + u * u * p2.x;
  const py =
    (1 - u) * (1 - u) * p1.y + 2 * (1 - u) * u * cy + u * u * p2.y;

  const glow = ctx.createRadialGradient(px, py, 0, px, py, 8);
  glow.addColorStop(0, "rgba(255,255,255,1)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, 8, 0, Math.PI * 2);
  ctx.fill();
}

function drawAmbient(node) {
  const { x, y } = project(node.lon, node.lat, viewW, viewH);
  ctx.beginPath();
  ctx.arc(x, y, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.fill();
}

function drawHub(loc, t) {
  const { x, y } = project(loc.lon, loc.lat, viewW, viewH);
  const pulse = 0.7 + 0.3 * Math.sin(t * 2.1 + loc.lon * 0.02);

  const glow = ctx.createRadialGradient(x, y, 0, x, y, 32 * pulse);
  glow.addColorStop(0, "rgba(255,255,255,0.5)");
  glow.addColorStop(0.3, `${loc.color}66`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 32 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.strokeStyle = loc.color;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();

  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.fillStyle = "rgba(242,242,240,0.82)";
  ctx.textAlign = "center";
  ctx.fillText(loc.name.toUpperCase(), x, y + (loc.labelY || 18));
}

function drawFrame(now) {
  if (!canvas || !ctx) return;
  const t = (now - startTime) / 1000;

  ctx.clearRect(0, 0, viewW, viewH);

  ctx.fillStyle = "rgba(170, 180, 190, 0.32)";
  for (const d of landDots) {
    ctx.fillRect(d.x, d.y, 1.2, 1.2);
  }

  for (const node of AMBIENT) drawAmbient(node);

  const byId = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));
  for (const [a, b] of LINKS) drawArc(byId[a], byId[b], t);
  for (const loc of LOCATIONS) drawHub(loc, t);

  animationId = requestAnimationFrame(drawFrame);
}

function rebuildDots(geojson) {
  if (!viewW || !viewH) resizeCanvas();
  landDots = buildLandDots(geojson, viewW, viewH);
}

let landGeo = null;

async function initMap() {
  if (!canvas || !ctx) return;
  resizeCanvas();

  try {
    const res = await fetch(
      "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json"
    );
    const topology = await res.json();
    const geo = topojson.feature(topology, topology.objects.land);
    landGeo = {
      type: "FeatureCollection",
      features: geo.features ? geo.features : [geo],
    };
    rebuildDots(landGeo);
  } catch (err) {
    console.warn("Could not load world land data.", err);
    landDots = [];
  }

  startTime = performance.now();
  cancelAnimationFrame(animationId);

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    drawFrame(startTime);
    cancelAnimationFrame(animationId);
  } else {
    animationId = requestAnimationFrame(drawFrame);
  }
}

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    resizeCanvas();
    if (landGeo) rebuildDots(landGeo);
  }, 140);
});

initMap();
