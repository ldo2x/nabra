/* The field: one sheet of steel cloth under a light.
   A height map is lit from above and by the pointer. Low isolation crumples the
   sheet and adds grain; high isolation irons it into long folds. The voice runs
   through it as a low ripple. Every input arrives already eased.
   Copied from docs/design/style-v4/field.js; the app adds the low-power hint. */
const FRAG = `
precision highp float;
uniform vec2 R; uniform float T, L, LI, TE, ON, G, H, Z; uniform vec3 C, M;
uniform sampler2D S; uniform vec3 O, V;   /* the sound: its past, where it starts, how far along it is */
float h1(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h1(i), h1(i+vec2(1,0)), u.x), mix(h1(i+vec2(0,1)), h1(i+1.), u.x), u.y); }
const mat2 rot = mat2(.8, .6, -.6, .8);
float f2(vec2 p){ return n(p)*.66 + n(rot*p*2.03+3.1)*.34; }
float busy;
vec2 m;
float crease(float x){ return sqrt(x*x + .0012 + (1. - busy)*.02); }   /* sharp when noisy, rounded when calm */
vec2 src;
/* The user's own voice, pressed into the sheet: rings leave the mic, low sounds downwards
   in wide folds and high ones upwards in fine ones. What the cleaning took away is grit
   that dies next to the mic. Returns the kept part, the removed part, the age and the band. */
vec4 heard(vec2 p){
  vec2 d = p - src; float r = max(length(d), .001) * (.94 + .12*n(p*2.1 + T*.12));
  float a = max((r - O.z)*32., 0.), f = acos(clamp(-d.y/r, -1., 1.)) / 3.14159;
  vec2 s = texture2D(S, vec2((V.x - a - .5)/64., .03 + .94*f)).ra;
  float rim = smoothstep(-.02, .05, r - O.z);
  s.x *= exp(-a*.034) * (1. - smoothstep(46., 60., a));
  s.y *= exp(-a*.11) * (1. - smoothstep(30., 50., a));
  return vec4(s * rim * V.y, a, f);
}
float swell(vec4 s){ return sin(s.z*mix(.62, 2.1, s.w*s.w) - V.z); }
float voiced(vec2 p){
  if (V.y < .004) return 0.;
  vec4 s = heard(p);
  return s.x*(swell(s)*mix(.15, .036, s.w) + .06) + s.y*n(p*9. + T*2.)*.05;
}
float height(vec2 p){
  float said = voiced(p);
  vec2 d = p - m; float near = M.z * exp(-dot(d,d)*5.);
  p -= d * near * .16;                                    /* the sheet gives under the pointer */
  vec2 q = vec2(f2(p*.85 + vec2(0., T*.05)), f2(p*.85 + vec2(5.2, 1.3) - T*.04));
  float big = f2(p*vec2(.55, 1.25) + q*1.9 + vec2(T*.03, 0.));
  float s = sin(p.y*1.8 + p.x*.5 + big*5.4);
  float y = s*.46 + big*.55;
  y += L * .10 * sin(p.x*7. + q.y*6. - T*2.2) * (.35 + q.x);  /* the voice */
  vec2 c = p*4.6 + q*2.5;
  float crumple = crease(n(c + T*.5) - .5)*1.1 + crease(n(rot*c*2.3 - T*.7) - .5)*.62 + n(rot*c*5.6 + T*1.4)*.22;
  return y + said + busy*busy*busy*crumple*.62 + busy*busy*(1. - busy)*n(c*.9 + T*.3)*.5;
}
void main(){
  vec2 uv = gl_FragCoord.xy / R; float asp = R.x / R.y;
  vec2 sc = vec2(max(asp, .7), max(1., .7/asp));
  vec2 p = (uv - .5) * vec2(asp, 1.) * Z;
  m = (M.xy - .5) * vec2(asp, 1.) * Z;
  src = (O.xy - .5) * vec2(asp, 1.) * Z;
  busy = 1. - mix(C.x, C.y, smoothstep(.12, .88, C.z > .5 ? 1. - uv.y : 1. - uv.x));
  const float e = .012;
  float y0 = height(p), yx = height(p + vec2(e, 0.)), yy = height(p + vec2(0., e));
  vec3 N = normalize(vec3((y0 - yx)/e*.42, (y0 - yy)/e*.42, 1.));
  /* light from above */
  vec3 K = normalize(vec3(.18, .86, .42));
  float fall = exp(-pow((1. - uv.y)*1.35, 1.7)) ;
  float key = max(dot(N, K), 0.);
  float sheen = pow(max(dot(N, normalize(K + vec3(0,0,1))), 0.), 14.);
  float v = key*(.10 + .60*fall)*LI + sheen*fall*mix(.52, .3, busy)*LI + fall*LI*.05;
  v *= .82 + .42*L;
  /* the pointer is a lamp just above the sheet */
  vec3 D = vec3(m - p, .34); float dd = dot(D, D); vec3 P = D / sqrt(dd);
  float lamp = M.z * (.055 + .05*H) / (.09 + dd*(1.7 + H*.8));
  v += lamp * (max(dot(N, P), 0.)*.85 + pow(max(dot(N, normalize(P + vec3(0,0,1))), 0.), 22.)*.75) * mix(.45, 1., ON);
  float grit = 0.;
  if (V.y > .004) {                                       /* crests shine, and the noise is only grain */
    vec4 s = heard(p); float crest = .5 + .5*swell(s);
    v = v*(1. - .45*s.x - .35*s.y) + s.x*(.05 + .62*crest*crest*crest);
    grit = s.y*(1. - .6*s.x);
  }
  v *= mix(.34, 1., ON);
  v = v / (1. + v*.28);
  vec3 c0 = vec3(.020,.035,.051), c1 = vec3(.067,.094,.125), c2 = vec3(.243,.306,.357), c3 = vec3(.561,.620,.659), c4 = vec3(.839,.855,.867);
  vec3 col = mix(c0, c1, smoothstep(0., .16, v));
  col = mix(col, c2, smoothstep(.10, .42, v)); col = mix(col, c3, smoothstep(.34, .72, v)); col = mix(col, c4, smoothstep(.62, 1.02, v));
  col *= mix(vec3(1.), TE > 0. ? vec3(1.07, 1., .92) : vec3(.92, 1., 1.07), abs(TE)*.8);
  col += (h1(gl_FragCoord.xy + fract(G)*317.) - .5) * (.014 + .085*busy*busy + .30*grit) * mix(.4, 1., ON);
  gl_FragColor = vec4(col, 1.);
}`;

class Field {
  constructor(canvas, res) {
    this.cv = canvas; this.res = res;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" });
    if (!gl) throw new Error("no webgl");
    this.gl = gl;
    const pr = gl.createProgram();
    [[gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"], [gl.FRAGMENT_SHADER, FRAG]].forEach(([type, src]) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(pr, s);
    });
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    ["R", "T", "L", "C", "LI", "TE", "ON", "G", "M", "H", "Z", "O", "V"].forEach((k) => (this.u[k] = gl.getUniformLocation(pr, k)));
    this.v = { T: 7, L: 0.2, C: 0.8, C2: null, axis: 0, LI: 0.8, TE: 0, ON: 1, MX: 0.5, MY: 0.5, MZ: 0, H: 0, Z: 1.5, OX: 0.5, OY: 0.5, OR: 0.2, head: 0, heard: 0, phase: 0 };
    /* 64 moments by 32 bands: kept in one channel, removed in the other */
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, 64, 32, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, new Uint8Array(64 * 32 * 2));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }
  size(w, h) {
    const d = Math.min(devicePixelRatio || 1, 1.5) * this.res;
    const W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
  }
  /* one moment of sound: 32 pairs of bytes */
  moment(column, pairs) {
    const gl = this.gl;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, column, 0, 1, 32, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, pairs);
  }
  draw(grain = Math.random()) {
    const { gl, u, v, cv } = this;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(u.R, cv.width, cv.height);
    ["T", "L", "LI", "TE", "ON", "H", "Z"].forEach((k) => gl.uniform1f(u[k], v[k]));
    gl.uniform3f(u.C, v.C, v.C2 ?? v.C, v.axis);
    gl.uniform3f(u.M, v.MX, v.MY, v.MZ);
    gl.uniform3f(u.O, v.OX, v.OY, v.OR);
    gl.uniform3f(u.V, v.head, v.heard, v.phase);
    gl.uniform1f(u.G, grain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
