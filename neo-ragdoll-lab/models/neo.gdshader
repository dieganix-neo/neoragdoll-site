// Neo's colours, drawn from where each point sits in the T-pose, so the edges stay sharp however close you look.
shader_type spatial;
varying vec3 q; varying float kind;
void vertex(){ q = vec3(UV, UV2.x); kind = UV2.y; }
vec3 c(int h){ return pow(vec3(float((h >> 16) & 255), float((h >> 8) & 255), float(h & 255)) / 255.0, vec3(2.2)); }
float inside(float d){ float w = max(fwidth(d), 1e-5); return clamp(0.5 - d / w, 0.0, 1.0); }
float oval(vec2 p, vec2 m, vec2 r){ vec2 k = (p - m) / r; return (length(k) - 1.0) * min(r.x, r.y); }
float seg(vec2 p, vec2 a, vec2 b, float r){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)) - r; }
float zig(float a, float n){ return abs(fract(a * n / 6.2831853) - 0.5) * 4.0 - 1.0; }
void fragment(){
	vec3 cream = c(0xf3e2c6), pale = c(0xfdf6ea), dark = c(0x6b646c), line = c(0x2c2732), pink = c(0xc39aa6);
	vec3 col = cream; float ax = abs(q.x); vec2 f = vec2(ax, q.y); float face = step(0.06, q.z) * step(1.04, q.y);
	if (kind > 4.5) col = vec3(0.95);
	else if (kind > 3.5) col = vec3(0.012);
	else if (kind > 2.5) col = pale;
	else if (kind > 1.5) col = vec3(0.95);
	else {
		// bib
		float th = atan(q.x, q.z);
		float bib = 0.735 + 0.05 * (1.0 - cos(th)) + 0.022 * zig(th, 15.0);
		col = mix(col, pale, inside(max(max(bib - q.y, abs(th) - 1.25 - 0.08 * zig(q.y * 40.0, 1.0)), ax - 0.21)) * step(q.y, 1.13));
		// back stripe
		col = mix(col, dark, inside(max(oval(vec2(ax, q.y), vec2(0.0, 0.70), vec2(0.052, 0.30)), q.z + 0.02)));
		// arms and legs in dark socks
		float ap = atan(q.z + 0.0, q.y - 0.94);
		col = mix(col, dark, inside(0.520 - ax + 0.014 * zig(ap, 7.0)) * step(0.7, q.y) * step(q.y, 1.15) * step(0.4, ax));
		float lp = atan(q.z, ax - 0.205);
		col = mix(col, dark, inside(q.y - 0.165 + 0.014 * zig(lp, 7.0)) * step(-0.3, q.z) * step(q.y, 0.3));
		// tail
		if (q.z < -0.14 && q.y < 1.1 && ax < 0.11) col = mix(col, dark, inside(q.z + 0.215 + 0.014 * zig(atan(q.x, q.y - 0.36), 6.0)));
		// paw pads
		vec2 pw = vec2(ax, q.z); float pd = oval(pw, vec2(0.845, 0.012), vec2(0.026, 0.028));
		pd = min(pd, min(oval(pw, vec2(0.888, 0.036), vec2(0.011, 0.010)), min(oval(pw, vec2(0.897, 0.012), vec2(0.011, 0.010)), oval(pw, vec2(0.890, -0.012), vec2(0.011, 0.010)))));
		col = mix(col, pink, inside(pd) * step(q.y, 0.915) * step(0.7, ax));
		// mask
		float m = min(oval(f, vec2(0.070, 1.283), vec2(0.066, 0.058)), min(oval(f, vec2(0.0, 1.190), vec2(0.100, 0.066)), oval(f, vec2(0.040, 1.240), vec2(0.075, 0.055))));
		m = min(m, max(ax - 0.034 * sqrt(clamp((1.52 - q.y + 0.4 * max(0.0, 0.16 - q.z)) / 0.20, 0.0, 1.0)) , 1.29 - q.y));
		col = mix(col, dark, inside(m) * face);
		// eyes: blue ring, black inside, blue sparkle
		vec2 ey = vec2(0.068, 1.280);
		col = mix(col, line, inside(oval(f, ey, vec2(0.043, 0.045))) * face);
		col = mix(col, c(0x3fa4ec), inside(oval(f, ey, vec2(0.040, 0.042))) * face);
		col = mix(col, c(0x121016), inside(oval(f, ey, vec2(0.032, 0.034))) * face);
		col = mix(col, c(0x6cc0f7), inside(length(vec2(q.x - sign(q.x) * 0.068 + 0.012, q.y - 1.293)) - 0.007) * face);
		// nose and mouth
		float n = min(oval(f, vec2(0.0, 1.228), vec2(0.021, 0.013)), seg(f, vec2(0.0, 1.224), vec2(0.0, 1.212), 0.007));
		float mo = min(seg(f, vec2(0.0, 1.215), vec2(0.0, 1.182), 0.0028), min(seg(f, vec2(0.0, 1.182), vec2(0.018, 1.167), 0.0028), min(seg(f, vec2(0.018, 1.167), vec2(0.040, 1.168), 0.0028), seg(f, vec2(0.040, 1.168), vec2(0.056, 1.182), 0.0024))));
		mo = min(mo, min(length(f - vec2(0.034, 1.196)), min(length(f - vec2(0.046, 1.200)), length(f - vec2(0.042, 1.186)))) - 0.0030);
		col = mix(col, line, inside(min(n, mo)) * step(0.15, q.z) * face);
		col = mix(col, c(0x8a8492), inside(oval(f, vec2(0.0, 1.233), vec2(0.010, 0.0036))) * step(0.2, q.z));
		// ears
		vec2 e = f - vec2(0.104, 1.375); vec2 uv = vec2(e.x * 0.9801 - e.y * 0.1987, e.x * 0.1987 + e.y * 0.9801);
		float t = clamp(uv.y / 0.225, 0.0, 1.0); float hw = 0.071 * sqrt(clamp(1.0 - pow(t, 1.35), 0.0, 1.0));
		float on = inside(max(0.036 + 0.006 * zig(uv.x * 60.0, 1.0) - uv.y, abs(uv.x) - 0.09)) * step(1.36, q.y);
		on *= inside(abs(q.z - 0.036 + 0.030 * t) - 0.026 - 0.05 * smoothstep(0.05, 0.09, uv.y));
		vec3 ec = mix(dark, pink, inside(max(abs(uv.x) - (hw - 0.020), uv.y - 0.180)) * step(0.032 - 0.030 * t, q.z));
		col = mix(col, ec, on);
	}
	ALBEDO = col; ROUGHNESS = kind > 3.5 ? 0.35 : 0.8; SPECULAR = kind > 3.5 ? 0.5 : 0.25;
	RIM = 0.0;
}
