const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const deny=(status,message)=>json({status:"error",message},status);
const enc=new TextEncoder();
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
const parse=s=>JSON.parse(new TextDecoder().decode(decode(s)));
let keyCache={url:"",until:0,keys:[]};
class AccessError extends Error {constructor(code){super(code);this.code=code;}}
const rejectAccess=code=>{throw new AccessError(code);};
async function findKey(issuer,kid){
  const url=issuer+"/cdn-cgi/access/certs";
  let key=keyCache.url===url&&keyCache.until>Date.now()?keyCache.keys.find(k=>k.kid===kid):null;
  if(!key){
    let r;
    try{r=await fetch(url,{method:"GET",redirect:"manual",headers:{"Accept":"application/json"}});}
    catch{rejectAccess("ACCESS_JWKS_FETCH_FAILED");}
    if(!r.ok)rejectAccess("ACCESS_JWKS_HTTP_"+r.status);
    let result;
    try{result=await r.json();}catch{rejectAccess("ACCESS_JWKS_INVALID_JSON");}
    if(!Array.isArray(result.keys))rejectAccess("ACCESS_JWKS_KEYS_MISSING");
    keyCache={url,until:Date.now()+300000,keys:result.keys};
    key=result.keys.find(k=>k.kid===kid);
  }
  if(!key||key.kty!=="RSA")rejectAccess("ACCESS_SIGNING_KEY_NOT_FOUND");
  if(typeof key.n!=="string"||typeof key.e!=="string")rejectAccess("ACCESS_SIGNING_KEY_INVALID");
  // Import only public RSA material, not provider-specific optional JWK metadata.
  try{return await crypto.subtle.importKey("jwk",{kty:"RSA",n:key.n,e:key.e,alg:"RS256",ext:true},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);}
  catch{rejectAccess("ACCESS_JWK_IMPORT_FAILED");}
}
async function verifyAccess(request,issuer,aud,email){
  const token=request.headers.get("Cf-Access-Jwt-Assertion")||"";
  if(!token)rejectAccess("ACCESS_TOKEN_MISSING");
  if(token.length>16000)rejectAccess("ACCESS_TOKEN_INVALID");
  const parts=token.split(".");
  if(parts.length!==3||parts.some(p=>!/^[A-Za-z0-9_-]+$/.test(p)))rejectAccess("ACCESS_TOKEN_INVALID");
  let h,p;
  try{h=parse(parts[0]);p=parse(parts[1]);}catch{rejectAccess("ACCESS_TOKEN_DECODE_FAILED");}
  if(!h||!p||h.alg!=="RS256"||typeof h.kid!=="string"||!h.kid)rejectAccess("ACCESS_TOKEN_ALGORITHM_INVALID");
  const now=Math.floor(Date.now()/1000);
  if(p.iss!==issuer)rejectAccess("ACCESS_ISSUER_MISMATCH");
  if(!Array.isArray(p.aud)||!p.aud.includes(aud))rejectAccess("ACCESS_AUD_MISMATCH");
  if(typeof p.exp!=="number"||p.exp<=now||typeof p.iat!=="number"||p.iat>now+60||(p.nbf!==undefined&&(typeof p.nbf!=="number"||p.nbf>now+60)))rejectAccess("ACCESS_TOKEN_EXPIRED_OR_INVALID_TIME");
  if(String(p.email||"").trim().toLowerCase()!==email)rejectAccess("ACCESS_EMAIL_MISMATCH");
  const key=await findKey(issuer,h.kid);
  let valid;
  try{valid=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decode(parts[2]),enc.encode(parts[0]+"."+parts[1]));}
  catch{rejectAccess("ACCESS_SIGNATURE_CHECK_FAILED");}
  if(!valid)rejectAccess("ACCESS_SIGNATURE_INVALID");
  return true;
}
const EMP=["login","logout","getDashboard","submitAbsen","simpanIbadah","submitIzin","submitCuti","getIzinCuti","getSlipGaji","simpanReportKerja","getDaftarOutlet","getFormIsiJadwalKaryawan","submitIsiJadwalKaryawan","submitRevisiJadwal","getRevisiJadwal","getPrayerDashboard","submitPrayer","getEmployeeSchedule"];
const ADMIN=["adminLogin","adminLogout","getAdminDashboard","addKaryawan","updateKaryawan","deleteKaryawan","importKaryawan","toggleSlipGaji","getMasterLaporan","updateMasterFilter","updateMasterCheckbox","getMasterJadwal","saveMasterJadwal","toggleBukaIsiJadwal","getRevisiJadwal","approveRevisiJadwal"];
const cookieName=role=>"__Secure-sc01g_"+role;
const cookie=(role,value,maxAge)=>cookieName(role)+"="+value+"; Path=/api/"+role+"; Secure; HttpOnly; SameSite=Strict; Max-Age="+maxAge;
function readCookie(req,role){return (req.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(cookieName(role)+"="))?.slice(cookieName(role).length+1)||"";}
async function marker(token){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(token))),b=>b.toString(16).padStart(2,"0")).join("");}
const expired=()=>json({status:"error",code:"SESSION_EXPIRED",message:"Sesi berakhir. Silakan login kembali."},200);
export async function routeApi(request,env,role){
 const host=String(env.PORTAL_HOST||"").trim().toLowerCase(),mode=String(env.PORTAL_MODE||"").trim(),gas=String(env.GAS_PORTAL_URL||"").trim(),key=String(env.PORTAL_GATEWAY_KEY||"");
 const url=new URL(request.url);
 if(!/^[a-z0-9.-]+$/.test(host)||!["TEST","PRODUCTION"].includes(mode)||((mode==="PRODUCTION")!==(host==="presensisamchick.my.id"))||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gas)||!/^[a-f0-9]{64}$/.test(key))return deny(503,"Gateway portal belum dikonfigurasi.");
 if(request.method!=="POST")return deny(405,"Gunakan POST.");
 if(url.protocol!=="https:"||url.hostname!==host||request.headers.get("Origin")!=="https://"+host)return deny(403,"Host atau origin tidak diizinkan.");
 if(mode==="TEST"){
  const issuer=String(env.CF_ACCESS_TEAM_URL||"").replace(/\/$/,""),aud=String(env.CF_ACCESS_AUD||""),email=String(env.PORTAL_TESTER_EMAIL||"").toLowerCase().trim();
  if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!aud||!email.includes("@"))return deny(503,"Access TEST belum dikonfigurasi.");
  try{await verifyAccess(request,issuer,aud,email);}catch{return deny(403,"Akses TEST tidak diizinkan.");}
 }
 if(!request.headers.get("Content-Type")?.startsWith("application/json"))return deny(415,"Format permintaan tidak valid.");
 if(Number(request.headers.get("Content-Length")||0)>7500000)return deny(413,"Lampiran terlalu besar.");
 let phase="READ_REQUEST";
 const backendFail=(code,message="Server belum dapat dihubungi. Coba lagi.")=>json({status:"error",code:mode==="TEST"?code:"SERVER_ERROR",message:mode==="TEST"?message+" ["+code+"]":message},502);
 try{
  const raw=await request.text();if(raw.length>7500000)return deny(413,"Lampiran terlalu besar.");
  phase="PARSE_REQUEST";
  const body=JSON.parse(raw),actions=role==="admin"?ADMIN:EMP;
  if(!body||typeof body!=="object"||Array.isArray(body)||!actions.includes(body.action))return deny(403,"Rute tidak diizinkan.");
  const isLogin=body.action==="login"||body.action==="adminLogin",isLogout=body.action==="logout"||body.action==="adminLogout";
  phase="SESSION_CHECK";
  const token=readCookie(request,role);
  if(!isLogin&&(!/^[a-f0-9-]{72}$/i.test(token)||body.sessionToken!==await marker(token)))return expired();
  body.sessionToken=isLogin?"":token;body._gatewayKey=key;body._portalRole=role;body._portalMode=mode;
  body._clientIp=request.headers.get("CF-Connecting-IP")||"unknown";
  phase="GAS_POST";
  let resp=await fetch(gas,{method:"POST",redirect:"manual",headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify(body)});
  // GAS ContentService: POST once; follow only verified Google content URLs using GET.
  // Workers compatibility_date 2026-12-19 may reject redirect:"error" before sending.
  // Manual redirect works without the fetch_redirect_error compatibility flag.
  let previousUrl=gas, hops=0;
  const redirectStatuses=[301,302,303,307,308];
  while(redirectStatuses.includes(resp.status)){
   if(hops===0&&[307,308].includes(resp.status))return backendFail("GAS_POST_REDIRECT_DENIED","Redirect POST backend tidak diizinkan.");
   if(++hops>4)return backendFail("GAS_REDIRECT_LIMIT","Pengalihan backend terlalu banyak.");
   phase="GAS_REDIRECT_URL";
   const location=resp.headers.get("Location");
   if(!location)return backendFail("GAS_REDIRECT_MISSING","Alamat respons backend tidak tersedia.");
   const target=new URL(location,previousUrl);
   if(target.protocol!=="https:"||target.hostname!=="script.googleusercontent.com"||target.username||target.password||target.port)return backendFail("GAS_REDIRECT_DENIED","Redirect backend tidak diizinkan.");
   previousUrl=target.href;
   phase="GAS_REDIRECT_GET";
   // No POST body, gateway key, Cookie, or Authorization is forwarded.
   resp=await fetch(previousUrl,{method:"GET",redirect:"manual"});
  }
  if(!resp.ok)return backendFail("GAS_HTTP_"+resp.status,"Server belum terhubung.");
  phase="GAS_READ_RESPONSE";
  const responseText=await resp.text();
  phase="GAS_JSON_PARSE";
  let result;try{result=JSON.parse(responseText);}catch{return backendFail("GAS_NON_JSON","Respons backend bukan JSON.");}
  if(!result||typeof result!=="object"||Array.isArray(result))return backendFail("GAS_JSON_SHAPE","Respons backend tidak valid.");
  let setCookie=null;
  if(isLogin&&result.status==="success"){
   phase="LOGIN_SESSION_FORMAT";
   const t=result.sessionToken;
   if(!/^[a-f0-9-]{72}$/i.test(String(t||"")))return backendFail("LOGIN_TOKEN_INVALID","Backend belum menggunakan versi yang sesuai.");
   phase="LOGIN_MARKER";
   setCookie=cookie(role,t,21600);result.sessionToken=await marker(t);
  }else{delete result.sessionToken;if(isLogout||result.code==="SESSION_EXPIRED")setCookie=cookie(role,"",0);}
  phase="WORKER_RESPONSE";
  const out=json(result);if(setCookie)out.headers.append("Set-Cookie",setCookie);return out;
 }catch{return backendFail(phase+"_FAILED");}
}
export default {async fetch(request,env){
 const u=new URL(request.url),p=u.pathname,host=String(env.PORTAL_HOST||"").toLowerCase().trim();
 if(p==="/api/employee")return routeApi(request,env,"employee");
 if(p==="/api/admin")return routeApi(request,env,"admin");
 if(p==="/api"||p.startsWith("/api/"))return deny(404,"Endpoint tidak tersedia.");
 if(host&&u.hostname!==host)return new Response("Host tidak diizinkan.",{status:403});
 const asset=await env.ASSETS.fetch(request),h=new Headers(asset.headers);
 if(p==="/"||p==="/index"||p==="/index.html"||p==="/admin"||p==="/admin.html"||p==="/sw.js"||p==="/manifest.json")h.set("Cache-Control","no-store");
 h.set("X-Content-Type-Options","nosniff");h.set("Referrer-Policy","no-referrer");h.set("X-Frame-Options","DENY");h.set("Permissions-Policy","camera=(self), geolocation=(self), microphone=()");
 return new Response(asset.body,{status:asset.status,headers:h});
}};
