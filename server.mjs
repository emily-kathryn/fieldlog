import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const categories = ['Bird','Mammal','Reptile','Amphibian','Fish','Invertebrate','Plant','Other'];
const statuses = ['Confirmed','Uncertain'];
const token = () => randomBytes(32).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const hashPassword = (password, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
const passwordMatches = (password, stored) => {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash,'hex'), Buffer.from(hashPassword(password,salt).split(':')[1],'hex'));
};
const string = (value, label, min, max) => {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw fail(400, `${label} must be ${min ? `${min}–` : 'at most '}${max} characters.`);
  return value.trim();
};
function observation(body) {
  const species = string(body.species,'Species',1,100);
  const location = string(body.location,'Location',1,120);
  const notes = string(body.notes ?? '', 'Notes',0,2000);
  if (!categories.includes(body.category)) throw fail(400,'Choose a valid category.');
  if (!statuses.includes(body.status)) throw fail(400,'Choose a valid identification status.');
  const date = body.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || date < '1900-01-01' || date > new Date().toISOString().slice(0,10)) throw fail(400,'Enter a valid observation date, not in the future.');
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > 100000) throw fail(400,'Count must be a whole number between 1 and 100,000.');
  return [species,body.category,location,date,body.count,body.status,notes];
}
async function jsonBody(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) throw fail(415,'Expected JSON.');
  let size = 0; const chunks = [];
  for await (const chunk of req) { size += chunk.length; if (size > 16384) throw fail(413,'Request too large.'); chunks.push(chunk); }
  try { const body=JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error(); return body; } catch { throw fail(400,'Invalid JSON request.'); }
}
const csv = value => { let s=String(value ?? ''); if (/^[\s\u0000]*[=+@-]|^[\t\r\n]/.test(s)) s="'"+s; return `"${s.replaceAll('"','""')}"`; };
export function createApp({ dbPath = process.env.DB_PATH || join(root,'data','fieldlog.sqlite'), secure = process.env.COOKIE_SECURE === '1', origin = process.env.APP_ORIGIN } = {}) {
  if (secure && !origin) throw Error('Set APP_ORIGIN to the public HTTPS URL when COOKIE_SECURE=1.');
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath),{recursive:true});
  const db=new DatabaseSync(dbPath);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS observations(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, species TEXT NOT NULL, category TEXT NOT NULL, location TEXT NOT NULL, date TEXT NOT NULL, count INTEGER NOT NULL CHECK(count>0), status TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)), created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS obs_user_date ON observations(user_id,date);`);
  const attempts=new Map();
  const publicFiles = new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/styles.css',['styles.css','text/css; charset=utf-8']]]);
  function newSession(res, userId) {
    const id=token(), csrf=token(), expires=Date.now()+7*86400000;
    db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
    db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(digest(id),userId,csrf,expires);
    res.setHeader('Set-Cookie',`fieldlog_session=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure?'; Secure':''}`);
    return csrf;
  }
  function session(req) {
    const id=(req.headers.cookie||'').match(/(?:^|;\s*)fieldlog_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    return id ? db.prepare('SELECT s.id AS session_id,s.csrf,u.id,u.username,u.email,u.created FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.id=? AND s.expires>?').get(digest(id),Date.now()) : undefined;
  }
  const profile = ({id,username,email,created}) => ({id,username,email,created});
  function throttle(req) {
    const now=Date.now(); for (const [key,value] of attempts) if (value.until <= now) attempts.delete(key);
    const ip=req.socket.remoteAddress || 'unknown'; const entry=attempts.get(ip)||{n:0,until:now+600000};
    if (++entry.n>25) throw fail(429,'Too many authentication attempts. Try again in 10 minutes.');
    attempts.set(ip,entry);
  }
  function owned(id,userId) { const row=db.prepare('SELECT * FROM observations WHERE id=? AND user_id=?').get(id,userId); if (!row) throw fail(404,'Observation not found.'); return row; }
  function list(userId,params) {
    const filters=['user_id=?'], args=[userId];
    const q=(params.get('q')||'').trim().slice(0,100);
    if(q){filters.push("(instr(lower(species),lower(?))>0 OR instr(lower(location),lower(?))>0 OR instr(lower(notes),lower(?))>0)");args.push(q,q,q);}
    const category=params.get('category'); if(category){if(!categories.includes(category))throw fail(400,'Invalid category.');filters.push('category=?');args.push(category);}
    if(params.get('favorite')==='1')filters.push('favorite=1');
    const status=params.get('status');if(status){if(!statuses.includes(status))throw fail(400,'Invalid status.');filters.push('status=?');args.push(status);}
    const order=({newest:'date DESC,id DESC',oldest:'date ASC,id ASC',species:'species COLLATE NOCASE ASC,id ASC',count:'count DESC,id DESC'})[params.get('sort')||'newest'];
    if(typeof order !== 'string')throw fail(400,'Invalid sort.');
    return db.prepare(`SELECT * FROM observations WHERE ${filters.join(' AND ')} ORDER BY ${order}`).all(...args);
  }
  const server=http.createServer(async(req,res)=>{
    const headers={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cache-Control':'no-store'};
    for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
    if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
    try {
      const url=new URL(req.url,'http://localhost'), path=url.pathname, method=req.method;
      if(method==='GET'&&publicFiles.has(path)){const [file,type]=publicFiles.get(path);res.writeHead(200,{'Content-Type':type});return res.end(readFileSync(join(root,'public',file)));}
      if(!path.startsWith('/api/'))throw fail(404,'Page not found.');
      if(!['GET','POST','PATCH','DELETE'].includes(method))throw fail(405,'Method not allowed.');
      if(method!=='GET'){
        const expected=origin || `http://${req.headers.host}`;
        if(req.headers.origin!==expected)throw fail(403,'Request origin not allowed.');
      }
      if(method==='POST'&&['/api/register','/api/login'].includes(path)){
        throttle(req);const body=await jsonBody(req);
        const username=string(body.username,'Username',3,32);
        if(!/^[A-Za-z0-9_]+$/.test(username))throw fail(400,'Username may contain letters, numbers and underscores only.');
        if(typeof body.password!=='string'||body.password.length>128||body.password.length<1)throw fail(400,'Invalid password length.');
        let user;
        if(path==='/api/register'){
          const email=string(body.email,'Email',3,254).toLowerCase();
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw fail(400,'Enter a valid email address.');
          if(body.password.length<12||/^\d+$/.test(body.password)||body.password.toLowerCase().includes(username.toLowerCase()))throw fail(400,'Use at least 12 characters and avoid your username or all-number passwords.');
          if(db.prepare('SELECT 1 FROM users WHERE username=? OR email=?').get(username,email))throw fail(409,'That username or email is already in use.');
          const result=db.prepare('INSERT INTO users(username,email,password) VALUES(?,?,?)').run(username,email,hashPassword(body.password));
          user=db.prepare('SELECT * FROM users WHERE id=?').get(result.lastInsertRowid);
        }else{
          user=db.prepare('SELECT * FROM users WHERE username=?').get(username);
          // Perform the same expensive derivation for unknown accounts.
          if(!passwordMatches(body.password,user?.password || '00000000000000000000000000000000:'+ '0'.repeat(128))||!user)throw fail(401,'Incorrect username or password.');
        }
        const existing=session(req);if(existing)db.prepare('DELETE FROM sessions WHERE id=?').run(existing.session_id);
        return send(path==='/api/register'?201:200,{user:profile(user),csrf:newSession(res,user.id)});
      }
      const s=session(req);if(!s)throw fail(401,'Please sign in to continue.');
      if(method!=='GET'&&req.headers['x-csrf-token']!==s.csrf)throw fail(403,'Invalid security token. Refresh and try again.');
      if(path==='/api/session'&&method==='GET')return send(200,{user:profile(s),csrf:s.csrf});
      if(path==='/api/logout'&&method==='POST'){db.prepare('DELETE FROM sessions WHERE id=?').run(s.session_id);res.setHeader('Set-Cookie',`fieldlog_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`);return send(200,{ok:true});}
      if(path==='/api/observations'&&method==='GET')return send(200,list(s.id,url.searchParams));
      if(path==='/api/observations'&&method==='POST'){
        const fields=observation(await jsonBody(req));const result=db.prepare('INSERT INTO observations(user_id,species,category,location,date,count,status,notes) VALUES(?,?,?,?,?,?,?,?)').run(s.id,...fields);return send(201,owned(result.lastInsertRowid,s.id));
      }
      const match=path.match(/^\/api\/observations\/(\d+)(\/favorite)?$/);
      if(match){const id=Number(match[1]);if(!Number.isSafeInteger(id))throw fail(404,'Observation not found.');owned(id,s.id);
        if(match[2]&&method==='PATCH'){const body=await jsonBody(req);if(typeof body.favorite!=='boolean')throw fail(400,'Invalid favorite value.');db.prepare('UPDATE observations SET favorite=? WHERE id=? AND user_id=?').run(Number(body.favorite),id,s.id);return send(200,owned(id,s.id));}
        if(!match[2]&&method==='GET')return send(200,owned(id,s.id));
        if(!match[2]&&method==='PATCH'){const fields=observation(await jsonBody(req));db.prepare('UPDATE observations SET species=?,category=?,location=?,date=?,count=?,status=?,notes=? WHERE id=? AND user_id=?').run(...fields,id,s.id);return send(200,owned(id,s.id));}
        if(!match[2]&&method==='DELETE'){db.prepare('DELETE FROM observations WHERE id=? AND user_id=?').run(id,s.id);return send(200,{ok:true});}
      }
      if(path==='/api/stats'&&method==='GET'){
        const stats=db.prepare('SELECT COUNT(*) AS observations,COUNT(DISTINCT lower(species)) AS species,COUNT(DISTINCT lower(location)) AS locations,COALESCE(SUM(count),0) AS individuals,SUM(favorite) AS favorites FROM observations WHERE user_id=?').get(s.id);
        const breakdown=db.prepare('SELECT category,COUNT(*) AS total FROM observations WHERE user_id=? GROUP BY category ORDER BY total DESC,category').all(s.id);return send(200,{...stats,favorites:stats.favorites||0,breakdown});
      }
      if(path==='/api/export'&&method==='GET'){
        const rows=list(s.id,url.searchParams);const fields=['species','category','location','date','count','status','notes','favorite'];
        res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="fieldlog-observations.csv"'});return res.end([fields.join(','),...rows.map(r=>fields.map(f=>csv(r[f])).join(','))].join('\r\n')+'\r\n');
      }
      throw fail(404,'Endpoint not found.');
    }catch(error){if(!error.status)console.error(error);if(!res.headersSent)send(error.status||500,{error:error.status?error.message:'Unexpected server error. Please try again.'});else res.end();}
  });
  server.on('close',()=>db.close());return {server,db};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){const port=Number(process.env.PORT||3000);const {server}=createApp();server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`FieldLog running at http://localhost:${port}`));}
