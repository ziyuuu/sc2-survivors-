import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

// The index follows the tracked documents of this edition, including its release notes.
const topics = [
  ['版本、交接与管理', /^(?:README|BACKLOG|MVP|M[0-7]_PROGRESS|PROJECT_|V1X_|V1_\d|status\.|performance-board\.|PERFORMANCE_(?:BOARD|TODO)|ARTIFACT_RETENTION)/i],
  ['兵种、英雄与流派', /TERRAN|ZERG|PROTOSS|DOOMSDAY|FACTION|HERO|ELITE|BUILD_CARD|NINE_BRANCH|SWARM/i],
  ['舰装、经济与成长', /STARSHIP|EQUIPMENT|GROWTH|LOOT|ECONOM|TALENT|^G0[1-3]/i],
  ['战役、关卡与战斗', /CAMPAIGN|BATTLE|COMBAT|STAGE|ENDLESS|WAVE|MISSION|TERRAIN|GAMEPLAY|^FUN_|MAP_|TUTORIAL/i],
  ['性能、存档与验收', /PERFORMANCE|MEMORY|SAFARI|RUNTIME|SAVE|CHECKPOINT|AUDIT|BENCHMARK|^D0[1-7]|^V0[1-3]|VALIDATION|^RECOVERY/i],
  ['发布、平台与运维', /COZE|SITES|SERVER|DEPLOY|RELEASE|PACKAG|BACKEND|^V0[4-6]|WECHAT/i],
  ['资源、界面与视听', /ASSET|MATERIAL|VISUAL|AUDIO|SOUND|MUSIC|BGM|VFX|UI_|PROMO|CAMERA|^T01|SPRITE|MODEL|TEXTURE/i],
  ['其他项目记录', /.*/],
];

export function trackedPaths(root) {
  if (!existsSync(path.join(root, '.git'))) return null;
  const paths = execFileSync('git', ['ls-files', '-z'], {cwd:root, encoding:'utf8', maxBuffer:32*1024*1024});
  return new Set(paths.split('\0').filter(Boolean));
}

async function sourceFiles(directory, relative = '') {
  const result = [];
  for (const entry of await fs.readdir(path.join(directory, relative), {withFileTypes:true})) {
    const file = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) result.push(...await sourceFiles(directory, file));
    else if (entry.isFile()) result.push(file);
  }
  return result;
}

export async function writeProjectFileIndex(root, tracked) {
  const prefix = 'docs/project/';
  const directory = path.join(root, prefix);
  const indexName = 'PROJECT_FILE_INDEX.md';
  const available = tracked ? [...tracked].filter(file => file.startsWith(prefix)).map(file => file.slice(prefix.length)) : await sourceFiles(directory);
  const files = available.filter(file => file !== indexName).sort();
  const groups = new Map(topics.map(([name]) => [name, []]));
  for (const file of files) {
    const name = path.posix.basename(file);
    const [topic] = topics.find(([, pattern]) => pattern.test(name));
    let label = name;
    if (name.toLowerCase().endsWith('.md')) {
      const contents = await fs.readFile(path.join(directory, file), 'utf8');
      const heading = contents.match(/^\uFEFF?#[ \t]+(.+)$/m)?.[1]?.trim();
      if (heading) label = heading.replace(/[\[\]`]/g, '');
    }
    const href = file.split('/').map(part => encodeURIComponent(part)).join('/');
    groups.get(topic).push(label === name ? `- [${name}](${href})` : `- [${label}](${href}) · ${name}`);
  }
  const lines = ['# 项目文件分类目录', '', `收录${tracked?'本分支版本管理中':'本源码包中'} \`docs/project/\` 下的 ${files.length} 个文件。可按主题浏览，也可搜索文件名。运行 \`node tools/render-performance-board.mjs\` 会更新这份目录。`,
    '', '[项目首页](README.md) · [版本看板](PERFORMANCE_BOARD.html) · [代码与资源目录](../PROJECT_STRUCTURE.md)', '', '## 主题', ''];
  const sections = [...groups];
  for (const [i, [name, entries]] of sections.entries()) lines.push(`- [${name}](#topic-${i+1})（${entries.length}）`);
  for (const [i, [name, entries]] of sections.entries()) lines.push('', `<a id="topic-${i+1}"></a>`, '', `## ${name}`, '', ...entries);
  await fs.writeFile(path.join(directory, indexName), lines.join('\n') + '\n');
  return files.length;
}
