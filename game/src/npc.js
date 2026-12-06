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

import { awardXp } from './xp.js';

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
// M14-C: a THREE.Sprite always faces the camera, so the name reads
// correctly from every side. The old flat plane showed mirrored text
// when the player walked behind the NPC.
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
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  spr.scale.set(2.6, 0.57, 1);
  return spr;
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

// WISP: a small floating ghost for Hollowveil Ruined Spire. A
// translucent lavender sheet body with a wavy hem, a pale skull face,
// two hollow black eyes and a small dark mouth, plus a violet glow.
// It hovers instead of walking, so its patrol floats above the fog.
function buildWisp() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // Sheet body: a cone shell, wide at the hem, narrow at the head.
  const sheet = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 1.5, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xc9b8f5, roughness: 0.4, metalness: 0.1,
      transparent: true, opacity: 0.82, side: THREE.DoubleSide,
      emissive: 0x4a3a8a, emissiveIntensity: 0.35,
    })
  );
  sheet.position.y = 0.95;
  body.add(sheet);
  // Wavy hem: a short torus ring at the bottom of the sheet.
  const hem = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.07, 8, 20),
    glow(0xb388ff, 0.9)
  );
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.25;
  body.add(hem);
  // Skull face: a pale sphere flattened at the back, two hollow eyes.
  const head = new THREE.Group();
  head.position.y = 1.85;
  body.add(head);
  const skull = ball(0.34, std(0xe8e4f5, { roughness: 0.35 }), 18, 14);
  skull.scale.set(1, 1.1, 0.95);
  head.add(skull);
  for (const s of [-1, 1]) {
    const eye = ball(0.09, glow(0x12081e, 1), 10, 8);
    eye.position.set(s * 0.13, 0.05, 0.28);
    head.add(eye);
    // Violet glint inside the hollow eye.
    const glint = ball(0.035, glow(0xb388ff, 1), 8, 6);
    glint.position.set(s * 0.13, 0.05, 0.35);
    head.add(glint);
  }
  // Small dark mouth, an oval.
  const mouth = ball(0.08, glow(0x12081e, 1), 10, 8);
  mouth.scale.set(1, 1.4, 0.5);
  mouth.position.set(0, -0.16, 0.3);
  head.add(mouth);
  // Two little waving arms of sheet.
  for (const s of [-1, 1]) {
    const arm = cyl(0.05, 0.07, 0.45, std(0xc9b8f5, { roughness: 0.4, transparent: true, opacity: 0.8 }), 8);
    arm.position.set(s * 0.5, 1.15, 0.1);
    arm.rotation.z = s * 0.9;
    body.add(arm);
  }
  const glowLight = new THREE.PointLight(0xb388ff, 0.8, 8);
  glowLight.position.set(0, 1.4, 0);
  body.add(glowLight);
  const plate = nameplate('WISP', '#b388ff');
  plate.position.y = 2.7;
  g.add(plate);
  g.add(groundRing(0xb388ff));
  g.userData.tick = (t) => {
    // M15-C: bob base 0.55 to 0.45, with hover 0.7 to 0.35 above. The
    // skull top sat about 3.5 m over the ground, and with the camera
    // pitched down at a close target that put the head past the top
    // edge of the frame (see planet.js lookAtPoint). The ghost now
    // tops out near 3.2 m, head whole in frame from 3 m, hem still
    // about 0.8 m clear of the ground, so it still reads as floating.
    body.position.y = 0.45 + 0.18 * Math.sin(t * 1.3);
    head.rotation.y = 0.5 * Math.sin(t * 0.4 + 1);
    glowLight.intensity = 0.6 + 0.3 * Math.sin(t * 1.8);
  };
  return g;
}

// MIRA: a chibi anime character for the Astra Anime teaser. Big head,
// pink twin-tail hair, huge bright eyes, a small red and white dress
// and a sakura petal in one hand. Bright colours, no dark edges.
function buildMira() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // Dress: a short red cone with a white collar.
  const dress = cyl(0.22, 0.48, 0.85, std(0xe8455a, { roughness: 0.5 }), 16);
  dress.position.y = 0.55;
  body.add(dress);
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.05, 8, 20),
    glow(0xffffff, 1)
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.98;
  body.add(collar);
  // Little legs and shoes.
  for (const s of [-1, 1]) {
    const leg = cyl(0.06, 0.06, 0.25, std(0xffe8d6, { roughness: 0.5 }), 8);
    leg.position.set(s * 0.12, 0.12, 0);
    body.add(leg);
    const shoe = box(0.14, 0.08, 0.24, std(0xe8455a, { roughness: 0.4 }), 8);
    shoe.position.set(s * 0.12, 0.04, 0.05);
    body.add(shoe);
  }
  // Arms, one holding a pink sakura petal.
  for (const s of [-1, 1]) {
    const arm = cyl(0.05, 0.06, 0.4, std(0xffe8d6, { roughness: 0.5 }), 8);
    arm.position.set(s * 0.38, 0.8, 0.1);
    arm.rotation.z = s * 0.6;
    body.add(arm);
  }
  const petal = ball(0.12, glow(0xff8fb3, 1), 10, 8);
  petal.scale.set(1, 0.4, 1);
  petal.position.set(0.55, 0.62, 0.15);
  body.add(petal);
  // Head group: big chibi head, pink hair, twin tails, huge eyes.
  const head = new THREE.Group();
  head.position.y = 1.45;
  body.add(head);
  const face = ball(0.42, std(0xffe8d6, { roughness: 0.4 }), 20, 16);
  head.add(face);
  // Hair: a pink cap over the top plus two twin tails.
  const hair = ball(0.46, std(0xff6fa5, { roughness: 0.45 }), 18, 14);
  hair.position.set(0, 0.14, -0.06);
  hair.scale.set(1, 0.9, 1);
  head.add(hair);
  for (const s of [-1, 1]) {
    const tail = ball(0.2, std(0xff6fa5, { roughness: 0.45 }), 12, 10);
    tail.position.set(s * 0.5, 0.1, -0.15);
    tail.scale.set(0.7, 1.6, 0.7);
    tail.rotation.z = s * 0.35;
    head.add(tail);
    // Hair ribbon.
    const ribbon = box(0.16, 0.08, 0.06, glow(0xffc857, 1));
    ribbon.position.set(s * 0.44, 0.32, -0.05);
    ribbon.rotation.z = s * 0.4;
    head.add(ribbon);
  }
  // Huge anime eyes: white, iris, pupil, glint.
  for (const s of [-1, 1]) {
    const white = ball(0.11, glow(0xffffff, 1), 10, 8);
    white.position.set(s * 0.16, 0.02, 0.36);
    white.scale.set(1, 1.3, 0.5);
    head.add(white);
    const iris = ball(0.07, glow(0x7655d9, 1), 10, 8);
    iris.position.set(s * 0.16, 0.0, 0.44);
    iris.scale.set(1, 1.3, 0.4);
    head.add(iris);
    const pupil = ball(0.035, glow(0x10172b, 1), 8, 6);
    pupil.position.set(s * 0.16, 0.0, 0.49);
    head.add(pupil);
    const glint = ball(0.02, glow(0xffffff, 1), 8, 6);
    glint.position.set(s * 0.16 + 0.03, 0.05, 0.52);
    head.add(glint);
  }
  // Small smile.
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.015, 6, 16, Math.PI * 0.8),
    glow(0x8a4a3a, 1)
  );
  smile.position.set(0, -0.14, 0.4);
  smile.rotation.z = Math.PI + Math.PI * 0.1;
  head.add(smile);
  // Blush dots.
  for (const s of [-1, 1]) {
    const blush = ball(0.05, glow(0xff9ecb, 0.9), 8, 6);
    blush.position.set(s * 0.3, -0.08, 0.36);
    blush.scale.set(1, 0.6, 0.4);
    head.add(blush);
  }
  const plate = nameplate('MIRA', '#ff8fb3');
  plate.position.y = 2.5;
  g.add(plate);
  g.add(groundRing(0xff8fb3));
  g.userData.tick = (t) => {
    body.position.y = 0.05 * Math.sin(t * 2.0);
    head.rotation.y = 0.35 * Math.sin(t * 0.5);
    petal.rotation.y = t * 1.5;
  };
  return g;
}

export const NPC_BUILDERS = { zorp: buildZorp, pip: buildPip, wisp: buildWisp, mira: buildMira };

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
  wisp: {
    name: 'WISP',
    role: 'KEEPER OF THE RUINED SPIRE . HOLLOWVEIL',
    lines: [
      {
        topic: 'HOLLOWVEIL',
        text: 'Boo. Sorry, old habit. I keep the Ruined Spire. The fog never lifts here, and the tower still blinks a signal nobody can explain.',
      },
      {
        topic: 'THE FIRST GATE',
        text: 'The gate behind the fog is older than this planet. I watched it wake once, long ago. Scan it with F, then tell me what it showed you.',
      },
      {
        topic: 'THE SIGNAL TOWER',
        text: 'The Broken Signal Tower blinks in a pattern. Scan it and the pattern becomes a message. Bring it to me and I will trade you a piece of the old world.',
      },
      {
        topic: 'SPORE',
        text: 'Glow Spore grows in the fen pools. It is the only light down here that does not lie. Collect it with E, it spends well at the workshop.',
      },
      {
        topic: 'A WARNING',
        text: 'Do not stand under the broken columns when the fog turns green. The ground remembers falling. Walk, do not run, and keep your scanner ready.',
      },
    ],
  },
  mira: {
    name: 'MIRA',
    role: 'SAKURA GUIDE . ASTRA ANIME (COMING SOON)',
    lines: [
      {
        topic: 'ASTRA ANIME',
        text: 'Hi! I am MIRA, your guide to Astra Anime. Pagoda spires, falling sakura petals, a great sakura tree. The landing window opens in a future update, but I am already here waiting.',
      },
      {
        topic: 'PAGODA SPIRES',
        text: 'Five storeys of red roofs, one above the other, and every roof has a bell. When the wind comes through, all five bells ring at once. You will hear it from orbit.',
      },
      {
        topic: 'SAKURA GARDENS',
        text: 'The Great Sakura Tree drops pink petals all year. Catch one and keep it. Pilots say a petal from Astra brings luck on the next landing.',
      },
      {
        topic: 'WHEN IT OPENS',
        text: 'Finish the mission chain first. The gate woke for a reason, and Astra is part of that story. I will be standing under the torii gate when you arrive.',
      },
      {
        topic: 'A PROMISE',
        text: 'Bring me one Sprite Stardust when the route opens and I will trade you something no workshop sells. A guide keeps her promises, even a future one.',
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
  'hollow:spire': { kind: 'wisp', x: 0.0, z: 4.0, face: 2.6 },
};

// M14-A patrol loops: slow waypoint walks around each NPC home area.
// WISP floats instead of walking (hover handled in update).
export const NPC_PATROLS = {
  zorp: { speed: 0.6, hover: 0, points: [[4.5, 1.0], [9.0, -4.0], [3.0, -8.0], [-2.0, 2.0]] },
  pip: { speed: 0.6, hover: 0, points: [[-2.0, 0.0], [3.0, -5.0], [5.0, 3.0], [-5.0, 4.0]] },
  wisp: { speed: 0.8, hover: 0.35, points: [[0.0, 4.0], [-7.0, 0.0], [3.0, -3.0], [-2.0, 7.0]] },
  mira: { speed: 0, hover: 0, points: [[0.0, 0.0]] },
};

// M14-A side missions: one per talking NPC. check receives
// { discoveries: [ids], inventory: [{item}] } from the scanner.
// Reward is XP plus one real inventory item, granted on completion.
export const SIDE_MISSIONS = {
  zorp: {
    id: 'side-zorp', title: 'GATE GLYPH RUN',
    desc: 'Scan the Broken Signal Tower at Hollowveil Ruined Spire for ZORP.',
    check: (s) => s.discoveries.includes('hollow-tower'),
    progress: (s) => (s.discoveries.includes('hollow-tower') ? 1 : 0) + '/1',
    rewardXp: 150, rewardItem: 'Ring Shard',
  },
  pip: {
    id: 'side-pip', title: 'SUGAR RUSH',
    desc: 'Bring PIP 2 SUGAR items from Donutopia.',
    check: (s) => s.inventory.filter((it) => ['Frosting Shard', 'Cocoa Sample', 'Sprinkle Shard'].includes(it.item)).length >= 2,
    progress: (s) => Math.min(2, s.inventory.filter((it) => ['Frosting Shard', 'Cocoa Sample', 'Sprinkle Shard'].includes(it.item)).length) + '/2',
    rewardXp: 150, rewardItem: 'Holo Circuit',
  },
  wisp: {
    id: 'side-wisp', title: 'ECHO OF THE SPIRE',
    desc: 'Scan THE FIRST GATE, then report back to WISP.',
    check: (s) => s.discoveries.includes('first-gate'),
    progress: (s) => (s.discoveries.includes('first-gate') ? 1 : 0) + '/1',
    rewardXp: 150, rewardItem: 'Signal Fragment',
  },
};

// M14-A trades: give resource items, get a different resource item.
// Each offer can be used 3 times per save (anti-farm cap). Cost is
// spent through scanner.spendItems, the reward is a real inventory item.
export const NPC_TRADES = {
  zorp: [
    { id: 'zorp-t1', label: '2 TECH for 1 Signal Fragment', cost: { tech: 2 }, getItem: 'Signal Fragment' },
    { id: 'zorp-t2', label: '2 SUGAR for 1 Holo Circuit', cost: { sugar: 2 }, getItem: 'Holo Circuit' },
  ],
  pip: [
    { id: 'pip-t1', label: '2 SUGAR for 1 Ring Shard', cost: { sugar: 2 }, getItem: 'Ring Shard' },
    { id: 'pip-t2', label: '1 SPORE for 1 Sprinkle Shard', cost: { spore: 1 }, getItem: 'Sprinkle Shard' },
  ],
  wisp: [
    { id: 'wisp-t1', label: '2 SPORE for 1 Holo Leaf', cost: { spore: 2 }, getItem: 'Holo Leaf' },
    { id: 'wisp-t2', label: '1 TECH for 1 Glow Spore', cost: { tech: 1 }, getItem: 'Glow Spore' },
  ],
};

const TALK_RANGE = 3.5;

// Dialog controller: proximity prompt plus the panel. The game loop
// calls update every frame with the player feet position; the main
// key handler calls tryTalk on G. Opening, advancing and closing are
// all plain DOM, the same pattern as the workshop and log panels.
// M14-A: the NPC patrols a waypoint loop (frozen while talking),
// first talk pays +10 XP and lands in the Discovery Log, the panel
// has action buttons for one side mission and two trades per NPC,
// and every talk, trade and side mission step writes an event into
// the shared Discovery Log events list (bbh-events, same key and
// markup as the UFO events in ufo.js).
const NPC_STATE_KEY = 'bbh-npc-state';
const EVENTS_KEY = 'bbh-events';
const ITEM_RESOURCE = {
  'Ring Shard': 'tech', 'Holo Circuit': 'tech', 'Holo Leaf': 'tech',
  'Frosting Shard': 'sugar', 'Cocoa Sample': 'sugar', 'Sprinkle Shard': 'sugar',
  'Signal Fragment': 'spore', 'Glow Spore': 'spore',
};

function loadNpcState() {
  try {
    const v = JSON.parse(localStorage.getItem(NPC_STATE_KEY) || 'null');
    if (v && typeof v === 'object') {
      return {
        talked: Array.isArray(v.talked) ? v.talked : [],
        sideAccepted: Array.isArray(v.sideAccepted) ? v.sideAccepted : [],
        sideDone: Array.isArray(v.sideDone) ? v.sideDone : [],
        trades: (v.trades && typeof v.trades === 'object') ? v.trades : {},
      };
    }
  } catch (e) { /* corrupted save, start fresh */ }
  return { talked: [], sideAccepted: [], sideDone: [], trades: {} };
}

export function createNpcDialog(dom, hooks) {
  const hk = hooks || {};
  const npcState = loadNpcState();
  let mesh = null;
  let spot = null;
  let kind = null;
  let lineIdx = 0;
  let open = false;
  let near = false;
  let dist = Infinity;
  let groundHeight = () => 0;
  let patrol = null;
  let wpIdx = 0;
  let pauseT = 0;
  let moving = false;

  function saveNpcState() {
    try { localStorage.setItem(NPC_STATE_KEY, JSON.stringify(npcState)); } catch (e) { /* ignore */ }
  }

  function toast(text, k) {
    if (!dom.toasts) return;
    const el = document.createElement('div');
    el.className = 'scan-toast' + (k ? ' ' + k : '');
    el.textContent = text;
    dom.toasts.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 3000);
    setTimeout(() => el.remove(), 3800);
  }

  // Write one entry into the shared Discovery Log EVENTS list and
  // re-render the panel section, so a talk or trade survives a reload
  // and shows under EVENTS when the player presses L.
  function logEvent(name, desc) {
    let events = [];
    try {
      const v = JSON.parse(localStorage.getItem(EVENTS_KEY) || '[]');
      if (Array.isArray(v)) events = v;
    } catch (e) { events = []; }
    events.push({ id: 'event-npc-' + Date.now(), name, cat: 'NPC', desc, time: Date.now() });
    try { localStorage.setItem(EVENTS_KEY, JSON.stringify(events.slice(-20))); } catch (e) { /* ignore */ }
    if (dom.logEvents) {
      dom.logEvents.innerHTML = events.slice().sort((a, b) => b.time - a.time).map((e) =>
        '<div class="log-entry special">' +
        '<div class="log-name">' + e.name + '</div>' +
        '<div class="log-meta">DISCOVERY LOG . ' + e.cat + ' . ' + new Date(e.time).toLocaleTimeString() + '</div>' +
        '<div class="log-desc">' + e.desc + '</div></div>'
      ).join('');
    }
  }

  function scannerState() {
    if (!hk.scanner) return { discoveries: [], inventory: [] };
    return {
      discoveries: hk.scanner.getDiscoveries().map((d) => d.id),
      inventory: hk.scanner.getInventory(),
    };
  }
  function countResource(s, resKind) {
    let n = 0;
    for (const it of s.inventory) if (ITEM_RESOURCE[it.item] === resKind) n += 1;
    return n;
  }

  function render() {
    const d = NPC_DIALOGS[kind];
    if (!d) return;
    dom.name.textContent = d.name;
    dom.role.textContent = d.role;
    const line = d.lines[lineIdx];
    dom.topic.textContent = 'TOPIC ' + (lineIdx + 1) + '/' + d.lines.length + ' . ' + line.topic;
    dom.body.textContent = line.text;
    dom.next.textContent = lineIdx < d.lines.length - 1 ? 'NEXT (G)' : 'DONE (G)';
    renderActions();
  }

  // Action buttons under the dialog text: side mission accept or
  // complete, plus the two trades. Rebuilt on every render so the
  // labels always show live progress, affordability and uses left.
  function renderActions() {
    if (!dom.actions || !kind) return;
    const s = scannerState();
    const side = SIDE_MISSIONS[kind];
    const trades = NPC_TRADES[kind] || [];
    let html = '';
    if (side) {
      const accepted = npcState.sideAccepted.includes(side.id);
      const done = npcState.sideDone.includes(side.id);
      if (done) {
        html += '<div class="npc-action-done">SIDE MISSION DONE: ' + side.title + '</div>';
      } else if (accepted) {
        const ready = side.check(s);
        html += '<button class="npc-action" data-action="side-complete"' +
          (ready ? '' : ' disabled') + '>COMPLETE: ' + side.title +
          ' (' + side.progress(s) + ', +' + side.rewardXp + ' XP + ' + side.rewardItem + ')' +
          (ready ? '' : ' . NOT READY YET') + '</button>';
      } else {
        html += '<button class="npc-action" data-action="side-accept">SIDE MISSION: ' + side.title +
          ' . ' + side.desc + ' (+' + side.rewardXp + ' XP + ' + side.rewardItem + ')</button>';
      }
    }
    for (const tr of trades) {
      const used = npcState.trades[tr.id] || 0;
      const left = 3 - used;
      const afford = Object.keys(tr.cost).every((k) => countResource(s, k) >= tr.cost[k]);
      html += '<button class="npc-action" data-action="trade" data-trade="' + tr.id + '"' +
        (left <= 0 || !afford ? ' disabled' : '') + '>TRADE: ' + tr.label +
        ' (+20 XP)' + (left <= 0 ? ' . USED UP' : afford ? ' . ' + left + ' LEFT' : ' . NOT ENOUGH') + '</button>';
    }
    dom.actions.innerHTML = html;
    dom.actions.querySelectorAll('.npc-action').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        if (action === 'side-accept') acceptSide();
        else if (action === 'side-complete') completeSide();
        else if (action === 'trade') doTrade(btn.getAttribute('data-trade'));
      });
    });
  }

  function acceptSide() {
    const side = SIDE_MISSIONS[kind];
    if (!side || npcState.sideAccepted.includes(side.id)) return;
    npcState.sideAccepted.push(side.id);
    saveNpcState();
    logEvent('Side mission: ' + side.title, NPC_DIALOGS[kind].name + ' asked for help. ' + side.desc);
    toast('SIDE MISSION ACCEPTED: ' + side.title, 'cyan');
    if (dom.sound) dom.sound('mission');
    renderActions();
  }

  function completeSide() {
    const side = SIDE_MISSIONS[kind];
    if (!side || !npcState.sideAccepted.includes(side.id) || npcState.sideDone.includes(side.id)) return;
    const s = scannerState();
    if (!side.check(s)) {
      toast('Not ready yet: ' + side.title + ' (' + side.progress(s) + ').', 'gold');
      return;
    }
    npcState.sideDone.push(side.id);
    saveNpcState();
    awardXp(side.rewardXp, 'Side mission ' + side.title + ' complete', { toast: true });
    if (hk.scanner && hk.scanner.grantItem) hk.scanner.grantItem(side.rewardItem, 'reward-' + side.id);
    logEvent('Side mission complete: ' + side.title, NPC_DIALOGS[kind].name + ' paid +' + side.rewardXp + ' XP and 1 ' + side.rewardItem + '.');
    toast('SIDE MISSION COMPLETE: ' + side.title + ' . Reward: +1 ' + side.rewardItem, 'gold');
    if (dom.sound) dom.sound('mission');
    renderActions();
  }

  function doTrade(tradeId) {
    const trades = NPC_TRADES[kind] || [];
    const tr = trades.find((t) => t.id === tradeId);
    if (!tr) return;
    const used = npcState.trades[tr.id] || 0;
    if (used >= 3) {
      toast('That trade is used up.', 'gold');
      return;
    }
    const s = scannerState();
    if (!Object.keys(tr.cost).every((k) => countResource(s, k) >= tr.cost[k])) {
      toast('Not enough resources for that trade.', 'gold');
      return;
    }
    if (!hk.scanner || !hk.scanner.spendItems(tr.cost)) {
      toast('Could not spend resources for that trade.', 'gold');
      return;
    }
    if (hk.scanner.grantItem) hk.scanner.grantItem(tr.getItem, 'trade-' + tr.id);
    npcState.trades[tr.id] = used + 1;
    saveNpcState();
    awardXp(20, 'Trade with ' + NPC_DIALOGS[kind].name, { toast: true });
    logEvent('Trade with ' + NPC_DIALOGS[kind].name, 'Traded ' + tr.label + ' . +20 XP.');
    toast('TRADE DONE: +1 ' + tr.getItem, 'cyan');
    if (dom.sound) dom.sound('purchase');
    renderActions();
  }

  function setOpen(v) {
    open = !!v;
    dom.panel.classList.toggle('hidden', !open);
    if (open) {
      lineIdx = 0;
      render();
      if (dom.sound) dom.sound('dialog');
      // M14-A: first talk with an NPC pays +10 XP and lands in the log.
      if (!npcState.talked.includes(kind)) {
        npcState.talked.push(kind);
        saveNpcState();
        awardXp(10, 'First talk with ' + NPC_DIALOGS[kind].name, { toast: true });
        logEvent('Met ' + NPC_DIALOGS[kind].name, 'Talked with ' + NPC_DIALOGS[kind].name + ' (' + NPC_DIALOGS[kind].role + '). First talk: +10 XP.');
      }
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
  function setZone(planetId, zoneId, gh, scene) {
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
    patrol = null;
    wpIdx = 0;
    pauseT = 0;
    moving = false;
    groundHeight = typeof gh === 'function' ? gh : () => 0;
    if (dom.prompt) dom.prompt.classList.add('hidden');
    if (!spot) return null;
    mesh = NPC_BUILDERS[spot.kind]();
    mesh.position.set(spot.x, groundHeight(spot.x, spot.z), spot.z);
    mesh.rotation.y = spot.face;
    scene.add(mesh);
    // M14-A patrol: waypoint loop around the home area.
    const p = NPC_PATROLS[spot.kind];
    if (p && p.points.length > 1) {
      patrol = { speed: p.speed, hover: p.hover, points: p.points };
      wpIdx = 1;
      pauseT = 2.0;
    }
    return mesh;
  }
  function update(t, dt, playerFeet) {
    if (mesh && mesh.userData.tick) mesh.userData.tick(t, dt);
    // M14-A patrol: walk slowly to the next waypoint, pause and look
    // around, then walk on. Frozen while the dialog is open, so the
    // NPC never walks away mid-conversation.
    if (mesh && patrol && !open) {
      if (pauseT > 0) {
        pauseT -= dt;
        moving = false;
      } else {
        const wp = patrol.points[wpIdx];
        const dx = wp[0] - mesh.position.x;
        const dz = wp[1] - mesh.position.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d < 0.15) {
          wpIdx = (wpIdx + 1) % patrol.points.length;
          pauseT = 2.5;
          moving = false;
        } else {
          const step = Math.min(d, patrol.speed * dt);
          mesh.position.x += (dx / d) * step;
          mesh.position.z += (dz / d) * step;
          mesh.rotation.y = Math.atan2(dx, dz);
          moving = true;
        }
      }
      const gy = groundHeight(mesh.position.x, mesh.position.z);
      mesh.position.y = gy + patrol.hover;
    }
    if (!spot || !playerFeet) {
      near = false;
      return;
    }
    const px = mesh ? mesh.position.x : spot.x;
    const pz = mesh ? mesh.position.z : spot.z;
    const dx = playerFeet.x - px;
    const dz = playerFeet.z - pz;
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
    const side = kind ? SIDE_MISSIONS[kind] : null;
    const s = scannerState();
    return {
      npc: kind ? NPC_DIALOGS[kind].name : null,
      kind,
      spot: spot ? { x: spot.x, z: spot.z } : null,
      pos: mesh ? { x: Math.round(mesh.position.x * 100) / 100, z: Math.round(mesh.position.z * 100) / 100 } : null,
      near,
      dist: Math.round(dist * 100) / 100,
      open,
      line: open ? lineIdx + 1 : 0,
      lines: kind ? NPC_DIALOGS[kind].lines.length : 0,
      moving,
      waypoint: patrol ? wpIdx : null,
      side: side ? {
        id: side.id, accepted: npcState.sideAccepted.includes(side.id),
        done: npcState.sideDone.includes(side.id),
        progress: side.progress(s),
      } : null,
      trades: npcState.trades,
      talked: npcState.talked.slice(),
    };
  }

  dom.next.addEventListener('click', () => tryTalk());
  dom.close.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && open) setOpen(false);
  });

  return { setZone, update, tryTalk, isOpen, getStatus, logEvent };
}
