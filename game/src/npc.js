// npc.js - M12e interactive NPCs. Two talking residents, built from
// Three.js primitives, following the master board (part 4 NPC: a robed
// humanoid alien) and the moodboard Inhabitants row (green alien, white
// robot, old man, box head, hooded figure, cat person).
// - ZORP, a green alien in a hooded robe, stands in the Nexus Prime
//   Central Spaceport plaza and answers questions about the hub, the
//   FIRST GATE, resources and the workshop.
// - PIP, a round pink frosting chef, stands on the near bank of
//   Chocolate Harbor on Donutopia and talks about sugar, Sprinkle
//   Valley and the Nebula Sprite.
// Both idle (gentle bob, head turning, glowing orb pulse) and talk
// through one DOM dialog panel. Talk key is G, which no other system
// uses (WASD move, F scanner, E collect, L log, T return, B workshop,
// Tab map). NPC code never touches mission, scan, collect, planet,
// flight or workshop logic. No em dashes anywhere.

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.65, metalness: 0.15 }, opts || {}));
}
function glow(color, opacity) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? 0.95 : opacity });
}
function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}
function cyl(rt, rb, h, mat, seg) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
}
function ball(r, mat, w, h) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, w || 16, h || 12), mat);
}

// Floating nameplate above the NPC head, canvas texture, no network.
function nameplate(text, fg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10, 16, 32, 0.85)';
  g.fillRect(0, 0, 512, 112);
  g.strokeStyle = fg || '#55d9e8';
  g.lineWidth = 5;
  g.strokeRect(5, 5, 502, 102);
  g.fillStyle = fg || '#55d9e8';
  g.font = 'bold 56px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 60);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.57),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
  );
  return m;
}

// Glowing ring on the ground under the NPC, so the player can spot
// the talkable resident from across the plaza.
function groundRing(color) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.05, 36),
    glow(color, 0.8)
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  return ring;
}

// ZORP: green alien in a hooded robe, master board part 4 NPC.
// Robe cone, hood over a green head, two glowing cyan eyes, gold
// belt, and a staff topped with a pulsing cyan orb.
function buildZorp() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // Robe: wide at the hem, narrow at the shoulders.
  const robe = cyl(0.34, 0.62, 1.5, std(0x4a3f6b, { roughness: 0.8 }), 16);
  robe.position.y = 0.75;
  body.add(robe);
  // Robe hem trim and gold belt.
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 8, 24), glow(0xffc857, 0.9));
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.08;
  body.add(hem);
  const belt = cyl(0.42, 0.44, 0.12, std(0xffc857, { roughness: 0.35, metalness: 0.6 }), 16);
  belt.position.y = 1.05;
  body.add(belt);
  // Shoulders: a short wide cape ring over the robe top.
  const cape = cyl(0.46, 0.38, 0.35, std(0x372e52, { roughness: 0.8 }), 16);
  cape.position.y = 1.55;
  body.add(cape);
  // Head group, so the idle tick can turn it without moving the robe.
  const head = new THREE.Group();
  head.position.y = 1.85;
  body.add(head);
  const skull = ball(0.3, std(0x7fb069, { roughness: 0.5 }), 18, 14);
  skull.scale.y = 1.2;
  head.add(skull);
  // Hood: a cone shell open at the face, sitting over the skull.
  const hood = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.85, 16, 1, true),
    std(0x4a3f6b, { roughness: 0.8, side: THREE.DoubleSide })
  );
  hood.position.y = 0.18;
  head.add(hood);
  // Two big glowing eyes.
  for (const s of [-1, 1]) {
    const eye = ball(0.075, glow(0x55d9e8, 1), 10, 8);
    eye.position.set(s * 0.12, 0.03, 0.26);
    head.add(eye);
    const pupil = ball(0.035, glow(0x10172b, 1), 8, 6);
    pupil.position.set(s * 0.12, 0.03, 0.32);
    head.add(pupil);
  }
  // Thin arms folded out of the robe sleeves, holding the staff.
  for (const s of [-1, 1]) {
    const arm = cyl(0.05, 0.06, 0.55, std(0x7fb069, { roughness: 0.5 }), 8);
    arm.position.set(s * 0.32, 1.15, 0.18);
    arm.rotation.z = s * 0.5;
    arm.rotation.x = -0.4;
    body.add(arm);
  }
  // Staff in the right hand, with a pulsing orb on top.
  const staff = cyl(0.035, 0.045, 1.9, std(0x8a6a3a, { roughness: 0.5, metalness: 0.4 }), 8);
  staff.position.set(0.55, 0.95, 0.2);
  body.add(staff);
  const orb = ball(0.14, glow(0x55d9e8, 1), 12, 10);
  orb.position.set(0.55, 2.0, 0.2);
  body.add(orb);
  const orbLight = new THREE.PointLight(0x55d9e8, 0.7, 9);
  orbLight.position.set(0.55, 2.0, 0.2);
  body.add(orbLight);
  // Nameplate and ground ring.
  const plate = nameplate('ZORP', '#55d9e8');
  plate.position.y = 2.75;
  g.add(plate);
  g.add(groundRing(0x55d9e8));
  g.userData.tick = (t) => {
    body.position.y = 0.05 * Math.sin(t * 1.6);
    head.rotation.y = 0.45 * Math.sin(t * 0.45);
    orb.material.opacity = 0.65 + 0.35 * Math.sin(t * 2.2);
    orbLight.intensity = 0.5 + 0.3 * Math.sin(t * 2.2);
  };
  return g;
}

// PIP: round pink frosting chef for Donutopia. A squat sphere body
// with frosting drips, a tall white chef hat, big eyes and a smile,
// holding a sprinkle scoop. Chosen from the moodboard Inhabitants row
// as the friendliest face for a food world.
function buildPip() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // Round frosting body.
  const torso = ball(0.62, std(0xff9ecb, { roughness: 0.35 }), 20, 16);
  torso.position.y = 0.72;
  torso.scale.y = 1.05;
  body.add(torso);
  // Chocolate drizzle cap on top of the body.
  const drizzle = ball(0.5, std(0x6b3a1e, { roughness: 0.4 }), 18, 12);
  drizzle.position.y = 1.05;
  drizzle.scale.set(1, 0.45, 1);
  body.add(drizzle);
  // Sprinkle dots on the body.
  const sprinkleCols = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4d96ff, 0xffffff];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const s = box(0.16, 0.05, 0.05, glow(sprinkleCols[i % sprinkleCols.length], 1));
    s.position.set(Math.cos(a) * 0.5, 0.75 + (i % 3) * 0.22, Math.sin(a) * 0.5);
    s.rotation.y = -a;
    s.rotation.z = 0.5;
    body.add(s);
  }
  // Head group: face on the front of the body, hat above.
  const head = new THREE.Group();
  head.position.y = 1.35;
  body.add(head);
  const face = ball(0.42, std(0xffd9ec, { roughness: 0.4 }), 18, 14);
  head.add(face);
  for (const s of [-1, 1]) {
    const eye = ball(0.09, glow(0x2a1a2e, 1), 10, 8);
    eye.position.set(s * 0.16, 0.08, 0.36);
    head.add(eye);
    const glint = ball(0.035, glow(0xffffff, 1), 8, 6);
    glint.position.set(s * 0.16 + 0.03, 0.12, 0.43);
    head.add(glint);
  }
  // Smile: a thin dark torus arc.
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.02, 6, 16, Math.PI * 0.8),
    glow(0x2a1a2e, 1)
  );
  smile.position.set(0, -0.08, 0.38);
  smile.rotation.z = Math.PI + Math.PI * 0.1;
  head.add(smile);
  // Chef hat: white band plus a puffy top.
  const band = cyl(0.34, 0.36, 0.22, std(0xf4f5fa, { roughness: 0.6 }), 16);
  band.position.y = 0.42;
  head.add(band);
  const puff = ball(0.38, std(0xf4f5fa, { roughness: 0.6 }), 16, 12);
  puff.position.y = 0.68;
  puff.scale.y = 0.75;
  head.add(puff);
  // Short arms, one holding a sprinkle scoop.
  for (const s of [-1, 1]) {
    const arm = cyl(0.06, 0.07, 0.4, std(0xff9ecb, { roughness: 0.35 }), 8);
    arm.position.set(s * 0.6, 0.75, 0.15);
    arm.rotation.z = s * 0.7;
    body.add(arm);
  }
  const scoop = cyl(0.16, 0.1, 0.12, std(0xffd166, { roughness: 0.4, metalness: 0.4 }), 12);
  scoop.position.set(0.72, 0.55, 0.2);
  body.add(scoop);
  const plate = nameplate('PIP', '#ff9ecb');
  plate.position.y = 2.5;
  g.add(plate);
  g.add(groundRing(0xff9ecb));
  g.userData.tick = (t) => {
    body.position.y = 0.07 * Math.sin(t * 1.9 + 1);
    head.rotation.y = 0.4 * Math.sin(t * 0.5 + 2);
    puff.scale.y = 0.75 + 0.05 * Math.sin(t * 1.9 + 1);
  };
  return g;
}

export const NPC_BUILDERS = { zorp: buildZorp, pip: buildPip };

// Dialog lines. Each line has a topic and one short useful paragraph.
// No line is longer than a panel can show, and every line answers a
// real question: where am I, what is the FIRST GATE, where do
// resources come from, what do I do next.
export const NPC_DIALOGS = {
  zorp: {
    name: 'ZORP',
    role: 'NEXUS GUIDE . CENTRAL SPACEPORT',
    lines: [
      {
        topic: 'NEXUS PRIME',
        text: 'Welcome to Nexus Prime, traveler. This Central Spaceport is the hub of the whole Blackhole Universe. Ships from a dozen worlds dock at these pads every day, and every route worth flying starts here.',
      },
      {
        topic: 'GRAND DEPARTURE RING',
        text: 'The big ring behind me is the Grand Departure Ring. Scan it with F and your first mission, FIRST LIGHT, is done. It is the landmark every pilot uses to find their way home.',
      },
      {
        topic: 'THE FIRST GATE',
        text: 'You asked about the old symbol? Artifacts carved with the same mark turn up on many planets. Hollowveil holds the oldest clues, but its coordinates only open after you visit Donutopia.',
      },
      {
        topic: 'RESOURCES AND WORKSHOP',
        text: 'TECH comes from Nexus machines, SUGAR from Donutopia, SPORE from Hollowveil. Take them to the Workshop, press B, and spend them on suit and ship upgrades. The Market and the Research Lab share one counter.',
      },
      {
        topic: 'WHERE NEXT',
        text: 'Your mission is listed top right. Scan 3 anomalies here, then press T to return to your ship and Tab in flight to open the Galaxy Map. Oxygen refills here every time you land.',
      },
    ],
  },
  pip: {
    name: 'PIP',
    role: 'CHOCOLATE HARBOR COOK . DONUTOPIA',
    lines: [
      {
        topic: 'DONUTOPIA',
        text: 'Welcome to Chocolate Harbor! The river is real chocolate, but do not drink it all, the wafer boats need it to float.',
      },
      {
        topic: 'SUGAR',
        text: 'Sugar crystals grow on the pink hills. Collect them with E. They buy the best suit upgrades back on Nexus Prime, so fill your pockets.',
      },
      {
        topic: 'SPRINKLE VALLEY',
        text: 'Sprinkle Valley is the other landing zone here. The Nebula Sprite floats there. Scan it with F, it is the rarest creature on this world.',
      },
      {
        topic: 'A LOCAL SECRET',
        text: 'The donut arch over the river is the oldest thing here. Walk under it and look up. Then press T when you are ready to fly on.',
      },
    ],
  },
};

// Where each NPC stands. Nexus spawn is (0, 8) facing the ring, so
// ZORP stands ahead and to the right at (4.5, 1), in clear view and
// clear of the guide strips, crates and the existing alien figures.
// Donutopia spawn is (-6, 4) facing the river, so PIP stands on the
// near bank at (-2, 0), clear of the river line, docks and kiosks.
export const NPC_SPOTS = {
  'nexus:central': { kind: 'zorp', x: 4.5, z: 1.0, face: -0.57 },
  'donut:harbor': { kind: 'pip', x: -2.0, z: 0.0, face: -0.79 },
};

const TALK_RANGE = 3.5;

// Dialog controller: proximity prompt plus the panel. The game loop
// calls update every frame with the player feet position; the main
// key handler calls tryTalk on G. Opening, advancing and closing are
// all plain DOM, the same pattern as the workshop and log panels.
export function createNpcDialog(dom) {
  let mesh = null;
  let spot = null;
  let kind = null;
  let lineIdx = 0;
  let open = false;
  let near = false;
  let dist = Infinity;

  function render() {
    const d = NPC_DIALOGS[kind];
    if (!d) return;
    dom.name.textContent = d.name;
    dom.role.textContent = d.role;
    const line = d.lines[lineIdx];
    dom.topic.textContent = 'TOPIC ' + (lineIdx + 1) + '/' + d.lines.length + ' . ' + line.topic;
    dom.body.textContent = line.text;
    dom.next.textContent = lineIdx < d.lines.length - 1 ? 'NEXT (G)' : 'DONE (G)';
  }
  function setOpen(v) {
    open = !!v;
    dom.panel.classList.toggle('hidden', !open);
    if (open) {
      lineIdx = 0;
      render();
      if (dom.sound) dom.sound('dialog');
    }
    if (dom.hint) dom.hint.style.visibility = open ? 'hidden' : '';
  }
  function isOpen() { return open; }
  function tryTalk() {
    if (open) {
      const d = NPC_DIALOGS[kind];
      if (lineIdx < d.lines.length - 1) {
        lineIdx += 1;
        render();
        if (dom.sound) dom.sound('dialog');
      } else {
        setOpen(false);
      }
      return true;
    }
    if (near && kind) {
      setOpen(true);
      return true;
    }
    return false;
  }
  // Called by the planet view when a zone loads. groundHeight places
  // the mesh on the visible surface; scene owns the mesh until the
  // next setZone call removes it.
  function setZone(planetId, zoneId, groundHeight, scene) {
    if (mesh) {
      scene.remove(mesh);
      mesh.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
        }
      });
      mesh = null;
    }
    setOpen(false);
    spot = NPC_SPOTS[planetId + ':' + zoneId] || null;
    kind = spot ? spot.kind : null;
    near = false;
    dist = Infinity;
    if (dom.prompt) dom.prompt.classList.add('hidden');
    if (!spot) return null;
    mesh = NPC_BUILDERS[spot.kind]();
    mesh.position.set(spot.x, groundHeight(spot.x, spot.z), spot.z);
    mesh.rotation.y = spot.face;
    scene.add(mesh);
    return mesh;
  }
  function update(t, dt, playerFeet) {
    if (mesh && mesh.userData.tick) mesh.userData.tick(t, dt);
    if (!spot || !playerFeet) {
      near = false;
      return;
    }
    const dx = playerFeet.x - spot.x;
    const dz = playerFeet.z - spot.z;
    dist = Math.sqrt(dx * dx + dz * dz);
    near = dist <= TALK_RANGE;
    if (dom.prompt) {
      if (near && !open) {
        dom.prompt.classList.remove('hidden');
        if (dom.promptName) dom.promptName.textContent = NPC_DIALOGS[kind].name;
      } else {
        dom.prompt.classList.add('hidden');
      }
    }
  }
  function getStatus() {
    return {
      npc: kind ? NPC_DIALOGS[kind].name : null,
      kind,
      spot: spot ? { x: spot.x, z: spot.z } : null,
      near,
      dist: Math.round(dist * 100) / 100,
      open,
      line: open ? lineIdx + 1 : 0,
      lines: kind ? NPC_DIALOGS[kind].lines.length : 0,
    };
  }

  dom.next.addEventListener('click', () => tryTalk());
  dom.close.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && open) setOpen(false);
  });

  return { setZone, update, tryTalk, isOpen, getStatus };
}
