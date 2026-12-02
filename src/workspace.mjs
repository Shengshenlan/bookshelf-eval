import { createHash } from 'node:crypto';
import { getQuickJS } from 'quickjs-emscripten';
import { zipSync, unzipSync, strFromU8, strToU8 } from 'fflate';

const QuickJS = await getQuickJS();
const MAX = 48 * 1024;
export const hash = (x) => createHash('sha256').update(x).digest('hex');
function short(s, cap = MAX) {
  if (typeof s !== 'string' || Buffer.byteLength(s) > cap) throw Error('expected bounded text');
  return s;
}
function pathOf(p) {
  short(p, 180);
  if (!p || p.split('/').some(s => !s || ['.','..','__proto__','constructor','prototype'].includes(s) || !/^[\p{L}\p{N}_. -]+$/u.test(s))) throw Error('invalid workspace path');
  return p;
}
function diff(a, b) {
  return [...new Set([...a.keys(), ...b.keys()])].filter(k => a.has(k) !== b.has(k) || (a.has(k) && hash(a.get(k)) !== hash(b.get(k)))).sort();
}
export class Workspace {
  constructor(files) {
    this.files = new Map(files instanceof Map ? files : Object.entries(files));
    this.initial = new Map(this.files);
    this.trace = [];
  }
  clone() { return new Workspace(this.files); }
  changes() { return diff(this.initial, this.files); }
  stamp() { return hash(JSON.stringify([...this.files.keys()].sort().map(k => [k, hash(this.files.get(k))]))); }
  perform(action) {
    const event = {n:this.trace.length+1, action, reads:[], writes:[], before:this.stamp()};
    this.trace.push(event);
    const files = this.files;
    function get(p) {
      p = pathOf(p); event.reads.push(p);
      if (!files.has(p)) throw Error(`no such file: ${p}`);
      return files.get(p);
    }
    function set(p, v) {
      p = pathOf(p);
      if (files.size >= 128 && !files.has(p)) throw Error('workspace file limit');
      const size = s => typeof s === 'string' ? Buffer.byteLength(s) : s.length;
      if (size(v) > MAX || [...files.entries()].reduce((n,[k,s]) => n + (k === p ? 0 : size(s)), size(v)) > 512 * 1024) throw Error('workspace byte limit');
      event.writes.push(p); files.set(p,v);
    }
    const read = p => { const s = get(p); if (typeof s !== 'string') throw Error('binary file; use open_book'); return s; };
    const write = (p,s) => { set(p,short(s)); return 'written'; };
    const remove = p => { p = pathOf(p); if (!files.has(p)) throw Error('no such file'); event.writes.push(p); files.delete(p); return 'removed'; };
    const list = () => [...files.keys()].sort();
    try {
      let value;
      switch (action.op) {
        case 'ls': value = list(); break;
        case 'read': value = read(action.path); break;
        case 'write': value = write(action.path,action.text); break;
        case 'remove': value = remove(action.path); break;
        case 'replace': {
          const s = read(action.path), from = short(action.from), to = short(action.to);
          if (!from || s.indexOf(from)<0 || s.indexOf(from) !== s.lastIndexOf(from)) throw Error('from must match exactly once');
          value = write(action.path,s.replace(from, () => to)); break;
        }
        case 'open_book': {
          const bytes = get(action.path); if (typeof bytes === 'string') throw Error('not a ZIP file');
          // Binary files can only be made by pack(), under the same size budget, stored without compression.
          const entries = unzipSync(bytes), html = strFromU8(entries['index.html'] ?? new Uint8Array());
          const images = [...html.matchAll(/<img\b[^>]*?\bsrc\s*=\s*(["'])(.*?)\1/gi)].map(m => {
            const src = m[2], entry = entries[src.replace(/^\.\//,'')];
            return {src, found:entry instanceof Uint8Array && entry.length>0, sha256:entry instanceof Uint8Array ? hash(entry) : null};
          });
          value = {sha256:hash(bytes), entries:Object.keys(entries), title:html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '', images, offline:!!html && images.length>0 && images.every(i => i.found)}; break;
        }
        case 'run': {
          const src = read(action.path); const args = action.args ?? [];
          if (!Array.isArray(args) || args.length>16) throw Error('args must be a short string array');
          args.forEach(s => short(s,1024)); event.program = hash(src);
          // No Node eval, OS filesystem, process, shell, dynamic module loader or network in the guest.
          const vm = QuickJS.newContext();
          try {
            vm.runtime.setMemoryLimit(12*1024*1024); vm.runtime.setMaxStackSize(256*1024);
            const end = Date.now()+500; vm.runtime.setInterruptHandler(() => Date.now()>=end);
            let calls = 0;
            const bridge = (name, fn) => {
              const handle = vm.newFunction(name,(...argv) => {
                if (++calls>512) throw Error('guest I/O limit');
                const vals = argv.map(h => { if (vm.typeof(h) !== 'string') throw Error('text argument required'); return short(vm.getString(h)); });
                return vm.newString(fn(...vals));
              });
              vm.setProp(vm.global,name,handle); handle.dispose();
            };
            bridge('__read',read); bridge('__write',write); bridge('__remove',remove);
            bridge('__list',() => JSON.stringify(list())); bridge('__exists',p => files.has(pathOf(p))?'1':'0');
            bridge('__pack',(p,s) => {
              const obj = JSON.parse(s); if (!obj || Array.isArray(obj) || typeof obj!=='object' || Object.keys(obj).length>32) throw Error('bad entries');
              const entries = Object.create(null);
              for (const [k,v] of Object.entries(obj)) { pathOf(k); if (['__proto__','constructor','prototype'].includes(k)) throw Error('invalid entry'); entries[k]=strToU8(short(v)); }
              set(p,zipSync(entries,{level:0,mtime:new Date(2020,0,1)})); return p;
            });
            const code = `const fs = Object.freeze({read:__read, write:__write, remove:__remove, ls:()=>JSON.parse(__list()), exists:p=>__exists(p)==='1'}); const pack=(path,entries)=>__pack(path,JSON.stringify(entries));\n${src}\n;JSON.stringify(main(${JSON.stringify(args)}) ?? null)`;
            const r = vm.evalCode(code, action.path, {type:'global'});
            if (r.error) {
              try { const msg = vm.getProp(r.error,'message'); try { throw Error(vm.typeof(msg)==='string'?vm.getString(msg).slice(0,240):'guest exception'); } finally { msg.dispose(); } } finally { r.error.dispose(); }
            }
            try { if (vm.typeof(r.value)!=='string') throw Error('main must return a JSON value'); value = JSON.parse(short(vm.getString(r.value))); } finally { r.value.dispose(); }
          } finally { vm.dispose(); }
          break;
        }
        default: throw Error('unknown workspace operation');
      }
      event.result = {ok:true,value};
    } catch(e) { event.result = {ok:false,error:String(e.message).slice(0,300)}; }
    event.after = this.stamp(); event.reads = [...new Set(event.reads)]; event.writes = [...new Set(event.writes)];
    return event.result;
  }
}
