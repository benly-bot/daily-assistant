/**
 * 把仓库根目录的 cloudfunctions 同步到 uni-app 编译产物，
 * 并为产物 project.config.json 写入 cloudfunctionRoot。
 * 用法：node scripts/sync-cloud.mjs（或 npm run sync:cloud）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'cloudfunctions');

if (!fs.existsSync(src)) {
	console.error('[sync-cloud] 源目录不存在：', src);
	process.exit(1);
}

const targets = ['dist/build/mp-weixin', 'dist/dev/mp-weixin'];

function copyFilter(srcPath) {
	const base = path.basename(srcPath);
	if (base === 'README.md') return false;
	if (base.endsWith('.local') || base === '.env') return false;
	if (base === 'node_modules') return false;
	return true;
}

let touched = 0;
for (const rel of targets) {
	const destRoot = path.join(root, rel);
	if (!fs.existsSync(destRoot)) {
		console.log(`[sync-cloud] 跳过（产物不存在）：${rel}`);
		continue;
	}

	const cfDest = path.join(destRoot, 'cloudfunctions');
	fs.rmSync(cfDest, { recursive: true, force: true });
	fs.cpSync(src, cfDest, { recursive: true, filter: copyFilter });
	console.log(`[sync-cloud] 已复制云函数 -> ${rel}/cloudfunctions`);

	const pcPath = path.join(destRoot, 'project.config.json');
	if (fs.existsSync(pcPath)) {
		try {
			const json = JSON.parse(fs.readFileSync(pcPath, 'utf8'));
			if (json.cloudfunctionRoot !== 'cloudfunctions/') {
				json.cloudfunctionRoot = 'cloudfunctions/';
				fs.writeFileSync(pcPath, JSON.stringify(json, null, 2), 'utf8');
				console.log(`[sync-cloud] 已写入 cloudfunctionRoot：${rel}/project.config.json`);
			}
		} catch (e) {
			console.warn(`[sync-cloud] project.config.json 解析/写入失败：${e.message}`);
		}
	}
	touched += 1;
}

if (!touched) {
	console.log('[sync-cloud] 没有可同步的编译产物，请先运行 npm run build:mp-weixin 或 dev:mp-weixin。');
}
