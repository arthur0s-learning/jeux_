import * as THREE from '/three.module.js';

const islandColors = {
  grass: 0x7eaa79,
  darkGrass: 0x65916c,
  sand: 0xdcc99f,
  asphalt: 0x4c535d,
  sidewalk: 0xd4d0c3,
  water: 0x3c91a5,
  line: 0xf6f0dc,
};

const houseStyles = [
  { wall: 0xf0d6b3, trim: 0xfff0d7, roof: 0x9a5c50, accent: 0x4a9a9b, door: 0x75503a, floor: 0xb98a5e },
  { wall: 0xd8e5d7, trim: 0xf7f2df, roof: 0x536d78, accent: 0x5d927e, door: 0x4f6657, floor: 0xa57d5c },
  { wall: 0xe9c5a5, trim: 0xffead1, roof: 0x76845f, accent: 0xd47762, door: 0x805242, floor: 0xc49b70 },
  { wall: 0xd8d4e9, trim: 0xf5efff, roof: 0x75647d, accent: 0x8c79b1, door: 0x5d526f, floor: 0xa78a73 },
  { wall: 0xe7dfc7, trim: 0xf8f2df, roof: 0x587a7a, accent: 0x7b9d91, door: 0x715b46, floor: 0xb18a61 },
  { wall: 0xf1d5c8, trim: 0xfff0e5, roof: 0x8e665c, accent: 0xd49277, door: 0x775342, floor: 0xc0956b },
];

const furniturePalettes = [
  { sofa: 0x668d91, pillow: 0xe6c58e, wood: 0x896144, cabinet: 0xd5c4a4, tile: 0xc7d6d3 },
  { sofa: 0x66836d, pillow: 0xe9d7b3, wood: 0x75563d, cabinet: 0xe1d6c1, tile: 0xc9d8c9 },
  { sofa: 0xb96e62, pillow: 0xf2d6ae, wood: 0x9b704b, cabinet: 0xe5c7a6, tile: 0xe4c6b7 },
  { sofa: 0x777397, pillow: 0xe4d8ec, wood: 0x785f52, cabinet: 0xe7e0ed, tile: 0xd2cbe0 },
  { sofa: 0x758eaa, pillow: 0xe8c99a, wood: 0x8f6c4d, cabinet: 0xd7d8d0, tile: 0xc7dce0 },
  { sofa: 0x87945f, pillow: 0xf1ddae, wood: 0x8d6647, cabinet: 0xe4d5b9, tile: 0xd4d7bf },
];

const textures = new Map();
const materials = new Map();
const geometries = new Map();

function makePatternTexture(kind) {
  if (textures.has(kind)) return textures.get(kind);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = '#eeeeea';
  context.fillRect(0, 0, canvas.width, canvas.height);

  let seed = kind.length * 971;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  if (kind === 'water') {
    context.strokeStyle = 'rgba(255,255,255,.22)';
    context.lineWidth = 2;
    for (let row = 0; row < 20; row += 1) {
      const y = row * 14 + random() * 6;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) {
        context.lineTo(x, y + Math.sin(x * 0.035 + row) * 2.2);
      }
      context.stroke();
    }
  } else if (kind === 'wood') {
    for (let row = 0; row < 16; row += 1) {
      const y = row * 16;
      context.fillStyle = row % 2 ? 'rgba(64,43,27,.08)' : 'rgba(255,255,255,.12)';
      context.fillRect(0, y, 256, 1.4);
      context.fillStyle = 'rgba(58,43,31,.08)';
      context.fillRect((row % 2) * 22, y + 8, 1.2, 8);
    }
  } else if (kind === 'roof') {
    for (let row = 0; row < 16; row += 1) {
      const offset = row % 2 ? 0 : 8;
      context.strokeStyle = 'rgba(39,35,38,.22)';
      context.lineWidth = 1.2;
      context.beginPath();
      context.moveTo(0, row * 16);
      context.lineTo(256, row * 16);
      context.stroke();
      for (let x = offset; x < 256; x += 16) {
        context.beginPath();
        context.moveTo(x, row * 16);
        context.lineTo(x, (row + 1) * 16);
        context.stroke();
      }
    }
  } else if (kind === 'sidewalk') {
    context.strokeStyle = 'rgba(76,82,82,.12)';
    context.lineWidth = 1;
    for (let x = 0; x <= 256; x += 32) {
      context.beginPath(); context.moveTo(x, 0); context.lineTo(x, 256); context.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(256, y); context.stroke();
    }
  }
  const speckleCount = kind === 'grass' ? 1000 : kind === 'asphalt' ? 750 : 420;
  for (let index = 0; index < speckleCount; index += 1) {
    const alpha = 0.025 + random() * 0.075;
    context.fillStyle = random() > 0.5
      ? `rgba(255,255,255,${alpha})`
      : `rgba(30,38,38,${alpha})`;
    const size = kind === 'grass' ? 1 + random() * 2.5 : 1 + random() * 1.6;
    context.fillRect(random() * 256, random() * 256, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const repeat = { grass: 28, sand: 22, asphalt: 42, sidewalk: 8, wall: 3, wood: 3, roof: 6, water: 16 }[kind] || 1;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 4;
  textures.set(kind, texture);
  return texture;
}

function material(color, roughness = 0.85, textureKind = '') {
  const key = `${color}:${roughness}:${textureKind}`;
  if (materials.has(key)) return materials.get(key);
  const result = new THREE.MeshStandardMaterial({
    color,
    roughness,
    map: textureKind ? makePatternTexture(textureKind) : null,
  });
  materials.set(key, result);
  return result;
}

function cachedGeometry(key, create) {
  if (!geometries.has(key)) geometries.set(key, create());
  return geometries.get(key);
}

function boxGeometry(width, height, depth) {
  const key = `box:${width}:${height}:${depth}`;
  return cachedGeometry(key, () => new THREE.BoxGeometry(width, height, depth));
}

function planeGeometry(width, height) {
  const key = `plane:${width}:${height}`;
  return cachedGeometry(key, () => new THREE.PlaneGeometry(width, height));
}

function cylinderGeometry(top, bottom, height, segments = 16) {
  const key = `cylinder:${top}:${bottom}:${height}:${segments}`;
  return cachedGeometry(key, () => new THREE.CylinderGeometry(top, bottom, height, segments));
}

function sphereGeometry(widthSegments = 16, heightSegments = 12) {
  const key = `sphere:${widthSegments}:${heightSegments}`;
  return cachedGeometry(key, () => new THREE.SphereGeometry(1, widthSegments, heightSegments));
}

function addBox(parent, width, height, depth, mat, position, castShadow = true) {
  const mesh = new THREE.Mesh(boxGeometry(width, height, depth), mat);
  mesh.position.set(...position);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSphere(parent, mat, position, scale, castShadow = true) {
  const mesh = new THREE.Mesh(sphereGeometry(), mat);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, top, bottom, height, mat, position, segments = 16) {
  const mesh = new THREE.Mesh(cylinderGeometry(top, bottom, height, segments), mat);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeSignTexture(text, background, foreground = '#24343a') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(255,255,255,.24)';
  context.fillRect(0, 0, canvas.width, 10);
  context.fillStyle = foreground;
  context.font = '700 38px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 256, 66, 474);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function transformXZ(x, z, rotation, localX, localZ) {
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  return {
    x: x + localX * cosine + localZ * sine,
    z: z - localX * sine + localZ * cosine,
  };
}

function facingRotation(facing) {
  return { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 }[facing] || 0;
}

function createSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#78b9d1');
  gradient.addColorStop(0.58, '#b8e0df');
  gradient.addColorStop(1, '#f4e5c4');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(255,255,255,.28)';
  for (const [x, y, rx, ry] of [[85, 82, 44, 9], [332, 61, 58, 11], [435, 116, 35, 7], [204, 132, 28, 6]]) {
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createIslandWorld(scene, layout) {
  const city = layout.city;
  const houseFloorHeight = 0.33;
  scene.background = new THREE.Color(0xa6d7dc);
  scene.fog = new THREE.Fog(0xa6d7dc, 150, 265);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(250, 32, 18),
    new THREE.MeshBasicMaterial({ map: createSkyTexture(), side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  sky.renderOrder = -1;
  scene.add(sky);

  const sand = material(islandColors.sand, 0.95, 'sand');
  const grass = material(islandColors.grass, 1, 'grass');
  const darkGrass = material(islandColors.darkGrass, 1, 'grass');
  const sea = new THREE.Mesh(
    planeGeometry(500, 500),
    new THREE.MeshStandardMaterial({
      color: islandColors.water,
      map: makePatternTexture('water'),
      roughness: 0.3,
      metalness: 0.04,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.82;
  sea.receiveShadow = true;
  scene.add(sea);

  const island = new THREE.Mesh(new THREE.CircleGeometry(layout.playableRadius, 128), sand);
  island.rotation.x = -Math.PI / 2;
  island.position.y = -0.08;
  island.receiveShadow = true;
  scene.add(island);

  const beach = new THREE.Mesh(new THREE.RingGeometry(78.8, layout.playableRadius, 128), sand);
  beach.rotation.x = -Math.PI / 2;
  beach.position.y = -0.045;
  beach.receiveShadow = true;
  scene.add(beach);

  const lawn = new THREE.Mesh(new THREE.CircleGeometry(79, 128), grass);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.025;
  lawn.receiveShadow = true;
  scene.add(lawn);

  const foam = new THREE.Mesh(
    new THREE.RingGeometry(layout.playableRadius - 0.4, layout.playableRadius + 1.1, 128),
    new THREE.MeshBasicMaterial({ color: 0xb7e6df, transparent: true, opacity: 0.58, side: THREE.DoubleSide }),
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = -0.45;
  scene.add(foam);

  const colliders = [];
  const doors = [];
  const objectives = [];
  const interactions = [];
  const buildingBounds = [];
  const roadMaterial = material(islandColors.asphalt, 0.98, 'asphalt');
  const sidewalkMaterial = material(islandColors.sidewalk, 0.9, 'sidewalk');
  const curbMaterial = material(0xb9b8ad, 0.88, 'sidewalk');
  const lineMaterial = material(islandColors.line, 0.82);

  function addCollider(x, z, width, depth, extra = {}) {
    colliders.push({ x, z, halfX: width / 2, halfZ: depth / 2, ...extra });
  }

  function addLocalCollider(originX, originZ, rotation, localX, localZ, width, depth, extra = {}) {
    const point = transformXZ(originX, originZ, rotation, localX, localZ);
    const cosine = Math.abs(Math.cos(rotation));
    const sine = Math.abs(Math.sin(rotation));
    colliders.push({
      x: point.x,
      z: point.z,
      halfX: (width * cosine + depth * sine) / 2,
      halfZ: (width * sine + depth * cosine) / 2,
      ...extra,
    });
  }

  function addGroundPlane(parent, width, length, mat, x, z, y, rotation = 0) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;
    const mesh = new THREE.Mesh(planeGeometry(width, length), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    group.add(mesh);
    parent.add(group);
    return group;
  }

  function addRoad(road) {
    const alongX = road.axis === 'x';
    const width = road.width;
    const length = road.length;
    const center = new THREE.Mesh(
      planeGeometry(alongX ? length : width, alongX ? width : length),
      roadMaterial,
    );
    center.rotation.x = -Math.PI / 2;
    center.position.set(road.x, 0.012, road.z);
    center.receiveShadow = true;
    scene.add(center);

    for (const side of [-1, 1]) {
      const offset = width / 2;
      const curb = new THREE.Mesh(
        boxGeometry(alongX ? length : 0.18, 0.16, alongX ? 0.18 : length),
        curbMaterial,
      );
      curb.position.set(
        road.x + (alongX ? 0 : side * (offset + 0.09)),
        0.075,
        road.z + (alongX ? side * (offset + 0.09) : 0),
      );
      curb.receiveShadow = true;
      scene.add(curb);

      const sidewalk = new THREE.Mesh(
        planeGeometry(alongX ? length : 2.35, alongX ? 2.35 : length),
        sidewalkMaterial,
      );
      sidewalk.rotation.x = -Math.PI / 2;
      sidewalk.position.set(
        road.x + (alongX ? 0 : side * (offset + 1.36)),
        0.018,
        road.z + (alongX ? side * (offset + 1.36) : 0),
      );
      sidewalk.receiveShadow = true;
      scene.add(sidewalk);
    }

    const dashSpacing = road.class === 'avenue' ? 10 : 9;
    for (let mark = -length / 2 + 5; mark < length / 2 - 3; mark += dashSpacing) {
      const stripe = new THREE.Mesh(
        planeGeometry(alongX ? 3.2 : 0.16, alongX ? 0.16 : 3.2),
        lineMaterial,
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(road.x + (alongX ? mark : 0), 0.025, road.z + (alongX ? 0 : mark));
      scene.add(stripe);
    }
  }

  city.roads.forEach(addRoad);

  function addCrosswalk(axis, x, z, roadWidth) {
    for (let stripe = -2; stripe <= 2; stripe += 1) {
      const mesh = new THREE.Mesh(
        boxGeometry(axis === 'x' ? 0.58 : roadWidth - 0.8, 0.025, axis === 'x' ? roadWidth - 0.8 : 0.58),
        lineMaterial,
      );
      mesh.position.set(x + (axis === 'x' ? stripe * 0.9 : 0), 0.034, z + (axis === 'z' ? stripe * 0.9 : 0));
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }

  for (const avenueZ of [-21, 21]) {
    for (const avenueX of [-21, 21]) {
      addCrosswalk('x', avenueX - 5, avenueZ, 7);
      addCrosswalk('x', avenueX + 5, avenueZ, 7);
      addCrosswalk('z', avenueX, avenueZ - 5, 7);
      addCrosswalk('z', avenueX, avenueZ + 5, 7);
    }
  }
  for (const streetZ of [-46, 46]) {
    for (const avenueX of [-21, 21]) {
      addCrosswalk('x', avenueX - 4, streetZ, 5);
      addCrosswalk('x', avenueX + 4, streetZ, 5);
      addCrosswalk('z', avenueX, streetZ - 5, 7);
      addCrosswalk('z', avenueX, streetZ + 5, 7);
    }
  }

  function addParkingLot(parking) {
    const base = new THREE.Mesh(
      planeGeometry(parking.width, parking.depth),
      roadMaterial,
    );
    base.rotation.x = -Math.PI / 2;
    base.position.set(parking.x, 0.016, parking.z);
    base.receiveShadow = true;
    scene.add(base);
    const bayDepth = 4.1;
    const aisleGap = 2.2;
    const startX = parking.x - parking.width / 2 + 2;
    const endX = parking.x + parking.width / 2 - 2;
    for (let x = startX; x <= endX; x += 2.8) {
      for (const side of [-1, 1]) {
        const divider = new THREE.Mesh(boxGeometry(0.055, 0.025, bayDepth), lineMaterial);
        divider.position.set(x, 0.032, parking.z + side * (aisleGap / 2 + bayDepth / 2));
        scene.add(divider);
      }
    }
    for (const side of [-1, 1]) {
      const endLine = new THREE.Mesh(boxGeometry(parking.width - 3, 0.025, 0.06), lineMaterial);
      endLine.position.set(parking.x, 0.032, parking.z + side * (aisleGap / 2 + bayDepth));
      scene.add(endLine);
    }
    addWalkway({ x: parking.x, z: 49 }, { x: parking.x, z: parking.z - parking.depth / 2 }, 4.8, roadMaterial);
  }

  function addWalkway(start, end, width, mat = sidewalkMaterial) {
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.2) return;
    addGroundPlane(scene, width, length, mat, (start.x + end.x) / 2, (start.z + end.z) / 2, 0.035, Math.atan2(dx, dz));
  }

  addParkingLot(city.parking);

  function findRoadApproach(point, frontX, frontZ) {
    let best = null;
    for (const road of city.roads) {
      const alongX = road.axis === 'x';
      const sideX = alongX ? 0 : Math.sign(point.x - road.x);
      const sideZ = alongX ? Math.sign(point.z - road.z) : 0;
      if (frontX * -sideX + frontZ * -sideZ < 0.55) continue;
      const tangent = alongX ? point.x : point.z;
      const center = alongX ? road.x : road.z;
      const halfLength = road.length / 2;
      const projected = Math.max(center - halfLength, Math.min(center + halfLength, tangent));
      const distance = Math.hypot(
        (alongX ? projected : road.x + sideX * (road.width / 2 + 2.6)) - point.x,
        (alongX ? road.z + sideZ * (road.width / 2 + 2.6) : projected) - point.z,
      );
      if (!best || distance < best.distance) {
        best = {
          distance,
          end: alongX
            ? { x: projected, z: road.z + sideZ * (road.width / 2 + 2.6) }
            : { x: road.x + sideX * (road.width / 2 + 2.6), z: projected },
        };
      }
    }
    return best?.end || null;
  }

  function addFacadeWall(parent, length, height, thickness, openings, mat) {
    const ordered = [...openings].sort((a, b) => a.x - b.x);
    let cursor = -length / 2;
    for (const opening of ordered) {
      const start = opening.x - opening.width / 2;
      const end = opening.x + opening.width / 2;
      if (start > cursor) {
        addBox(parent, start - cursor, height, thickness, mat, [(start + cursor) / 2, height / 2, 0]);
      }
      if (opening.minY > 0.02) {
        addBox(parent, opening.width, opening.minY, thickness, mat, [opening.x, opening.minY / 2, 0]);
      }
      if (opening.maxY < height - 0.02) {
        addBox(parent, opening.width, height - opening.maxY, thickness, mat, [opening.x, (height + opening.maxY) / 2, 0]);
      }
      cursor = Math.max(cursor, end);
    }
    if (cursor < length / 2) {
      addBox(parent, length / 2 - cursor, height, thickness, mat, [(length / 2 + cursor) / 2, height / 2, 0]);
    }
  }

  function addWindow(parent, x, y, z, width, height, frameMaterial, glassMaterial, rotation = 0) {
    const windowGroup = new THREE.Group();
    windowGroup.position.set(x, y, z);
    windowGroup.rotation.y = rotation;
    parent.add(windowGroup);
    addBox(windowGroup, width, height, 0.12, frameMaterial, [0, 0, 0]);
    addBox(windowGroup, width - 0.18, height - 0.18, 0.055, glassMaterial, [0, 0, 0.075], false);
    addBox(windowGroup, 0.075, height - 0.15, 0.06, frameMaterial, [0, 0, 0.11]);
    addBox(windowGroup, width - 0.15, 0.075, 0.06, frameMaterial, [0, 0, 0.11]);
    addBox(windowGroup, width + 0.18, 0.12, 0.25, frameMaterial, [0, -height / 2 - 0.04, 0.05]);
    addBox(windowGroup, width + 0.14, 0.1, 0.17, frameMaterial, [0, height / 2 + 0.035, 0.03]);
  }

  function addBuildingCollider(definition, localX, localZ, width, depth, extra = {}) {
    addLocalCollider(
      definition.x,
      definition.z,
      definition.rotation,
      localX,
      localZ,
      width,
      depth,
      extra,
    );
  }

  function addGableRoof(group, width, depth, height, roofMaterial) {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(0, 2.25);
    shape.lineTo(width / 2, 0);
    shape.closePath();
    const roofGeometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1 });
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, height, -depth / 2);
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);
    addBox(group, width + 0.9, 0.18, depth + 0.7, roofMaterial, [0, height + 0.02, 0]);
  }

  function addBuilding(definition, residence = false) {
    const style = houseStyles[definition.style % houseStyles.length];
    const rotation = definition.rotation ?? facingRotation(definition.facing);
    const building = { ...definition, rotation };
    const group = new THREE.Group();
    group.position.set(definition.x, 0, definition.z);
    group.rotation.y = rotation;
    scene.add(group);
    const wall = material(style.wall, 0.88, 'wall');
    const trim = material(style.trim, 0.72);
    const roofMaterial = material(style.roof, 0.92, 'roof');
    const wood = material(style.door, 0.82, 'wood');
    const accent = material(style.accent, 0.76);
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0xaedce3,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.62,
      emissive: 0x15353d,
      emissiveIntensity: 0.12,
    });
    const width = definition.width;
    const depth = definition.depth;
    const height = definition.height;
    const wallThickness = 0.28;
    const doorWidth = 1.35;
    const doorHeight = 2.3;
    const frontZ = depth / 2;
    const storefront = !residence && ['market', 'cafe', 'salon', 'grocery', 'boutique'].includes(definition.kind);
    const windowWidth = storefront ? Math.min(2.35, width * 0.24) : Math.min(1.7, width * 0.2);
    const windowY = storefront ? 1.85 : 2.4;
    const windowHeight = storefront ? 2.1 : 1.45;
    const windowOffset = width * 0.29;
    const frontOpenings = [
      { x: -windowOffset, width: windowWidth, minY: windowY - windowHeight / 2, maxY: windowY + windowHeight / 2 },
      { x: 0, width: doorWidth, minY: 0, maxY: doorHeight },
      { x: windowOffset, width: windowWidth, minY: windowY - windowHeight / 2, maxY: windowY + windowHeight / 2 },
    ];
    const rearOpenings = [
      { x: -width * 0.27, width: Math.min(1.45, width * 0.18), minY: 1.7, maxY: 3.05 },
      { x: width * 0.27, width: Math.min(1.45, width * 0.18), minY: 1.7, maxY: 3.05 },
    ];

    addBox(group, width + 0.48, 0.34, depth + 0.48, material(0xb8a995), [0, 0.15, 0]);
    addBox(group, width - 0.42, 0.12, depth - 0.42, material(style.floor, 0.95, 'wood'), [0, 0.25, 0], false);

    const front = new THREE.Group();
    front.position.set(0, 0, frontZ - wallThickness / 2);
    group.add(front);
    addFacadeWall(front, width, height, wallThickness, frontOpenings, wall);
    frontOpenings.filter((opening) => opening.width !== doorWidth).forEach((opening) => {
      addWindow(front, opening.x, windowY, wallThickness / 2 + 0.035, windowWidth, windowHeight, trim, glass);
    });

    const back = new THREE.Group();
    back.position.set(0, 0, -depth / 2 + wallThickness / 2);
    back.rotation.y = Math.PI;
    group.add(back);
    addFacadeWall(back, width, height, wallThickness, rearOpenings, wall);
    rearOpenings.forEach((opening) => {
      addWindow(back, opening.x, 2.38, wallThickness / 2 + 0.035, opening.width, 1.35, trim, glass);
    });

    for (const side of [-1, 1]) {
      const sideWall = new THREE.Group();
      sideWall.position.set(side * (width / 2 - wallThickness / 2), 0, 0);
      sideWall.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(sideWall);
      const sideOpenings = [
        { x: -depth * 0.22, width: 1.25, minY: 1.75, maxY: 3.05 },
        { x: depth * 0.22, width: 1.25, minY: 1.75, maxY: 3.05 },
      ];
      addFacadeWall(sideWall, depth, height, wallThickness, sideOpenings, wall);
      sideOpenings.forEach((opening) => {
        addWindow(sideWall, opening.x, 2.4, wallThickness / 2 + 0.035, opening.width, 1.3, trim, glass);
      });
    }

    for (const side of [-1, 1]) {
      addBox(group, 0.22, height + 0.12, 0.22, trim, [side * (width / 2 - 0.11), height / 2, frontZ + 0.015]);
      addBox(group, 0.22, height + 0.12, 0.22, trim, [side * (width / 2 - 0.11), height / 2, -frontZ + 0.015]);
    }
    addBox(group, width + 0.24, 0.18, 0.32, trim, [0, height - 0.16, frontZ + 0.07]);
    addBox(group, width + 0.24, 0.18, 0.32, trim, [0, 0.48, frontZ + 0.07]);

    const doorFrameY = doorHeight / 2;
    addBox(group, 0.16, doorHeight + 0.12, 0.2, trim, [-doorWidth / 2 - 0.05, doorFrameY, frontZ + 0.15]);
    addBox(group, 0.16, doorHeight + 0.12, 0.2, trim, [doorWidth / 2 + 0.05, doorFrameY, frontZ + 0.15]);
    addBox(group, doorWidth + 0.26, 0.18, 0.22, trim, [0, doorHeight + 0.05, frontZ + 0.15]);
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-doorWidth / 2, 0, frontZ + 0.17);
    group.add(doorPivot);
    addBox(doorPivot, doorWidth, doorHeight, 0.14, wood, [doorWidth / 2, doorHeight / 2, 0]);
    for (const side of [-1, 1]) {
      addBox(doorPivot, 0.045, doorHeight - 0.28, 0.035, trim, [doorWidth / 2 + side * 0.47, doorHeight / 2, 0.09], false);
    }
    addSphere(doorPivot, material(0xe4c77c, 0.34), [doorWidth * 0.82, 1.08, 0.12], [0.075, 0.075, 0.055], false);

    const plaqueTexture = makeSignTexture(definition.name, '#f5e7c7');
    const plaque = new THREE.Mesh(
      planeGeometry(Math.min(width - 1.6, 5.2), 0.55),
      new THREE.MeshBasicMaterial({ map: plaqueTexture, side: THREE.DoubleSide }),
    );
    plaque.position.set(0, height - 0.62, frontZ + 0.23);
    group.add(plaque);

    if (storefront) {
      addBox(group, width + 0.25, 0.2, 0.9, accent, [0, 3.55, frontZ + 0.48]);
      for (let stripe = -3; stripe <= 3; stripe += 1) {
        addBox(group, 0.06, 0.2, 0.91, trim, [stripe * (width / 7), 3.55, frontZ + 0.5], false);
      }
      addBox(group, width - 1.4, 0.2, 0.55, trim, [0, 0.4, frontZ + 0.38]);
    } else if (residence) {
      addBox(group, width * 0.48, 0.18, 1.3, roofMaterial, [0, 3.25, frontZ + 0.56]);
      for (const side of [-1, 1]) {
        addBox(group, 0.12, 1.6, 0.12, trim, [side * width * 0.22, 1.2, frontZ + 0.93]);
      }
      addBox(group, doorWidth + 0.7, 0.16, 1.45, material(0xc3b297), [0, 0.24, frontZ + 0.78]);
    }

    if (definition.roof === 'flat' || definition.kind === 'civic') {
      addBox(group, width + 0.7, 0.36, depth + 0.7, roofMaterial, [0, height + 0.18, 0]);
      for (const side of [-1, 1]) {
        addBox(group, 0.2, 0.48, depth + 0.5, trim, [side * (width / 2 + 0.2), height + 0.38, 0]);
        addBox(group, width + 0.5, 0.48, 0.2, trim, [0, height + 0.38, side * (depth / 2 + 0.2)]);
      }
    } else {
      addGableRoof(group, width + 0.38, depth + 0.38, height, roofMaterial);
      addBox(group, width + 0.55, 0.17, 0.25, trim, [0, height + 0.08, frontZ + 0.12]);
    }

    addBuildingCollider(building, -width / 2, 0, 0.28, depth);
    addBuildingCollider(building, width / 2, 0, 0.28, depth);
    addBuildingCollider(building, 0, -depth / 2, width, 0.28);
    addBuildingCollider(building, -width / 2 + (width - doorWidth) / 4, frontZ, (width - doorWidth) / 2, 0.28);
    addBuildingCollider(building, width / 2 - (width - doorWidth) / 4, frontZ, (width - doorWidth) / 2, 0.28);
    const doorPosition = transformXZ(definition.x, definition.z, rotation, 0, frontZ + 0.36);
    const doorCollider = {
      x: doorPosition.x,
      z: doorPosition.z,
      halfX: Math.abs(Math.cos(rotation)) * doorWidth / 2 + Math.abs(Math.sin(rotation)) * 0.18,
      halfZ: Math.abs(Math.sin(rotation)) * doorWidth / 2 + Math.abs(Math.cos(rotation)) * 0.18,
      door: true,
      open: false,
    };
    colliders.push(doorCollider);
    doors.push({
      x: transformXZ(definition.x, definition.z, rotation, 0, frontZ + 1.05).x,
      z: transformXZ(definition.x, definition.z, rotation, 0, frontZ + 1.05).z,
      pivot: doorPivot,
      collider: doorCollider,
      open: false,
      name: definition.name,
    });

    const bounds = {
      x: definition.x,
      z: definition.z,
      halfX: (width * Math.abs(Math.cos(rotation)) + depth * Math.abs(Math.sin(rotation))) / 2,
      halfZ: (width * Math.abs(Math.sin(rotation)) + depth * Math.abs(Math.cos(rotation))) / 2,
    };
    buildingBounds.push(bounds);

    if (residence) {
      addHomeInterior(group, building, style);
      addHomeGarden(group, building, style);
    }

    const entrance = transformXZ(definition.x, definition.z, rotation, 0, frontZ + 0.9);
    if (storefront) {
      const distance = Math.hypot(entrance.x, entrance.z);
      if (distance > 8.5) {
        addWalkway(entrance, { x: entrance.x * 8.25 / distance, z: entrance.z * 8.25 / distance }, 1.8);
      }
    } else {
      const roadEnd = findRoadApproach(entrance, Math.sin(rotation), Math.cos(rotation));
      if (roadEnd) addWalkway(entrance, roadEnd, residence ? 1.55 : 1.8);
    }
  }

  function addFurnitureLegs(group, x, z, width, depth, height, mat) {
    for (const sideX of [-1, 1]) {
      for (const sideZ of [-1, 1]) {
        addBox(group, 0.1, height, 0.1, mat, [x + sideX * (width / 2 - 0.14), height / 2, z + sideZ * (depth / 2 - 0.14)]);
      }
    }
  }

  function addSofa(group, x, z, palette, rotation = 0) {
    const sofa = new THREE.Group();
    sofa.position.set(x, 0, z);
    sofa.rotation.y = rotation;
    group.add(sofa);
    const frame = material(palette.wood, 0.82, 'wood');
    const upholstery = material(palette.sofa, 0.9);
    const cushion = material(palette.pillow, 0.92);
    addBox(sofa, 2.65, 0.42, 0.94, frame, [0, 0.55, 0]);
    addBox(sofa, 2.28, 0.24, 0.69, upholstery, [0, 0.88, 0.05]);
    addBox(sofa, 2.65, 0.82, 0.25, upholstery, [0, 1.04, -0.35]);
    for (const side of [-1, 1]) {
      addBox(sofa, 0.25, 0.7, 0.9, upholstery, [side * 1.2, 0.88, 0]);
    }
    for (const side of [-1, 1]) {
      addBox(sofa, 0.95, 0.16, 0.13, cushion, [side * 0.56, 1.12, 0.29]);
    }
    addFurnitureLegs(sofa, 0, 0, 2.5, 0.88, 0.32, frame);
  }

  function addDiningChair(group, x, z, palette, rotation = 0) {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = rotation;
    group.add(chair);
    const wood = material(palette.wood, 0.84, 'wood');
    addBox(chair, 0.82, 0.16, 0.78, wood, [0, 0.72, 0]);
    addBox(chair, 0.82, 0.9, 0.14, wood, [0, 1.15, -0.31]);
    addFurnitureLegs(chair, 0, 0, 0.72, 0.68, 0.68, wood);
  }

  function addBed(group, x, z, palette, variant) {
    const frame = material(palette.wood, 0.84, 'wood');
    const linen = material(variant % 2 ? 0xd7dfeb : 0xf0e3c9, 0.94);
    const blanket = material([0x829fa2, 0x708c77, 0xb8766d, 0x8580a4, 0x638d9a, 0x99a76f][variant % 6], 0.92);
    addBox(group, 2.45, 0.42, 2.85, frame, [x, 0.43, z]);
    addBox(group, 2.32, 0.28, 2.65, linen, [x, 0.78, z]);
    addBox(group, 2.28, 0.2, 1.55, blanket, [x, 0.97, z + 0.55]);
    for (const side of [-1, 1]) {
      addBox(group, 0.9, 0.16, 0.5, linen, [x + side * 0.61, 1.02, z - 0.88]);
    }
    addBox(group, 2.6, 1.0, 0.16, frame, [x, 0.75, z - 1.47]);
    addFurnitureLegs(group, x, z, 2.3, 2.75, 0.36, frame);
    for (const side of [-1, 1]) {
      const tableX = x + side * 1.75;
      addBox(group, 0.72, 0.72, 0.65, frame, [tableX, 0.55, z - 0.72]);
      addBox(group, 0.74, 0.12, 0.68, material(palette.cabinet), [tableX, 0.94, z - 0.72]);
      addCylinder(group, 0.1, 0.1, 0.22, material(0xf1d58b), [tableX, 1.14, z - 0.72], 12);
      addSphere(group, material(0xffe6a9, 0.4), [tableX, 1.32, z - 0.72], [0.22, 0.2, 0.22], false);
    }
  }

  function addKitchen(group, palette) {
    const side = 1;
    const x = side * 2.85;
    const cabinet = material(palette.cabinet, 0.78);
    const counter = material(0xf0eee4, 0.38);
    addBox(group, 3.05, 0.88, 0.68, cabinet, [x, 0.78, 2.85]);
    addBox(group, 3.18, 0.13, 0.78, counter, [x, 1.26, 2.85]);
    for (let section = -1; section <= 1; section += 1) {
      addBox(group, 0.08, 0.66, 0.05, material(0xb9b5a9), [x + section * 0.88, 0.78, 3.205], false);
      addBox(group, 0.25, 0.045, 0.045, material(0x69757a), [x + section * 0.88, 0.8, 3.24], false);
    }
    addBox(group, 0.92, 2.35, 0.92, material(0xdde3df, 0.34), [side * 3.9, 1.3, 1.75]);
    addBox(group, 0.98, 0.16, 0.1, material(0x9ba9aa, 0.3), [side * 3.9, 1.4, 2.23]);
    addBox(group, 0.85, 0.68, 0.65, cabinet, [side * 2.1, 1.72, 2.82]);
    for (const dx of [-0.22, 0.22]) {
      for (const dz of [-0.17, 0.17]) {
        addCylinder(group, 0.1, 0.1, 0.04, material(0x35434a, 0.45), [side * 2.1 + dx, 2.08, 2.82 + dz], 12);
      }
    }
    addBox(group, 0.62, 0.38, 0.5, material(0x889da2, 0.35), [side * 1.3, 1.48, 2.82]);
    addBox(group, 0.48, 0.08, 0.35, material(0x657a80, 0.38), [side * 1.3, 1.68, 2.82]);
    addCylinder(group, 0.035, 0.035, 0.34, material(0x94a9a8, 0.4), [side * 1.3, 1.5, 2.57], 10);
    addBox(group, 1.55, 0.14, 1.1, material(0x8b684a, 0.85, 'wood'), [side * 0.95, 0.98, 0.95]);
    addFurnitureLegs(group, side * 0.95, 0.95, 1.45, 1.05, 0.88, material(0x75553c, 0.86, 'wood'));
    addDiningChair(group, side * 0.95, 0.05, palette, Math.PI);
  }

  function addBathroom(group, palette) {
    const side = 1;
    const tile = material(palette.tile, 0.58);
    const porcelain = material(0xf0f1eb, 0.28);
    const metal = material(0x94a7a8, 0.3, 'wall');
    addBox(group, 2.2, 0.64, 1.18, porcelain, [side * 2.45, 0.45, -3.1]);
    addBox(group, 1.92, 0.12, 0.94, tile, [side * 2.45, 0.8, -3.1]);
    addBox(group, 0.82, 0.84, 0.65, porcelain, [side * 3.4, 0.58, -1.65]);
    addBox(group, 0.92, 0.12, 0.72, tile, [side * 3.4, 1.05, -1.65]);
    addSphere(group, porcelain, [side * 3.4, 1.17, -1.65], [0.24, 0.09, 0.18]);
    addBox(group, 0.92, 1.05, 0.08, material(0x9bc4c8, 0.2), [side * 2.4, 2.05, -4.25], false);
    addBox(group, 1.35, 0.085, 0.08, metal, [side * 2.45, 1.53, -4.2]);
    addBox(group, 0.36, 0.72, 0.54, porcelain, [side * 1.35, 0.42, -1.8]);
    addBox(group, 0.42, 0.12, 0.62, porcelain, [side * 1.35, 0.8, -1.8]);
  }

  function addHomeInterior(group, building, style) {
    const variant = building.interior % furniturePalettes.length;
    const palette = furniturePalettes[variant];
    const mirror = variant % 2 === 1;
    const interior = new THREE.Group();
    interior.scale.x = mirror ? -1 : 1;
    group.add(interior);
    const width = building.width - 0.48;
    const depth = building.depth - 0.48;
    const floor = new THREE.Mesh(
      planeGeometry(width, depth),
      material(style.floor, 0.94, 'wood'),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = houseFloorHeight;
    floor.receiveShadow = true;
    interior.add(floor);

    const partition = material(style.trim, 0.9, 'wall');
    const dividerZ = -0.72;
    const gap = 1.6;
    const sideWidth = (width - gap) / 2;
    for (const side of [-1, 1]) {
      const x = side * (gap / 2 + sideWidth / 2);
      addBox(interior, sideWidth, 2.45, 0.16, partition, [x, 1.55, dividerZ]);
      addLocalCollider(building.x, building.z, building.rotation, mirror ? -x : x, dividerZ, sideWidth, 0.16);
    }
    const rearStart = -depth / 2 + 0.15;
    const rearEnd = dividerZ - 0.1;
    const bathroomDoor = 1.15;
    const openingZ = -2.55;
    const firstLength = Math.max(0, Math.abs(openingZ - bathroomDoor / 2 - rearStart));
    const secondLength = Math.max(0, Math.abs(rearEnd - (openingZ + bathroomDoor / 2)));
    if (firstLength > 0.2) {
      const centerZ = rearStart + firstLength / 2;
      addBox(interior, 0.14, 2.4, firstLength, partition, [0, 1.5, centerZ]);
      addLocalCollider(building.x, building.z, building.rotation, 0, centerZ, 0.14, firstLength);
    }
    if (secondLength > 0.2) {
      const centerZ = openingZ + bathroomDoor / 2 + secondLength / 2;
      addBox(interior, 0.14, 2.4, secondLength, partition, [0, 1.5, centerZ]);
      addLocalCollider(building.x, building.z, building.rotation, 0, centerZ, 0.14, secondLength);
    }

    addBox(interior, 2.9, 0.1, 2.1, material([0xd9c8a9, 0xc7d4c2, 0xe7c2ae, 0xd2c7dc, 0xc5d5d9, 0xe0d4b8][variant], 0.95), [-2.15, 0.39, 1.35], false);
    addSofa(interior, -2.15, 1.3, palette, variant === 2 || variant === 5 ? Math.PI : 0);
    addBox(interior, 1.65, 0.14, 0.78, material(palette.wood, 0.85, 'wood'), [-2.15, 0.72, 3.15]);
    addFurnitureLegs(interior, -2.15, 3.15, 1.55, 0.72, 0.68, material(palette.wood, 0.85, 'wood'));
    addBox(interior, 1.38, 0.92, 0.12, material(0x293d48, 0.32), [-2.15, 1.35, 3.15]);
    addBox(interior, 1.18, 0.7, 0.035, material(0x84b9c3, 0.25), [-2.15, 1.36, 3.07]);
    addBox(interior, 1.72, 0.64, 0.48, material(palette.wood, 0.84, 'wood'), [-3.65, 0.7, 0.3]);
    for (let shelf = 0; shelf < 3; shelf += 1) {
      addBox(interior, 1.58, 0.08, 0.4, material(palette.cabinet), [-3.65, 0.58 + shelf * 0.42, 0.3]);
    }

    addKitchen(interior, palette);
    addBed(interior, -2.35, -2.85, palette, variant);
    addBathroom(interior, palette);

    if (variant === 2 || variant === 4) {
      const deskX = -3.45;
      addBox(interior, 1.25, 0.12, 0.65, material(palette.wood, 0.84, 'wood'), [deskX, 1.05, -1.0]);
      addFurnitureLegs(interior, deskX, -1.0, 1.18, 0.6, 0.98, material(palette.wood, 0.84, 'wood'));
      addBox(interior, 0.54, 0.05, 0.38, material(0x384950, 0.28), [deskX, 1.15, -1.0]);
      addBox(interior, 0.48, 0.035, 0.31, material(0x80b9c6, 0.22), [deskX, 1.19, -1.02]);
    }

    const lamp = new THREE.Group();
    lamp.position.set(-3.55, 0, 2.45);
    interior.add(lamp);
    addCylinder(lamp, 0.08, 0.11, 0.08, material(0x6a6255), [0, 0.16, 0]);
    addCylinder(lamp, 0.035, 0.035, 0.72, material(0x8f8b7c), [0, 0.54, 0]);
    addCylinder(lamp, 0.28, 0.08, 0.32, material(0xf3d990), [0, 1.05, 0]);

    const flipX = (x) => mirror ? -x : x;
    const interaction = (x, z, radius, name, action, result) => {
      const point = transformXZ(building.x, building.z, building.rotation, flipX(x), z);
      interactions.push({ x: point.x, z: point.z, radius, name, action, result });
    };
    interaction(-2.15, 1.3, 1.45, 'Canapé', 'Sit', 'Tu es assis sur le canapé.');
    interaction(-2.35, -2.85, 1.5, 'Lit', 'Rest', 'Tu prends un moment de repos sur le lit.');
    interaction(2.85, 2.85, 1.3, 'Cuisine', 'Use', 'La cuisine est allumée et prête à être utilisée.');
    interaction(-3.55, 2.45, 1.1, 'Luminaire', 'Light', 'L’éclairage change d’intensité.');
  }

  function addHomeGarden(group, building, style) {
    const width = building.width;
    const depth = building.depth;
    const planter = material(0x8b765d, 0.92);
    const soil = material(0x665342, 1);
    const flowerColors = [0xe8a3a0, 0xf2d27e, 0xc2a5df, 0xd6e8d1];
    const frontZ = depth / 2;
    for (const side of [-1, 1]) {
      const x = side * width * 0.37;
      addBox(group, 1.55, 0.25, 0.62, planter, [x, 0.18, frontZ + 1.25]);
      addBox(group, 1.34, 0.06, 0.42, soil, [x, 0.34, frontZ + 1.25], false);
      for (let flower = 0; flower < 4; flower += 1) {
        const flowerX = x + (flower - 1.5) * 0.28;
        addCylinder(group, 0.018, 0.025, 0.28, material(0x4d8759), [flowerX, 0.48, frontZ + 1.25], 7);
        addSphere(group, material(flowerColors[(flower + building.style) % flowerColors.length]), [flowerX, 0.63 + (flower % 2) * 0.07, frontZ + 1.25], [0.12, 0.1, 0.12], false);
      }
    }
    const mailbox = new THREE.Group();
    const mailPoint = transformXZ(building.x, building.z, building.rotation, width * 0.7, frontZ + 1.7);
    mailbox.position.set(mailPoint.x, 0, mailPoint.z);
    mailbox.rotation.y = building.rotation;
    group.parent.add(mailbox);
    addCylinder(mailbox, 0.06, 0.09, 1.1, material(0x53626b), [0, 0.55, 0], 10);
    addBox(mailbox, 0.62, 0.42, 0.38, material(style.accent), [0, 1.22, 0]);
    addBox(mailbox, 0.68, 0.06, 0.42, material(style.trim), [0, 1.45, 0]);
  }

  function addDistrictSign(district, rotation = 0) {
    const sign = new THREE.Group();
    sign.position.set(district.x, 0, district.z);
    sign.rotation.y = rotation;
    scene.add(sign);
    const post = material(0x6e5d49, 0.88, 'wood');
    const board = material(0x3d666a, 0.8);
    addBox(sign, 0.13, 2.5, 0.13, post, [-1.25, 1.25, 0]);
    addBox(sign, 0.13, 2.5, 0.13, post, [1.25, 1.25, 0]);
    addBox(sign, 2.85, 0.92, 0.18, board, [0, 2.55, 0]);
    const label = new THREE.Mesh(
      planeGeometry(2.55, 0.58),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(district.name, district.color), side: THREE.DoubleSide }),
    );
    label.position.set(0, 2.55, 0.105);
    sign.add(label);
    addCollider(district.x, district.z, 2.8, 0.42);
  }

  function addBench(x, z, rotation = 0) {
    const bench = new THREE.Group();
    bench.position.set(x, 0, z);
    bench.rotation.y = rotation;
    scene.add(bench);
    const wood = material(0x936a49, 0.88, 'wood');
    const metal = material(0x58646a, 0.72);
    for (let slat = 0; slat < 4; slat += 1) {
      addBox(bench, 2.0, 0.1, 0.15, wood, [0, 0.68 + slat * 0.23, -0.15 + slat * 0.15]);
    }
    for (const side of [-1, 1]) {
      addBox(bench, 0.12, 0.56, 0.15, metal, [side * 0.78, 0.32, 0]);
      addBox(bench, 0.12, 0.76, 0.12, metal, [side * 0.78, 0.95, 0.25]);
      addBox(bench, 0.12, 0.12, 0.5, metal, [side * 0.78, 0.82, 0.12]);
    }
    const cosine = Math.abs(Math.cos(rotation));
    const sine = Math.abs(Math.sin(rotation));
    colliders.push({
      x,
      z,
      halfX: (2 * cosine + 0.9 * sine) / 2,
      halfZ: (2 * sine + 0.9 * cosine) / 2,
    });
  }

  function addLamp(x, z) {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    scene.add(lamp);
    const metal = material(0x43535b, 0.6);
    const light = new THREE.MeshStandardMaterial({ color: 0xffedbd, emissive: 0xf5ba62, emissiveIntensity: 0.65, roughness: 0.34 });
    addCylinder(lamp, 0.16, 0.23, 0.28, metal, [0, 0.14, 0], 12);
    addCylinder(lamp, 0.085, 0.12, 4.5, metal, [0, 2.42, 0], 10);
    addBox(lamp, 0.12, 0.1, 0.75, metal, [0, 4.55, -0.3]);
    addBox(lamp, 0.66, 0.12, 0.62, metal, [0, 4.5, -0.64]);
    addBox(lamp, 0.46, 0.22, 0.42, light, [0, 4.34, -0.64]);
  }

  function addTree(x, z, scale = 1, addTreeCollider = true) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    scene.add(tree);
    const trunk = material(0x795b43, 0.95, 'wood');
    const leafMaterials = [material(0x4e8a61, 0.95), material(0x679e68, 0.95), material(0x79a96d, 0.95)];
    addCylinder(tree, 0.18, 0.32, 2.5, trunk, [0, 1.25, 0], 10);
    for (const side of [-1, 1]) {
      const branch = addCylinder(tree, 0.065, 0.11, 1.35, trunk, [side * 0.55, 2.5, 0], 8);
      branch.rotation.z = side * 0.6;
    }
    addSphere(tree, leafMaterials[0], [0, 3.35, 0], [1.55, 1.3, 1.45]);
    addSphere(tree, leafMaterials[1], [-0.85, 3.15, 0.15], [0.96, 0.88, 0.9]);
    addSphere(tree, leafMaterials[2], [0.84, 3.22, -0.12], [0.98, 0.9, 0.95]);
    addSphere(tree, leafMaterials[1], [0, 4.22, 0], [1.05, 1.12, 1.02]);
    if (addTreeCollider) addCollider(x, z, 0.72 * scale, 0.72 * scale);
    return tree;
  }

  function addPlanter(x, z, scale = 1) {
    const planter = new THREE.Group();
    planter.position.set(x, 0, z);
    planter.scale.setScalar(scale);
    scene.add(planter);
    addBox(planter, 1.45, 0.38, 1.15, material(0xb4a58c), [0, 0.19, 0]);
    addBox(planter, 1.22, 0.16, 0.94, material(0x63513f), [0, 0.43, 0], false);
    for (let index = 0; index < 5; index += 1) {
      const xOffset = (index - 2) * 0.22;
      addSphere(planter, material(index % 2 ? 0x659461 : 0x7bab6c), [xOffset, 0.72 + (index % 2) * 0.08, (index % 2) * 0.18], [0.34, 0.3, 0.33]);
      if (index % 2 === 0) {
        addSphere(planter, material(index === 2 ? 0xe7a1a0 : 0xe7c875), [xOffset, 0.94, (index % 2) * 0.18], [0.12, 0.11, 0.12], false);
      }
    }
    addCollider(x, z, 1.4 * scale, 1.1 * scale);
  }

  function isReserved(x, z) {
    if (Math.hypot(x, z) < 23) return true;
    if (buildingBounds.some((bounds) => Math.abs(x - bounds.x) < bounds.halfX + 2 && Math.abs(z - bounds.z) < bounds.halfZ + 2)) return true;
    if (city.roads.some((road) => road.axis === 'x'
      ? Math.abs(z - road.z) < road.width / 2 + 3.5 && Math.abs(x - road.x) < road.length / 2
      : Math.abs(x - road.x) < road.width / 2 + 3.5 && Math.abs(z - road.z) < road.length / 2)) return true;
    if (Math.abs(x - city.parking.x) < city.parking.width / 2 + 2
      && Math.abs(z - city.parking.z) < city.parking.depth / 2 + 2) return true;
    if (Math.hypot(x - 54, z + 42) < 10) return true;
    return false;
  }

  function addPark(park) {
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(park.radius, 64), darkGrass);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(park.x, 0.018, park.z);
    lawn.receiveShadow = true;
    scene.add(lawn);
    const pathMaterial = material(0xc9c4b2, 0.92, 'sidewalk');
    addGroundPlane(scene, 2.4, park.radius * 1.7, pathMaterial, park.x, park.z, 0.03, Math.PI / 4);
    addGroundPlane(scene, 2.1, park.radius * 1.45, pathMaterial, park.x, park.z, 0.032, -Math.PI / 4);
    for (let index = 0; index < 14; index += 1) {
      const angle = (index / 14) * Math.PI * 2;
      const radius = park.radius * (0.67 + (index % 2) * 0.08);
      const x = park.x + Math.cos(angle) * radius;
      const z = park.z + Math.sin(angle) * radius;
      if (Math.hypot(x, z) < layout.playableRadius - 3) addTree(x, z, 0.78 + (index % 3) * 0.1);
    }
    addBench(park.x - 3.5, park.z + 0.8, 0.4);
    addBench(park.x + 3.5, park.z - 1.8, Math.PI);
    for (const [dx, dz] of [[-5, -4], [5, 4], [-4, 5], [4, -5]]) {
      addPlanter(park.x + dx, park.z + dz, 0.75);
    }
  }

  const park = { x: -56, z: -52, radius: 8.5 };
  addPark(park);

  function addUrbanDetails() {
    addBench(-6.3, -5.8, Math.PI / 4);
    addBench(6.3, 5.8, -3 * Math.PI / 4);
    addBench(-5.8, 6.3, -Math.PI / 4);
    addBench(5.8, -6.3, 3 * Math.PI / 4);
    for (const [x, z] of [[-26, -16], [26, -16], [-26, 16], [26, 16], [-16, -26], [16, -26], [-16, 26], [16, 26]]) {
      addLamp(x, z);
    }
    for (const [x, z] of [[-26, 0], [26, 0], [0, -26], [0, 26]]) {
      addPlanter(x, z, 0.78);
    }
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2;
      const radius = 7.3;
      addSphere(scene, material(index % 2 ? 0xf0d789 : 0xe9a79c), [Math.cos(angle) * radius, 0.22, Math.sin(angle) * radius], [0.32, 0.22, 0.32], false);
    }
  }

  function addBeachAndPool() {
    for (let index = 0; index < 12; index += 1) {
      const angle = -0.95 + index * 0.075;
      const radius = 82;
      const umbrella = new THREE.Group();
      umbrella.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      umbrella.rotation.y = angle;
      scene.add(umbrella);
      addCylinder(umbrella, 0.045, 0.075, 2.35, material(0xe8e1cf), [0, 1.18, 0], 8);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.32, 0.46, 12),
        material(index % 2 ? 0xe77d73 : 0xf2b36d),
      );
      canopy.position.set(0, 2.48, 0);
      canopy.castShadow = true;
      umbrella.add(canopy);
      for (let chair = -1; chair <= 1; chair += 2) {
        addBox(umbrella, 0.78, 0.16, 1.15, material(chair < 0 ? 0x5b9aa3 : 0x6c8298), [chair * 1.25, 0.34, 0.45], true);
        addBox(umbrella, 0.78, 0.66, 0.14, material(chair < 0 ? 0x5b9aa3 : 0x6c8298), [chair * 1.25, 0.68, -0.05], true);
      }
    }

    const pool = new THREE.Group();
    pool.position.set(54, 0, -42);
    scene.add(pool);
    addCylinder(pool, 5.5, 5.5, 0.42, material(0xb8c3c0), [0, 0.22, 0], 48);
    addCylinder(pool, 4.85, 4.85, 0.12, material(0x84bfc1), [0, 0.48, 0], 48);
    addCylinder(pool, 4.45, 4.45, 0.05, material(0x58b8cb, 0.2), [0, 0.56, 0], 48);
    addCollider(54, -42, 5.8, 5.8);
    for (let index = 0; index < 4; index += 1) {
      const angle = index * Math.PI / 2;
      const x = 54 + Math.cos(angle) * 7.4;
      const z = -42 + Math.sin(angle) * 7.4;
      addBench(x, z, angle + Math.PI / 2);
    }
    addBox(scene, 3.4, 0.15, 0.22, material(0xe8eee7), [54, 0.48, -42], false);
    addBox(scene, 0.15, 0.06, 3.4, material(0xe8eee7), [54, 0.5, -42], false);
  }

  for (const residence of city.residences) addBuilding(residence, true);
  for (const building of city.buildings) addBuilding(building);

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(8.7, 64), material(0xd1c9b8, 0.92, 'sidewalk'));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.025, 0);
  plaza.receiveShadow = true;
  scene.add(plaza);
  for (let ring = 0; ring < 2; ring += 1) {
    const border = new THREE.Mesh(
      new THREE.RingGeometry(8.8 + ring * 0.42, 8.95 + ring * 0.42, 64),
      material(ring ? 0xc2a875 : 0xeee3ca),
    );
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.035 + ring * 0.002;
    scene.add(border);
  }
  const fountain = new THREE.Group();
  fountain.position.set(0, 0.04, 0);
  scene.add(fountain);
  addCylinder(fountain, 2.15, 2.45, 0.48, material(0x87999a), [0, 0.12, 0], 40);
  addCylinder(fountain, 1.75, 1.75, 0.12, material(0x5eb8c6, 0.25), [0, 0.42, 0], 40);
  addCylinder(fountain, 0.42, 0.74, 1.35, material(0xe7d6aa), [0, 1.1, 0], 20);
  addCylinder(fountain, 0.78, 0.78, 0.12, material(0xe7d6aa), [0, 1.76, 0], 24);
  addSphere(fountain, material(0xc9f0e6, 0.18), [0, 2.35, 0], [0.18, 0.3, 0.18], false);
  addCollider(0, 0, 4.7, 4.7);

  addUrbanDetails();
  addBeachAndPool();
  for (const district of city.districts) {
    const signPosition = district.name === 'Centre des Embruns'
      ? { x: 0, z: -27 }
      : district.name === 'Quartier résidentiel'
        ? { x: -44, z: -27 }
        : district.name === 'Quartier civique'
          ? { x: -42, z: 49.8 }
          : district.name === 'Parc des Pins'
            ? { x: -56, z: -42 }
            : { x: 44, z: -54 };
    addDistrictSign({ ...district, ...signPosition }, district.name === 'Quartier civique' ? Math.PI : 0);
  }

  for (let index = 0; index < 64; index += 1) {
    const angle = index * 2.399963;
    const radius = 72 + (index % 5) * 2.1;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.hypot(x, z) < layout.playableRadius - 3 && !isReserved(x, z)) {
      addTree(x, z, 0.82 + (index % 4) * 0.12);
    }
  }

  const rocks = material(0x808d86, 0.96);
  for (let index = 0; index < 20; index += 1) {
    const angle = index * 1.7;
    const radius = 85 + (index % 3) * 0.9;
    const rock = new THREE.Mesh(
      cachedGeometry(`rock:${index % 3}`, () => new THREE.DodecahedronGeometry(1, 1)),
      rocks,
    );
    rock.position.set(Math.cos(angle) * radius, 0.78, Math.sin(angle) * radius);
    rock.scale.set(2.2 + index % 3, 1.7 + index % 2, 2.5 + index % 4);
    rock.rotation.y = angle;
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }

  for (const objective of layout.objectives) {
    const marker = new THREE.Group();
    marker.position.set(objective.x, 0.04, objective.z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(Math.min(objective.radius, 4), 0.075, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0xffd879, emissive: 0xc98e39, emissiveIntensity: 0.38 }),
    );
    ring.rotation.x = Math.PI / 2;
    marker.add(ring);
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38),
      new THREE.MeshStandardMaterial({ color: 0xffedb0, emissive: 0xe5a840, emissiveIntensity: 0.5 }),
    );
    beacon.position.set(0, 1.5, 0);
    beacon.userData.objectiveId = objective.id;
    marker.add(beacon);
    scene.add(marker);
    objectives.push({ ...objective, marker, beacon });
  }

  return {
    colliders,
    doors,
    objectives,
    interactions,
    floorHeightAt(position) {
      for (const residence of city.residences) {
        const rotation = facingRotation(residence.facing);
        const dx = position.x - residence.x;
        const dz = position.z - residence.z;
        const localX = dx * Math.cos(rotation) - dz * Math.sin(rotation);
        const localZ = dx * Math.sin(rotation) + dz * Math.cos(rotation);
        if (Math.abs(localX) <= (residence.width - 0.48) / 2
          && Math.abs(localZ) <= (residence.depth - 0.48) / 2) {
          return houseFloorHeight;
        }
      }
      return 0;
    },
    nearbyInteraction(position) {
      return interactions
        .map((interaction) => ({ interaction, distance: Math.hypot(position.x - interaction.x, position.z - interaction.z) }))
        .filter((entry) => entry.distance <= entry.interaction.radius)
        .sort((a, b) => a.distance - b.distance)[0]?.interaction || null;
    },
    toggleNearestDoor(position) {
      const nearest = doors
        .map((door) => ({ door, distance: Math.hypot(position.x - door.x, position.z - door.z) }))
        .filter((entry) => entry.distance < 3.2)
        .sort((a, b) => a.distance - b.distance)[0]?.door;
      if (!nearest) return null;
      nearest.open = !nearest.open;
      nearest.collider.open = nearest.open;
      nearest.pivot.rotation.y = nearest.open ? -Math.PI / 2 : 0;
      return nearest.open ? `${nearest.name} : porte ouverte.` : `${nearest.name} : porte fermée.`;
    },
    nearbyObjective(position) {
      return objectives.find((objective) => Math.hypot(position.x - objective.x, position.z - objective.z) <= objective.radius);
    },
  };
}
