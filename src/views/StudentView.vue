<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref} from 'vue'
import { ElMessage} from 'element-plus'
import { Calendar, Reading, Trophy, VideoPlay} from '@element-plus/icons-vue'
import { api, getStudentToken, setStudentToken, QTYPE_LABELS} from '../api.js'

const loggedIn = ref(Boolean(getStudentToken()))
const loginForm = reactive({ name: '', phone: ''})
const logging = ref(false)
const home = ref(null)
const loading = ref(false)
const tab = ref('courses')
const activeCat = ref('')
// 课程学习
const course = ref(null); const progress = ref(null); const studying = ref(false)
let beatTimer = null
// 测验
const quiz = ref(null); const quizAnswers = reactive({}); const quizResult = ref(null); const submittingQuiz = ref(false)

const filteredCourses = computed(() => {
if (!home.value) return []
return activeCat.value? home.value.courses.filter((c) => c.categoryId === activeCat.value): home.value.courses
})
const calDays = computed(() => {
const now = new Date(); const y = now.getFullYear(); const m = now.getMonth()
const first = new Date(y, m, 1); const days = new Date(y, m + 1, 0).getDate()
const set = new Set(home.value?.checkinDates || [])
const cells = []
for (let i = 0; i < (first.getDay() + 6) % 7; i++) cells.push(null)
for (let d = 1; d <= days; d++) {
const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
cells.push({ d, key, checked: set.has(key), today: d === now.getDate()})
}
return cells
})
const monthLabel = computed(() => { const n = new Date(); return `${n.getFullYear()} 年 ${n.getMonth() + 1} 月`})

async function doLogin() {
if (!loginForm.name.trim() ||!loginForm.phone.trim()) return ElMessage.warning('请填写姓名和手机号')
logging.value = true
try {
const d = await api.studentLogin(loginForm.name.trim(), loginForm.phone.trim())
setStudentToken(d.token); loggedIn.value = true
ElMessage.success(`欢迎，${d.student.name}`)
loadHome()
} catch (e) { ElMessage.error(e.message)} finally { logging.value = false}
}
function logout() { stopBeat(); setStudentToken(''); loggedIn.value = false; home.value = null; course.value = null}
async function loadHome() {
loading.value = true
try { home.value = await api.studentHome()}
catch (e) { if (e.status === 401) logout(); else ElMessage.error(e.message)}
finally { loading.value = false}
}
async function openCourse(c) {
try {
const d = await api.studentCourse(c.id)
course.value = d.course; progress.value = d.progress
quiz.value = null; quizResult.value = null
window.scrollTo({ top: 0})
startBeat()
} catch (e) { ElMessage.error(e.message)}
}
function closeCourse() { stopBeat(); course.value = null; loadHome()}
function startBeat() {
stopBeat()
if (progress.value?.completed) return
beatTimer = setInterval(async () => {
if (!course.value || document.hidden) return
try {
const d = await api.heartbeat(course.value.id)
if (progress.value) { progress.value.seconds = d.seconds; progress.value.needSeconds = d.needSeconds}
} catch {}
}, 15000)
}
function stopBeat() { if (beatTimer) { clearInterval(beatTimer); beatTimer = null}}
async function complete() {
studying.value = true
try {
// 先补一次心跳结算时长
try { const d = await api.heartbeat(course.value.id); if (progress.value) progress.value.seconds = d.seconds} catch {}
const d = await api.completeCourse(course.value.id)
ElMessage.success(d.message)
progress.value.completed = true
stopBeat(); loadHome()
} catch (e) { ElMessage.warning(e.message)} finally { studying.value = false}
}
async function doCheckin() {
try { const d = await api.checkin(); ElMessage.success(d.message); loadHome()}
catch (e) { ElMessage.warning(e.message)}
}
async function openQuiz() {
try {
const d = await api.quiz(course.value.id)
if (!d.questions.length) return ElMessage.info('本课暂无测验题')
quiz.value = d; quizResult.value = null
for (const k of Object.keys(quizAnswers)) delete quizAnswers[k]
for (const q of d.questions) quizAnswers[q.id] = q.type === 'multi'? []: ''
} catch (e) { ElMessage.error(e.message)}
}
async function submitQuiz() {
const answers = {}
for (const q of quiz.value.questions) {
const v = quizAnswers[q.id]
answers[q.id] = Array.isArray(v)? v: (v? [v]: [])
}
submittingQuiz.value = true
try {
quizResult.value = await api.submitQuiz(course.value.id, answers)
ElMessage.success(`得分 ${quizResult.value.score} 分`)
} catch (e) { ElMessage.warning(e.message)} finally { submittingQuiz.value = false}
}
const fmtSec = (s) => `${Math.floor((s || 0) / 60)} 分 ${String((s || 0) % 60).padStart(2, '0')} 秒`
onMounted(() => { if (loggedIn.value) loadHome()})
onBeforeUnmount(stopBeat)
</script>
<template>
<div class="student-page">
<header class="topbar">
<span class="brand"><el-icon><Reading /></el-icon> 在线学习</span>
<span v-if="loggedIn && home" class="who">{{ home.student.name}}<span v-if="home.student.org"> · {{ home.student.org}}</span>
<el-button link class="logout" @click="logout">退出</el-button>
</span>
</header>

<div v-if="!loggedIn" class="login-wrap">
<el-card shadow="never" class="login-card">
<h2>学员登录</h2>
<p class="muted">用名单里的姓名 + 手机号登录，无需密码</p>
<el-form @submit.prevent="doLogin">
<el-form-item><el-input v-model="loginForm.name" placeholder="姓名" size="large" autocomplete="name" /></el-form-item>
<el-form-item><el-input v-model="loginForm.phone" placeholder="手机号" size="large" type="tel" inputmode="tel" autocomplete="tel" /></el-form-item>
<el-button type="primary" size="large" class="full" :loading="logging" native-type="submit">开始学习</el-button>
</el-form>
</el-card>
</div>

<!-- 课程学习页 -->
<main v-else-if="course" class="main">
<el-button link type="primary" @click="closeCourse">← 返回课程列表</el-button>
<el-card shadow="never" class="panel">
<h2 class="course-title">{{ course.title}}</h2>
<p class="muted">{{ course.categoryName}} · 学时 {{ course.minutes}} 分钟</p>
<p v-if="course.summary" class="summary">{{ course.summary}}</p>
<div v-if="course.videoUrl" class="video-box">
<el-button type="primary" :icon="VideoPlay" tag="a" :href="course.videoUrl" target="_blank" rel="noopener">观看视频课程</el-button>
</div>
<div class="content">{{ course.content || '（本课暂无图文内容）'}}</div>
<p v-if="course.attachUrl"><el-link type="primary" :href="course.attachUrl" target="_blank" rel="noopener">下载附件资料</el-link></p>
<el-divider />
<div v-if="progress?.completed" class="done">✅ 本课已完成，已计学时 {{ progress.creditedMinutes}} 分钟</div>
<div v-else class="study-bar">
<div>
<div>已学习 <b>{{ fmtSec(progress?.seconds)}}</b>，学满 <b>{{ fmtSec(progress?.needSeconds)}}</b> 可完成计学时</div>
<el-progress :percentage="Math.min(100, Math.round(((progress?.seconds || 0) / Math.max(1, progress?.needSeconds || 1)) * 100))" />
</div>
<el-button type="primary" size="large" :loading="studying" @click="complete">完成学习</el-button>
</div>
<el-divider />
<div v-if="!quiz">
<el-button type="success" plain @click="openQuiz">做随堂测验</el-button>
</div>
<div v-else>
<h3>随堂测验 <span class="muted small">已答 {{ quiz.attemptsUsed}}/{{ quiz.attemptsMax}} 次</span></h3>
<div v-for="(q, i) in quiz.questions" :key="q.id" class="quiz-q">
<p><b>{{ i + 1}}. {{ q.title}}</b></p>
<el-checkbox-group v-if="q.type === 'multi'" v-model="quizAnswers[q.id]" :disabled="Boolean(quizResult)">
<el-checkbox v-for="o in q.options" :key="o.id" :value="o.id" class="opt">{{ o.label}}</el-checkbox>
</el-checkbox-group>
<el-radio-group v-else v-model="quizAnswers[q.id]" :disabled="Boolean(quizResult)">
<el-radio v-for="o in q.options" :key="o.id" :value="o.id" class="opt">{{ o.label}}</el-radio>
</el-radio-group>
</div>
<el-button v-if="!quizResult" type="primary" :loading="submittingQuiz" @click="submitQuiz">提交测验</el-button>
<div v-if="quizResult" class="quiz-result">
<el-alert :title="`得分 ${quizResult.score} 分（答对 ${quizResult.correct}/${quizResult.total}）`" :type="quizResult.score >= 60? 'success': 'warning'" show-icon :closable="false" />
<div v-for="(d, i) in quizResult.detail" :key="d.id" class="detail" :class="{ wrong:!d.correct}">
<p><b>{{ i + 1}}. {{ d.title}}</b> {{ d.correct? '✅': '❌'}}</p>
<p class="small">正确答案：{{ d.answer.map((id) => d.options.find((o) => o.id === id)?.label).join('；')}}</p>
<p v-if="d.explain" class="small muted">解析：{{ d.explain}}</p>
</div>
<el-button @click="openQuiz">再答一次</el-button>
</div>
</div>
</el-card>
</main>

<!-- 首页 -->
<main v-else class="main" v-loading="loading">
<template v-if="home">
<div class="stat-grid">
<div class="stat-card"><div class="stat-icon blue"><el-icon><Reading /></el-icon></div><div><div class="stat-value">{{ home.stats.totalMinutes}}</div><div class="stat-label">累计学时（分钟）</div></div></div>
<div class="stat-card"><div class="stat-icon green"><el-icon><Calendar /></el-icon></div><div><div class="stat-value">{{ home.stats.streak}} 天</div><div class="stat-label">连续打卡（共 {{ home.stats.checkinDays}} 天）</div></div></div>
<div class="stat-card"><div class="stat-icon orange"><el-icon><Trophy /></el-icon></div><div><div class="stat-value">{{ home.stats.completedCourses}}/{{ home.stats.totalCourses}}</div><div class="stat-label">完成课程 · 完成率 {{ home.stats.completionRate}}%</div></div></div>
</div>
<el-card shadow="never" class="panel daily">
<div>
<b>今日任务</b>：学满 {{ home.settings.dailyMinutes}} 分钟打卡
<span class="muted">（今日已学 {{ home.stats.todayMinutes}} 分钟）</span>
<el-progress :percentage="Math.min(100, Math.round((home.stats.todayMinutes / home.settings.dailyMinutes) * 100))" style="margin-top:8px" />
</div>
<el-button type="primary" size="large" :disabled="home.stats.checkedToday" @click="doCheckin">
{{ home.stats.checkedToday? '今日已打卡 ✅': '打卡'}}
</el-button>
</el-card>
<el-tabs v-model="tab">
<el-tab-pane label="课程列表" name="courses">
<div class="cat-filter">
<el-tag :type="!activeCat? 'primary': 'info'" class="cat-tag" @click="activeCat = ''">全部</el-tag>
<el-tag v-for="cat in home.categories" :key="cat.id" :type="activeCat === cat.id? 'primary': 'info'" class="cat-tag" @click="activeCat = cat.id">{{ cat.name}}</el-tag>
</div>
<div class="course-grid">
<el-card v-for="c in filteredCourses" :key="c.id" shadow="hover" class="course-card" @click="openCourse(c)">
<div class="course-head"><b>{{ c.title}}</b><el-tag v-if="c.progress?.completed" type="success" size="small">已完成</el-tag></div>
<p class="muted small">{{ c.categoryName}} · {{ c.minutes}} 分钟<span v-if="c.hasVideo"> · 含视频</span><span v-if="c.questionCount"> · 测验 {{ c.questionCount}} 题</span></p>
<p class="summary">{{ c.summary}}</p>
</el-card>
<p v-if="!filteredCourses.length" class="muted">暂无课程</p>
</div>
</el-tab-pane>
<el-tab-pane label="打卡日历" name="calendar">
<el-card shadow="never" class="panel">
<b>{{ monthLabel}}</b>
<div class="cal">
<span v-for="w in ['一','二','三','四','五','六','日']" :key="w" class="cal-h">{{ w}}</span>
<span v-for="(cell, i) in calDays" :key="i" class="cal-d" :class="{ checked: cell?.checked, today: cell?.today}">{{ cell? cell.d: ''}}</span>
</div>
</el-card>
</el-tab-pane>
<el-tab-pane label="排行榜" name="rank">
<el-card shadow="never" class="panel">
<el-table :data="home.ranking" size="small" empty-text="暂无数据">
<el-table-column type="index" label="#" width="48" />
<el-table-column prop="name" label="姓名" />
<el-table-column prop="org" label="单位" show-overflow-tooltip />
<el-table-column prop="totalMinutes" label="学时(分钟)" width="100" />
<el-table-column prop="checkinDays" label="打卡天数" width="90" />
</el-table>
</el-card>
</el-tab-pane>
</el-tabs>
</template>
</main>
</div>
</template>
<style scoped>
.student-page { min-height: 100vh; min-height: 100dvh; background: linear-gradient(180deg, #dbeafe 0, #eef5ff 220px);}
.topbar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding: calc(14px + env(safe-area-inset-top)) 5vw 14px; background: linear-gradient(90deg, #2f7bff, #4f9cff); color: #fff;}
.brand { font-size: 19px; font-weight: 800; display: flex; gap: 8px; align-items: center;}
.who { font-size: 15px;}
.topbar .logout.el-button { color: #fff; margin-left: 2px; padding: 6px 10px; height: auto; border-radius: 8px; transition: background-color 0.18s ease, color 0.18s ease;}
.topbar .logout.el-button:hover, .topbar .logout.el-button:focus-visible { color: #fff; background: rgba(255, 255, 255, 0.16);}
.topbar .logout.el-button:active { color: #fff; background: rgba(255, 255, 255, 0.24);}
.main { max-width: 1080px; margin: 0 auto; padding: 18px 16px calc(50px + env(safe-area-inset-bottom));}
.login-wrap { display: grid; place-items: center; padding: 6dvh 16px calc(24px + env(safe-area-inset-bottom));}
.login-card { width: min(420px, 94vw); border-radius: 20px; padding: 10px 8px;}
.login-card h2 { margin: 6px 0 4px;}
.full { width: 100%; min-height: 52px; font-size: 17px; font-weight: 700;}
.panel { border-radius: 18px; margin-bottom: 16px;}
.daily { display: flex; justify-content: space-between; align-items: center; gap: 18px;}
.daily > div { flex: 1;}
.cat-filter { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px;}
.cat-tag { cursor: pointer; min-height: 40px; padding: 0 16px; font-size: 15px; border-radius: 999px;}
.course-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr)); gap: 14px; align-items: stretch;}
.course-card { border-radius: 16px; cursor: pointer; height: 100%;}
.course-grid > .muted { grid-column: 1 / -1; text-align: center; padding: 28px 0; margin: 0;}
.course-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start;}
.summary { color: #4a6a8a; font-size: 14.5px; line-height: 1.7;}
.course-title { margin: 4px 0;}
.content { white-space: pre-wrap; word-break: break-word; line-height: 1.95; font-size: 16.5px; margin: 14px 0;}
.video-box { margin: 12px 0;}
.study-bar { display: flex; gap: 18px; align-items: center; justify-content: space-between; flex-wrap: wrap;}
.study-bar > div { flex: 1; min-width: 240px;}
.done { color: #1fa36b; font-weight: 700;}
.quiz-q { margin-bottom: 16px;}
.opt { display: flex; align-items: center; margin: 4px 0; min-height: 48px; height: auto; white-space: normal; font-size: 16px; line-height: 1.6;}
.quiz-result { margin-top: 16px;}
.detail { padding: 10px 14px; border-radius: 12px; background: #f2fbf6; margin: 10px 0;}
.detail.wrong { background: #fff5f5;}
.cal { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-top: 14px; max-width: 520px;}
.cal-h { text-align: center; color: #5b7ba3; font-size: 14px;}
.cal-d { text-align: center; padding: 10px 0; border-radius: 10px; background: #f4f8ff;}
.cal-d.checked { background: #2f7bff; color: #fff; font-weight: 800;}
.cal-d.today { outline: 2px solid #e8890c;}
</style>
