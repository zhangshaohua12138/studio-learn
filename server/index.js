#!/usr/bin/env node
/**
 * 在线学习后端 —— Node 原生 http，零第三方依赖。
 * 环境变量：PORT(8109) HOST(127.0.0.1) ACCESS_KEY DATA_FILE BASE_PATH SESSION_DAYS(7)
 * 部署：本进程托管 dist/ + /api，反代 https://<域名>/learn/ -> http://127.0.0.1:8109/（nginx location ^~）。
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const PORT = Number(process.env.PORT || 8109)
const HOST = process.env.HOST || '127.0.0.1'
const BASE_PATH = (process.env.BASE_PATH || '').replace(/\/+$/, '')
const DATA_FILE = process.env.DATA_FILE ? path.resolve(process.env.DATA_FILE) : path.join(ROOT, 'data', 'db.json')
const SESSION_MS = Math.max(1, Number(process.env.SESSION_DAYS || 7)) * 24 * 3600 * 1000

let ACCESS_KEY = process.env.ACCESS_KEY || ''
if (!ACCESS_KEY) {
  ACCESS_KEY = crypto.randomBytes(12).toString('base64url')
  console.warn('[learn] 警告：未设置 ACCESS_KEY，已随机生成（重启即变）：', ACCESS_KEY)
}

const uid = () => crypto.randomBytes(9).toString('base64url')
const nowIso = () => new Date().toISOString()
function todayStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function seedDb() {
  const catId = uid()
  const c1 = uid(); const c2 = uid(); const c3 = uid()
  const mkQ = (courseId, type, title, options, answer, explain) => ({
    id: uid(), courseId, type, title,
    options: options.map((label) => ({ id: uid(), label })),
    answer, explain, createdAt: nowIso(),
  })
  const q1 = mkQ(c1, 'single', '（示例）学习打卡的主要目的是什么？', ['凑时长', '养成持续学习习惯', '应付检查', '刷排名'], [], '持续学习、积少成多。')
  q1.answer = [q1.options[1].id]
  const q2 = mkQ(c1, 'judge', '（示例）学时只看打开页面停留，内容不用看。', ['正确', '错误'], [], '要认真学完内容，学时才有意义。')
  q2.answer = [q2.options[1].id]
  return {
    version: 1,
    settings: { dailyMinutes: 15, quizMaxAttempts: 3, minStudyRatio: 0.5 },
    categories: [{ id: catId, name: '示例专题', sort: 1 }],
    courses: [
      { id: c1, categoryId: catId, title: '（示例）如何用好在线学习', summary: '示例课程，可删除。介绍学习、打卡与测验的用法。', content: '欢迎来到在线学习。\n\n1. 在课程列表选择课程开始学习，页面会记录学习时长。\n2. 学完达到规定时长后点「完成学习」，计入学时。\n3. 每天学满规定分钟数即可打卡。\n4. 每节课后可做随堂测验，错题可回顾。\n\n（这是示例课程，管理员可在后台删除或改成正式内容。）', videoUrl: '', attachUrl: '', minutes: 2, sort: 1, status: 'published', createdAt: nowIso(), updatedAt: nowIso() },
      { id: c2, categoryId: catId, title: '（示例）应知应会学习方法', summary: '示例课程，可删除。', content: '应知应会学习讲究日积月累：\n\n- 每天固定时间学一小节\n- 学完立刻做测验巩固\n- 错题第二天再看一遍\n\n坚持一个月，效果看得见。', videoUrl: '', attachUrl: '', minutes: 3, sort: 2, status: 'published', createdAt: nowIso(), updatedAt: nowIso() },
      { id: c3, categoryId: catId, title: '（示例）政策法规要点导读', summary: '示例课程，可删除。', content: '本节为示例图文内容。正式使用时，管理员可在此粘贴政策法规要点、通知原文等，并可附视频链接与附件链接。', videoUrl: '', attachUrl: '', minutes: 5, sort: 3, status: 'published', createdAt: nowIso(), updatedAt: nowIso() },
    ],
    students: [
      { id: uid(), name: '示例学员', org: '示例单位', phone: '13800000000', createdAt: nowIso() },
    ],
    questions: [q1, q2],
    progress: [], checkins: [], attempts: [],
  }
}
function validDb(p) { return p && Array.isArray(p.courses) && Array.isArray(p.students) }
function loadDb() {
  if (!fs.existsSync(DATA_FILE)) return seedDb()
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
    if (!validDb(parsed)) throw new Error('数据结构不对')
    return parsed
  } catch (err) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    try { fs.renameSync(DATA_FILE, `${DATA_FILE}.corrupt-${stamp}`) } catch {}
    console.error('[learn] 数据文件损坏，已改名保留：', err.message)
    for (let i = 1; i <= 5; i++) {
      const bak = `${DATA_FILE}.bak.${i}`
      if (!fs.existsSync(bak)) continue
      try { const p = JSON.parse(fs.readFileSync(bak, 'utf8')); if (validDb(p)) return p } catch {}
    }
    return seedDb()
  }
}
const db = loadDb()
db.settings = { dailyMinutes: 15, quizMaxAttempts: 3, minStudyRatio: 0.5, ...(db.settings || {}) }
for (const k of ['categories', 'courses', 'students', 'questions', 'progress', 'checkins', 'attempts']) {
  if (!Array.isArray(db[k])) db[k] = []
}
let lastBackupAt = 0
function rotateBackups() {
  const now = Date.now()
  if (now - lastBackupAt < 10_000 || !fs.existsSync(DATA_FILE)) return
  lastBackupAt = now
  try {
    for (let i = 5; i >= 2; i--) {
      const src = `${DATA_FILE}.bak.${i - 1}`
      if (fs.existsSync(src)) fs.renameSync(src, `${DATA_FILE}.bak.${i}`)
    }
    fs.copyFileSync(DATA_FILE, `${DATA_FILE}.bak.1`)
  } catch (err) { console.error('[learn] 备份轮转失败：', err.message) }
}
function saveDb() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
  rotateBackups()
  const tmp = `${DATA_FILE}.tmp-${process.pid}`
  const fd = fs.openSync(tmp, 'w')
  try { fs.writeSync(fd, JSON.stringify(db, null, 2)); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  fs.renameSync(tmp, DATA_FILE)
}
if (!fs.existsSync(DATA_FILE)) { try { saveDb() } catch (e) { console.error('[learn] 初始落盘失败', e.message) } }

/* 工具 */
function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest() }
function safeEqual(a, b) { return crypto.timingSafeEqual(sha256(a), sha256(b)) }
const cleanStr = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '')
const cleanText = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '')
const normalizePhone = (v) => String(v || '').replace(/[\s\-()]/g, '').replace(/^\+86/, '')
const validPhone = (p) => /^1[3-9]\d{9}$/.test(p)
const csvEscape = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
function fmtTime(iso) {
  if (!iso) return ''
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return String(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const clampNum = (v, min, max, dft) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dft }

/* 会话 */
const sessions = new Map() // hash -> {exp, kind, studentId}
function createSession(kind, studentId = '') {
  const token = crypto.randomBytes(32).toString('base64url')
  sessions.set(sha256(token).toString('hex'), { exp: Date.now() + SESSION_MS, kind, studentId })
  return token
}
function getSession(req) {
  const m = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)
  if (!m) return null
  const key = sha256(m[1].trim()).toString('hex')
  const s = sessions.get(key)
  if (!s) return null
  if (s.exp < Date.now()) { sessions.delete(key); return null }
  return s
}
function dropSession(req) {
  const m = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)
  if (m) sessions.delete(sha256(m[1].trim()).toString('hex'))
}

/* 限流 */
const buckets = new Map()
function rateLimit(key, limit, windowMs) {
  const now = Date.now()
  let b = buckets.get(key)
  if (!b || b.resetAt <= now) { b = { count: 0, resetAt: now + windowMs }; buckets.set(key, b) }
  b.count += 1
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k)
  return b.count <= limit
}
function clientIp(req) {
  const xff = req.headers['x-forwarded-for']
  return (typeof xff === 'string' && xff) ? xff.split(',')[0].trim() : (req.socket.remoteAddress || 'unknown')
}

/* HTTP 基础 */
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' })
  res.end(body)
}
const sendError = (res, status, code, message, extra = {}) => sendJson(res, status, { ok: false, code, message, ...extra })
const MAX_BODY = 2 * 1024 * 1024
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('请求体过大'), { status: 413 })); req.destroy() } else chunks.push(c) })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      if (!text) return resolve({})
      try { resolve(JSON.parse(text)) } catch { reject(Object.assign(new Error('JSON 格式不正确'), { status: 400 })) }
    })
    req.on('error', reject)
  })
}
function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'SAMEORIGIN')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src https:; frame-src https:; connect-src 'self'; font-src 'self' data:; base-uri 'self'; form-action 'self'")
}

/* 领域 */
const publishedCourses = () => db.courses.filter((c) => c.status === 'published').sort((a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt))
const findCourse = (id) => db.courses.find((c) => c.id === id)
const findStudent = (id) => db.students.find((s) => s.id === id)
const catName = (id) => db.categories.find((c) => c.id === id)?.name || '未分类'
function progressOf(studentId, courseId) { return db.progress.find((p) => p.studentId === studentId && p.courseId === courseId) }
function studentStats(studentId) {
  const mine = db.progress.filter((p) => p.studentId === studentId)
  const totalMinutes = mine.reduce((a, p) => a + (p.creditedMinutes || 0), 0)
  const completed = mine.filter((p) => p.completed).length
  const total = publishedCourses().length
  const days = [...new Set(db.checkins.filter((c) => c.studentId === studentId).map((c) => c.date))].sort()
  let streak = 0
  const daySet = new Set(days)
  const cursor = new Date()
  if (!daySet.has(todayStr(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (daySet.has(todayStr(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1) }
  const today = todayStr()
  const todayMinutes = mine.filter((p) => p.completedAt && todayStr(new Date(p.completedAt)) === today)
    .reduce((a, p) => a + (p.creditedMinutes || 0), 0)
  const quizBest = {}
  for (const a of db.attempts.filter((x) => x.studentId === studentId)) {
    if (quizBest[a.courseId] === undefined || a.score > quizBest[a.courseId]) quizBest[a.courseId] = a.score
  }
  return {
    totalMinutes, completedCourses: completed, totalCourses: total,
    completionRate: total ? Math.round((completed / total) * 1000) / 10 : 0,
    checkinDays: days.length, streak, todayMinutes,
    checkedToday: daySet.has(today), quizBest,
  }
}
function rankingList(limit = 50) {
  return db.students.map((s) => {
    const st = studentStats(s.id)
    return { name: s.name, org: s.org, totalMinutes: st.totalMinutes, completedCourses: st.completedCourses, checkinDays: st.checkinDays, streak: st.streak }
  }).sort((a, b) => b.totalMinutes - a.totalMinutes || b.completedCourses - a.completedCourses).slice(0, limit)
}
function maybeAutoCheckin(studentId) {
  const st = studentStats(studentId)
  const today = todayStr()
  if (st.todayMinutes >= db.settings.dailyMinutes && !db.checkins.some((c) => c.studentId === studentId && c.date === today)) {
    db.checkins.push({ id: uid(), studentId, date: today, minutes: st.todayMinutes, createdAt: nowIso() })
    return true
  }
  return false
}
function parseCourse(body, base = {}) {
  const title = cleanStr(body.title ?? base.title, 120)
  if (!title) return { error: '课程标题不能为空' }
  const status = body.status ?? base.status ?? 'published'
  if (!['published', 'draft'].includes(status)) return { error: '课程状态不正确' }
  const videoUrl = cleanStr(body.videoUrl ?? base.videoUrl ?? '', 500)
  const attachUrl = cleanStr(body.attachUrl ?? base.attachUrl ?? '', 500)
  for (const [label, u] of [['视频链接', videoUrl], ['附件链接', attachUrl]]) {
    if (u && !/^https?:\/\//i.test(u)) return { error: `${label}需以 http:// 或 https:// 开头` }
  }
  return {
    value: {
      categoryId: cleanStr(body.categoryId ?? base.categoryId ?? '', 40),
      title,
      summary: cleanText(body.summary ?? base.summary ?? '', 500),
      content: cleanText(body.content ?? base.content ?? '', 20000),
      videoUrl, attachUrl,
      minutes: Math.round(clampNum(body.minutes ?? base.minutes, 1, 600, 10)),
      sort: Math.round(clampNum(body.sort ?? base.sort, 0, 9999, 99)),
      status,
    },
  }
}
function parseQuestion(body, base = {}) {
  const courseId = cleanStr(body.courseId ?? base.courseId, 40)
  if (!findCourse(courseId)) return { error: '请选择关联课程' }
  const type = body.type ?? base.type
  if (!['single', 'multi', 'judge'].includes(type)) return { error: '题型不正确' }
  const title = cleanStr(body.title ?? base.title, 300)
  if (!title) return { error: '题干不能为空' }
  let options = []
  if (type === 'judge') {
    options = [{ id: base.options?.[0]?.id || uid(), label: '正确' }, { id: base.options?.[1]?.id || uid(), label: '错误' }]
  } else {
    const raw = Array.isArray(body.options) ? body.options : []
    const seen = new Set()
    for (const o of raw) {
      const label = cleanStr(typeof o === 'string' ? o : o?.label, 200)
      if (!label) continue
      let id = cleanStr(typeof o === 'object' ? o?.id : '', 40)
      if (!id || seen.has(id)) id = uid()
      seen.add(id); options.push({ id, label })
    }
    if (options.length < 2) return { error: '至少需要 2 个选项' }
    if (options.length > 10) return { error: '选项最多 10 个' }
  }
  let answer = Array.isArray(body.answer) ? body.answer.filter((id) => options.some((o) => o.id === id)) : []
  // 判断题前端可能传 label 序号兜底：answerLabels
  if (!answer.length && Array.isArray(body.answerLabels)) {
    answer = body.answerLabels.map((l) => options.find((o) => o.label === l)?.id).filter(Boolean)
  }
  if (!answer.length) return { error: '请设置正确答案' }
  if (type !== 'multi' && answer.length !== 1) return { error: '单选/判断只能有一个正确答案' }
  return { value: { courseId, type, title, options, answer, explain: cleanText(body.explain ?? base.explain ?? '', 1000) } }
}

/* 路由 */
async function handleApi(req, res, pathname, query) {
  const method = req.method
  const ip = clientIp(req)
  if (pathname === '/api/health') return sendJson(res, 200, { ok: true, service: 'studio-learn', time: nowIso() })
  if (pathname === '/api/public/ranking' && method === 'GET') {
    return sendJson(res, 200, { ok: true, ranking: rankingList(50), totalCourses: publishedCourses().length })
  }

  /* 学员端 */
  if (pathname === '/api/student/login' && method === 'POST') {
    if (!rateLimit(`slogin:${ip}`, 30, 5 * 60_000)) return sendError(res, 429, 'RATE_LIMITED', '尝试太频繁，请稍后再试。')
    const body = await readBody(req)
    const name = cleanStr(body.name, 50)
    const phone = normalizePhone(body.phone)
    if (!name || !validPhone(phone)) return sendError(res, 400, 'INVALID_INPUT', '请填写姓名和正确的手机号。')
    const student = db.students.find((s) => s.name === name && s.phone === phone)
    if (!student) return sendError(res, 404, 'STUDENT_NOT_FOUND', '名单里没有这个姓名+手机号，请核对或联系管理员导入名单。')
    return sendJson(res, 200, { ok: true, token: createSession('student', student.id), student: { name: student.name, org: student.org } })
  }
  if (pathname.startsWith('/api/student/')) {
    if (!rateLimit(`student:${ip}`, 900, 60_000)) return sendError(res, 429, 'RATE_LIMITED', '请求太频繁，请稍后再试。')
    const sess = getSession(req)
    if (!sess || sess.kind !== 'student') return sendError(res, 401, 'UNAUTHORIZED', '请先用姓名+手机号登录。')
    const student = findStudent(sess.studentId)
    if (!student) return sendError(res, 401, 'UNAUTHORIZED', '学员不存在，请联系管理员。')
    const sid = student.id

    if (pathname === '/api/student/home' && method === 'GET') {
      const courses = publishedCourses().map((c) => {
        const p = progressOf(sid, c.id)
        return {
          id: c.id, categoryId: c.categoryId, categoryName: catName(c.categoryId), title: c.title,
          summary: c.summary, minutes: c.minutes, hasVideo: Boolean(c.videoUrl),
          questionCount: db.questions.filter((q) => q.courseId === c.id).length,
          progress: p ? { seconds: p.seconds || 0, completed: Boolean(p.completed), creditedMinutes: p.creditedMinutes || 0 } : null,
        }
      })
      const cal = [...new Set(db.checkins.filter((c) => c.studentId === sid).map((c) => c.date))].sort()
      return sendJson(res, 200, {
        ok: true, student: { name: student.name, org: student.org },
        settings: { dailyMinutes: db.settings.dailyMinutes },
        categories: [...db.categories].sort((a, b) => a.sort - b.sort),
        courses, stats: studentStats(sid), checkinDates: cal,
        ranking: rankingList(20),
      })
    }
    if (pathname === '/api/student/checkin' && method === 'POST') {
      const st = studentStats(sid)
      if (st.checkedToday) return sendJson(res, 200, { ok: true, message: '今天已经打过卡了', stats: st })
      if (st.todayMinutes < db.settings.dailyMinutes) {
        return sendError(res, 403, 'NOT_ENOUGH', `今日已学 ${st.todayMinutes} 分钟，学满 ${db.settings.dailyMinutes} 分钟才能打卡。`)
      }
      db.checkins.push({ id: uid(), studentId: sid, date: todayStr(), minutes: st.todayMinutes, createdAt: nowIso() })
      saveDb()
      return sendJson(res, 200, { ok: true, message: '打卡成功', stats: studentStats(sid) })
    }
    const cMatch = pathname.match(/^\/api\/student\/courses\/([^/]+)(?:\/(heartbeat|complete|quiz(?:\/submit)?))?$/)
    if (cMatch) {
      const course = findCourse(decodeURIComponent(cMatch[1]))
      if (!course || course.status !== 'published') return sendError(res, 404, 'COURSE_NOT_FOUND', '课程不存在或已下架。')
      const sub = cMatch[2] || ''
      let prog = progressOf(sid, course.id)
      if (!sub && method === 'GET') {
        if (!prog) {
          prog = { id: uid(), studentId: sid, courseId: course.id, seconds: 0, creditedMinutes: 0, completed: false, completedAt: '', lastBeatAt: Date.now(), updatedAt: nowIso() }
          db.progress.push(prog); saveDb()
        } else { prog.lastBeatAt = Date.now() }
        const needSeconds = Math.ceil(course.minutes * 60 * db.settings.minStudyRatio)
        return sendJson(res, 200, {
          ok: true,
          course: { ...course, categoryName: catName(course.categoryId) },
          progress: { seconds: prog.seconds || 0, completed: Boolean(prog.completed), creditedMinutes: prog.creditedMinutes || 0, needSeconds },
          questionCount: db.questions.filter((q) => q.courseId === course.id).length,
        })
      }
      if (sub === 'heartbeat' && method === 'POST') {
        if (!prog) return sendError(res, 400, 'NOT_STARTED', '请先打开课程再计时。')
        const now = Date.now()
        const elapsed = Math.floor((now - (prog.lastBeatAt || now)) / 1000)
        // 服务端按真实间隔计时，单次最多计 35 秒，防刷
        const add = Math.max(0, Math.min(elapsed, 35))
        if (!prog.completed) prog.seconds = (prog.seconds || 0) + add
        prog.lastBeatAt = now; prog.updatedAt = nowIso()
        saveDb()
        const needSeconds = Math.ceil(course.minutes * 60 * db.settings.minStudyRatio)
        return sendJson(res, 200, { ok: true, seconds: prog.seconds, needSeconds, completed: Boolean(prog.completed) })
      }
      if (sub === 'complete' && method === 'POST') {
        if (!prog) return sendError(res, 400, 'NOT_STARTED', '请先打开课程学习。')
        if (prog.completed) return sendJson(res, 200, { ok: true, message: '本课已完成', stats: studentStats(sid) })
        const needSeconds = Math.ceil(course.minutes * 60 * db.settings.minStudyRatio)
        if ((prog.seconds || 0) < needSeconds) {
          const remain = needSeconds - (prog.seconds || 0)
          return sendError(res, 403, 'TOO_FAST', `学习时长还不够，再学约 ${Math.ceil(remain / 60)} 分钟（${remain} 秒）才能完成计学时。`, { remainSeconds: remain })
        }
        prog.completed = true
        prog.creditedMinutes = course.minutes
        prog.completedAt = nowIso(); prog.updatedAt = nowIso()
        const checked = maybeAutoCheckin(sid)
        saveDb()
        return sendJson(res, 200, { ok: true, message: checked ? '完成学习，今日打卡成功' : '完成学习，已计学时', stats: studentStats(sid) })
      }
      if (sub === 'quiz' && method === 'GET') {
        const qs = db.questions.filter((q) => q.courseId === course.id)
        const used = db.attempts.filter((a) => a.studentId === sid && a.courseId === course.id).length
        return sendJson(res, 200, {
          ok: true, courseTitle: course.title,
          questions: qs.map((q) => ({ id: q.id, type: q.type, title: q.title, options: q.options })),
          attemptsUsed: used, attemptsMax: db.settings.quizMaxAttempts,
        })
      }
      if (sub === 'quiz/submit' && method === 'POST') {
        const qs = db.questions.filter((q) => q.courseId === course.id)
        if (!qs.length) return sendError(res, 403, 'NO_QUIZ', '本课暂无测验题。')
        const used = db.attempts.filter((a) => a.studentId === sid && a.courseId === course.id).length
        if (used >= db.settings.quizMaxAttempts) return sendError(res, 403, 'ATTEMPTS_EXCEEDED', `测验次数已用完（最多 ${db.settings.quizMaxAttempts} 次）。`)
        const body = await readBody(req)
        const answers = (body.answers && typeof body.answers === 'object') ? body.answers : {}
        let correct = 0
        const detail = qs.map((q) => {
          const picked = Array.isArray(answers[q.id]) ? answers[q.id].filter((id) => q.options.some((o) => o.id === id)) : []
          const ok = picked.length === q.answer.length && q.answer.every((id) => picked.includes(id))
          if (ok) correct += 1
          return { id: q.id, type: q.type, title: q.title, options: q.options, picked, answer: q.answer, explain: q.explain, correct: ok }
        })
        const score = Math.round((correct / qs.length) * 100)
        db.attempts.push({ id: uid(), studentId: sid, courseId: course.id, score, correct, total: qs.length, answers, createdAt: nowIso() })
        saveDb()
        return sendJson(res, 200, { ok: true, score, correct, total: qs.length, detail, attemptsUsed: used + 1, attemptsMax: db.settings.quizMaxAttempts })
      }
    }
    return sendError(res, 404, 'NOT_FOUND', '接口不存在。')
  }

  /* 管理端 */
  if (pathname === '/api/admin/login' && method === 'POST') {
    if (!rateLimit(`login:${ip}`, 10, 5 * 60_000)) return sendError(res, 429, 'RATE_LIMITED', '登录尝试太频繁，请 5 分钟后再试。')
    const body = await readBody(req)
    const key = typeof body.key === 'string' ? body.key : ''
    if (!key || !safeEqual(key, ACCESS_KEY)) return sendError(res, 401, 'INVALID_KEY', '密钥不正确，请重新输入。')
    return sendJson(res, 200, { ok: true, token: createSession('admin'), expiresInDays: SESSION_MS / 86400000 })
  }
  if (pathname.startsWith('/api/admin/')) {
    if (!rateLimit(`admin:${ip}`, 900, 60_000)) return sendError(res, 429, 'RATE_LIMITED', '请求太频繁，请稍后再试。')
    const sess = getSession(req)
    if (!sess || sess.kind !== 'admin') return sendError(res, 401, 'UNAUTHORIZED', '登录已过期，请重新输入密钥。')
    if (pathname === '/api/admin/logout' && method === 'POST') { dropSession(req); return sendJson(res, 200, { ok: true }) }
    if (pathname === '/api/admin/me' && method === 'GET') return sendJson(res, 200, { ok: true })
    if (pathname === '/api/admin/dashboard' && method === 'GET') {
      const today = todayStr()
      return sendJson(res, 200, {
        ok: true,
        stats: {
          courseCount: db.courses.length, publishedCount: publishedCourses().length,
          studentCount: db.students.length, questionCount: db.questions.length,
          totalMinutes: db.progress.reduce((a, p) => a + (p.creditedMinutes || 0), 0),
          todayCheckins: db.checkins.filter((c) => c.date === today).length,
          todayCompletions: db.progress.filter((p) => p.completedAt && todayStr(new Date(p.completedAt)) === today).length,
        },
        settings: db.settings,
        ranking: rankingList(10),
      })
    }
    if (pathname === '/api/admin/settings') {
      if (method === 'GET') return sendJson(res, 200, { ok: true, settings: db.settings })
      if (method === 'PUT') {
        const body = await readBody(req)
        db.settings = {
          dailyMinutes: Math.round(clampNum(body.dailyMinutes, 1, 600, db.settings.dailyMinutes)),
          quizMaxAttempts: Math.round(clampNum(body.quizMaxAttempts, 1, 20, db.settings.quizMaxAttempts)),
          minStudyRatio: clampNum(body.minStudyRatio, 0, 1, db.settings.minStudyRatio),
        }
        saveDb()
        return sendJson(res, 200, { ok: true, settings: db.settings })
      }
    }
    if (pathname === '/api/admin/categories') {
      if (method === 'GET') return sendJson(res, 200, { ok: true, categories: [...db.categories].sort((a, b) => a.sort - b.sort) })
      if (method === 'POST') {
        const body = await readBody(req)
        const name = cleanStr(body.name, 60)
        if (!name) return sendError(res, 400, 'INVALID_INPUT', '专题名称不能为空')
        const cat = { id: uid(), name, sort: Math.round(clampNum(body.sort, 0, 9999, db.categories.length + 1)) }
        db.categories.push(cat); saveDb()
        return sendJson(res, 201, { ok: true, category: cat })
      }
    }
    const catMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)$/)
    if (catMatch) {
      const cat = db.categories.find((c) => c.id === decodeURIComponent(catMatch[1]))
      if (!cat) return sendError(res, 404, 'NOT_FOUND', '专题不存在')
      if (method === 'PUT') {
        const body = await readBody(req)
        const name = cleanStr(body.name ?? cat.name, 60)
        if (!name) return sendError(res, 400, 'INVALID_INPUT', '专题名称不能为空')
        cat.name = name; cat.sort = Math.round(clampNum(body.sort ?? cat.sort, 0, 9999, cat.sort))
        saveDb(); return sendJson(res, 200, { ok: true, category: cat })
      }
      if (method === 'DELETE') {
        db.categories = db.categories.filter((c) => c.id !== cat.id)
        saveDb(); return sendJson(res, 200, { ok: true })
      }
    }
    if (pathname === '/api/admin/courses') {
      if (method === 'GET') {
        const list = [...db.courses].sort((a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt))
          .map((c) => ({ ...c, categoryName: catName(c.categoryId), questionCount: db.questions.filter((q) => q.courseId === c.id).length, completedCount: db.progress.filter((p) => p.courseId === c.id && p.completed).length }))
        return sendJson(res, 200, { ok: true, courses: list })
      }
      if (method === 'POST') {
        const body = await readBody(req)
        const { value, error } = parseCourse(body)
        if (error) return sendError(res, 400, 'INVALID_INPUT', error)
        const course = { id: uid(), ...value, createdAt: nowIso(), updatedAt: nowIso() }
        db.courses.push(course); saveDb()
        return sendJson(res, 201, { ok: true, course })
      }
    }
    const courseMatch = pathname.match(/^\/api\/admin\/courses\/([^/]+)$/)
    if (courseMatch) {
      const course = findCourse(decodeURIComponent(courseMatch[1]))
      if (!course) return sendError(res, 404, 'NOT_FOUND', '课程不存在')
      if (method === 'PUT') {
        const body = await readBody(req)
        const { value, error } = parseCourse(body, course)
        if (error) return sendError(res, 400, 'INVALID_INPUT', error)
        Object.assign(course, value, { updatedAt: nowIso() }); saveDb()
        return sendJson(res, 200, { ok: true, course })
      }
      if (method === 'DELETE') {
        db.courses = db.courses.filter((c) => c.id !== course.id)
        db.questions = db.questions.filter((q) => q.courseId !== course.id)
        saveDb(); return sendJson(res, 200, { ok: true })
      }
    }
    if (pathname === '/api/admin/students/import' && method === 'POST') {
      const body = await readBody(req)
      const text = cleanText(body.text, 200000)
      if (!text) return sendError(res, 400, 'INVALID_INPUT', '请粘贴名单（每行：姓名,单位,手机号）')
      let added = 0; let skipped = 0; const errors = []
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      lines.forEach((line, idx) => {
        const parts = line.split(/[,，\t;；]/).map((s) => s.trim())
        if (idx === 0 && /姓名/.test(parts[0]) && /手机|电话/.test(line)) return
        let name = ''; let org = ''; let phone = ''
        if (parts.length >= 3) { [name, org, phone] = parts }
        else if (parts.length === 2) { [name, phone] = parts }
        else { errors.push(`第${idx + 1}行格式不对`); skipped += 1; return }
        phone = normalizePhone(phone)
        if (!name || !validPhone(phone)) { errors.push(`第${idx + 1}行姓名/手机号不对`); skipped += 1; return }
        if (db.students.some((s) => s.phone === phone)) { skipped += 1; return }
        db.students.push({ id: uid(), name: cleanStr(name, 50), org: cleanStr(org, 80), phone, createdAt: nowIso() })
        added += 1
      })
      saveDb()
      return sendJson(res, 200, { ok: true, added, skipped, errors: errors.slice(0, 10), total: db.students.length })
    }
    if (pathname === '/api/admin/students') {
      if (method === 'GET') {
        const q = (query.get('q') || '').trim().toLowerCase()
        let list = [...db.students].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        if (q) list = list.filter((s) => s.name.toLowerCase().includes(q) || s.org.toLowerCase().includes(q) || s.phone.includes(q))
        return sendJson(res, 200, { ok: true, students: list.map((s) => ({ ...s, stats: studentStats(s.id) })) })
      }
      if (method === 'POST') {
        const body = await readBody(req)
        const name = cleanStr(body.name, 50); const org = cleanStr(body.org, 80); const phone = normalizePhone(body.phone)
        if (!name || !validPhone(phone)) return sendError(res, 400, 'INVALID_INPUT', '请填写姓名和正确的手机号')
        if (db.students.some((s) => s.phone === phone)) return sendError(res, 409, 'DUPLICATE', '该手机号已在名单中')
        const student = { id: uid(), name, org, phone, createdAt: nowIso() }
        db.students.push(student); saveDb()
        return sendJson(res, 201, { ok: true, student })
      }
    }
    const stuMatch = pathname.match(/^\/api\/admin\/students\/([^/]+)$/)
    if (stuMatch) {
      const student = findStudent(decodeURIComponent(stuMatch[1]))
      if (!student) return sendError(res, 404, 'NOT_FOUND', '学员不存在')
      if (method === 'PUT') {
        const body = await readBody(req)
        const name = cleanStr(body.name ?? student.name, 50)
        const org = cleanStr(body.org ?? student.org, 80)
        const phone = normalizePhone(body.phone ?? student.phone)
        if (!name || !validPhone(phone)) return sendError(res, 400, 'INVALID_INPUT', '请填写姓名和正确的手机号')
        if (db.students.some((s) => s.id !== student.id && s.phone === phone)) return sendError(res, 409, 'DUPLICATE', '该手机号已在名单中')
        Object.assign(student, { name, org, phone }); saveDb()
        return sendJson(res, 200, { ok: true, student })
      }
      if (method === 'DELETE') {
        db.students = db.students.filter((s) => s.id !== student.id)
        db.progress = db.progress.filter((p) => p.studentId !== student.id)
        db.checkins = db.checkins.filter((c) => c.studentId !== student.id)
        db.attempts = db.attempts.filter((a) => a.studentId !== student.id)
        saveDb(); return sendJson(res, 200, { ok: true })
      }
    }
    if (pathname === '/api/admin/questions') {
      if (method === 'GET') {
        const courseId = query.get('courseId') || ''
        let list = [...db.questions].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        if (courseId) list = list.filter((q) => q.courseId === courseId)
        return sendJson(res, 200, { ok: true, questions: list.map((q) => ({ ...q, courseTitle: findCourse(q.courseId)?.title || '' })) })
      }
      if (method === 'POST') {
        const body = await readBody(req)
        const { value, error } = parseQuestion(body)
        if (error) return sendError(res, 400, 'INVALID_INPUT', error)
        const question = { id: uid(), ...value, createdAt: nowIso() }
        db.questions.push(question); saveDb()
        return sendJson(res, 201, { ok: true, question })
      }
    }
    const qMatch = pathname.match(/^\/api\/admin\/questions\/([^/]+)$/)
    if (qMatch) {
      const question = db.questions.find((q) => q.id === decodeURIComponent(qMatch[1]))
      if (!question) return sendError(res, 404, 'NOT_FOUND', '题目不存在')
      if (method === 'PUT') {
        const body = await readBody(req)
        const { value, error } = parseQuestion(body, question)
        if (error) return sendError(res, 400, 'INVALID_INPUT', error)
        Object.assign(question, value); saveDb()
        return sendJson(res, 200, { ok: true, question })
      }
      if (method === 'DELETE') {
        db.questions = db.questions.filter((q) => q.id !== question.id)
        saveDb(); return sendJson(res, 200, { ok: true })
      }
    }
    if (pathname === '/api/admin/stats' && method === 'GET') {
      const students = db.students.map((s) => ({ id: s.id, name: s.name, org: s.org, phone: s.phone, ...studentStats(s.id) }))
        .sort((a, b) => b.totalMinutes - a.totalMinutes)
      const orgMap = new Map()
      for (const s of students) {
        const key = s.org || '未填写单位'
        const o = orgMap.get(key) || { org: key, studentCount: 0, totalMinutes: 0, completedCourses: 0, checkinDays: 0 }
        o.studentCount += 1; o.totalMinutes += s.totalMinutes; o.completedCourses += s.completedCourses; o.checkinDays += s.checkinDays
        orgMap.set(key, o)
      }
      const orgs = [...orgMap.values()].map((o) => ({ ...o, avgMinutes: o.studentCount ? Math.round((o.totalMinutes / o.studentCount) * 10) / 10 : 0 }))
        .sort((a, b) => b.avgMinutes - a.avgMinutes)
      return sendJson(res, 200, { ok: true, students, orgs, totalCourses: publishedCourses().length })
    }
    if (pathname === '/api/admin/stats/export.csv' && method === 'GET') {
      const students = db.students.map((s) => ({ ...s, ...studentStats(s.id) })).sort((a, b) => b.totalMinutes - a.totalMinutes)
      const rows = [['姓名', '单位', '手机号', '总学时(分钟)', '完成课程', '课程总数', '完成率%', '打卡天数', '连续打卡', '今日学时(分钟)'],
        ...students.map((s) => [s.name, s.org, s.phone, s.totalMinutes, s.completedCourses, s.totalCourses, s.completionRate, s.checkinDays, s.streak, s.todayMinutes])]
      const csv = '\uFEFF' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n') + '\r\n'
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent('学习统计.csv')}`, 'Cache-Control': 'no-store' })
      return res.end(csv)
    }
    return sendError(res, 404, 'NOT_FOUND', '接口不存在。')
  }
  return sendError(res, 404, 'NOT_FOUND', '接口不存在。')
}

/* 静态文件 */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.map': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8' }
function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
  try { rel = decodeURIComponent(rel) } catch {}
  const filePath = path.normalize(path.join(DIST, rel))
  if (!filePath.startsWith(DIST)) { res.writeHead(403); return res.end('Forbidden') }
  fs.stat(filePath, (err, stat) => {
    if (!err && stat.isFile()) {
      const ext = path.extname(filePath).toLowerCase()
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' })
      if (req.method === 'HEAD') return res.end()
      return fs.createReadStream(filePath).pipe(res)
    }
    const indexPath = path.join(DIST, 'index.html')
    if (fs.existsSync(indexPath)) {
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' })
      if (req.method === 'HEAD') return res.end()
      return fs.createReadStream(indexPath).pipe(res)
    }
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('前端尚未构建：请先执行 npm install && npm run build')
  })
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res)
  try {
    const url = new URL(req.url || '/', 'http://localhost')
    let pathname = url.pathname
    if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(BASE_PATH + '/'))) pathname = pathname.slice(BASE_PATH.length) || '/'
    if (pathname.startsWith('/api/')) await handleApi(req, res, pathname, url.searchParams)
    else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, pathname)
    else sendError(res, 405, 'METHOD_NOT_ALLOWED', '方法不允许')
  } catch (err) {
    console.error('[learn] 请求处理出错：', err)
    if (!res.headersSent) sendError(res, err.status || 500, 'SERVER_ERROR', err.status ? err.message : '服务器内部错误，请稍后再试。')
    else res.end()
  }
})
server.listen(PORT, HOST, () => {
  console.log(`[learn] 在线学习服务已启动 http://${HOST}:${PORT}/`)
  console.log(`[learn] 数据文件：${DATA_FILE}（课程 ${db.courses.length}，学员 ${db.students.length}）`)
})
