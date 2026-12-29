import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ADDIS_TRAFFIC_FLEET_PLAN,
  ADDIS_VEHICLE_SPECS,
  checkOuterTrafficClearances,
  createInitialTrafficSimVehicles,
  MEDIAN_OUTER_EDGE_X,
  OUTER_AVENUE_INNER_MIN_X,
  OUTER_AVENUE_OUTER_MAX_X,
  PLAYABLE_BOULEVARD_HALF_WIDTH,
  resetTrafficSimVehicles,
  stepTrafficSimulation,
  type AddisVehicleKind,
} from './traffic';

describe('Addis Ababa Outer Traffic System', () => {
  it('covers all authentic Ethiopian vehicle archetypes across oncoming and forward sub-lanes', () => {
    const vehicles = createInitialTrafficSimVehicles();
    assert.ok(vehicles.length >= 20);

    const kindsPresent = new Set(vehicles.map((v) => v.kind));
    const expectedKinds: AddisVehicleKind[] = [
      'hiace_cobalt',
      'hiace_cream',
      'bus_sheger',
      'bus_anbessa',
      'bus_corridor',
      'lada_taxi',
      'classic_sedan',
      'vitz_hatch',
      'ride_green_yellow',
      'ride_white_yellow',
      'ev_crossover',
      'pickup_toyota',
      'isuzu_flatbed',
      'land_cruiser',
    ];
    for (const kind of expectedKinds) {
      assert.ok(kindsPresent.has(kind), `Missing Addis archetype ${kind}`);
      const spec = ADDIS_VEHICLE_SPECS[kind];
      assert.ok(spec.width > 1.5 && spec.length > 3.5 && spec.wheelRadius > 0.2);
    }

    const leftCount = vehicles.filter((v) => v.laneX < 0).length;
    const rightCount = vehicles.filter((v) => v.laneX > 0).length;
    assert.ok(leftCount >= 8 && rightCount >= 8);
    assert.equal(ADDIS_TRAFFIC_FLEET_PLAN.length, vehicles.length);
  });

  it('keeps all vehicles strictly outside playable 3 lanes and median curbs with zero overlaps over 600 steps', () => {
    const vehicles = createInitialTrafficSimVehicles();
    const initialCheck = checkOuterTrafficClearances(vehicles);
    assert.equal(initialCheck.clear, true, initialCheck.issue ?? '');

    for (const v of vehicles) {
      const innerEdge = Math.abs(v.laneX) - v.width * 0.5;
      const outerEdge = Math.abs(v.laneX) + v.width * 0.5;
      assert.ok(innerEdge > PLAYABLE_BOULEVARD_HALF_WIDTH + 1.8);
      assert.ok(innerEdge > MEDIAN_OUTER_EDGE_X);
      assert.ok(innerEdge >= OUTER_AVENUE_INNER_MIN_X);
      assert.ok(outerEdge <= OUTER_AVENUE_OUTER_MAX_X);
    }

    // Simulate slow loading preview glide + rapid sprinting gameplay without overlaps or NaNs
    for (let step = 0; step < 600; step++) {
      const playerSpeed = step < 120 ? 4.6 : 18.5;
      const dt = 1 / 60;
      stepTrafficSimulation(vehicles, dt, playerSpeed * dt);

      const check = checkOuterTrafficClearances(vehicles);
      assert.equal(check.clear, true, `Step ${step}: ${check.issue}`);

      for (const v of vehicles) {
        assert.ok(Number.isFinite(v.z) && Number.isFinite(v.wheelAngle) && Number.isFinite(v.bobY));
        assert.ok(v.z >= -320 && v.z <= 80);
      }
    }
  });

  it('triggers braking pulses, nose-dive pitch, and velocity-coupled wheel spin during bunching', () => {
    const vehicles = createInitialTrafficSimVehicles();
    const fast = vehicles.find((v) => v.sublane === 'left_fast')!;
    const lead = vehicles.find((v) => v.sublane === 'left_fast' && v.id !== fast.id)!;

    // Place a slower car closely ahead in the same sub-lane so fast vehicle catches up & brakes
    lead.cruiseSpeed = 6.5;
    lead.currentSpeed = 6.5;
    lead.z = -40;
    fast.z = -48;
    fast.currentSpeed = 14.2;

    const prevWheel = fast.wheelAngle;
    let sawBrake = false;
    for (let i = 0; i < 30; i++) {
      stepTrafficSimulation(vehicles, 1 / 60, 0);
      if (fast.braking && fast.brakeAmount > 0.28) sawBrake = true;
    }

    assert.equal(sawBrake, true, 'Expected following vehicle to trigger braking pulse');
    assert.ok(fast.currentSpeed < 13.8, 'Expected following vehicle speed to decelerate smoothly');
    assert.ok(fast.pitchRad > 0, 'Expected subtle nose-dive pitch during braking');
    assert.notEqual(fast.wheelAngle, prevWheel);

    resetTrafficSimVehicles(vehicles);
    assert.equal(fast.z, fast.initialZ);
    assert.equal(fast.braking, false);
    assert.equal(fast.brakeAmount, 0);
  });
});
