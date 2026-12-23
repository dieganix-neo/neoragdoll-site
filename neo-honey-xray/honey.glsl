// Shared by the vanilla and the Sodium terrain shader.
//
// The pack's honey models are cubes that stick out by HONEY_MARK blocks on
// every side. No other block has corners there, so a corner that sits exactly
// that far outside the block grid, on all three axes, belongs to a full hive.
const float HONEY_MARK = 5.0 / 2048.0;
const float HONEY_TOLERANCE = 1.0 / 8192.0;

bool honeyIsHive(vec3 position) {
    vec3 stickingOut = abs(position - round(position));
    return all(lessThan(abs(stickingOut - HONEY_MARK), vec3(HONEY_TOLERANCE)));
}

// Squeezes the hive into the nearest tenth of the depth range (1 is nearest),
// in front of all terrain. Hives still cover each other in the right order.
vec4 honeyInFront(vec4 clip) {
    clip.z = 0.9 * clip.w + 0.1 * clip.z;
    return clip;
}
