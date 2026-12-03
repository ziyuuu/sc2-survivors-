import fs from 'node:fs';
import path from 'node:path';
import { parseSync, transformSync } from 'rolldown/utils';

const entry = 'src/main.ts';
const codeFile = /\.(?:ts|m?js)$/;
const cardId = /^(?:([A-Z]+)-)?([WGBPNO]\d{2})$/;
const cardArrays = {
  ARMED_CARDS: 'armed',
  DOOMSDAY_CARDS: 'doomsday',
  BIO_CARDS: 'bio',
  ZERG_SWARM_CARDS: 'swarm',
  EVOLUTION_CARDS: 'evolution',
};
const contractFiles = {
  plague: 'zerg-plague-design-20261124',
  psionic: 'protoss-psionic-cards-20261126',
  unity: 'protoss-unity-contract-20261127',
  archaeology: 'protoss-archaeology-contract-20261128',
};
const prefixes = {
  M: 'doomsday', BIO: 'bio', ZSW: 'swarm', EVO: 'evolution',
  ZPL: 'plague', PSI: 'psionic', UNI: 'unity', ARC: 'archaeology',
};
const branches = ['armed', ...Object.values(prefixes)];

function filesIn(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
    const file = path.posix.join(directory, item.name);
    return item.isDirectory() ? filesIn(file) : [file];
  }).sort();
}

function parsed(result, file) {
  if (result.errors.length) throw Error(file + ': ' + JSON.stringify(result.errors[0]));
  return result;
}

function walk(node, visit, parent) {
  visit(node, parent);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) if (child?.type) walk(child, visit, node);
    } else if (value?.type) {
      walk(value, visit, node);
    }
  }
}

function lineLookup(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === '\n') starts.push(i + 1);
  return offset => {
    let left = 0;
    let right = starts.length;
    while (left + 1 < right) {
      const mid = (left + right) >>> 1;
      if (starts[mid] <= offset) left = mid;
      else right = mid;
    }
    return left + 1;
  };
}

const files = filesIn('src');
const code = files.filter(file => codeFile.test(file));
const fileSet = new Set(files);
const edges = new Map();
const outside = new Set();
const unresolved = [];
const indirect = [];
const loops = [];
const bodies = new Map();
const cards = {};
const shortIds = new Map();
const references = new Set();

function recordCardIds(branch, ids) {
  if (ids.some(id => typeof id !== 'string' || !cardId.test(id))) {
    throw Error('Unrecognized card ID in ' + branch);
  }
  shortIds.set(branch, ids.map(id => id.split('-').at(-1)));
  cards[branch] = {
    count: ids.length,
    unique: new Set(ids).size,
    purpleNodes: ids.filter(id => /(^|-)N\d+$/.test(id)).length,
    orange: ids.filter(id => /(^|-)O\d+$/.test(id)).length,
  };
}

// An ID may be used in a cue or a purchase condition. Its presence does not prove the effect.
function indexSimulationCards(file, program) {
  const name = path.posix.basename(file);
  const family = name.startsWith('zerg-swarm') ? 'swarm'
    : branches.find(branch => name.startsWith(branch + '-') || name === branch + '.ts');
  walk(program, (node, parent) => {
    let raw;
    if (node.type === 'Literal' && typeof node.value === 'string') {
      raw = node.value;
    } else if (node.type === 'Identifier' && !parent?.computed) {
      const member = parent?.type === 'MemberExpression' && parent.property === node;
      const key = parent?.type === 'Property' && parent.key === node;
      if (member || key) raw = node.name;
    }
    if (!raw) return;
    const match = cardId.exec(raw);
    if (!match) return;
    // Unprefixed W01-style keys are meaningful only in the corresponding branch.
    const branch = match[1] ? prefixes[match[1]] : family;
    if (branch) references.add(branch + '/' + match[2]);
  });
}

const functionNodes = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
function indexSyntax(file, source, program) {
  const line = lineLookup(source);
  walk(program, (node, parent) => {
    if (node.type === 'VariableDeclarator' && Object.hasOwn(cardArrays, node.id.name)) {
      let array = node.init;
      while (array.type === 'TSAsExpression' || array.type === 'TSSatisfiesExpression') {
        array = array.expression;
      }
      recordCardIds(cardArrays[node.id.name], array.elements.map(row => row.arguments[0].value));
    }
    if (node.type === 'WhileStatement' || node.type === 'DoWhileStatement' ||
        (node.type === 'ForStatement' && !node.test)) {
      loops.push({ file, line: line(node.start), kind: node.type });
    }
    if (!functionNodes.has(node.type) || node.body.type !== 'BlockStatement' || node.body.body.length < 3) return;
    const body = source.slice(node.body.start, node.body.end).replaceAll('\r\n', '\n');
    if (body.length < 160) return;
    const id = node.id?.name ?? parent?.key?.name ?? parent?.id?.name ?? '(callback)';
    if (!bodies.has(body)) bodies.set(body, []);
    bodies.get(body).push({ file, line: line(node.start), id });
  });
}

function localFile(from, request) {
  if (!request.startsWith('.')) return;
  const base = path.posix.join(path.posix.dirname(from), request.split('?')[0]);
  const suffixes = ['', '.ts', '.js', '.mjs', '.json', '/index.ts', '/index.js'];
  const candidates = suffixes.map(suffix => base + suffix);
  const found = candidates.find(file => fileSet.has(file));
  if (found) return found;
  const external = candidates.find(file => !file.startsWith('src/') && fs.existsSync(file) && fs.statSync(file).isFile());
  if (external) outside.add(external);
  else unresolved.push([from, request]);
}

for (const file of code) {
  const source = fs.readFileSync(file, 'utf8');
  const original = parsed(parseSync(file, source), file);
  // This generated table contains a type import and literal material data.
  if (file !== 'src/render/materials/unit-material-catalog.ts') indexSyntax(file, source, original.program);
  const js = file.endsWith('.ts') ? parsed(transformSync(file, source, { target: 'esnext' }), file).code : source;
  const runtime = parsed(parseSync('module.mjs', js), file);
  if (file.startsWith('src/simulation/') && !file.includes('/persistence/') &&
      !/(-state|run-state|build-progress)\.ts$/.test(file)) {
    indexSimulationCards(file, runtime.program);
  }
  const requests = runtime.module.staticImports.map(row => row.moduleRequest.value);
  for (const row of runtime.module.staticExports) {
    for (const item of row.entries) if (item.moduleRequest) requests.push(item.moduleRequest.value);
  }
  for (const row of runtime.module.dynamicImports) {
    const raw = js.slice(row.moduleRequest.start, row.moduleRequest.end);
    if (/^(['"])[^'"]*\1$/.test(raw)) requests.push(raw.slice(1, -1));
    else indirect.push(file);
  }
  const resolved = requests.map(request => localFile(file, request));
  edges.set(file, new Set(resolved.filter(target => target && codeFile.test(target))));
}

// Tarjan's algorithm visits just the production entry and its transitive value imports.
const stamp = new Map();
const low = new Map();
const stack = [];
const onStack = new Set();
const cycles = [];
function visitImports(file) {
  stamp.set(file, stamp.size);
  low.set(file, stamp.get(file));
  stack.push(file);
  onStack.add(file);
  for (const target of edges.get(file)) {
    if (!stamp.has(target)) {
      visitImports(target);
      low.set(file, Math.min(low.get(file), low.get(target)));
    } else if (onStack.has(target)) {
      low.set(file, Math.min(low.get(file), stamp.get(target)));
    }
  }
  if (low.get(file) !== stamp.get(file)) return;
  const group = [];
  let member;
  do {
    member = stack.pop();
    onStack.delete(member);
    group.push(member);
  } while (member !== file);
  if (group.length > 1 || edges.get(file).has(file)) cycles.push(group.sort());
}
visitImports(entry);
const reachable = new Set(stamp.keys());

function exportedLiteral(file, name) {
  const source = fs.readFileSync(file, 'utf8');
  const ast = parsed(parseSync(file, source), file).program;
  const declarations = ast.body.flatMap(statement => statement.declaration?.declarations ?? []);
  const row = declarations.find(declaration => declaration.id.name === name);
  if (!row) throw Error('Missing ' + name + ' in ' + file);
  return row.init.expression ?? row.init;
}

const rosterModule = 'tools/backend/family-roster.mjs';
const addedFamilies = {};
for (const key of ['ZERG_SIX', 'PROTOSS_SIX']) {
  addedFamilies[key] = exportedLiteral(rosterModule, key).elements.map(item => item.value);
}
const eliteGroups = Object.fromEntries(exportedLiteral(rosterModule, 'ELITE_FAMILIES_BY_RACE')
  .properties.map(row => [row.key.name, row.value.elements.map(item => item.value)]));
const byRace = exportedLiteral(rosterModule, 'FAMILIES_BY_RACE').properties;
const families = byRace.flatMap(row => row.value.elements.flatMap(item => {
  if (item.type !== 'SpreadElement') return [item.value];
  const expression = item.argument;
  if (expression.type === 'MemberExpression' && expression.object.name === 'ELITE_FAMILIES_BY_RACE') {
    return eliteGroups[expression.property.name];
  }
  return addedFamilies[expression.name];
}));
if (families.some(id => typeof id !== 'string') || new Set(families).size !== families.length) {
  throw Error('Unrecognized family catalogue');
}
// Check that both consumers actually select the shared catalogue before reporting coverage.
const contractPath = 'tools/backend/contracts.mjs';
for (const file of [contractPath, 'src/data/races.ts']) {
  const source = fs.readFileSync(file, 'utf8');
  const imports = parsed(parseSync(file, source), file).module.staticImports;
  if (!imports.some(row => path.posix.join(path.posix.dirname(file), row.moduleRequest.value) === rosterModule &&
      row.entries.some(item => item.importName.name === 'FAMILIES_BY_RACE'))) throw Error('Missing shared roster in ' + file);
}
const selection = exportedLiteral(contractPath, 'FAMILIES');
const selected = selection.callee?.object;
if (selection.callee?.property?.name !== 'flat' || selected?.callee?.property?.name !== 'values' ||
    selected.callee.object?.name !== 'Object' || selected.arguments[0]?.name !== 'FAMILIES_BY_RACE') {
  throw Error('Unrecognized telemetry family selection');
}
const trackedFamilies = new Set(families);
const rosterCoverage = {
  game: families.length,
  telemetry: trackedFamilies.size,
  missing: families.filter(id => !trackedFamilies.has(id)),
};

for (const [branch, file] of Object.entries(contractFiles)) {
  const contract = JSON.parse(fs.readFileSync('docs/project/' + file + '.json', 'utf8'));
  recordCardIds(branch, contract.cards.map(card => card.id));
}
for (const [branch, ids] of shortIds) {
  const missing = ids.filter(id => !references.has(branch + '/' + id));
  cards[branch].simulationReferences = ids.length - missing.length;
  cards[branch].noLiteralReference = missing;
}

const identicalBodies = [...bodies.values()].filter(group => group.length > 1);
const areas = {};
for (const file of code) {
  const parts = file.split('/');
  const area = parts.length > 2 ? parts[1] : 'entry';
  const row = areas[area] ??= { modules: 0, reachable: 0 };
  row.modules++;
  if (reachable.has(file)) row.reachable++;
}
function loopCount(rows) {
  const counts = { WhileStatement: 0, DoWhileStatement: 0, ForStatement: 0 };
  for (const row of rows) counts[row.kind]++;
  return counts;
}

console.log(JSON.stringify({
  entry, files: files.length, code: code.length, reachable: reachable.size, areas, cards, rosterCoverage,
  localEdges: [...reachable].reduce((count, file) => count + edges.get(file).size, 0),
  offEntry: code.filter(file => !reachable.has(file)),
  outsideSrc: [...outside].sort(),
  unresolved,
  nonliteralDynamicImports: indirect,
  cyclicGroupSizes: cycles.map(group => group.length).sort((a, b) => b - a),
  loops: loopCount(loops),
  reachableLoops: loopCount(loops.filter(loop => reachable.has(loop.file))),
  identicalBodyGroups: identicalBodies.length,
  ...(process.argv.includes('--details') ? { identicalBodies, cycles, loopSites: loops } : {}),
}, null, 2));
