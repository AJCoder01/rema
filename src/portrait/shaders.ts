// The first pass shades the museum scan. Vertex colour stores the fraction of
// the sky visible at each point, so curls and creases retain their shadows.
export const marbleVertex = `
  attribute vec4 color;
  varying vec3 surfaceNormal;
  varying float exposure;
  varying vec3 stone;
  void main() {
    surfaceNormal = normalMatrix * normal;
    exposure = color.r;
    stone = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

export const marbleFragment = `
  varying vec3 surfaceNormal;
  varying float exposure;
  varying vec3 stone;
  void main() {
    vec3 n = normalize(surfaceNormal);
    float key = max(0., dot(n, normalize(vec3(-1.,.65,-.04))));
    float rim = max(0., dot(n, normalize(vec3(.72,.58,-.63))));
    float grain = fract(sin(dot(floor(stone.xy*1700.), vec2(12.9,78.2)))*43758.5);
    float light = (.13 + 1.16*key + .34*pow(rim,3.)) * pow(exposure,1.25);
    light += (grain-.5)*.033;
    gl_FragColor = vec4(clamp(light,0.,1.),0.,0.,1.);
  }
`;

export const screenVertex = `
  varying vec2 tex;
  void main() {
    tex = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

// Sample the same lit surface through a refracting lens and through a halftone
// screen. Coordinates are CSS pixels so the dots stay legible on high-DPI screens.
export const screenFragment = `
  uniform sampler2D portrait;
  uniform vec2 size;
  uniform vec2 centre;
  uniform float radius;
  uniform float scroll;
  varying vec2 tex;
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx)*.1031);
    p3 += dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float marble(vec2 uv) {
    vec4 v = texture2D(portrait,uv);
    return mix(.045,v.r,v.a);
  }
  void main() {
    vec2 p = tex*size;
    vec2 grid = p / (size.x <= 820. ? 8. : 6.67);
    float grain = hash(floor(p*1.5));
    float speck = hash(floor(grid));
    float dotMask = 1.-smoothstep(.035,.16,length(fract(grid)-.5));
    float stars = dotMask*(.235+.41*pow(speck,5.));
    float veil = .5+.5*sin(grid.x*.14+sin(grid.y*.05+scroll)*2.);
    vec3 dark = vec3(.038,.037,.048);
    vec3 col = dark + stars*(.58+veil*.48) + (grain-.5)*.016;
    col += vec3(.038,.006,.001)*pow(veil,28.)*smoothstep(.18,.6,tex.x);
    float pitch = 2.35;
    vec2 cell = floor(p/pitch);
    vec2 offset = fract(p/pitch)-.5;
    vec4 shade = texture2D(portrait,(cell+.5)*pitch/size);
    float value = clamp((shade.r-.05)*1.18+(hash(cell)-.5)*.48*smoothstep(0.,.25,shade.r),0.,1.);
    float ink = 1.-smoothstep(sqrt(value)*.65-.10,sqrt(value)*.65+.06,length(offset));
    vec3 printColor = mix(dark,vec3(.97,.955,.92),ink*(.89+.11*grain));
    col = mix(col,printColor,shade.a);
    vec2 d = (p-centre)/radius;
    float r = length(d);
    if (r < 1.02) {
      float edge = pow(min(1.,r),5.);
      vec2 ray = d*(.76-.23*edge);
      vec2 uv = (centre+ray*radius)/size;
      vec2 fringe = d*(.35+2.7*edge)/size;
      vec3 glass = vec3(marble(uv+fringe),marble(uv),marble(uv-fringe));
      glass *= vec3(1.,.985,.965);
      glass += .11*edge + .22*pow(max(0.,dot(d,vec2(-.62,.77))),11.);
      vec2 lines = abs(fract((uv*size-centre)/vec2(radius*.82,radius*.68)+vec2(.17,.35))-.5);
      float wire = max(1.-smoothstep(.001,.008,lines.y),
        (1.-smoothstep(.001,.006,lines.x))*step(.5,fract(p.y/7.)));
      glass = mix(glass,vec3(1.,.16,.05),wire*.45);
      glass += (grain-.5)*.075;
      float ring = 1.-smoothstep(.3,1.25,abs(r-1.)*radius);
      col = mix(col,glass,1.-smoothstep(-.65,.65,(r-1.)*radius));
      col = mix(col,mix(vec3(1.,.26,.06),vec3(.84,.08,.35),tex.y),ring*.73);
    }
    gl_FragColor=vec4(col,1.);
  }
`;
