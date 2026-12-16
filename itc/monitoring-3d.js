import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { GLTFLoader } from "three/addons/GLTFLoader.js";

const enterprisePoints = [
  { node: "workshop_01", id: "ent-001" },
  { node: "workshop_02", id: "ent-002" },
  { node: "workshop_03", id: "ent-003" },
  { node: "workshop_04", id: "ent-004" },
  { node: "workshop_05", id: "ent-005" },
];

const colors = { high: 0xf04444, medium: 0xf4a62a, low: 0x2bbd86, unrated: 0x6f8391 };
let disposeScene = () => {};
const workshopScenesPromise = fetch(new URL("./demo-data/semifinal/workshop_scenes.json", import.meta.url))
  .then((response) => response.json())
  .catch(() => null);

async function buildWorkshopScene(host) {
  disposeScene();
  host.setAttribute("data-3d-state", "loading");
  const payload = await workshopScenesPromise;
  if (!document.contains(host)) return;
  const data = payload?.scenes?.find((item) => item.building_id === host.dataset.buildingId);
  if (!data) return window.renderThreeDFallback?.(host);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch {
    window.renderThreeDFallback?.(host);
    return;
  }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07141c);
  scene.fog = new THREE.FogExp2(0x07141c, 0.025);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  camera.position.set(16, 10, 20);
  camera.lookAt(0, 0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = "twin-canvas";
  host.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xb9ddff, 0x10232e, 1.8));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-8, 16, 10);
  key.castShadow = true;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x8db8d6, 0.55);
  fill.position.set(10, 8, -10);
  scene.add(fill);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 14),
    new THREE.MeshStandardMaterial({ color: 0x10242e, roughness: 0.94, metalness: 0.08 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(22, 44, 0x315263, 0x1a3440);
  grid.position.y = 0.01;
  scene.add(grid);

  const width = 18;
  const depth = Math.max(7, Math.min(11, width * data.dimensions.width / data.dimensions.length));
  const mapX = (value) => (value / 100 - 0.5) * width;
  const mapZ = (value) => (value / 100 - 0.5) * depth;
  const mapW = (value) => value / 100 * width;
  const mapD = (value) => value / 100 * depth;
  const interactives = [];
  const riskMeshes = [];
  const zonePalette = { fire_compartment: 0x255c75, explosion_proof_enclosure: 0x7a3550, thermal_insulation: 0x765e2a, heavy_foundation: 0x46535f, rack_integrated_structure: 0x355b4a };
  const equipmentPalette = [0x6db6d7, 0x9cb6c4, 0xf0b45b, 0x67c4a1, 0xc08acb];

  data.floors.forEach((floor, floorIndex) => {
    const elevation = floorIndex * 1.35;
    floor.structural_zones.forEach((zone) => {
      const zoneMesh = new THREE.Mesh(
        new THREE.BoxGeometry(mapW(zone.coords.w), 0.1, mapD(zone.coords.h)),
        new THREE.MeshStandardMaterial({ color: zonePalette[zone.kind] || 0x315263, transparent: true, opacity: 0.38, roughness: 0.8 }),
      );
      zoneMesh.position.set(mapX(zone.coords.x + zone.coords.w / 2), elevation + 0.05, mapZ(zone.coords.y + zone.coords.h / 2));
      scene.add(zoneMesh);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(zoneMesh.geometry), new THREE.LineBasicMaterial({ color: 0x6fb9d5, transparent: true, opacity: 0.7 }));
      edges.position.copy(zoneMesh.position);
      scene.add(edges);
    });
    floor.equipment.forEach((equipment, index) => {
      const height = 0.45 + (index % 3) * 0.16;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.45, mapW(equipment.footprint.w)), height, Math.max(0.35, mapD(equipment.footprint.h))),
        new THREE.MeshStandardMaterial({ color: equipmentPalette[index % equipmentPalette.length], roughness: 0.45, metalness: 0.42 }),
      );
      mesh.position.set(mapX(equipment.coords.x), elevation + height / 2 + 0.11, mapZ(equipment.coords.y));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { name: equipment.name, type: equipment.type, floor: floor.floor_id.toUpperCase() };
      scene.add(mesh);
      interactives.push(mesh);
    });
  });

  data.risk_points.forEach((risk, index) => {
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.8, 16),
      new THREE.MeshBasicMaterial({ color: colors[risk.level] || colors.unrated, transparent: true, opacity: 0.9 }),
    );
    const floorIndex = Math.max(0, data.floors.findIndex((floor) => floor.floor_id === risk.floor_id));
    mesh.position.set(mapX(risk.coords.x), floorIndex * 1.35 + 0.65, mapZ(risk.coords.y));
    mesh.userData.phase = index * 0.7;
    scene.add(mesh);
    riskMeshes.push(mesh);
  });
  data.entrances.forEach((entrance) => {
    const source = payload?.node_index?.[entrance.node_id];
    if (!source?.coords) return;
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.18), new THREE.MeshBasicMaterial({ color: 0x52d49b }));
    gate.position.set(mapX(source.coords.x), 0.15, mapZ(source.coords.y));
    scene.add(gate);
  });

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.6, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.48;

  controls.minDistance = 8;
  controls.maxDistance = 34;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const selectEquipment = (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(interactives, false)[0]?.object;
    const detail = host.querySelector("#workshop-scene-detail");
    if (hit && detail) detail.innerHTML = `<strong>${hit.userData.name}</strong><span>${hit.userData.floor} · ${hit.userData.type}</span>`;
  };
  renderer.domElement.addEventListener("click", selectEquipment);
  const resize = () => {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  controls.update();
  renderer.render(scene, camera);
  host.querySelector(".twin-loading")?.remove();
  host.dataset.sceneId = data.id;
  host.dataset.equipmentCount = String(interactives.length);
  host.setAttribute("data-3d-state", "ready");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  renderer.setAnimationLoop((time) => {
    if (!reduceMotion) riskMeshes.forEach((mesh) => { mesh.position.y += Math.sin(time * 0.003 + mesh.userData.phase) * 0.0008; });
    controls.update();
    renderer.render(scene, camera);
  });
  disposeScene = () => {
    renderer.setAnimationLoop(null);
    observer.disconnect();
    renderer.domElement.removeEventListener("click", selectEquipment);
    controls.dispose();
    renderer.dispose();
  };
}

// Share the immutable geometry across route changes. Never attach a late response to a new view.
let campusModel;
function loadCampus() {
  if (!campusModel) {
    campusModel = new GLTFLoader().loadAsync(new URL("./assets/campus/fireops-campus.glb?v=3", import.meta.url).href)
      .then(({ scene }) => {
        scene.scale.setScalar(0.22);
        scene.traverse((node) => {
          if (!node.isMesh) return;
          node.receiveShadow = true;
          node.castShadow = node.parent.name !== "terrain";
          if (node.material.name === "glass") {
            node.material.emissive.setHex(0x2b5171);
            node.material.emissiveIntensity = 0.28;
          }
        });
        return scene;
      }).catch(error => {
        campusModel = null;
        throw error;
      });
  }
  return campusModel;
}

function buildScene() {
  const workshopHost = document.querySelector("#workshop-3d");
  if (workshopHost) return buildWorkshopScene(workshopHost);
  disposeScene();
  const host = document.querySelector("#monitoring-3d");
  if (!host) return;
  const panel = host.closest(".campus-stage");
  host.setAttribute("data-3d-state", "loading");
  const fallback = () => {
    if (!host.isConnected) return;
    host.dataset.modelState = "fallback";
    window.renderThreeDFallback?.(host);
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    fallback();
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // All shadow casters are stationary. Orbiting and zooming reuse the same shadow map.
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.className = "twin-canvas";
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdbecff, 0xc6b9a9, 1.68));
  const sun = new THREE.DirectionalLight(0xffefd9, 2.72);
  sun.position.set(-22, 31, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 85 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00013;
  sun.shadow.normalBias = 0.013;
  sun.shadow.radius = 1.6;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.screenSpacePanning = false;
  controls.maxTargetRadius = 19;
  controls.minDistance = 10;
  controls.maxDistance = 72;
  controls.maxPolarAngle = Math.PI * 0.455;
  controls.cursor.set(0, 1, 0);
  const views = {
    reset: new THREE.Vector3(0.31, 0.87, 1),
    side: new THREE.Vector3(29, 18.3, 36),
    top: new THREE.Vector3(0, 1, 0.001),
  };
  let view = "reset";
  const setView = name => {
    view = name;
    controls.target.copy(controls.cursor);
    camera.position.copy(views[name]).setLength(56).add(controls.target);
    controls.update();
  };
  setView(view);

  const interactive = [];
  const labels = [];
  const markers = new THREE.Group();
  scene.add(markers);
  const risk = Object.fromEntries((host.dataset.riskLevels || "").split(",").map(pair => pair.split(":")));
  const prepareHall = (campus, { id, node }) => {
    const hall = campus.getObjectByName(node);
    if (!hall) throw new Error("Missing campus node: " + node);
    hall.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.userData.enterpriseId = id;
      interactive.push(mesh);
    });
    // Let glTF handle the Blender Z-up → Y-up conversion, including the sign of the depth axis.
    const position = hall.getWorldPosition(new THREE.Vector3());
    // Anchor at the central roof, not the tallest off-centre chimney.
    const scan = new THREE.Raycaster(new THREE.Vector3(position.x, 15, position.z), new THREE.Vector3(0, -1, 0));
    position.y = (scan.intersectObject(hall, true)[0]?.point.y ?? new THREE.Box3().setFromObject(hall).max.y) + 0.13;
    const color = colors[risk[id]] ?? colors.unrated;
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.28, emissive: color, emissiveIntensity: 0.34 });
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8), material);
    pin.position.copy(position);
    pin.userData.enterpriseId = id;
    markers.add(pin);
    interactive.push(pin);
    const element = host.querySelector('.management-workshop-label[data-company="' + id + '"]');
    if (element) {
      element.style.setProperty("--risk", "#" + material.color.getHexString());
      labels.push({ position, element });
    }
  };

  const projected = new THREE.Vector3();
  function positionLabels() {
    if (!markers.visible) return;
    const w = host.clientWidth, h = host.clientHeight;
    const placed = [];
    for (const { element, position } of labels) {
      projected.copy(position).project(camera);
      const px = (projected.x + 1) * w / 2, py = (1 - projected.y) * h / 2;
      element.hidden = Math.abs(projected.z) > 1 || px < 0 || px > w || py < 0 || py > h;
      if (element.hidden) continue;
      const half = element.offsetWidth / 2, height = element.offsetHeight;
      const x = THREE.MathUtils.clamp(px, half + 3, w - half - 3);
      let y = Math.max(height + 4, py - 14);
      // Stack callouts with a leader to the original roof when seen edge-on.
      for (const other of placed) {
        if (Math.abs(x - other.x) < half + other.half + 3 && Math.abs(y - other.y) < height + 4) {
          y = other.y - height - 4;
        }
      }
      if (y < height) { element.hidden = true; continue; }
      placed.push({ x, y, half });
      placed.sort((a, b) => b.y - a.y);
      element.style.left = x + "px";
      element.style.top = y + "px";
      element.style.setProperty("--leader", Math.max(0, py - y - 2) + "px");
      element.style.setProperty("--offset", (px - x) + "px");
    }
  }
  let frame = 0, disposed = false;
  function draw() {
    frame = 0;
    if (disposed || !host.isConnected || !interactive.length) return;
    renderer.render(scene, camera);
    positionLabels();
  }
  function invalidate() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }
  // Perspective makes the near corners wider than the far ones. Project the model's
  // actual ground bounds once per preset, so resizing won't reset a manual orbit.
  let terrain;
  const frames = new Map();
  function framing() {
    if (!frames.has(view)) {
      const reference = camera.clone();
      reference.clearViewOffset();
      reference.aspect = 1;
      reference.zoom = 1;
      reference.position.copy(views[view]).setLength(56).add(controls.cursor);
      reference.lookAt(controls.cursor);
      reference.updateProjectionMatrix();
      reference.updateMatrixWorld();
      const bounds = new THREE.Box2();
      for (const x of [terrain.min.x, terrain.max.x]) {
        for (const z of [terrain.min.z, terrain.max.z]) {
          for (const y of [terrain.min.y, terrain.max.y + 1.2]) {
            bounds.expandByPoint(new THREE.Vector3(x, y, z).project(reference));
          }
        }
      }
      frames.set(view, { size: bounds.getSize(new THREE.Vector2()), center: bounds.getCenter(new THREE.Vector2()) });
    }
    return frames.get(view);
  }
  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height || !terrain) return;
    // Supersample thin roof seams, but cap the framebuffer on wide displays.
    const dpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1), Math.sqrt(3400000 / (width * height)));
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const { size, center } = framing();
    camera.zoom = 1.94 * Math.min(camera.aspect / size.x, 1 / size.y);
    const pixels = camera.zoom * height / 2;
    camera.setViewOffset(width, height, center.x * pixels, -center.y * pixels, width, height);
    invalidate();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  controls.addEventListener("change", invalidate);
  const events = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: events.signal });
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let start;
  on(renderer.domElement, "pointerdown", e => {
    start = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null;
  });
  on(renderer.domElement, "pointercancel", () => { start = null; });
  on(renderer.domElement, "pointerup", event => {
    const origin = start;
    start = null;
    if (!origin || Math.hypot(event.clientX - origin[0], event.clientY - origin[1]) >= 5) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(interactive, false).find(h => h.object.parent !== markers || markers.visible);
    if (hit) window.dispatchEvent(new CustomEvent("fireguard:enterprise-selected", { detail: { id: hit.object.userData.enterpriseId } }));
  });

  function expand(active) {
    panel.classList.toggle("is-expanded", active);
    const button = panel.querySelector("[data-3d-view=expand]");
    button.textContent = active ? "收起" : "放大";
    button.setAttribute("aria-expanded", String(active));
  }
  on(document, "keydown", e => {
    if (e.key === "Escape" && panel.classList.contains("is-expanded")) expand(false);
  });
  on(panel.querySelector(".management-map-toolbar"), "click", event => {
    const btn = event.target.closest("[data-3d-view]");
    if (!btn) return;
    const action = btn.getAttribute("data-3d-view");
    if (action === "expand") return expand(!panel.classList.contains("is-expanded"));
    if (action === "labels") {
      markers.visible = !markers.visible;
      host.classList.toggle("labels-off", !markers.visible);
      btn.setAttribute("aria-pressed", String(markers.visible));
      invalidate();
      return;
    }
    if (Object.hasOwn(views, action)) {
      setView(action);
      resize();
    }
  });

  loadCampus().then(base => {
    if (disposed || !host.isConnected) return;
    const campus = base.clone(true);
    scene.add(campus);
    campus.updateMatrixWorld(true);
    terrain = new THREE.Box3().setFromObject(campus.getObjectByName("terrain"));
    enterprisePoints.forEach(point => prepareHall(campus, point));
    renderer.shadowMap.needsUpdate = true;
    host.classList.remove("no-webgl");
    host.querySelector(".twin-fallback")?.remove();
    host.querySelector(".twin-loading")?.remove();
    Object.assign(host.dataset, {
      buildingTypes: "campus-glb", buildingCount: String(enterprisePoints.length),
      interactiveBuildingCount: String(enterprisePoints.length), contextBuildingCount: "0",
      hydrantCount: "7", vehicleCount: "3", beaconCount: String(enterprisePoints.length),
    });
    resize();
    cancelAnimationFrame(frame);
    draw();
    host.setAttribute("data-3d-state", "ready");
    host.dataset.modelState = "loaded";
  }).catch(error => {
    if (disposed) return;
    console.warn("厂区模型加载失败", error);
    fallback();
  });

  disposeScene = () => {
    disposed = true;
    cancelAnimationFrame(frame);
    events.abort();
    resizeObserver.disconnect();
    controls.dispose();
    markers.children.forEach(pin => {
      pin.geometry.dispose();
      pin.material.dispose();
    });
    sun.shadow.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

window.addEventListener("fireguard:route-rendered", buildScene);
buildScene();
