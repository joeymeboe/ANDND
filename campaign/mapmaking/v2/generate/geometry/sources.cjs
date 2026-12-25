'use strict';
// Offline authoring. Paths are fixed inside the private archive. No filename
// supplied by a room, a survey or a player is passed to the filesystem.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../../../../../private');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = value => sha(JSON.stringify(value));
const check = (ok, code) => { if (!ok) throw Object.assign(Error(code), {finding:code}); };
const valid = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
function bytes(file) {
  const s = fs.lstatSync(file);
  check(file.startsWith(root + path.sep) && fs.realpathSync(file) === file &&
    s.isFile() && s.nlink === 1 && s.uid === process.getuid() && !(s.mode & 0o077),
    'unsafe-survey-file');
  return fs.readFileSync(file);
}

// Read a pinned plan once per unchanged file, never once per room. A stale
// file, a missing optional PNG decoder or a different map forces a hold.
let cached;
function plan(expected) {
  check(valid(expected), 'missing-map-pin');
  const file = path.join(root, 'campaigns/stage5/map-native.png');
  const s = fs.lstatSync(file, {bigint:true});
  const key = [s.dev, s.ino, s.size, s.ctimeNs, expected].join('/');
  if (key !== cached?.key) {
    const png = bytes(file);
    check(sha(png) === expected, 'stale-map');
    const {PNG} = require('../../review/source/compare.cjs');
    cached = {key, image:PNG.sync.read(png)};
  }
  return cached.image;
}

function archive({id, prior}) {
  check(/^[a-z0-9][a-z0-9-]{0,95}$/.test(id) && prior.id === id &&
    /^5\.[234]$/.test(prior.group) && /^chat[1-4]$/.test(prior.author) &&
    valid(prior.decision), 'invalid-survey-reference');
  const folder = path.join(root, 'room-builder/v1', prior.group, prior.author, id);
  const files = {};
  function load(name) {
    const b = bytes(path.join(folder, name));
    files[name] = sha(b);
    const data = JSON.parse(b);
    check(data?.id === id && !data.permissions?.length, 'foreign-survey');
    return data;
  }
  const decision = load('decision.json');
  check(prior.decision === files['decision.json'] && decision.author === prior.author &&
    decision.group === prior.group && decision.state === prior.state, 'stale-decision');
  const surveyName = decision.files?.trace ?? decision.files?.survey;
  check(['source-trace.json', 'survey.json'].includes(surveyName), 'missing-survey');
  const survey = load(surveyName);
  const registered = (decision.files.registered ?? decision.files.register) === 'registered.json'
    ? load('registered.json') : null;
  const map = survey.pins?.raster ?? survey.image ?? survey.map;
  return {files, map, survey, registered};
}

// Other maps can supply their own authoring inputs directly, without local
// dossier access. Raster coordinates use the registered floor's native axes.
function sources(input, context, hold) {
  const manual = context.survey || context.registered || context.image || input.raster;
  let src = {};
  if (!manual && !input.entry?.room && input.prior?.decision && context.archive !== false) {
    try {
      src = archive(input);
      src.image = plan(src.map);
    } catch (e) {
      if (e.finding && !['missing-survey','missing-map-pin'].includes(e.finding)) throw e;
      hold(e.finding ?? 'survey-source-unavailable');
      return {source:'register'};
    }
  }
  const survey = context.survey ?? src.survey;
  const registered = context.registered ?? src.registered;
  if (survey) check(survey.id === input.id && !survey.permissions?.length, 'foreign-survey');
  const image = context.image ?? input.raster ?? src.image;
  const source = src.files ? 'archive' : manual ? 'provided' : 'register';
  const provenance = src.files ? {files:src.files, map:src.map} : {};
  if (image && !src.files) provenance.map = pin([image.width,image.height,
    image.calibration ?? null, sha(Buffer.from(image.data ?? image.pixels ?? []))]);
  if (survey) provenance.survey = pin(survey);
  if (registered) provenance.registered = pin(registered);
  return {survey, registered, image, source, provenance};
}
module.exports = {sources, check, pin};
