// Everything wet. Drawn live over the settled picture of the house, in display space.
import * as THREE from 'three';
import { TONE, COARSE, CAPTURE, coarse } from '../lib/stage.js';

export const ROOF = { hx: 3.95, hz: 3.05, top: 5.68, eave: 2.3 };
const COMMON = /* glsl */`
uniform float uFall, uFlow, uLift, uAmount, uFar; uniform vec2 uRes, uNF; uniform sampler2D uDepth, uAcc;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); } vec2 h2(float n){ return fract(sin(vec2(n*127.1,n*311.7))*43758.5453); }
float lin(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
uniform sampler2D uText[2]; uniform vec4 uRect[2]; uniform vec3 uInk; uniform vec2 uTextOn; uniform vec4 uQuiet[8]; uniform vec2 uSpan;
float quiet(vec2 px){ float k=1.; for(int i=0;i<8;i++){ vec4 r=uQuiet[i]; vec2 d=max(max(r.xy-px,px-r.xy-r.zw),0.); k*=smoothstep(0.,1.,length(d)/(uRes.y*.028)); } return k; }
float word(sampler2D t,vec4 r,float on,vec2 uv){ if(on<=0.) return 0.; vec2 q=(vec2(uv.x,1.-uv.y)*uRes-r.xy)/r.zw; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 0.; return texture2D(t,vec2(q.x,1.-q.y)).a*on; }
float words(vec2 uv){ float m=max(word(uText[0],uRect[0],uTextOn.x,uv),word(uText[1],uRect[1],uTextOn.y,uv)); if(m<=0.) return 0.; float o=0.; for(int i=0;i<4;i++){ vec2 e=vec2(float(i&1),float(i>>1))-.5; o+=step(uFar*1.22,lin(texture2D(uDepth,uv+e/uRes).r)); } return m*o*.25; }
vec3 oetf(vec3 c){ return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
float roofAt(vec2 p){ if(abs(p.x)>${ROOF.hx}||abs(p.y)>${ROOF.hz}+uLift*.72) return 0.; float y=${ROOF.top}-abs(p.y); if(p.y>0.) y+=uLift*1.4142; return min(y,${ROOF.top}+uLift*.7071); }
`;
const _c = new THREE.Vector3(), FLIP = new THREE.Matrix4().makeScale(1, -1, 1);
const OVER = { transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false };

export class Rain {
  constructor(stage) {
    this.stage = stage; this.flow = 1; this.amount = 1; this.lift = 0; this.wet = 1; this.t = CAPTURE ? 7.31 : 0;
    const u = this.u = { uFall: { value: this.t }, uFlow: { value: 1 }, uLift: { value: 0 }, uAmount: { value: 1 }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2(0.1, 100) }, uDepth: { value: stage.rt.depthTexture }, uAcc: { value: stage.acc.texture }, uCam: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(0.62, 0.74, 0.80) }, uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uExp: stage.exposure, uFar: { value: 20 }, uSpan: { value: new THREE.Vector2(25, 17) }, uText: { value: [null, null] }, uRect: { value: [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(0, 0, 1, 1)] }, uInk: { value: new THREE.Color(1, 1, 1) }, uTextOn: { value: new THREE.Vector2() }, uQuiet: { value: Array.from({ length: 8 }, () => new THREE.Vector4(-1e5, -1e5, 0, 0)) }, uWet: { value: 1 }, uFog: { value: new THREE.Color() } };
    this.scene = new THREE.Scene();
    this.scene.add(this.type(u), this.ground(u), this.runoff(u), this.splash(u), this.drops(u));
    this.mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: CAPTURE ? 0 : 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); u.uMirror.value = this.mirror.texture; this.mcam = new THREE.PerspectiveCamera();
  }
  quads(n, mk) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(n * 4); let s = 1234567; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const m = new THREE.Mesh(g, mk); m.frustumCulled = false; return m; }
  drops(u) {
    // a falling drop is a streak as long as the shutter was open. Stop time and it is a small round lens.
    return this.quads(COARSE ? 9000 : 32000, new THREE.ShaderMaterial({ ...OVER, uniforms: u, vertexShader: `${COMMON} attribute vec4 seed; uniform vec3 uCam,uCenter; varying vec2 q; varying float vLen,vZ,vA,vBead,vPx; varying vec2 vC,vAx;
      void main(){ const float H=11.; float near=step(.80,seed.w); vec2 span=mix(uSpan,vec2(6.5,5.5),near); vec2 c=mix(uCenter.xz,mix(uCam.xz,uCenter.xz,.16),near);
        float sp=mix(6.5,9.5,fract(seed.w*7.3)); float y=H-mod(seed.z*H+uFall*sp,H); vec2 wind=vec2(.16,.05); vec2 at=seed.xy*span+(H*.5-y)*wind, rel=mod(at-c+span*.5,span)-span*.5; vec2 ed=1.-smoothstep(vec2(.42),vec2(.5),abs(rel)/span);
        vec3 p=vec3(c.x+rel.x,y,c.y+rel.y);
        float bead=1.-smoothstep(.0,.30,uFlow); float r=mix(.0055,mix(.011,.021,h1(seed.x*91.)),bead)*mix(1.,mix(.34,.72,bead),near); float L=r+sp*.022*uFlow; vec3 dir=normalize(vec3(-wind.x,-1.,-wind.y));
        vec4 a=projectionMatrix*viewMatrix*vec4(p-dir*L,1.), b=projectionMatrix*viewMatrix*vec4(p+dir*L,1.), m=projectionMatrix*viewMatrix*vec4(p,1.);
        float ok=step(roofAt(p.xz)+.02,p.y)*step(.35,m.w)*smoothstep(0.,.06,uAmount*1.06-fract(seed.z*37.));
        vec2 sa=a.xy/a.w*uRes*.5, sb=b.xy/b.w*uRes*.5, ax=sb-sa; float al=length(ax); ax=al>1e-3?ax/al:vec2(0.,1.); vec2 nx=vec2(-ax.y,ax.x);
        float pr=r*projectionMatrix[1][1]*uRes.y*.5/m.w, w=max(pr,.62); vA=min(1.,pr/.62)*ok*ed.x*ed.y*(1.-smoothstep(uFar*.8,uFar*1.35,m.w)); vBead=bead; vPx=w; float hl=max(al*.5,w); vLen=hl/w; q=vec2(position.x,position.y*vLen); vZ=m.w; vC=m.xy/m.w*.5+.5; vAx=nx; { vec2 c=(m.xy/m.w*vec2(.5,-.5)+.5)*uRes; float qk=quiet(c); vA*=mix(mix(.35,1.,qk),qk,bead); for(int i=0;i<2;i++){ vec2 d=step(uRect[i].xy,c)*step(c,uRect[i].xy+uRect[i].zw); vA*=1.-bead*d.x*d.y*uTextOn[i]*smoothstep(.0045,.0085,w/uRes.y); } }
        vec2 s=m.xy/m.w*uRes*.5+nx*position.x*(w+.7)+ax*position.y*(hl+.7); q*=vec2((w+.7)/w,(hl+.7)/hl); gl_Position=vec4(s/(uRes*.5),0.,1.)*ok; }`,
      fragmentShader: `${COMMON} uniform vec3 uTint; varying vec2 q; varying float vLen,vZ,vA,vBead,vPx; varying vec2 vC,vAx;
      void main(){ vec2 uv=gl_FragCoord.xy/uRes; if(lin(texture2D(uDepth,uv).r)<vZ-.02) discard; float e=max(abs(q.y)-(vLen-1.),0.)*sign(q.y); vec2 n=vec2(q.x,e); float d=dot(n,n); float edge=1.-smoothstep(.72,1.06,d); if(edge<=0.) discard;
        // bead: the scene arrives upside down and small, as it does through any ball of water
        vec2 k=vAx*n.x+vec2(-vAx.y,vAx.x)*-n.y; vec3 c=vec3(0.); if(vBead>0.) for(int i=0;i<4;i++){ vec2 j=k+(vec2(float(i&1),float(i>>1))-.5)*.6/vPx; vec2 ru=clamp(vC-j*vec2(uRes.y/uRes.x,1.)*(.26+.26*dot(j,j)),.004,.996); vec3 t=texture2D(uAcc,ru).rgb; c+=.25*mix(t,uInk*uInk,words(ru)); }
        float nz=sqrt(max(0.,1.-d));
        vec3 N=normalize(vec3(k,nz)); float f=pow(1.-nz,3.); c=c*1.12+uTint*(.34*f)+vec3(.95,.98,1.)*pow(max(dot(N,normalize(vec3(-.45,.72,.55))),0.),60.)*.9; c*=1.-.45*smoothstep(.55,1.,d)*(1.-f);
        vec3 bead=oetf(c); float sa=.34*(1.-d)*(1.-d*.5)*(1.-.7*abs(q.y)/max(vLen,1.)); gl_FragColor=vec4(mix(uTint*1.12,bead,vBead),mix(sa,1.,vBead)*edge*vA); }` }));
  }
  type(u) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = this.words = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: u, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `${COMMON} void main(){ float k=words(gl_FragCoord.xy/uRes); if(k<=.002) discard; gl_FragColor=vec4(uInk,k); }` })); m.frustumCulled = false; m.renderOrder = -3; return m;
  }
  splash(u) {
    return this.quads(COARSE ? 1800 : 5200, new THREE.ShaderMaterial({ ...OVER, uniforms: u, vertexShader: `${COMMON} attribute vec4 seed; varying vec2 q; varying float vZ,vA;
      void main(){ float t=uFall*2.6+seed.x*9., k=floor(t), f=t-k; float g=floor(seed.y*1300.); vec2 r=h2(g+k*17.13); bool roof=seed.z>.42; vec2 xz=roof?vec2((r.x-.5)*7.8,(r.y-.5)*6.+(uLift>.02?uLift*.7071*step(.5,r.y):0.)):vec2((r.x-.5)*17.,3.1+r.y*6.);
        float y0=roofAt(xz); float a=seed.w*6.2831; vec2 v=vec2(cos(a),sin(a))*mix(.25,.75,fract(seed.w*31.)); float vy=mix(.8,1.7,fract(seed.z*57.)), tt=f*.42; vec3 p=vec3(xz.x+v.x*tt,y0+.045+vy*tt-4.9*tt*tt,xz.y+v.y*tt);
        vec4 m=projectionMatrix*viewMatrix*vec4(p,1.); float pr=.0065*projectionMatrix[1][1]*uRes.y*.5/m.w, w=max(pr,.6); vA=min(1.,pr/.6)*(1.-f)*step(fract(seed.x*71.),uAmount)*step(y0-.02,p.y); vZ=m.w; vA*=quiet((m.xy/m.w*vec2(.5,-.5)+.5)*uRes); q=position.xy*1.3; gl_Position=vec4((m.xy/m.w*uRes*.5+position.xy*w*1.3)/(uRes*.5),0.,1.)*step(.001,vA); }`,
      fragmentShader: `${COMMON} uniform vec3 uTint; varying vec2 q; varying float vZ,vA; void main(){ if(lin(texture2D(uDepth,gl_FragCoord.xy/uRes).r)<vZ-.05) discard; float d=dot(q,q); gl_FragColor=vec4(uTint*1.25,(1.-smoothstep(.3,1.,d))*vA*.75); }` }));
  }
  ground(u) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...OVER, uniforms: u, vertexShader: `uniform mat4 uMirrorM; varying vec3 w; varying vec4 mp; varying float vZ; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; mp=uMirrorM*vec4(w,1.); vec4 c=viewMatrix*vec4(w,1.); vZ=-c.z; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `${COMMON} ${TONE.film} uniform sampler2D uMirror; uniform float uExp,uWet; uniform vec3 uCam; varying vec3 w; varying vec4 mp; varying float vZ;
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=h1(dot(i,vec2(1.,57.))),b=h1(dot(i+vec2(1,0),vec2(1.,57.))),c=h1(dot(i+vec2(0,1),vec2(1.,57.))),d=h1(dot(i+1.,vec2(1.,57.))); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      vec2 rings(vec2 p,float s){ vec2 g=p/s, i=floor(g), o=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y); float k=dot(c,vec2(12.7,71.3)), t=uFall*1.5+h1(k)*7., n=floor(t), f=t-n; if(h1(k+n*3.1)>uAmount) continue; vec2 q=c+.2+.6*h2(k+n*7.7)-g; float d=length(q), r=f*.95; float wv=sin((d-r)*42.)*exp(-pow((d-r)*9.,2.))*(1.-f)*(1.-f); o+=q/max(d,.01)*wv; } return o; }
      void main(){ vec2 uv=gl_FragCoord.xy/uRes; if(lin(texture2D(uDepth,uv).r)<vZ*.997-.06) discard; vec3 V=normalize(uCam-w); float far=1.-smoothstep(uFar*.35,uFar*1.3,vZ); vec2 n=(rings(w.xz,.34)+.7*rings(w.xz+3.7,.55))*far*.030+(vec2(vn(w.xz*2.1+uFall*.35),vn(w.xz*2.1+9.-uFall*.3))-.5)*.012;
        float pud=smoothstep(.36,.62,vn(w.xz*.42+3.)*.6+vn(w.xz*1.3)*.28+vn(w.xz*5.)*.12); float lod=mix(4.2,1.5,pud); vec2 m=mp.xy/mp.w*.5+.5; m+=vec2(n.x,n.y*1.6)*mix(1.6,1.,pud);
        vec3 c=vec3(0.); float tw=0.; for(int k=-2;k<=2;k++){ float a=1.-abs(float(k))*.3; c+=a*textureLod(uMirror,m+vec2(0.,float(k)*mix(.012,.0015,pud)),lod).rgb; tw+=a; } c/=tw;
        float F=.02+.98*pow(1.-max(V.y,0.),4.2); float k=clamp(F*mix(.42,1.05,pud),0.,.92)*uWet; k*=1.-smoothstep(uFar*1.05,uFar*2.,vZ); gl_FragColor=vec4(oetf(tone(c*uExp)),k); }` })); m.frustumCulled = false; m.renderOrder = -2; m.position.y = 0.004; return m;
  }
  runoff(u) {
    // a skin of moving water on both slopes
    const g = new THREE.Group(); g.renderOrder = -1; this.skins = [];
    for (const side of [1, -1]) { const geo = new THREE.PlaneGeometry(7.9, 4.3, 1, 1); const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...OVER, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...u, uSide: { value: side } }, vertexShader: `uniform float uLift,uSide; varying vec2 p; varying float vZ; varying vec3 w; void main(){ p=vec2(position.x,position.y+2.15); float s=p.y,n=.085+(uSide>0.?uLift:0.); w=vec3(position.x,2.25+(s+n)*.70711,uSide*(3.05+(n-s)*.70711)); vec4 c=viewMatrix*vec4(w,1.); vZ=-c.z; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `${COMMON} uniform vec3 uTint,uCam; uniform float uSide,uWet; varying vec2 p; varying float vZ; varying vec3 w; float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=h1(dot(i,vec2(1.,57.))),b=h1(dot(i+vec2(1,0),vec2(1.,57.))),c=h1(dot(i+vec2(0,1),vec2(1.,57.))),d=h1(dot(i+1.,vec2(1.,57.))); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){ if(lin(texture2D(uDepth,gl_FragCoord.xy/uRes).r)<vZ-.10) discard; float s=p.y; vec2 a=vec2(p.x*13.+vn(vec2(p.x*3.,s*2.))*2.2,s*1.5+uFall*1.7); float r=pow(vn(a)*vn(a*vec2(2.3,.8)+vec2(4.,uFall*1.1)),2.2); float step_=smoothstep(.0,.05,fract(s/.2))*(1.-smoothstep(.06,.28,fract(s/.2))); vec3 N=vec3(0.,.7071,uSide*.7071), V=normalize(uCam-w); float F=.12+.88*pow(1.-abs(dot(N,V)),3.); float edge=smoothstep(0.,.1,3.95-abs(p.x)); gl_FragColor=vec4(uTint*(r*1.5+step_*.05)*F*uWet*edge*smoothstep(.03,.25,uAmount),1.); }` })); m.frustumCulled = false; g.add(m); this.skins.push(m); }
    return g;
  }
  // reflection of the house in the wet ground: only redrawn when the picture underneath changes
  reflect(renderer, scene, cam, hide) {
    const m = this.mcam, W = Math.max(2, this.stage.W >> 1), H = Math.max(2, this.stage.H >> 1); if (this.mirror.width !== W || this.mirror.height !== H) this.mirror.setSize(W, H);
    // mirrored twice, so triangle winding survives; the picture comes out upside down and the lookup uses the same matrix
    m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrix.elements[9] *= -1; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
    m.matrixWorld.copy(FLIP).multiply(cam.matrixWorld).multiply(FLIP); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.matrix.copy(m.matrixWorld); m.layers.mask = cam.layers.mask;
    this.u.uMirrorM.value.copy(m.projectionMatrix).multiply(m.matrixWorldInverse); const v = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
    coarse(true); renderer.setRenderTarget(this.mirror); renderer.render(scene, m); coarse(false); hide.forEach((o, i) => { o.visible = v[i]; });
  }
  live() { return this.flow > 0.0005 && this.amount > 0.001; }
  draw(r, cam, dt) {
    const u = this.u, s = this.stage; this.t += dt * this.flow; u.uFall.value = this.t; u.uFlow.value = this.flow; u.uLift.value = this.lift; u.uAmount.value = this.amount; u.uWet.value = this.wet; u.uRes.value.set(s.W, s.H); u.uNF.value.set(cam.near, cam.far); u.uCam.value.copy(cam.position); _c.set(0, 0, 0.5).unproject(cam).sub(cam.position).normalize(); u.uCenter.value.copy(cam.position).addScaledVector(_c, s.pose.dist).setY(0); u.uFar.value = s.pose.dist; u.uSpan.value.set(Math.min(27, Math.max(11, s.pose.dist * 0.4617 * cam.aspect * 1.5)), COARSE ? 13 : 17); this.words.visible = u.uTextOn.value.x + u.uTextOn.value.y > 0; r.render(this.scene, cam);
  }
}
