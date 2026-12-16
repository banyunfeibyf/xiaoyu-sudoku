/**
 * Upload helper using miniprogram-ci for automated Experience Version deployment.
 * Usage:
 *   MP_PRIVATE_KEY_PATH=/path/to/private.<appid>.key node miniprogram/scripts/upload.mjs --ver=1.0.0 --desc="体验版更新"
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectPath = path.resolve(__dirname, '..');
const configPath = path.join(projectPath, 'project.config.json');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...rest] = a.replace(/^--/, '').split('=');
    return [k, rest.join('=') || 'true'];
  })
);

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const appid = args.appid || config.appid;
const privateKeyPath = args.key || process.env.MP_PRIVATE_KEY_PATH;
const version = args.ver || '1.0.0';
const desc = args.desc || `小于数独体验版 (${new Date().toISOString().slice(0, 10)})`;

if (!appid || appid === 'touristappid') {
  console.error('请先将 miniprogram/project.config.json 中的 appid 替换为你的个人小程序 AppID。');
  process.exit(1);
}

if (!privateKeyPath || !fs.existsSync(privateKeyPath)) {
  console.error('未找到小程序上传私钥文件，请设置环境变量 MP_PRIVATE_KEY_PATH=/path/to/private.<appid>.key。');
  process.exit(1);
}

const require = createRequire(import.meta.url);
let ci;
try {
  ci = require('miniprogram-ci');
} catch {
  console.error('未安装 miniprogram-ci，请先运行：npm install --no-save miniprogram-ci（或在全局安装）。');
  process.exit(1);
}

const project = new ci.Project({
  appid,
  type: 'miniProgram',
  projectPath,
  privateKeyPath,
  ignores: ['node_modules/**/*', 'scripts/**/*', 'DEPLOY_WECHAT.md'],
});

const uploadResult = await ci.upload({
  project,
  version,
  desc,
  setting: {
    es6: true,
    es7: true,
    minify: true,
    autoPrefixWXSS: true,
  },
  robot: Number(args.robot || 1),
});

console.log('上传成功！请前往微信公众平台「管理 → 版本管理」将该版本设为【体验版】。');
console.log(JSON.stringify({ subPackageInfo: uploadResult.subPackageInfo || [] }, null, 2));
