// Rendu de la main en WebGL 2 : le maillage de `surface.js`, une ombre portee,
// et des ombres douces calculees sur les volumes simplifies de la main. Ni
// texture, ni bibliotheque 3D : la main pese quelques kilo-octets de code.
//
// Un seul contexte WebGL sert toute la page (les navigateurs en limitent le
// nombre). Chaque vue demande un rendu puis en recopie le resultat dans son
// propre canvas 2D.

import { EYE, handVolumes, placer, sub } from "./kinematics.js";
import { PART, STRIDE, TRIANGLES, VERTICES, handSurface } from "./surface.js";

const SEGMENTS = 19;
const SHADOW_SIZE = 288;
const unit3 = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const LIGHT = unit3([-0.5, 0.74, 0.62]);
const LIGHT_X = unit3([LIGHT[2], 0, -LIGHT[0]]);
const LIGHT_Y = [LIGHT[1] * LIGHT_X[2] - LIGHT[2] * LIGHT_X[1], LIGHT[2] * LIGHT_X[0] - LIGHT[0] * LIGHT_X[2], LIGHT[0] * LIGHT_X[1] - LIGHT[1] * LIGHT_X[0]];
const LIGHT_REACH = 1.75;

const PLACE = `#version 300 es
precision highp float;
uniform mat3 uTurn;
uniform vec3 uShift;
uniform mat3 uLight;
uniform vec3 uHeart;
vec3 place(vec3 p) { return uTurn * p + uShift; }
vec3 lit(vec3 p) { return (transpose(uLight) * (p - uHeart)) / ${LIGHT_REACH.toFixed(2)}; }
`;

const SHADOW_VERTEX = `${PLACE}
layout(location = 0) in vec3 aPosition;
void main() { vec3 p = lit(place(aPosition)); gl_Position = vec4(p.xy, -p.z, 1.); }`;

const SHADOW_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

const VERTEX = `${PLACE}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aDetail;
uniform vec2 uCenter;
uniform vec2 uScale;
out vec3 vPosition;
out vec3 vNormal;
out vec3 vShadow;
out vec3 vHand;
out vec4 vDetail;
void main() {
  vec3 p = place(aPosition);
  vec3 n = uTurn * aNormal;
  vPosition = p;
  vNormal = n;
  vHand = aPosition;
  vDetail = aDetail;
  vShadow = lit(p + n * .022) * vec3(.5, .5, -.5) + .5;
  float w = (${EYE.toFixed(1)} - p.z) / ${EYE.toFixed(1)};
  // La ou un doigt se fond dans la paume, les deux surfaces se confondent : le
  // doigt passe devant d'un cheveu, sinon elles se disputent les pixels.
  float ahead = aDetail.x > 1.5 ? .004 : 0.;
  gl_Position = vec4((p.xy - uCenter * w) * uScale, -(p.z + ahead) / 4. * w, w);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow uShadow;
uniform vec4 uA[${SEGMENTS}];
uniform vec4 uB[${SEGMENTS}];
uniform mat3 uTurn;
uniform vec3 uSkin, uShade, uDeep, uGlow, uNail, uSleeve, uSleeveShade;
in vec3 vPosition;
in vec3 vNormal;
in vec3 vShadow;
in vec3 vHand;
in vec4 vDetail;
out vec4 color;

const vec3 L = vec3(${LIGHT.map((v) => v.toFixed(5)).join(", ")});

// Trait fin : 1 au centre, 0 a \`width\` ; il s'efface quand il devient plus
// petit que \`pixel\`, la taille d'un pixel dans l'unite de x.
float line(float x, float width, float pixel) {
  float soft = max(width, pixel * 1.2);
  return (1. - smoothstep(0., soft, abs(x))) * min(1., width / soft);
}
// Ombre portee, adoucie : une petite carte lue 25 fois, poids en tente.
float shadow() {
  float sum = 0.;
  // Au-dela du fond de la carte, rien ne fait d'ombre.
  float depth = min(vShadow.z - .009, .999);
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
    float weight = float((3 - abs(i)) * (3 - abs(j)));
    sum += weight * texture(uShadow, vec3(vShadow.xy + vec2(i, j) * ${(1.45 / SHADOW_SIZE).toFixed(5)}, depth));
  }
  // La carte ne couvre que la main : la manche en sort sans ombre.
  vec2 rim = abs(vShadow.xy - .5);
  return mix(sum / 81., 1., smoothstep(.4, .48, max(rim.x, rim.y)));
}
// Ombre douce : la part du ciel que cache chaque segment de la main.
float open(vec3 p, vec3 n) {
  float sky = 1.;
  for (int i = 0; i < ${SEGMENTS}; i++) {
    vec3 ba = uB[i].xyz - uA[i].xyz;
    vec3 pa = p - uA[i].xyz;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
    vec3 d = ba * h - pa;
    float l = length(d);
    float r = mix(uA[i].w, uB[i].w, h);
    float facing = max(0., dot(d, n) / l);
    sky *= 1. - .82 * facing * min(1., r * r / (l * l));
  }
  return sky;
}

void main() {
  vec3 n = normalize(vNormal);
  int part = int(vDetail.x + .5);
  float along = vDetail.y;
  float back = vDetail.w;
  // Taille d'un pixel, le long du doigt, en travers et sur la paume.
  float px = fwidth(vDetail.y);
  float pw = fwidth(vDetail.z);
  float ph = max(fwidth(vHand.x), fwidth(vHand.y));

  // --- Details : ongles, plis de flexion, lignes de la paume ---
  float crease = 0.;
  float nail = 0.;
  float groove = 0.;
  if (part >= ${PART.finger}) {
    bool thumb = part == ${PART.thumb};
    float front = smoothstep(.1, .75, -back);
    crease += front * (line(along - 3., .024, px) * .8 + line(along - 2.02, .02, px) * (thumb ? .25 : .9) + (thumb ? 0. : line(along - 1.93, .016, px) * .5));
    if (!thumb) crease += front * line(along - 1.44, .02, px) * .8;
    float dorsal = smoothstep(.45, .95, back);
    crease += dorsal * .5 * (line(along - 2., .016, px) + line(along - 1.93, .012, px) + line(along - 2.07, .012, px) + line(along - 3.02, .014, px) * .7);
    // Ongle : une plaque aux bords arrondis sur le dos de la derniere phalange.
    vec2 size = thumb ? vec2(.72, .3) : vec2(.76, .32);
    vec2 q = vec2(vDetail.z, along - 3.6) / size;
    float shape = pow(pow(abs(q.x), 3.) + pow(abs(q.y), 3.), 1. / 3.);
    float soft = max(.03, max(pw / size.x, px / size.y));
    if (back > 0.) {
      nail = 1. - smoothstep(1. - soft, 1. + soft * .5, shape);
      groove = (1. - smoothstep(0., max(.13, soft * 1.5), abs(shape - 1.04))) * min(1., .16 / soft);
    }
  } else if (part == ${PART.palm}) {
    // Lignes de vie, de tete et de coeur.
    vec3 own = vNormal * uTurn;
    float palm = smoothstep(.25, .8, own.z);
    vec2 h = vHand.xy;
    float arc = (length((h - vec2(-.38, .12)) / vec2(.37, .63)) - 1.) * .42;
    crease += palm * line(arc, .024, ph) * smoothstep(.1, .3, h.y) * smoothstep(-.4, -.25, h.x);
    float t = clamp((h.x + .37) / .6, 0., 1.);
    crease += palm * line(h.y - .77 + .27 * pow(t, 1.7), .02, ph) * smoothstep(0., .14, t) * (1. - smoothstep(.7, 1., t)) * .8;
    t = clamp((h.x + .15) / .58, 0., 1.);
    crease += palm * line(h.y - .975 + .19 * pow(t, 1.4), .02, ph) * smoothstep(0., .2, t) * (1. - smoothstep(.75, 1., t)) * .8;
  }

  float sun = shadow();
  float sky = open(vPosition, n);
  float slope = dot(n, L);
  float key = clamp((slope + .22) / 1.22, 0., 1.) * mix(1., sun, smoothstep(-.1, .15, slope) * .94);
  // Au creux de la main fermee, un rayon isole ferait une tache claire.
  key *= mix(.35, 1., smoothstep(.3, .75, sky));
  float edge = pow(1. - clamp(n.z, 0., 1.), 3.);
  float light = (.36 + .1 * n.y + .06 * n.z) * mix(.3, 1., sky) + .62 * key * mix(.7, 1., sky) + .1 * edge * sky;

  vec3 result;
  vec3 halfway = normalize(L + vec3(0., 0., 1.));
  if (part == ${PART.sleeve}) {
    result = mix(uSleeveShade, uSleeve, smoothstep(.12, .82, light));
  } else {
    light -= .13 * min(1., crease);
    result = mix(uDeep, uShade, smoothstep(.0, .36, light));
    result = mix(result, uSkin, smoothstep(.3, .74, light));
    result = mix(result, uGlow, smoothstep(.74, 1.08, light));
    result += vec3(1., .9, .7) * pow(max(0., dot(n, halfway)), 30.) * sun * .08;
    result = mix(result, uShade, groove * .6 * (1. - nail));
    vec3 plate = mix(uShade * vec3(1., 1.12, 1.6), uNail, smoothstep(.12, .62, light));
    plate += pow(max(0., dot(n, halfway)), 70.) * sun * .22;
    result = mix(result, plate, nail * .95);
  }
  color = vec4(result, 1.);
}`;

const hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);

// Aucune teinte de peau par defaut : la main est jaune, comme sur le drapeau
// sourd, et ressort sur le bleu comme sur le turquoise.
export const HAND_COLORS = {
  uSkin: hex("#ffc93d"), uShade: hex("#ee9417"), uDeep: hex("#b4500a"), uGlow: hex("#ffe48f"),
  uNail: hex("#ffeecb"), uSleeve: hex("#ffffff"), uSleeveShade: hex("#8ea6d4"),
};

let shared;

function createRenderer() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: "low-power" });
  if (!gl) return null;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const link = (vertex, fragment) => {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
      const name = gl.getActiveUniform(program, i).name.replace("[0]", "");
      at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  };
  const caster = link(SHADOW_VERTEX, SHADOW_FRAGMENT);
  const skin = link(VERTEX, FRAGMENT);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, VERTICES * STRIDE * 4, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, TRIANGLES, gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([location, size, offset]) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset);
  });

  const map = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const [name, value] of [["MIN_FILTER", gl.LINEAR], ["MAG_FILTER", gl.LINEAR], ["WRAP_S", gl.CLAMP_TO_EDGE], ["WRAP_T", gl.CLAMP_TO_EDGE], ["COMPARE_MODE", gl.COMPARE_REF_TO_TEXTURE], ["COMPARE_FUNC", gl.LEQUAL]]) {
    gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], value);
  }
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
  gl.drawBuffers([gl.NONE]);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(skin.program);
  for (const [name, value] of Object.entries(HAND_COLORS)) if (skin.at[name]) gl.uniform3fv(skin.at[name], value);
  gl.uniform1i(skin.at.uShadow, 0);

  const starts = new Float32Array(SEGMENTS * 4);
  const ends = new Float32Array(SEGMENTS * 4);
  const scratch = new Float32Array(VERTICES * STRIDE);
  const meshes = new WeakMap();
  let loaded = null;

  // Une pose fixe garde son maillage ; en transition, un seul tampon sert.
  const meshOf = (pose, short, keep) => {
    if (!keep) return handSurface(pose, { shortSleeve: short, into: scratch });
    if (!meshes.has(pose.fingers)) meshes.set(pose.fingers, []);
    const known = meshes.get(pose.fingers);
    let entry = known.find((item) => item.thumb === pose.thumb && item.wrist === pose.wrist && item.short === short);
    if (!entry) {
      entry = { thumb: pose.thumb, wrist: pose.wrist, short, data: handSurface(pose, { shortSleeve: short }) };
      known.push(entry);
    }
    return entry.data;
  };

  return {
    canvas,
    get lost() { return gl.isContextLost(); },
    draw({ pose, view, pivot, width, height, span, center, mirrored, short = false, keep = false }) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const data = meshOf(pose, short, keep);
      if (data !== loaded || data === scratch) gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      loaded = data;

      // Les colonnes de la matrice : les trois axes de la main, une fois places.
      const place = placer({ pose, view, pivot, mirrored });
      const origin = place([0, 0, 0]);
      const columns = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].flatMap((axis) => sub(place(axis), origin));
      const heart = place([0, 0.85, 0.1]);
      handVolumes(pose).segments.forEach(({ a, b, ra, rb }, i) => {
        starts.set([...place(a), ra], i * 4);
        ends.set([...place(b), rb], i * 4);
      });
      const common = ({ program, at }) => {
        gl.useProgram(program);
        gl.uniformMatrix3fv(at.uTurn, false, columns);
        gl.uniform3fv(at.uShift, origin);
        gl.uniformMatrix3fv(at.uLight, false, [...LIGHT_X, ...LIGHT_Y, ...LIGHT]);
        gl.uniform3fv(at.uHeart, heart);
      };

      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      common(caster);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 4);
      gl.drawElements(gl.TRIANGLES, TRIANGLES.length, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      common(skin);
      const reach = Math.min(width, height);
      gl.uniform2f(skin.at.uCenter, center[0] * (mirrored ? -1 : 1), center[1]);
      gl.uniform2f(skin.at.uScale, (2 * reach) / (span * width), (2 * reach) / (span * height));
      gl.uniform4fv(skin.at.uA, starts);
      gl.uniform4fv(skin.at.uB, ends);
      gl.drawElements(gl.TRIANGLES, TRIANGLES.length, gl.UNSIGNED_SHORT, 0);
      return canvas;
    },
  };
}

// Rend null si WebGL 2 manque : l'appelant retombe alors sur la photo.
export function getRenderer() {
  if (shared?.lost) shared = undefined;
  if (shared === undefined) {
    try {
      shared = createRenderer();
    } catch (error) {
      console.error("Rendu 3D indisponible", error);
      shared = null;
    }
  }
  return shared;
}
