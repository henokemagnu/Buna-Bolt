import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRunnerRig } from './models';
import {
  clampWardrobeHeadLabelPosition,
  getEquippedOutfitId,
  getOutfitDefinition,
  getRunnerOutfits,
  hasAlternateOutfitsUnlocked,
  isOutfitUnlocked,
  OUTFIT_2_COST_REKEBOTS,
  OUTFIT_3_COST_REKEBOTS,
  VALID_RUNNER_IDS,
} from './outfits';
import {
  clearOutfitThumbnailCache,
  getOutfitThumbnailCacheSize,
  getOutfitThumbnailDataUrl,
  OUTFIT_THUMBNAIL_SIZE,
  prewarmOutfitThumbnails,
} from './outfitThumbnails';
import { RUNNER_CHARACTERS } from './types';
import type { WorldTextures } from './textures';
import {
  clearAllLocalProgressAndCaches,
  createDefaultProfile,
  equipRunnerOutfit,
  sanitizeProfilePayload,
  unlockRunnerOutfit,
} from '../services/progression';
import {
  createServerDefaultProfile,
  sanitizeServerProfile,
} from '../../server/store';

function makeStubTexture(isColor = false): THREE.CanvasTexture {
  const tex = new THREE.DataTexture(new Uint8Array([220, 210, 190, 255]), 1, 1);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex as unknown as THREE.CanvasTexture;
}

function makeStubWorldTextures(): WorldTextures {
  const c = makeStubTexture(true);
  const d = makeStubTexture(false);
  return {
    contactShadowMap: d,
    tibebMap: c,
    royalTibebMap: c,
    kemisTibebMap: c,
    shemmaMap: c,
    abebeLinenMap: c,
    abebeChestBibMap: c,
    abebeChestBibBump: d,
    abebeChestBibMetal: d,
    abebeCuffMap: c,
    abebeCuffBump: d,
    abebeCuffMetal: d,
    abebeWatchDialMap: c,
    shoeTreadMap: c,
    shoeTreadBump: d,
    abebeShoeLeatherMap: c,
    abebeShoeLeatherBump: d,
    abebeShoeSuedeMap: c,
    abebeShoeTibebMap: c,
    abebeShoeEyestayMap: c,
    abebeShoeToePerfMap: c,
    abebeShoeTongueMap: c,
    abebeShoeFlagTabMap: c,
    abebeShoeSoleMap: c,
    abebeShoeSoleBump: d,
    abebeStreetFleeceMap: c,
    abebeStreetFleeceBump: d,
    abebeStreetTibebMap: c,
    abebeStreetTibebBump: d,
    abebeStreetShoeLeatherMap: c,
    abebeStreetShoeTongueMap: c,
    abebeStreetShoeSoleMap: c,
    abebePlumLinenMap: c,
    abebePlumLinenBump: d,
    abebePlumTibebMap: c,
    abebePlumTibebBump: d,
    abebePlumStoleMap: c,
    abebePlumShoeLeatherMap: c,
    abebePlumShoeSuedeMap: c,
    abebePlumShoeTongueMap: c,
    abebePlumShoeSoleMap: c,
    sefedPowerUpMap: c,
    sefedPowerUpBump: d,
  } as unknown as WorldTextures;
}

test('Outfit catalog defines 3 outfits per runner with 0 / 30 / 80 Rekebots pricing', () => {
  assert.equal(OUTFIT_2_COST_REKEBOTS, 30);
  assert.equal(OUTFIT_3_COST_REKEBOTS, 80);

  for (const runnerId of VALID_RUNNER_IDS) {
    const outfits = getRunnerOutfits(runnerId);
    assert.equal(outfits.length, 3, `${runnerId} must have 3 outfits`);
    assert.equal(outfits[0].id, 'default');
    assert.equal(outfits[0].costRekebots, 0);
    assert.equal(outfits[0].accessories.length, 0);

    assert.equal(outfits[1].id, 'outfit_2');
    assert.equal(outfits[1].costRekebots, 30);
    assert.ok(outfits[1].accessories.length > 0, `${runnerId} outfit_2 should include rig accessories`);

    assert.equal(outfits[2].id, 'outfit_3');
    assert.equal(outfits[2].costRekebots, 80);
    assert.ok(outfits[2].accessories.length > 0, `${runnerId} outfit_3 should include rig accessories`);
  }

  const abebeStreetwear = getOutfitDefinition('abebe', 'outfit_2');
  assert.equal(abebeStreetwear.name, 'Tibeb Streetwear');
  assert.equal(abebeStreetwear.costRekebots, 30);
  assert.ok(abebeStreetwear.accessories.includes('tibeb_streetwear'));

  const abebeRoyalPlum = getOutfitDefinition('abebe', 'outfit_3');
  assert.equal(abebeRoyalPlum.name, 'Royal Plum');
  assert.equal(abebeRoyalPlum.costRekebots, 80);
  assert.ok(abebeRoyalPlum.accessories.includes('royal_plum_stole'));
});

test('unlockRunnerOutfit enforces character unlock, Rekebot cost, and double-tap protection', () => {
  let profile = createDefaultProfile('local_test', 'Test Runner');
  profile.totalRekebots = 200;

  // Cannot unlock or equip an outfit for a locked character ('selam' starts locked)
  const lockedCharUnlock = unlockRunnerOutfit(profile, 'selam', 'outfit_2');
  assert.equal(lockedCharUnlock.success, false);
  assert.equal(lockedCharUnlock.updatedProfile.totalRekebots, 200);
  assert.equal(isOutfitUnlocked(lockedCharUnlock.updatedProfile, 'selam', 'outfit_2'), false);

  const lockedCharEquip = equipRunnerOutfit(profile, 'selam', 'default');
  assert.equal(lockedCharEquip.success, false);

  // Unlock outfit_2 on unlocked Abebe (costs 30 Rekebots)
  const firstUnlock = unlockRunnerOutfit(profile, 'abebe', 'outfit_2');
  assert.equal(firstUnlock.success, true);
  assert.equal(firstUnlock.cost, 30);
  profile = firstUnlock.updatedProfile;
  assert.equal(profile.totalRekebots, 170);
  assert.equal(isOutfitUnlocked(profile, 'abebe', 'outfit_2'), true);
  assert.equal(getEquippedOutfitId(profile, 'abebe'), 'outfit_2');
  assert.equal(hasAlternateOutfitsUnlocked(profile), true);

  // Duplicate / double-tap unlock attempt must fail and never deduct Rekebots twice
  const duplicateUnlock = unlockRunnerOutfit(profile, 'abebe', 'outfit_2');
  assert.equal(duplicateUnlock.success, false);
  assert.equal(duplicateUnlock.updatedProfile.totalRekebots, 170);

  // Equip back to default, then re-equip outfit_2 without charging
  const equipDefault = equipRunnerOutfit(profile, 'abebe', 'default');
  assert.equal(equipDefault.success, true);
  profile = equipDefault.updatedProfile;
  assert.equal(getEquippedOutfitId(profile, 'abebe'), 'default');
  assert.equal(profile.totalRekebots, 170);

  const equipAlt = equipRunnerOutfit(profile, 'abebe', 'outfit_2');
  assert.equal(equipAlt.success, true);
  profile = equipAlt.updatedProfile;
  assert.equal(getEquippedOutfitId(profile, 'abebe'), 'outfit_2');

  // Cannot equip unowned outfit_3
  const equipLocked = equipRunnerOutfit(profile, 'abebe', 'outfit_3');
  assert.equal(equipLocked.success, false);
  assert.equal(getEquippedOutfitId(profile, 'abebe'), 'outfit_2');

  // Insufficient Rekebots for outfit_3 (cost 80) blocks purchase cleanly
  profile.totalRekebots = 79;
  const insufficient = unlockRunnerOutfit(profile, 'abebe', 'outfit_3');
  assert.equal(insufficient.success, false);
  assert.equal(insufficient.cost, 80);
  assert.equal(insufficient.updatedProfile.totalRekebots, 79);
  assert.equal(isOutfitUnlocked(insufficient.updatedProfile, 'abebe', 'outfit_3'), false);

  // Exact 80 Rekebots succeeds and leaves 0
  profile.totalRekebots = 80;
  const exactUnlock = unlockRunnerOutfit(profile, 'abebe', 'outfit_3');
  assert.equal(exactUnlock.success, true);
  assert.equal(exactUnlock.updatedProfile.totalRekebots, 0);
  assert.equal(getEquippedOutfitId(exactUnlock.updatedProfile, 'abebe'), 'outfit_3');
});

test('Client and server sanitization & Reset All Progress normalize and revert outfits cleanly', () => {
  const dirtyClient = sanitizeProfilePayload({
    ...createDefaultProfile('local_test', 'Test Runner'),
    unlockedOutfits: {
      abebe: ['outfit_2', 'bogus_outfit' as unknown as 'default'],
      selam: [],
      dawit: ['outfit_3'],
    },
    equippedOutfits: {
      abebe: 'outfit_3', // Locked! Must fall back to 'default'
      selam: 'outfit_2', // Locked!
      dawit: 'outfit_3', // Unlocked -> kept!
    },
  });

  assert.deepEqual(dirtyClient.unlockedOutfits?.abebe, ['default', 'outfit_2']);
  assert.equal(dirtyClient.equippedOutfits?.abebe, 'default');
  assert.equal(dirtyClient.equippedOutfits?.selam, 'default');
  assert.equal(dirtyClient.equippedOutfits?.dawit, 'outfit_3');

  const dirtyServer = sanitizeServerProfile('tg_123', 'Server Runner', {
    unlockedOutfits: {
      abebe: ['outfit_2'],
      selam: [],
      dawit: [],
    },
    equippedOutfits: {
      abebe: 'outfit_2',
      selam: 'outfit_3',
      dawit: 'default',
    },
  });
  assert.deepEqual(dirtyServer.unlockedOutfits?.abebe, ['default', 'outfit_2']);
  assert.equal(dirtyServer.equippedOutfits?.abebe, 'outfit_2');
  assert.equal(dirtyServer.equippedOutfits?.selam, 'default');

  const resetClient = clearAllLocalProgressAndCaches();
  assert.equal(hasAlternateOutfitsUnlocked(resetClient), false);
  assert.equal(getEquippedOutfitId(resetClient, 'abebe'), 'default');

  const resetServer = createServerDefaultProfile('tg_123', 'Server Runner');
  assert.equal(hasAlternateOutfitsUnlocked(resetServer), false);
  assert.equal(getEquippedOutfitId(resetServer, 'abebe'), 'default');
});

test('All 9 character-outfit 3D rigs build cleanly, preserve sole/IK anchors, and mount outfit accessories', () => {
  const textures = makeStubWorldTextures();

  for (const char of RUNNER_CHARACTERS) {
    const outfits = getRunnerOutfits(char.id);
    for (const outfit of outfits) {
      const rig = createRunnerRig(char, textures, outfit.id);
      rig.root.updateMatrixWorld(true);

      assert.equal(rig.outfitId, outfit.id);
      assert.ok(
        Number.isFinite(rig.headTopLocalY) && rig.headTopLocalY >= 0.42 && rig.headTopLocalY <= 0.7,
        `${char.id}/${outfit.id} headTopLocalY (${rig.headTopLocalY}) should tightly bound head/hat top`,
      );
      assert.equal(rig.leftLegRig.soleBottomOffset, -0.118);
      assert.equal(rig.rightLegRig.soleBottomOffset, -0.118);
      assert.equal(rig.leftLegRig.ballLocalZ, 0.102);
      assert.equal(rig.rightLegRig.ballLocalZ, 0.102);
      assert.ok(rig.palmBeanCluster.parent === rig.rightWrist, `${char.id}/${outfit.id} palmBeanCluster must stay on rightWrist`);
      assert.ok(rig.pocketAnchor.parent === rig.hips, `${char.id}/${outfit.id} pocketAnchor must stay on hips`);
      assert.ok(rig.nitroOutlineMeshes.length > 0, `${char.id}/${outfit.id} must retain nitro outline meshes`);

      // Verify Abebe sneaker sole box remains strictly grounded at -0.118 across outfits
      if (char.id === 'abebe') {
        const invAnkle = new THREE.Matrix4().copy(rig.leftLegRig.ankle.matrixWorld).invert();
        const shoeBox = new THREE.Box3();
        rig.leftLegRig.midsoleGroup.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          obj.geometry.computeBoundingBox();
          const bb = obj.geometry.boundingBox;
          if (!bb) return;
          const toAnkle = new THREE.Matrix4().multiplyMatrices(invAnkle, obj.matrixWorld);
          shoeBox.union(bb.clone().applyMatrix4(toAnkle));
        });
        assert.ok(
          Math.abs(shoeBox.min.y - -0.118) <= 0.003,
          `Abebe ${outfit.id} sole min.y (${shoeBox.min.y.toFixed(4)}) drifted from -0.118`,
        );
      }

      // Check outfit accessory objects match definition
      let accessoryCount = 0;
      rig.root.traverse((obj) => {
        if (obj.name.startsWith('outfit_acc_')) accessoryCount++;
      });
      if (outfit.id === 'default') {
        assert.equal(accessoryCount, 0, `${char.id} default outfit should have 0 extra outfit accessories`);
      } else {
        assert.ok(accessoryCount > 0, `${char.id} ${outfit.id} should attach outfit accessories`);
      }

      // Verify getOutfitDefinition falls back cleanly
      assert.equal(getOutfitDefinition(char.id, outfit.id).id, outfit.id);
    }
  }
});

test('Abebe Tibeb Streetwear outfit mounts hoodie, hood down, matching cuffs, chest band, and cargo pockets', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe');
  assert.ok(abebeChar);

  const rig = createRunnerRig(abebeChar, textures, 'outfit_2');
  const names = new Set<string>();
  let cuffCount = 0;
  let cargoPocketCount = 0;
  rig.root.traverse((obj) => {
    if (obj.name) names.add(obj.name);
    if (obj.name === 'outfit_acc_street_cuffs') cuffCount++;
    if (obj.name === 'outfit_acc_street_cargo_pockets') cargoPocketCount++;
  });

  assert.equal(rig.tunicSkirtPivot, null, 'Streetwear outfit should replace traditional tunic skirt');
  assert.ok(names.has('outfit_acc_street_hood'), 'Hood worn down group should exist');
  assert.ok(names.has('outfit_acc_street_placket'), 'Front zipper tibeb placket should exist');
  assert.ok(names.has('outfit_acc_street_tee_tibeb'), 'Inner tee chest tibeb band should exist');
  assert.ok(names.has('outfit_acc_street_hem_tibeb'), 'Hoodie bottom hem tibeb should exist');
  assert.equal(cuffCount, 2, 'Matching full-length sleeves should have 2 tibeb wrist cuffs');
  assert.equal(cargoPocketCount, 2, 'Both cargo trouser legs should have thigh cargo pockets');
});

test('Abebe Royal Plum outfit mounts mandarin collar Henley, chest band, cuffs, belt loops, one-shoulder stole, and cuffed trousers', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe');
  assert.ok(abebeChar);

  const rig = createRunnerRig(abebeChar, textures, 'outfit_3');
  const names = new Set<string>();
  let sleeveCuffCount = 0;
  let ankleCuffCount = 0;
  rig.root.traverse((obj) => {
    if (obj.name) names.add(obj.name);
    if (obj.name === 'outfit_acc_plum_cuffs') sleeveCuffCount++;
    if (obj.name === 'outfit_acc_plum_ankle_cuffs') ankleCuffCount++;
  });

  assert.equal(rig.tunicSkirtPivot, null, 'Royal Plum outfit should use tailored trousers rather than tunic skirt');
  assert.ok(rig.netelaTailPivot !== null, 'One-shoulder draped stole should mount damped trailing tail pivot');
  assert.ok(names.has('outfit_acc_plum_collar'), 'Mandarin collar group should exist');
  assert.ok(names.has('outfit_acc_plum_placket'), 'Buttoned Henley tibeb placket should exist');
  assert.ok(names.has('outfit_acc_plum_chest_band'), 'Horizontal chest pocket tibeb band should exist');
  assert.ok(names.has('outfit_acc_plum_belt_loops'), 'Tibeb belt loops group should exist');
  assert.ok(names.has('outfit_acc_plum_stole'), 'One-shoulder draped tibeb stole should exist');
  assert.equal(sleeveCuffCount, 2, 'Short sleeves should have 2 turned-up tibeb cuffs');
  assert.equal(ankleCuffCount, 2, 'Both trouser legs should have tailored ankle cuffs');
  assert.ok(rig.pocketAnchor.parent === rig.hips, 'Pocket anchor must remain aligned on hips');
  assert.ok(rig.palmBeanCluster.parent === rig.rightWrist, 'Coffee bean cluster must remain on right wrist');
});

test('clampWardrobeHeadLabelPosition prevents clipping under top ME bar and keeps label clear of vertical outfit rail', () => {
  const bounds = {
    stageLeft: 12,
    stageTop: 120,
    stageWidth: 366,
    stageHeight: 420,
    labelWidth: 140,
    labelHeight: 30,
  };

  // Projected point too high (would clip under top ME bar) clamps cleanly below stage top
  const clippedTop = clampWardrobeHeadLabelPosition(195, 40, bounds);
  assert.equal(clippedTop.y, 36); // labelHeight (30) + 6px margin -> top edge >= 6px inside stage
  assert.equal(clippedTop.x, 183);

  // Projected point pushed far right clamps clear of the 64px right vertical outfit rail
  const clippedRight = clampWardrobeHeadLabelPosition(420, 260, bounds);
  assert.equal(clippedRight.x, 366 - 70 - 64);
  assert.equal(clippedRight.y, 140);

  // Projected point pushed far left respects left padding
  const clippedLeft = clampWardrobeHeadLabelPosition(-20, 260, bounds);
  assert.equal(clippedLeft.x, 78);
});

test('All 9 runner outfits specify distinct thumbnail variants and prewarm/cache/dispose cleanly', () => {
  clearOutfitThumbnailCache();
  assert.equal(getOutfitThumbnailCacheSize(), 0);

  const seenVariants = new Set<string>();
  for (const runnerId of VALID_RUNNER_IDS) {
    for (const outfit of getRunnerOutfits(runnerId)) {
      assert.ok(outfit.thumbnailVariant, `${runnerId}/${outfit.id} must define thumbnailVariant`);
      assert.ok(
        outfit.thumbnailBackdrop === 'dark_roast' || outfit.thumbnailBackdrop === 'warm_cream',
        `${runnerId}/${outfit.id} must define valid thumbnailBackdrop`,
      );
      assert.equal(
        seenVariants.has(outfit.thumbnailVariant),
        false,
        `Duplicate thumbnailVariant ${outfit.thumbnailVariant}`,
      );
      seenVariants.add(outfit.thumbnailVariant);
    }
  }
  assert.equal(seenVariants.size, 9);

  // Safe no-op when document is unavailable (SSR / Node tests)
  assert.equal(getOutfitThumbnailDataUrl('abebe', 'outfit_3'), null);
  assert.equal(getOutfitThumbnailCacheSize(), 0);

  // Mock Canvas 2D environment to verify baking, caching, and scratch canvas zeroing
  const createdCanvases: Array<{ width: number; height: number; calls: number }> = [];
  const originalDocument = (globalThis as { document?: unknown }).document;
  const noop = () => {};
  const stubGradient = { addColorStop: noop };

  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => {
      assert.equal(tag, 'canvas');
      const record = { width: 0, height: 0, calls: 0 };
      createdCanvases.push(record);
      return {
        get width() {
          return record.width;
        },
        set width(val: number) {
          record.width = val;
        },
        get height() {
          return record.height;
        },
        set height(val: number) {
          record.height = val;
        },
        getContext: (kind: string) => {
          assert.equal(kind, '2d');
          return {
            clearRect: () => { record.calls++; },
            fillRect: () => { record.calls++; },
            strokeRect: () => { record.calls++; },
            beginPath: noop,
            closePath: noop,
            moveTo: noop,
            lineTo: noop,
            quadraticCurveTo: noop,
            arc: noop,
            ellipse: noop,
            fill: () => { record.calls++; },
            stroke: () => { record.calls++; },
            save: noop,
            restore: noop,
            scale: noop,
            translate: noop,
            rotate: noop,
            createRadialGradient: () => stubGradient,
            createLinearGradient: () => stubGradient,
          };
        },
        toDataURL: (mime: string) => {
          assert.equal(mime, 'image/png');
          assert.equal(record.width, OUTFIT_THUMBNAIL_SIZE);
          assert.equal(record.height, OUTFIT_THUMBNAIL_SIZE);
          return `data:image/png;base64,thumb_${createdCanvases.length}`;
        },
      };
    },
  };

  try {
    const firstUrl = getOutfitThumbnailDataUrl('abebe', 'outfit_3');
    assert.ok(firstUrl?.startsWith('data:image/png;base64,'));
    assert.equal(createdCanvases.length, 1);
    assert.equal(createdCanvases[0].width, 0, 'Temporary canvas width must be zeroed after bake');
    assert.equal(createdCanvases[0].height, 0, 'Temporary canvas height must be zeroed after bake');
    assert.ok(createdCanvases[0].calls > 0);
    assert.equal(getOutfitThumbnailCacheSize(), 1);

    // Second lookup must return cached URL without allocating a new canvas
    const cachedUrl = getOutfitThumbnailDataUrl('abebe', 'outfit_3');
    assert.equal(cachedUrl, firstUrl);
    assert.equal(createdCanvases.length, 1);

    // Prewarming all runners populates remaining 8 entries (9 total)
    prewarmOutfitThumbnails();
    assert.equal(getOutfitThumbnailCacheSize(), 9);
    assert.equal(createdCanvases.length, 9);

    for (const canvasRecord of createdCanvases) {
      assert.equal(canvasRecord.width, 0);
      assert.equal(canvasRecord.height, 0);
    }

    clearOutfitThumbnailCache();
    assert.equal(getOutfitThumbnailCacheSize(), 0);
  } finally {
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = originalDocument;
    }
  }
});


