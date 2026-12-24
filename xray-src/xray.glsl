// Shared by the vanilla and the Sodium terrain shader.
//
// A highlight is a cube that sticks out by XRAY_MARK blocks on every side. No
// other block has corners there, so a corner that sits exactly that far outside
// the block grid, on all three axes, belongs to a highlight.
//
// Flowers, grass and a few others stand a little off the middle of their
// block. The game moves them in steps that all fall on a finer grid. More
// corners could fit that one by chance, so they must also glow like a highlight.
const float XRAY_MARK = 5.0 / 2048.0;
const float XRAY_TOLERANCE = 1.0 / 8192.0;
const vec3 XRAY_MOVED = vec3(120.0, 150.0, 120.0);

bool xrayFits(vec3 position, vec3 steps) {
    vec3 stickingOut = abs(position - round(position * steps) / steps);
    return all(lessThan(abs(stickingOut - XRAY_MARK), vec3(XRAY_TOLERANCE)));
}

bool xrayIsMarked(vec3 position, float blockLight) {
    return xrayFits(position, vec3(1.0)) || (blockLight > 0.92 && xrayFits(position, XRAY_MOVED));
}

// Squeezes the highlight into the nearest tenth of the depth range (1 is nearest),
// in front of all terrain. Highlights still cover each other in the right order.
vec4 xrayInFront(vec4 clip) {
    clip.z = 0.9 * clip.w + 0.1 * clip.z;
    return clip;
}
