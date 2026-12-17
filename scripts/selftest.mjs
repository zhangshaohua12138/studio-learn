// 全流程自测：临时数据文件 + 随机端口启动后端，跑管理端与学员端接口。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const port = 18109
const dataFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'learn-test-')), 'db.json')
const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', ACCESS_KEY: 'testkey123', DATA_FILE: dataFile }
const proc = spawn('node', ['server/index.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
let passed = 0; let failed = 0
const check = (name, cond) => { if (cond) { passed += 1; console.log('✓', name) } else { failed += 1; console.log('✗', name) } }
const base = `http://127.0.0.1:${port}`
async function req(p, { method = 'GET', body, token } = {}) {
  const res = await fetch(base + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data, headers: res.headers }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

try {
  for (let i = 0; i < 50; i++) { try { const r = await req('/api/health'); if (r.data.ok) break } catch {} await sleep(200) }
  check('health', (await req('/api/health')).data.service === 'studio-learn')
  check('错误密钥拒绝', (await req('/api/admin/login', { method: 'POST', body: { key: 'wrong' } })).status === 401)
  const login = await req('/api/admin/login', { method: 'POST', body: { key: 'testkey123' } })
  check('管理员登录', login.status === 200 && Boolean(login.data.token))
  const T = login.data.token
  check('未登录拒绝', (await req('/api/admin/courses')).status === 401)
  const dash = await req('/api/admin/dashboard', { token: T })
  check('示例数据预置', dash.data.stats.courseCount >= 3 && dash.data.stats.studentCount >= 1)
  // 设置：每日2分钟、比例0（便于测完成）、测验2次
  const set = await req('/api/admin/settings', { method: 'PUT', token: T, body: { dailyMinutes: 2, quizMaxAttempts: 2, minStudyRatio: 0 } })
  check('保存设置', set.data.settings.dailyMinutes === 2)
  // 专题+课程
  const cat = await req('/api/admin/categories', { method: 'POST', token: T, body: { name: '测试专题', sort: 9 } })
  check('建专题', cat.status === 201)
  const course = await req('/api/admin/courses', { method: 'POST', token: T, body: { categoryId: cat.data.category.id, title: '测试课', content: '正文', minutes: 2, sort: 9, status: 'published' } })
  check('建课程', course.status === 201)
  const cid = course.data.course.id
  check('课程校验视频链接', (await req('/api/admin/courses', { method: 'POST', token: T, body: { title: 'x', videoUrl: 'ftp://a' } })).status === 400)
  // 题目
  const q = await req('/api/admin/questions', { method: 'POST', token: T, body: { courseId: cid, type: 'single', title: '1+1=?', options: [{ label: '1' }, { label: '2' }], answer: [], answerLabels: ['2'], explain: '等于2' } })
  check('建题(answerLabels)', q.status === 201 && q.data.question.answer.length === 1)
  const qid = q.data.question.id
  const rightId = q.data.question.answer[0]
  // 学员导入
  const imp = await req('/api/admin/students/import', { method: 'POST', token: T, body: { text: '姓名,单位,手机号\n张三,办公室,13800000001\n张三,办公室,13800000001\n坏行\n李四,业务科,13800000002' } })
  check('导入去重', imp.data.added === 2 && imp.data.skipped === 2)
  // 学员登录
  check('学员名单外拒绝', (await req('/api/student/login', { method: 'POST', body: { name: '王五', phone: '13800000009' } })).status === 404)
  const sLogin = await req('/api/student/login', { method: 'POST', body: { name: '张三', phone: '13800000001' } })
  check('学员登录', sLogin.status === 200)
  const S = sLogin.data.token
  const home = await req('/api/student/home', { token: S })
  check('学员首页课程', home.data.courses.some((c) => c.id === cid))
  const open = await req(`/api/student/courses/${cid}`, { token: S })
  check('打开课程', open.data.course.title === '测试课')
  const beat = await req(`/api/student/courses/${cid}/heartbeat`, { method: 'POST', token: S, body: {} })
  check('心跳计时', beat.data.ok && beat.data.seconds >= 0)
  const done = await req(`/api/student/courses/${cid}/complete`, { method: 'POST', token: S, body: {} })
  check('完成计学时+自动打卡', done.data.ok && done.data.stats.totalMinutes >= 2 && done.data.stats.checkedToday === true)
  // 防刷：比例改回1，新课立刻完成应被拒
  await req('/api/admin/settings', { method: 'PUT', token: T, body: { dailyMinutes: 2, quizMaxAttempts: 2, minStudyRatio: 1 } })
  const c2 = await req('/api/admin/courses', { method: 'POST', token: T, body: { title: '防刷课', minutes: 10, status: 'published' } })
  await req(`/api/student/courses/${c2.data.course.id}`, { token: S })
  const tooFast = await req(`/api/student/courses/${c2.data.course.id}/complete`, { method: 'POST', token: S, body: {} })
  check('过快完成拒绝', tooFast.status === 403 && tooFast.data.code === 'TOO_FAST')
  // 测验
  const quiz = await req(`/api/student/courses/${cid}/quiz`, { token: S })
  check('测验不下发答案', quiz.data.questions.length === 1 && !('answer' in quiz.data.questions[0]))
  const sub = await req(`/api/student/courses/${cid}/quiz/submit`, { method: 'POST', token: S, body: { answers: { [qid]: [rightId] } } })
  check('测验判分100', sub.data.score === 100 && sub.data.detail[0].correct === true)
  await req(`/api/student/courses/${cid}/quiz/submit`, { method: 'POST', token: S, body: { answers: { [qid]: [rightId] } } })
  const third = await req(`/api/student/courses/${cid}/quiz/submit`, { method: 'POST', token: S, body: { answers: { [qid]: [rightId] } } })
  check('测验次数限制', third.status === 403)
  // 统计与导出
  const stats = await req('/api/admin/stats', { token: T })
  check('统计报表', stats.data.students.some((s) => s.name === '张三' && s.totalMinutes >= 2) && stats.data.orgs.length >= 1)
  const csvRes = await fetch(`${base}/api/admin/stats/export.csv`, { headers: { Authorization: `Bearer ${T}` } })
  const csvBuf = Buffer.from(await csvRes.arrayBuffer())
  check('CSV导出含BOM', csvBuf[0] === 0xef && csvBuf[1] === 0xbb && csvBuf.toString('utf8').includes('张三'))
  const rank = await req('/api/public/ranking')
  check('公开排行榜', rank.data.ranking[0].name === '张三')
  const homePage = await fetch(`${base}/`)
  check('静态首页', homePage.status === 200)
} finally {
  proc.kill()
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
