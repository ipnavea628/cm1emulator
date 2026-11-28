export const VOLUME_VERTEX_SHADER = /* glsl */ `
out vec3 vWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const VOLUME_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec3 vWorldPos;

uniform sampler3D uFieldTex;
uniform sampler3D uWindTex;
uniform sampler3D uDiagTex;
uniform sampler2D uCloudLut;
uniform sampler2D uDbzLut;
uniform sampler2D uVinterpLut;
uniform sampler2D uZvortLut;

uniform vec3 uBoxSize;      // (width, height, depth) in Three.js world units
uniform vec3 uCameraWorld;  // cameraPosition in Three.js world space
uniform vec3 uClipMin;      // (xMin, yMin, zMin) in [0,1] CM1 domain coords
uniform vec3 uClipMax;      // (xMax, yMax, zMax) in [0,1] CM1 domain coords

// Cloud qc+qi controls
uniform float uShowCloud;
uniform float uCloudMin;    // g/kg
uniform float uCloudMax;    // g/kg
uniform float uCloudDensity;
uniform float uCloudUseLut;

// dBZ controls
uniform float uShowDbz;
uniform float uDbzMin;      // dBZ
uniform float uDbzMax;      // dBZ
uniform float uDbzOpacity;

// vinterp controls
uniform float uShowVinterp;
uniform float uVinterpMin;  // m/s threshold
uniform float uVinterpMax;  // m/s saturation
uniform float uVinterpOpacity;

// zvort controls
uniform float uShowZvort;
uniform float uZvortMin;    // s^-1
uniform float uZvortMax;    // s^-1
uniform float uZvortOpacity;

// Lighting & quality
uniform vec3 uSunDir;       // normalized light direction in CM1 (x,y,z) space
uniform float uStepCount;

out vec4 fragColor;

float interleavedGradientNoise(vec2 uv) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(uv, magic.xy)));
}

vec3 worldToCM1(vec3 wp) {
  return vec3(
    wp.x / uBoxSize.x + 0.5,
    wp.z / uBoxSize.z + 0.5,
    wp.y / uBoxSize.y
  );
}

void main() {
  vec3 rayOriginCM1 = worldToCM1(uCameraWorld);
  vec3 rayTargetCM1 = worldToCM1(vWorldPos);
  vec3 rayDirCM1 = rayTargetCM1 - rayOriginCM1;
  float rayLen = length(rayDirCM1);
  if (rayLen < 1e-5) discard;
  rayDirCM1 /= rayLen;

  vec3 invDir = 1.0 / (rayDirCM1 + vec3(1e-7));
  vec3 t0 = (uClipMin - rayOriginCM1) * invDir;
  vec3 t1 = (uClipMax - rayOriginCM1) * invDir;
  vec3 tSmall = min(t0, t1);
  vec3 tLarge = max(t0, t1);

  float tNear = max(0.0, max(tSmall.x, max(tSmall.y, tSmall.z)));
  float tFar = min(rayLen, min(tLarge.x, min(tLarge.y, tLarge.z)));

  if (tNear >= tFar) discard;

  float span = tFar - tNear;
  float steps = max(28.0, uStepCount);
  float dt = span / steps;

  float jitter = interleavedGradientNoise(gl_FragCoord.xy);
  float t = tNear + jitter * dt;

  vec4 accum = vec4(0.0);
  vec3 sunStep = normalize(uSunDir) * 0.05;

  for (int i = 0; i < 160; i++) {
    if (float(i) >= steps || t >= tFar || accum.a > 0.985) break;

    vec3 pos = rayOriginCM1 + rayDirCM1 * t;
    vec4 s = texture(uFieldTex, pos);

    vec3 stepColor = vec3(0.0);
    float stepAlpha = 0.0;

    // 1. qc + qi Cloud Volume with directional self-shadowing + LUT
    if (uShowCloud > 0.5) {
      float qcqi = s.r * 6.0;
      if (qcqi >= uCloudMin) {
        float cNorm = clamp((qcqi - uCloudMin) / max(0.05, uCloudMax - uCloudMin), 0.0, 1.0);
        vec4 lutSample = texture(uCloudLut, vec2(cNorm, 0.5));
        float lutAlpha = mix(pow(cNorm, 0.78), lutSample.a, uCloudUseLut);
        float density = lutAlpha * uCloudDensity * 0.34;

        float lightOcc = 0.0;
        vec3 lp = pos + sunStep;
        if (all(greaterThanEqual(lp, vec3(0.0))) && all(lessThanEqual(lp, vec3(1.0)))) {
          lightOcc += max(0.0, texture(uFieldTex, lp).r * 6.0 - uCloudMin);
        }
        lp += sunStep * 1.6;
        if (all(greaterThanEqual(lp, vec3(0.0))) && all(lessThanEqual(lp, vec3(1.0)))) {
          lightOcc += max(0.0, texture(uFieldTex, lp).r * 6.0 - uCloudMin) * 0.85;
        }
        lp += sunStep * 2.4;
        if (all(greaterThanEqual(lp, vec3(0.0))) && all(lessThanEqual(lp, vec3(1.0)))) {
          lightOcc += max(0.0, texture(uFieldTex, lp).r * 6.0 - uCloudMin) * 0.6;
        }

        float shadow = exp(-lightOcc * 0.42 * uCloudDensity);
        vec3 baseTint = max(lutSample.rgb, vec3(0.55));
        vec3 shadowCol = baseTint * 0.30;
        vec3 cCol = mix(shadowCol, baseTint, 0.25 + 0.75 * shadow);

        float cAlpha = 1.0 - exp(-density * dt * 20.0);
        stepColor += cCol * cAlpha;
        stepAlpha += cAlpha;
      }
    }

    // 2. Radar Reflectivity (dbz) via custom VisIt LUT
    if (uShowDbz > 0.5) {
      float dbz = -10.0 + s.g * 85.0;
      if (dbz >= uDbzMin && dbz <= uDbzMax) {
        float dNorm = clamp((dbz - uDbzMin) / max(5.0, uDbzMax - uDbzMin), 0.0, 1.0);
        vec4 dLut = texture(uDbzLut, vec2(dNorm, 0.5));
        float dAlpha = (0.06 + 0.38 * dLut.a) * uDbzOpacity * dt * 18.0;
        dAlpha = clamp(dAlpha, 0.0, 0.88);
        stepColor += dLut.rgb * dAlpha;
        stepAlpha = min(0.98, stepAlpha + dAlpha);
      }
    }

    // 3. Velocity (vinterp) Volume via custom VisIt LUT
    if (uShowVinterp > 0.5) {
      float vin = (s.b - 0.5) * 120.0;
      float av = abs(vin);
      if (av >= uVinterpMin) {
        float vSignedNorm = clamp((vin + uVinterpMax) / max(2.0, 2.0 * uVinterpMax), 0.0, 1.0);
        vec4 vLut = texture(uVinterpLut, vec2(vSignedNorm, 0.5));
        float vMagNorm = clamp((av - uVinterpMin) / max(2.0, uVinterpMax - uVinterpMin), 0.0, 1.0);
        float vAlpha = (0.04 + 0.30 * max(vMagNorm * 0.6, vLut.a)) * uVinterpOpacity * dt * 16.0;
        vAlpha = clamp(vAlpha, 0.0, 0.82);
        stepColor += vLut.rgb * vAlpha;
        stepAlpha = min(0.98, stepAlpha + vAlpha);
      }
    }

    // 4. Vertical Vorticity (zvort) Volume via custom VisIt LUT
    if (uShowZvort > 0.5) {
      vec4 diag = texture(uDiagTex, pos);
      float zv = (diag.r - 0.5) * 0.12;
      float az = abs(zv);
      if (az >= uZvortMin) {
        float zNorm = clamp((az - uZvortMin) / max(0.002, uZvortMax - uZvortMin), 0.0, 1.0);
        vec4 zLut = texture(uZvortLut, vec2(zNorm, 0.5));
        float zAlpha = (0.08 + 0.42 * max(zNorm * 0.7, zLut.a)) * uZvortOpacity * dt * 18.0;
        zAlpha = clamp(zAlpha, 0.0, 0.88);
        stepColor += zLut.rgb * zAlpha;
        stepAlpha = min(0.98, stepAlpha + zAlpha);
      }
    }

    if (stepAlpha > 0.001) {
      accum.rgb += (1.0 - accum.a) * stepColor;
      accum.a += (1.0 - accum.a) * stepAlpha;
    }

    t += dt;
  }

  if (accum.a < 0.005) discard;
  fragColor = vec4(accum.rgb / max(accum.a, 1e-4), accum.a);
}
`;

export const SLICE_VERTEX_SHADER = /* glsl */ `
out vec3 vWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const SLICE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec3 vWorldPos;

uniform sampler3D uFieldTex;
uniform sampler3D uWindTex;
uniform sampler3D uDiagTex;
uniform sampler2D uSliceLut;
uniform vec3 uBoxSize;
uniform vec3 uClipMin;
uniform vec3 uClipMax;
uniform int uSliceVar; // 0=qcqi, 1=dbz, 2=vinterp, 3=uinterp, 4=winterp, 5=windmag, 6=zvort, 7=helicity
uniform float uMinVal;
uniform float uMaxVal;
uniform float uUseThreshold;
uniform float uThreshMin;
uniform float uThreshMax;
uniform float uOpacity;

out vec4 fragColor;

void main() {
  vec3 uvw = vec3(
    vWorldPos.x / uBoxSize.x + 0.5,
    vWorldPos.z / uBoxSize.z + 0.5,
    vWorldPos.y / uBoxSize.y
  );
  if (any(lessThan(uvw, uClipMin)) || any(greaterThan(uvw, uClipMax))) discard;

  vec4 f = texture(uFieldTex, uvw);
  vec4 w = texture(uWindTex, uvw);
  vec4 d = texture(uDiagTex, uvw);

  float val = 0.0;
  if (uSliceVar == 0) val = f.r * 6.0;
  else if (uSliceVar == 1) val = -10.0 + f.g * 85.0;
  else if (uSliceVar == 2) val = (f.b - 0.5) * 120.0;
  else if (uSliceVar == 3) val = (w.r - 0.5) * 150.0;
  else if (uSliceVar == 4) val = (f.a - 0.5) * 120.0;
  else if (uSliceVar == 5) val = w.a * 75.0;
  else if (uSliceVar == 6) val = (d.r - 0.5) * 0.12;
  else val = (d.g - 0.5) * 3.0;

  if (uUseThreshold > 0.5 && (val < uThreshMin || val > uThreshMax)) {
    discard;
  }

  float norm = clamp((val - uMinVal) / max(1e-4, uMaxVal - uMinVal), 0.0, 1.0);
  vec4 lutCol = texture(uSliceLut, vec2(norm, 0.5));

  float alpha = uOpacity;
  if (uSliceVar == 1 && val < uMinVal) {
    alpha *= 0.22;
  } else if (uSliceVar == 0 && val < uMinVal) {
    alpha *= 0.14;
  }

  fragColor = vec4(lutCol.rgb, clamp(alpha, 0.05, 1.0));
}
`;
