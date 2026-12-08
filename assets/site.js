"use strict";

const filters = document.querySelector(".filters");
const filterButtons = [...filters.querySelectorAll("button")];
const cards = [...document.querySelectorAll(".app-card")];
filters.hidden = false;

for (const button of filterButtons) {
  button.addEventListener("click", () => {
    const category = button.dataset.filter;
    for (const option of filterButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    for (const card of cards) {
      card.hidden = category !== "all" && card.dataset.category !== category;
    }
  });
}

const canvas = document.querySelector("#globe");
const context = canvas.getContext("2d");
if (context && typeof landCoordinates !== "undefined") {
  initializeGlobe(canvas, context);
} else {
  canvas.removeAttribute("tabindex");
  document.querySelector("#globe-hint").textContent = "Rhode Island · Simulated routes";
}

function initializeGlobe(canvas, ctx) {
  const radians = Math.PI / 180;
  const fullCircle = Math.PI * 2;
  const motion = document.querySelector("#motion");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const home = sphere(41.82, -71.41);
  const destinations = [
    [37.77, -122.42], [19.43, -99.13], [-23.55, -46.63],
    [51.51, -0.13], [52.52, 13.41], [35.68, 139.69],
    [-33.87, 151.21], [1.35, 103.82], [28.61, 77.21],
    [-33.92, 18.42], [45.50, -73.57]
  ];
  const colors = ["#7dedff", "#bc9bff", "#79aaff"];
  const routes = destinations.map(([lat, lon], index) => ({
    color: colors[index % colors.length],
    points: routeTo(home, sphere(lat, lon)),
    offset: index * .19,
    backward: index % 2 === 1
  }));
  const land = [];
  for (let i = 0; i < landCoordinates.length; i += 2) {
    land.push(sphere(landCoordinates[i], landCoordinates[i + 1]));
  }
  const grid = [];
  for (let lat = -60; lat <= 60; lat += 30) {
    grid.push(Array.from({length: 91}, (_, i) => sphere(lat, i * 4)));
  }
  for (let lon = 0; lon < 360; lon += 30) {
    grid.push(Array.from({length: 46}, (_, i) => sphere(i * 4 - 90, lon)));
  }

  let yaw = -47 * radians;
  let pitch = 23 * radians;
  let width, height, radius, cx, cy;
  let sinYaw, cosYaw, sinPitch, cosPitch;
  let playing = !reducedMotion.matches;
  let visible = true;
  let frame = 0;
  let last = 0;
  let time = 0;
  let drag = null;

  function sphere(lat, lon) {
    const latitude = lat * radians;
    const longitude = lon * radians;
    return [Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude), Math.cos(latitude) * Math.cos(longitude)];
  }

  function routeTo(start, end) {
    const angle = Math.acos(Math.max(-1, Math.min(1, start.reduce((sum, n, i) => sum + n * end[i], 0))));
    return Array.from({length: 57}, (_, i) => {
      const progress = i / 56;
      const first = Math.sin((1 - progress) * angle) / Math.sin(angle);
      const second = Math.sin(progress * angle) / Math.sin(angle);
      const altitude = 1 + Math.sin(Math.PI * progress) * (.08 + angle * .12);
      return start.map((value, axis) => (value * first + end[axis] * second) * altitude);
    });
  }

  function project([x, y, z]) {
    const horizontal = x * cosYaw - z * sinYaw;
    const depth = z * cosYaw + x * sinYaw;
    const vertical = y * cosPitch - depth * sinPitch;
    return [horizontal, vertical, depth * cosPitch + y * sinPitch];
  }

  function unobscured([x, y, z]) {
    return z >= 0 || Math.hypot(x, y) > 1;
  }

  function strokePath(points, color, linewidth) {
    ctx.beginPath();
    let penDown = false;
    for (const point of points) {
      if (unobscured(point)) {
        const [x, y] = point;
        ctx[penDown ? "lineTo" : "moveTo"](cx + x * radius, cy - y * radius);
        penDown = true;
      } else {
        penDown = false;
      }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = linewidth;
    ctx.stroke();
  }

  function dot(point, size, color) {
    ctx.beginPath();
    ctx.arc(cx + point[0] * radius, cy - point[1] * radius, size, 0, fullCircle);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function draw() {
    if (!radius) return;
    sinYaw = Math.sin(yaw);
    cosYaw = Math.cos(yaw);
    sinPitch = Math.sin(pitch);
    cosPitch = Math.cos(pitch);
    ctx.clearRect(0, 0, width, height);

    const halo = ctx.createRadialGradient(cx, cy, radius * .71, cx, cy, radius * 1.31);
    halo.addColorStop(0, "#486aff22");
    halo.addColorStop(.48, "#486aff55");
    halo.addColorStop(1, "#486aff00");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    const surface = ctx.createRadialGradient(cx - radius * .36, cy - radius * .57, 0, cx, cy, radius);
    surface.addColorStop(0, "#223968");
    surface.addColorStop(.67, "#16254c");
    surface.addColorStop(.94, "#101a37");
    surface.addColorStop(1, "#253b6d");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, fullCircle);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#789eff8f";
    ctx.stroke();

    for (const line of grid) strokePath(line.map(project), "#799bff29", .65);
    const dotSize = Math.max(.75, radius * .0104);
    const shades = ["#709ff560", "#80aff596", "#8cbbf7c5", "#a3d8ffeb"];
    for (const point of land) {
      const position = project(point);
      if (position[2] > .02) {
        const shade = Math.min(3, Math.floor(position[2] * 4));
        const scale = .52 + .48 * position[2];
        dot(position, dotSize * scale, shades[shade]);
      }
    }

    ctx.lineCap = "round";
    for (const route of routes) {
      const points = route.points.map(project);
      strokePath(points, route.color + "29", 4);
      strokePath(points, route.color + "ad", 1.15);
      let progress = (time / 3.6 + route.offset) % 1;
      if (route.backward) progress = 1 - progress;
      const cursor = progress * (points.length - 1);
      const index = Math.min(Math.floor(cursor), points.length - 2);
      const packet = points[index].map((n, axis) => n + (points[index + 1][axis] - n) * (cursor - index));
      if (unobscured(packet)) {
        dot(packet, 5, route.color + "35");
        dot(packet, 2.3, route.color);
      }
      const end = points[points.length - 1];
      if (end[2] > 0) dot(end, 2.4, route.color);
    }
    const origin = project(home);
    if (origin[2] > 0) {
      dot(origin, 9, "#82e8ff35");
      dot(origin, 4.4, "#8eecff");
      dot(origin, 2.1, "#eeffff");
    }
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cx = width * .5;
    cy = height * .50;
    radius = Math.min(width * .38, height * .413);
    draw();
  }

  function tick(now) {
    frame = 0;
    const elapsed = last ? Math.min(.05, (now - last) / 1000) : 0;
    last = now;
    time += elapsed;
    if (!drag) yaw = (yaw + elapsed * .135) % fullCircle;
    draw();
    syncMotion();
  }

  function syncMotion() {
    if (playing && visible && !document.hidden) {
      if (!frame) frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    }
  }

  function setPlaying(value) {
    playing = value;
    motion.textContent = value ? "Pause" : "Play";
    motion.setAttribute("aria-label", value ? "Pause globe animation" : "Play globe animation");
    syncMotion();
  }

  motion.hidden = false;
  setPlaying(playing);
  motion.addEventListener("click", () => setPlaying(!playing));
  document.addEventListener("visibilitychange", syncMotion);
  reducedMotion.addEventListener("change", event => setPlaying(!event.matches));

  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    yaw = (yaw - (event.clientX - drag.x) * .008) % fullCircle;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + (event.clientY - drag.y) * .008));
    drag.x = event.clientX;
    drag.y = event.clientY;
    draw();
  });

  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  const keyRotation = {ArrowLeft: [.14, 0], ArrowRight: [-.14, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12]};
  canvas.addEventListener("keydown", event => {
    const direction = keyRotation[event.key];
    if (!direction) return;
    event.preventDefault();
    yaw = (yaw + direction[0]) % fullCircle;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + direction[1]));
    draw();
  });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(canvas);
  resize();
}
