'use strict';
const assert = require('node:assert/strict');
const { FieldSave } = require('./save.js');

class FakeStorage {
 constructor() { this.items = new Map(); this.full = false; }
 getItem(k) { return this.items.get(k) ?? null; }
 setItem(k,v) {
  if (this.full) throw new DOMException('Quota exceeded', 'QuotaExceededError');
  this.items.set(k, String(v));
 }
}
const host = new FakeStorage();
host.setItem('theseus-picture-format', 'wide');
const store = new FieldSave(host);
assert.equal(store.read(0x30), 1);
assert.equal(store.getItem('theseus-picture-format'), 'wide');
assert.equal(store.read(0x2c), 0x56534346);
store.setItem('return-copy-043-basin-v1','{"seed":341}');
const unicode=String.fromCharCode(0xd800)+'虹';
store.setItem('全角',unicode);
assert.equal(store.getItem('全角'),unicode);
assert.equal(store.length,3);
assert.equal(store.key(0),'return-copy-043-basin-v1');
assert.equal(store.key(10),null);

const where = store.ram.findIndex((x,i,a)=>x===119 && a[i+1]===105 && a[i+2]===100 && a[i+3]===101);
assert(where>8);
store.write(0x28,where);store.write(0x2c,0x646c6f67); // "gold" overwrites "wide"
assert.equal(store.getItem('theseus-picture-format'),'gold');
const pos=FieldSave.USER_OFFSET+3;
store.write(0x28,pos);store.write(0x2c,0xf0c00143);assert.equal(store.read(0x28),pos+4);
store.write(0x30,1);
assert(host.getItem('field-station-043').length<2048);
const second=new FieldSave(host);
assert.equal(second.getItem('theseus-picture-format'),'gold');
second.write(0x28,pos);assert.equal(second.read(0x2c),0xf0c00143);
second.removeItem('theseus-picture-format');
assert.equal(store.getItem('theseus-picture-format'),null);
assert.equal(new FieldSave(host).getItem('theseus-picture-format'),null);
assert.equal(host.getItem('theseus-picture-format'),'wide');

const snapshot=host.getItem('field-station-043');
host.full=true;
assert.throws(()=>store.setItem('return-copy-043-basin-v1','damaged'),{name:'QuotaExceededError'});
assert.equal(host.getItem('field-station-043'),snapshot);
assert.equal(store.getItem('return-copy-043-basin-v1'),'{"seed":341}');
store.write(0x28,pos);store.write(0x2c,0xdeadbeef);store.write(0x30,1);
assert.equal(store.read(0x30),0);
assert.equal(host.getItem('field-station-043'),snapshot);
host.full=false;store.write(0x30,1);assert.equal(store.read(0x30),1);
assert.throws(()=>store.setItem('oversize','x'.repeat(FieldSave.USER_OFFSET)),{name:'QuotaExceededError'});
store.clear();assert.equal(store.length,0);store.write(0x28,pos);assert.equal(store.read(0x2c),0xdeadbeef);
store.write(0x28,FieldSave.SIZE-1);store.write(0x2c,0x1234);assert.equal(store.read(0x28),FieldSave.SIZE);
store.write(0x28,FieldSave.SIZE-1);assert.equal(store.read(0x2c),0x34);
for(const storage of [null,{getItem(){throw new DOMException('', 'SecurityError')}},
 {getItem(){return null},setItem(){throw new DOMException('', 'SecurityError')}}]){
 const vol=new FieldSave(storage);
 vol.setItem('area','lake');assert.equal(vol.getItem('area'),'lake');assert.equal(vol.read(0x30),0);
}
const a=new FakeStorage(),b=new FakeStorage(),x=new FieldSave(a),y=new FieldSave(b);
x.setItem('z','1');x.setItem('a','2');y.setItem('a','2');y.setItem('z','1');
assert.equal(a.getItem('field-station-043'),b.getItem('field-station-043'));
console.log('FieldSave: migration, guest/SDK byte compatibility, sparse snapshot, quota recovery, disabled storage and deterministic order passed');
