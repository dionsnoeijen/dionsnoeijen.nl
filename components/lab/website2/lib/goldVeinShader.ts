// @ts-nocheck
import * as THREE from 'three'

/**
 * Differential growth gold shader with proper PBR metallic gold material.
 */

const vertexShader = `
  varying vec3 vNormal;
  varying vec3 vWorldPosition;
  varying vec3 vViewPosition;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vec4 mvPosition = viewMatrix * worldPos;
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`

const fragmentShader = `
  uniform float uTime;
  uniform vec3 uGoldColor;
  uniform vec3 uBaseColor;
  uniform samplerCube uEnvMap;
  uniform float uEnvMapIntensity;

  varying vec3 vNormal;
  varying vec3 vWorldPosition;
  varying vec3 vViewPosition;

  #define PI 3.14159265359

  // Hash functions
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  vec2 hash2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }

  // Smooth noise
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // FBM
  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 5; i++) {
      value += amp * noise(p);
      p *= 2.0;
      amp *= 0.5;
    }
    return value;
  }

  // Differential growth-like pattern using warped curves
  float differentialGrowth(vec2 p) {
    // Domain warping for organic feel
    vec2 warp1 = vec2(fbm(p * 1.5), fbm(p * 1.5 + vec2(5.2, 1.3)));
    p += warp1 * 0.5;

    vec2 warp2 = vec2(fbm(p * 2.0 + vec2(1.7, 9.2)), fbm(p * 2.0 + vec2(8.3, 2.8)));
    p += warp2 * 0.3;

    // Create flowing curves
    float curve1 = sin(p.x * 4.0 + fbm(p * 3.0) * 3.0) * 0.5 + 0.5;
    float curve2 = sin(p.y * 3.5 + fbm(p * 2.5 + vec2(3.0, 0.0)) * 4.0) * 0.5 + 0.5;

    // Extract thin lines from curves
    float line1 = 1.0 - smoothstep(0.0, 0.06, abs(curve1 - 0.5));
    float line2 = 1.0 - smoothstep(0.0, 0.05, abs(curve2 - 0.5));

    // Add branching details
    vec2 p2 = p * 2.0 + vec2(fbm(p * 4.0), fbm(p * 4.0 + vec2(2.0, 0.0))) * 0.4;
    float detail = sin(p2.x * 6.0 + p2.y * 4.0 + fbm(p2 * 5.0) * 5.0);
    float line3 = 1.0 - smoothstep(0.0, 0.04, abs(detail));

    return max(max(line1, line2), line3 * 0.6);
  }

  // PBR functions
  float DistributionGGX(vec3 N, vec3 H, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float NdotH = max(dot(N, H), 0.0);
    float NdotH2 = NdotH * NdotH;
    float nom = a2;
    float denom = (NdotH2 * (a2 - 1.0) + 1.0);
    denom = PI * denom * denom;
    return nom / denom;
  }

  float GeometrySchlickGGX(float NdotV, float roughness) {
    float r = (roughness + 1.0);
    float k = (r * r) / 8.0;
    return NdotV / (NdotV * (1.0 - k) + k);
  }

  float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
    float NdotV = max(dot(N, V), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    return GeometrySchlickGGX(NdotV, roughness) * GeometrySchlickGGX(NdotL, roughness);
  }

  vec3 fresnelSchlick(float cosTheta, vec3 F0) {
    return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
  }

  vec3 fresnelSchlickRoughness(float cosTheta, vec3 F0, float roughness) {
    return F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPosition);

    // Spherical UV for pattern
    vec3 nPos = normalize(vWorldPosition);
    vec2 uv = vec2(
      atan(nPos.z, nPos.x) / PI,
      nPos.y * 0.6
    ) * 2.5;

    // Get differential growth pattern
    float pattern = differentialGrowth(uv);

    // Material properties - interpolate between base and gold
    float baseMetalness = 0.85;
    float baseRoughness = 0.25;
    float goldMetalness = 1.0;
    float goldRoughness = 0.15;

    float metalness = mix(baseMetalness, goldMetalness, pattern);
    float roughness = mix(baseRoughness, goldRoughness, pattern);
    vec3 albedo = mix(uBaseColor, uGoldColor, pattern);

    // F0 for metals is the albedo color
    vec3 F0 = mix(vec3(0.04), albedo, metalness);

    // Lighting - multiple light sources
    vec3 Lo = vec3(0.0);

    // Light 1 - main
    vec3 lightPos1 = vec3(5.0, 5.0, 5.0);
    vec3 lightColor1 = vec3(1.0, 0.95, 0.9) * 2.0;
    {
      vec3 L = normalize(lightPos1 - vWorldPosition);
      vec3 H = normalize(V + L);
      float distance = length(lightPos1 - vWorldPosition);
      float attenuation = 1.0 / (distance * distance) * 50.0;
      vec3 radiance = lightColor1 * attenuation;

      float NDF = DistributionGGX(N, H, roughness);
      float G = GeometrySmith(N, V, L, roughness);
      vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);

      vec3 numerator = NDF * G * F;
      float denominator = 4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0) + 0.0001;
      vec3 specular = numerator / denominator;

      vec3 kS = F;
      vec3 kD = vec3(1.0) - kS;
      kD *= 1.0 - metalness;

      float NdotL = max(dot(N, L), 0.0);
      Lo += (kD * albedo / PI + specular) * radiance * NdotL;
    }

    // Light 2 - fill
    vec3 lightPos2 = vec3(-3.0, 2.0, -3.0);
    vec3 lightColor2 = vec3(0.6, 0.7, 1.0) * 1.0;
    {
      vec3 L = normalize(lightPos2 - vWorldPosition);
      vec3 H = normalize(V + L);
      float distance = length(lightPos2 - vWorldPosition);
      float attenuation = 1.0 / (distance * distance) * 30.0;
      vec3 radiance = lightColor2 * attenuation;

      float NDF = DistributionGGX(N, H, roughness);
      float G = GeometrySmith(N, V, L, roughness);
      vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);

      vec3 numerator = NDF * G * F;
      float denominator = 4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0) + 0.0001;
      vec3 specular = numerator / denominator;

      vec3 kS = F;
      vec3 kD = vec3(1.0) - kS;
      kD *= 1.0 - metalness;

      float NdotL = max(dot(N, L), 0.0);
      Lo += (kD * albedo / PI + specular) * radiance * NdotL;
    }

    // Ambient / environment approximation
    vec3 F = fresnelSchlickRoughness(max(dot(N, V), 0.0), F0, roughness);
    vec3 kS = F;
    vec3 kD = 1.0 - kS;
    kD *= 1.0 - metalness;

    // Fake environment reflection for gold shine
    vec3 R = reflect(-V, N);
    vec3 envColor = vec3(0.8, 0.75, 0.7) * (1.0 - roughness) * 0.5;
    envColor += vec3(1.0, 0.9, 0.7) * pow(max(dot(R, vec3(0.5, 1.0, 0.5)), 0.0), 8.0) * 0.3;

    vec3 ambient = (kD * albedo * 0.1 + envColor * F) * 1.0;

    vec3 color = ambient + Lo;

    // Subtle glow on gold parts
    color += uGoldColor * pattern * 0.15;

    // Tone mapping
    color = color / (color + vec3(1.0));
    // Gamma
    color = pow(color, vec3(1.0 / 2.2));

    gl_FragColor = vec4(color, 1.0);
  }
`

export interface GoldVeinMaterialOptions {
  baseColor?: string
  goldColor?: string
}

export function createGoldVeinMaterial(options: GoldVeinMaterialOptions = {}): THREE.ShaderMaterial {
  const {
    baseColor = '#0a0a15',
    goldColor = '#ffd700',
  } = options

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGoldColor: { value: new THREE.Color(goldColor) },
      uBaseColor: { value: new THREE.Color(baseColor) },
    },
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
  })
}

export function updateGoldVeinMaterial(
  material: THREE.ShaderMaterial,
  time: number
): void {
  material.uniforms.uTime.value = time
}
