import * as THREE from '/three.module.js';

const palette = {
  grass: 0x6da778,
  darkGrass: 0x4d805f,
  sand: 0xd8c48f,
  road: 0x414754,
  sidewalk: 0xb5b3a5,
  sea: 0x397f9a,
};

function material(color, roughness = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

export function createIslandWorld(scene, layout) {
  scene.background = new THREE.Color(0x9ed3df);
  scene.fog = new THREE.Fog(0x9ed3df, 125, 245);

  const grass = material(palette.grass);
  const darkGrass = material(palette.darkGrass);
  const sand = material(palette.sand);
  const road = material(palette.road, 0.98);
  const sidewalk = material(palette.sidewalk);
  const whiteLine = material(0xf4ecd1);
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500),
    new THREE.MeshStandardMaterial({ color: palette.sea, roughness: 0.3, metalness: 0.08 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -1.35;
  scene.add(sea);

  const island = new THREE.Mesh(new THREE.CircleGeometry(layout.playableRadius, 96), sand);
  island.rotation.x = -Math.PI / 2;
  island.position.y = -0.08;
  scene.add(island);

  const lawn = new THREE.Mesh(new THREE.CircleGeometry(layout.playableRadius - 9, 96), grass);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.035;
  scene.add(lawn);

  const colliders = [];
  const doors = [];
  const objectives = [];
  const interactions = [];
  const addBox = (parent, geometry, mat, position, castShadow = true) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(...position);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  function addRoad(x, z, width, length, alongX) {
    const geometry = new THREE.PlaneGeometry(alongX ? length : width, alongX ? width : length);
    const roadMesh = new THREE.Mesh(geometry, road);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(x, 0.005, z);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);
    const edgeOffset = width / 2 + 0.75;
    for (const side of [-1, 1]) {
      const path = new THREE.Mesh(
        new THREE.PlaneGeometry(alongX ? length : 1.3, alongX ? 1.3 : length),
        sidewalk,
      );
      path.rotation.x = -Math.PI / 2;
      path.position.set(x + (alongX ? 0 : side * edgeOffset), 0.01, z + (alongX ? side * edgeOffset : 0));
      scene.add(path);
    }
    if (alongX) {
      for (let mark = -length / 2 + 4; mark < length / 2 - 3; mark += 8) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.15), whiteLine);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(x + mark, 0.02, z);
        scene.add(stripe);
      }
    }
  }

  addRoad(0, -21, 7, 76, true);
  addRoad(0, 21, 7, 76, true);
  addRoad(-21, 0, 7, 76, false);
  addRoad(21, 0, 7, 76, false);

  function addUrbanDetails() {
    const benchMaterial = material(0x8b633f);
    const benchMetal = material(0x59636b);
    for (const [x, z, angle] of [[-15,-21,0],[15,-21,0],[-15,21,Math.PI],[15,21,Math.PI],[-21,-14,Math.PI/2],[21,14,-Math.PI/2]]) {
      const bench = new THREE.Group();
      bench.position.set(x,0,z); bench.rotation.y=angle; scene.add(bench);
      addBox(bench,new THREE.BoxGeometry(2.2,.12,.45),benchMaterial,[0,.55,.15]);
      addBox(bench,new THREE.BoxGeometry(2.2,.65,.12),benchMaterial,[0,.95,.32]);
      addBox(bench,new THREE.BoxGeometry(.12,.55,.12),benchMetal,[-.85,.28,.15]);
      addBox(bench,new THREE.BoxGeometry(.12,.55,.12),benchMetal,[.85,.28,.15]);
    }
  }
  addUrbanDetails();

  function addCollider(x, z, width, depth, extra = {}) {
    colliders.push({ x, z, halfX: width / 2, halfZ: depth / 2, ...extra });
  }

  function addBuilding({ x, z, name, width = 8, depth = 7, height = 5, colors, roof = 'flat', shop = false }) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    scene.add(group);
    const wall = material(colors[0]);
    const trim = material(colors[1]);
    const roofMaterial = material(colors[2]);
    const doorWidth = Math.max(1.25, 1.35);
    const frontZ = depth / 2;
    addBox(group, new THREE.BoxGeometry((width - doorWidth) / 2, height, 0.24), wall, [-(doorWidth + (width - doorWidth) / 2) / 2, height / 2, frontZ]);
    addBox(group, new THREE.BoxGeometry((width - doorWidth) / 2, height, 0.24), wall, [(doorWidth + (width - doorWidth) / 2) / 2, height / 2, frontZ]);
    addBox(group, new THREE.BoxGeometry(doorWidth, height - 2.15, 0.24), wall, [0, height - (height - 2.15) / 2, frontZ]);
    addBox(group, new THREE.BoxGeometry(0.24, height, depth), wall, [-width / 2, height / 2, 0]);
    addBox(group, new THREE.BoxGeometry(0.24, height, depth), wall, [width / 2, height / 2, 0]);
    addBox(group, new THREE.BoxGeometry(width, height, 0.24), wall, [0, height / 2, -depth / 2]);
    addBox(group, new THREE.BoxGeometry(width + 0.4, 0.22, depth + 0.4), trim, [0, height + 0.06, 0]);
    if (roof === 'gable') {
      const roofMesh = addBox(group, new THREE.ConeGeometry(width * 0.77, 2.4, 4), roofMaterial, [0, height + 1.24, 0]);
      roofMesh.rotation.y = Math.PI / 4;
    } else {
      addBox(group, new THREE.BoxGeometry(width + 0.9, 0.42, depth + 0.8), roofMaterial, [0, height + 0.36, 0]);
      for (const side of [-1, 1]) {
        addBox(group, new THREE.BoxGeometry(0.18, 0.5, depth + 1), trim, [side * (width / 2 + 0.34), height + 0.34, 0]);
      }
    }

    const windowMaterial = new THREE.MeshStandardMaterial({ color: 0x9edbe0, emissive: 0x18363e, roughness: 0.35 });
    const windowRows = Math.max(1, Math.floor((height - 1) / 1.65));
    const windows = width > 9 ? 3 : 2;
    for (let row = 0; row < windowRows; row += 1) {
      for (let index = 0; index < windows; index += 1) {
        const windowX = (index - (windows - 1) / 2) * (width / (windows + 0.7));
        if (Math.abs(windowX) < doorWidth + 0.2) continue;
        const windowY = 1.25 + row * 1.65;
        addBox(group, new THREE.BoxGeometry(1.05, 0.92, 0.12), trim, [windowX, windowY, depth / 2 + 0.08], false);
        addBox(group, new THREE.BoxGeometry(0.82, 0.68, 0.04), windowMaterial, [windowX, windowY, depth / 2 + 0.16], false);
        addBox(group, new THREE.BoxGeometry(0.06, 0.74, 0.05), trim, [windowX, windowY, depth / 2 + 0.19], false);
        addBox(group, new THREE.BoxGeometry(0.86, 0.05, 0.05), trim, [windowX, windowY, depth / 2 + 0.19], false);
      }
    }

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(width - 1, 5), 0.68, 0.14),
      material(shop ? 0xe9c87a : 0xe8e3d4),
    );
    sign.position.set(0, height - 0.75, depth / 2 + 0.18);
    group.add(sign);
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-doorWidth / 2, 0, frontZ + 0.16);
    group.add(doorPivot);
    const door = addBox(doorPivot, new THREE.BoxGeometry(doorWidth, 2.15, 0.18), material(shop ? 0x596a76 : 0x795b43), [doorWidth / 2, 1.075, 0]);
    addBox(doorPivot, new THREE.SphereGeometry(0.07, 10, 8), material(0xe4c36e), [doorWidth * 0.82, 1.05, 0.13], false);
    const doorCollider = { x: x, z: z + frontZ + 0.3, halfX: doorWidth / 2 + 0.12, halfZ: 0.22, door: true, open: false };
    colliders.push(doorCollider);
    doors.push({ x, z: z + depth / 2 + 1.2, pivot: doorPivot, collider: doorCollider, open: false, name });

    const sideWidth = 0.24;
    addCollider(x - width / 2 + sideWidth / 2, z, sideWidth, depth);
    addCollider(x + width / 2 - sideWidth / 2, z, sideWidth, depth);
    addCollider(x, z - depth / 2 + sideWidth / 2, width, sideWidth);
    const doorwayWidth = 1.1;
    addCollider(x - (width + doorwayWidth) / 4, z + depth / 2 - sideWidth / 2, (width - doorwayWidth) / 2, sideWidth);
    addCollider(x + (width + doorwayWidth) / 4, z + depth / 2 - sideWidth / 2, (width - doorwayWidth) / 2, sideWidth);

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 128;
    const labelContext = labelCanvas.getContext('2d');
    labelContext.fillStyle = '#28333a';
    labelContext.fillRect(0, 0, 512, 128);
    labelContext.fillStyle = '#f8f2de';
    labelContext.font = 'bold 42px sans-serif';
    labelContext.textAlign = 'center';
    labelContext.textBaseline = 'middle';
    labelContext.fillText(name, 256, 65, 480);
    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(width - 1, 5), 0.68),
      new THREE.MeshBasicMaterial({ map: labelTexture }),
    );
    label.position.set(0, height - 0.75, depth / 2 + 0.28);
    group.add(label);

    if (!shop && width <= 9) {
      const floor = addBox(group, new THREE.BoxGeometry(width - 0.5, 0.08, depth - 0.5), material(0xd7be97), [0, 0.05, 0], false);
      floor.receiveShadow = true;
      addBox(group, new THREE.BoxGeometry(0.12, 2.6, depth - 0.4), material(0xcabfae), [0, 1.3, 0]);
      addBox(group, new THREE.BoxGeometry(2.8, 0.52, 1.15), material(0x6f96a0), [-1.7, 0.55, -1.15]);
      addBox(group, new THREE.BoxGeometry(1.15, 0.52, 1.15), material(0x86aab0), [1.9, 0.55, -1.15]);
      addBox(group, new THREE.BoxGeometry(2.6, 0.12, 1.05), material(0x8b6a50), [-1.4, 0.38, 1.25]);
      addBox(group, new THREE.BoxGeometry(1.8, 1.25, 0.2), material(0x263a43), [-1.35, 1.15, 1.25]);
      addBox(group, new THREE.BoxGeometry(1.55, 0.2, 1.95), material(0xd8c5a5), [1.7, 0.12, 1.45]);
      addBox(group, new THREE.BoxGeometry(1.85, 0.72, 1.15), material(0xe5e0d5), [1.65, 0.75, -1.7]);
      addBox(group, new THREE.CylinderGeometry(0.25, 0.25, 1.15, 16), material(0xc9c1a8), [2.9, 0.58, 0]);
      addBox(group, new THREE.BoxGeometry(1.1, 0.08, 0.65), material(0x59636b), [2.9, 1.18, 0]);
      addBox(group, new THREE.BoxGeometry(1.15, 0.7, 0.65), material(0x91b1bd), [2.9, 0.35, 0]);
      addBox(group, new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16), material(0xf0e9d4), [-2.8, 1.75, 0]);
      interactions.push({ x:x-1.7, z:z-1.15, radius:1.4, name:'Canapé', action:'Sit', result:'Tu es assis sur le canapé.' });
      interactions.push({ x:x+1.65, z:z+1.45, radius:1.4, name:'Lit', action:'Rest', result:'Tu prends un moment de repos sur le lit.' });
      interactions.push({ x:x+2.9, z:z, radius:1.1, name:'Cuisine', action:'Use', result:'La cuisine est allumée et prête à être utilisée.' });
      interactions.push({ x:x-2.8, z:z, radius:1.1, name:'Luminaire', action:'Light', result:'L’éclairage change d’intensité.' });
    }
    return { group, door };
  }

  const houseStyles = [
    [0xf0d6b3, 0xffead0, 0x9a6659],
    [0xd8e4d7, 0xf1f0df, 0x4f6773],
    [0xe8c5a1, 0xffe6c6, 0x687a67],
    [0xd7d1e9, 0xf0eafd, 0x7a647e],
    [0xe8dfc7, 0xf5eddb, 0x5b7777],
  ];
  const homes = [
    [-29, -29], [-10, -29], [10, -29], [29, -29],
    [-29, 29], [-10, 29], [10, 29], [29, 29],
    [-38, -11], [38, -11], [-38, 11], [38, 11],
  ];
  homes.forEach(([x, z], index) => {
    const style = houseStyles[index % houseStyles.length];
    addBuilding({
      x, z, name: `Maison ${String(index + 1).padStart(2, '0')}`,
      width: index % 3 === 0 ? 9 : 7, depth: 7, height: index % 4 === 0 ? 5.3 : 4.2,
      colors: style, roof: index % 2 === 0 ? 'gable' : 'flat',
    });
  });
  addBuilding({ x: -7, z: -13, name: 'Hôtel de ville', width: 13, depth: 9, height: 8, colors: [0xd8d6ca, 0xf5efdc, 0x67778c] });
  addBuilding({ x: -7, z: 38, name: 'Hôpital des Embruns', width: 14, depth: 10, height: 8.5, colors: [0xe8efea, 0xffffff, 0x78949c] });
  addBuilding({ x: 40, z: 38, name: 'Commissariat', width: 12, depth: 9, height: 7, colors: [0x7890a6, 0xdce8ed, 0x4e5c70] });
  addBuilding({ x: -40, z: 38, name: 'École du Littoral', width: 14, depth: 10, height: 7.5, colors: [0xe1ba82, 0xffe1b2, 0x777c6b] });
  addBuilding({ x: 8, z: 13, name: 'Marché des Embruns', width: 12, depth: 8, height: 5, colors: [0xe4bd85, 0xf4d9a8, 0x9b665b], shop: true });
  addBuilding({ x: 40, z: 4, name: 'Café du Vieux Port', width: 10, depth: 8, height: 5, colors: [0xf0cf9a, 0xffeac3, 0x557c7b], roof: 'gable', shop: true });
  addBuilding({ x: -41, z: 4, name: 'Atelier des Marées', width: 10, depth: 8, height: 5, colors: [0xcbd6d1, 0xe8ece1, 0x6f5871], shop: true });
  addBuilding({ x: 40, z: -30, name: 'Salon Élégance', width: 9, depth: 7, height: 5.2, colors: [0xe2b9cf, 0xffe8f2, 0x7d6b83], shop: true });
  addBuilding({ x: -40, z: -30, name: 'Supérette des Pins', width: 11, depth: 8, height: 5.8, colors: [0x91b8a4, 0xd7eadf, 0x6b7770], shop: true });

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(8, 40), material(0xc9c5b7));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.005, 0);
  scene.add(plaza);
  const fountain = new THREE.Group();
  fountain.position.set(0, 0.04, 0);
  scene.add(fountain);
  addBox(fountain, new THREE.CylinderGeometry(2.2, 2.5, 0.42, 32), material(0x85969a), [0, 0.1, 0]);
  addBox(fountain, new THREE.CylinderGeometry(1.7, 1.7, 0.12, 32), material(0x63b5c3), [0, 0.36, 0]);
  addBox(fountain, new THREE.CylinderGeometry(0.45, 0.75, 1.4, 14), material(0xe6d4a0), [0, 0.95, 0]);
  addCollider(0, 0, 4.2, 4.2);

  function addTree(x, z, scale = 1) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    scene.add(tree);
    addBox(tree, new THREE.CylinderGeometry(0.22, 0.38, 2.1, 9), material(0x80634a), [0, 1.05, 0]);
    const leaves = material([0x3e7954, 0x558d5d, 0x487c67][Math.abs(Math.round(x + z)) % 3]);
    addBox(tree, new THREE.ConeGeometry(1.65, 3.2, 9), leaves, [0, 3, 0]);
    addBox(tree, new THREE.ConeGeometry(1.2, 2.5, 9), leaves, [0, 4.2, 0]);
    addCollider(x, z, 0.8 * scale, 0.8 * scale);
  }

  const park = new THREE.Mesh(new THREE.CircleGeometry(15, 40), darkGrass);
  park.rotation.x = -Math.PI / 2;
  park.position.set(-43, 0.01, -35);
  scene.add(park);
  for (let index = 0; index < 19; index += 1) {
    const angle = (index / 19) * Math.PI * 2;
    const radius = 8 + (index % 3) * 1.9;
    addTree(-43 + Math.cos(angle) * radius, -35 + Math.sin(angle) * radius, 0.8 + (index % 3) * 0.1);
  }

  for (let index = 0; index < 38; index += 1) {
    const angle = index * 2.399963;
    const radius = 57 + (index % 7) * 2.3;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.hypot(x, z) < layout.playableRadius - 4) addTree(x, z, 0.85 + (index % 4) * 0.12);
  }

  for (let index = 0; index < 16; index += 1) {
    const angle = (index / 16) * Math.PI * 2;
    const radius = 79;
    const lamp = new THREE.Group();
    lamp.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    scene.add(lamp);
    addBox(lamp, new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), material(0x46525b), [0, 2.2, 0]);
    addBox(lamp, new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffedb0, emissive: 0xb27b36, emissiveIntensity: 0.5 }), [0, 4.35, 0]);
  }

  const rocks = material(0x818b80);
  for (let index = 0; index < 18; index += 1) {
    const angle = index * 1.7;
    const radius = 85 + (index % 3) * 1.3;
    const hill = addBox(scene, new THREE.DodecahedronGeometry(1, 1), rocks, [Math.cos(angle) * radius, 1.1, Math.sin(angle) * radius]);
    hill.scale.set(4 + index % 3, 2.7 + index % 2, 4.5 + index % 4);
    hill.rotation.y = angle;
  }

  for (let index = 0; index < 12; index += 1) {
    const angle = -0.95 + index * 0.075;
    const radius = 69;
    const umbrella = new THREE.Group();
    umbrella.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    umbrella.rotation.y = angle;
    scene.add(umbrella);
    addBox(umbrella,new THREE.CylinderGeometry(.045,.065,2.4,8),material(0xe8e1cf),[0,1.2,0]);
    addBox(umbrella,new THREE.ConeGeometry(1.35,.45,12),material(index%2?0xe77d73:0xf2b36d),[0,2.55,0]);
  }

  const leisurePool = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2,5.2,.32,40),
    new THREE.MeshStandardMaterial({color:0x59b6c8,roughness:.22,metalness:.12}),
  );
  leisurePool.position.set(55,0.12,-40);
  leisurePool.receiveShadow=true;
  scene.add(leisurePool);
  addCollider(55,-40,5.8,5.8);

  for (const objective of layout.objectives) {
    const marker = new THREE.Group();
    marker.position.set(objective.x, 0.02, objective.z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(Math.min(objective.radius, 4), 0.08, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0xffd879, emissive: 0xc98e39, emissiveIntensity: 0.4 }),
    );
    ring.rotation.x = Math.PI / 2;
    marker.add(ring);
    const beacon = addBox(
      marker,
      new THREE.OctahedronGeometry(0.42),
      new THREE.MeshStandardMaterial({ color: 0xffedb0, emissive: 0xe5a840, emissiveIntensity: 0.55 }),
      [0, 1.5, 0],
    );
    beacon.userData.objectiveId = objective.id;
    scene.add(marker);
    objectives.push({ ...objective, marker, beacon });
  }

  return {
    colliders,
    doors,
    objectives,
    interactions,
    nearbyInteraction(position) {
      return interactions
        .map((interaction) => ({ interaction, distance: Math.hypot(position.x-interaction.x,position.z-interaction.z) }))
        .filter((entry)=>entry.distance<=entry.interaction.radius)
        .sort((a,b)=>a.distance-b.distance)[0]?.interaction || null;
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
