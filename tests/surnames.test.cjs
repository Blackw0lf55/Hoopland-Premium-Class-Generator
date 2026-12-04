const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const pools = html.slice(html.indexOf("const NAMES = {"), html.indexOf("const APPEARANCE_PALETTES"));
const chooser = html.slice(html.indexOf("function surnameKey("), html.indexOf("function makePlayer("));
const context = vm.createContext({});
const { names, poolForCountry, key, choose } = vm.runInContext(
  `${pools}\nfunction pick(items) { return items[Math.floor(Math.random() * items.length)]; }\n${chooser}
   ({ names: NAMES, poolForCountry: namePoolForCountry, key: surnameKey, choose: chooseClassSurname })`,
  context
);

function draw(pool, counts) {
  const name = choose(pool, counts);
  const normalized = key(name);
  counts.set(normalized, (counts.get(normalized) || 0) + 1);
  return name;
}

test("country name pools provide varied, non-duplicate first and last names", () => {
  for (const [country,pool] of Object.entries(names)) {
    for (const field of ["female","male","last"]) {
      const normalized=pool[field].map(key);
      assert.equal(new Set(normalized).size,normalized.length,`${country} ${field}`);
      assert.ok(normalized.length >= (field==="last" ? 90 : 30),`${country} ${field}`);
    }
  }
});

test("Japanese and European fictional players use their country or regional name pool", () => {
  assert.equal(poolForCountry("JP"),names.JP);
  assert.ok(names.JP.male.includes("Haruto"));
  assert.ok(names.JP.female.includes("Sakura"));
  assert.ok(names.JP.last.includes("Tanaka"));
  for (const country of ["AT","BA","BE","BG","CH","DE","ES","FI","FR","HR","HU","IE",
    "LT","ME","NL","RO","RS","RU","SI","TR","UK"]) {
    assert.notEqual(poolForCountry(country),names.US,country);
  }
});

test("additional country pools are loaded by country and preserve gendered surnames", () => {
  const c=vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","data/country-name-pools.js"),"utf8"),c);
  const lookup=vm.runInContext(pools+"\nnamePoolForCountry",c);
  for (const country of ["AT","CH","NL","HR","FI","HU","RO","RU","SI","TR","IN","NG","ZA","SN","UZ"]) {
    const data=c.window.HOOPLAND_COUNTRY_NAMES[country];
    for (const gender of ["0","1"]) {
      const pool=lookup(country,gender);
      assert.equal(pool.male,data.male);
      assert.equal(pool.female,data.female);
      assert.equal(pool.last,data.last || (gender==="1"?data.femaleLast:data.maleLast));
      assert.ok(pool.male.length>=30 && pool.female.length>=30 && pool.last.length>=50,country);
    }
  }
  assert.notDeepEqual(Array.from(lookup("RU","0").last),Array.from(lookup("RU","1").last));
  assert.throws(()=>vm.runInNewContext(pools+"\nnamePoolForCountry('AT')",{window:{}}),/could not be loaded/);
});

test("every selectable country has a dedicated pool for both genders", () => {
  const c=vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","data/country-name-pools.js"),"utf8"),c);
  const countries=html.slice(html.indexOf("const NBA_COUNTRY_COUNTS = {"),html.indexOf("const NAMES = {"));
  const {codes,lookup,curated}=vm.runInContext(`${countries}\n${pools}
    ({codes:COUNTRIES.map(([code])=>code),lookup:namePoolForCountry,curated:ADDITIONAL_COUNTRY_NAMES})`,c);
  for (const country of codes) for (const gender of ["0","1"]) {
    const pool=lookup(country,gender);
    for (const field of ["male","female","last"]) assert.ok(pool[field].length>=5,`${country} ${field}`);
    assert.ok(names[country] || curated[country] || c.window.HOOPLAND_COUNTRY_NAMES[country],country);
  }
  for(const [country,entry] of Object.entries(curated)) for(const [field,values] of Object.entries(entry))
    assert.equal(new Set(values.map(key)).size,values.length,`${country} ${field}`);
  assert.ok(lookup("IE","1").female.includes("Aoife"));
  assert.ok(lookup("HK","0").last.includes("Chan"));
  assert.ok(lookup("EG","1").female.includes("Mariam"));
});

test("large female classes use a broader pool without repeating first names prematurely", () => {
  assert.ok(names.US.female.length>=300);
  const counts=new Map();
  const selected=Array.from({length:300},()=>draw(names.US.female,counts));
  assert.equal(new Set(selected.map(key)).size,300);
});

test("Philippines and Indonesia have large distinct name pools for both genders", () => {
  for(const country of ["PH","ID"]) {
    const pool=poolForCountry(country);
    for(const field of ["male","female","last"]){
      assert.ok(pool[field].length>=120,`${country} ${field}: ${pool[field].length}`);
      assert.equal(new Set(pool[field].map(key)).size,pool[field].length,field);
      assert.ok(pool[field].every(name=>/^[A-Za-z]+$/.test(name)),field);
      const counts=new Map();
      assert.equal(new Set(Array.from({length:120},()=>key(draw(pool[field],counts)))).size,120,field);
    }
  }
});

test("each country can supply 70 distinct surnames", () => {
  for (const [country, pool] of Object.entries(names)) {
    const counts = new Map();
    const selected = Array.from({ length: 70 }, () => draw(pool.last, counts));
    assert.equal(new Set(selected.map(key)).size, 70, country);
    assert.ok(selected.every(name => pool.last.includes(name)), country);
  }
});

test("exhausted pools reuse least-used names, including previously used real surnames", () => {
  const counts = new Map([["smith", 2]]);
  const pool = ["Smith", "SMITH", "Jones", "Brown"];
  assert.notEqual(key(draw(pool, counts)), "smith");
  assert.notEqual(key(draw(pool, counts)), "smith");
  for (let i = 0; i < 50; i++) draw(pool, counts);
  assert.ok(Math.max(...counts.values()) - Math.min(...counts.values()) <= 1);
  assert.throws(() => choose([], counts), /Missing surnames/);
});

test("large US classes avoid repeats, including surnames already used by real players", () => {
  const counts = new Map([["smith", 1], ["jones", 1], ["williams", 1]]);
  const selected = Array.from({length: 250}, () => draw(names.US.last, counts));
  assert.equal(new Set(selected.map(key)).size, 250);
  assert.ok(selected.every(name => !["smith", "jones", "williams"].includes(key(name))));
});
