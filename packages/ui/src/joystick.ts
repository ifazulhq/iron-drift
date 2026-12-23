export interface JoystickOutput {
  readonly throttle: number; // 0..1
  readonly brake: number; // 0..1
  readonly steer: number; // -1 (right) .. +1 (left) matching vehicleSimulation yaw
  readonly clampedDx: number;
  readonly clampedDy: number;
}

/**
 * Pure floating virtual joystick vector mapper.
 * Screen X right => steer negative (-1); screen X left => steer positive (+1).
 * Screen Y up (negative dy) => throttle; screen Y down (positive dy) => brake/reverse.
 */
export function computeJoystickAxes(
  dx: number,
  dy: number,
  maxRadius: number,
  sensitivity = 1.0,
  autoAccelerate = false,
  deadzone = 0.12
): JoystickOutput {
  const radius = maxRadius > 1 ? maxRadius : 56;
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, radius);
  const scale = dist > 1e-4 ? clampedDist / dist : 0;
  const clampedDx = dx * scale;
  const clampedDy = dy * scale;

  const normX = clampedDx / radius;
  const normY = clampedDy / radius;

  let steer = 0;
  if (Math.abs(normX) > deadzone) {
    const sign = normX > 0 ? 1 : -1;
    const remapped = (Math.abs(normX) - deadzone) / (1 - deadzone);
    steer = Math.max(-1, Math.min(1, -sign * remapped * sensitivity));
  }

  let throttle = autoAccelerate ? 1 : 0;
  let brake = 0;

  if (normY < -deadzone) {
    const remapped = (-normY - deadzone) / (1 - deadzone);
    throttle = Math.max(throttle, Math.min(1, remapped * sensitivity));
  } else if (normY > deadzone) {
    const remapped = (normY - deadzone) / (1 - deadzone);
    brake = Math.min(1, remapped * sensitivity);
    if (autoAccelerate && brake > 0.25) {
      throttle = 0;
    }
  }

  return { throttle, brake, steer, clampedDx, clampedDy };
}
