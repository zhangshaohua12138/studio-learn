# 在线学习（studio-learn）

Vue 3 + Element Plus 管理端 + 学员端 + Node 零依赖后端，与工作室其他工具同款视觉。

- 管理端：输密钥登录；专题/课程（图文、视频链接、附件链接、学时、上下架）、学员名单导入（姓名,单位,手机号）、测验题库（单选/多选/判断）、统计报表（个人/单位学时、完成率、打卡，导出 CSV）、学习设置（每日打卡分钟、测验次数、防刷比例）、排行榜大屏。
- 学员端 `#/s`：姓名+手机号登录（名单内），课程学习服务端计时、学满比例计学时、每日打卡与日历、随堂测验判分错题回顾、排行榜。
- 大屏 `#/board`：公开排行榜，自动刷新。
- 预置示例专题/课程/学员（标注示例，可删）。示例学员：示例学员 / 13800000000。

## 运行
```bash
npm install && npm run build
ACCESS_KEY=<密钥> PORT=8109 node server/index.js
npm test   # 全流程自测
```
环境变量：PORT(8109) HOST ACCESS_KEY DATA_FILE BASE_PATH SESSION_DAYS。
生产部署：systemd `studio-learn`，/opt/studio-learn，数据 /var/lib/studio-learn/db.json，nginx `location ^~ /learn/` 反代 127.0.0.1:8109。
