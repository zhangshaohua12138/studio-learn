<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { api } from '../api.js'
const ranking = ref([]); const totalCourses = ref(0); const error = ref('')
let timer = null
async function load() {
  try { const d = await api.ranking(); ranking.value = d.ranking; totalCourses.value = d.totalCourses; error.value = '' }
  catch (e) { error.value = e.message }
}
onMounted(() => { load(); timer = setInterval(load, 15000) })
onBeforeUnmount(() => clearInterval(timer))
const medal = (i) => ['🥇', '🥈', '🥉'][i] || `${i + 1}`
</script>
<template>
  <div class="board">
    <h1>🏆 学习排行榜</h1>
    <p class="sub">共 {{ totalCourses }} 节课程 · 按累计学时排名 · 自动刷新</p>
    <p v-if="error" class="err">{{ error }}</p>
    <div class="list">
      <div v-for="(r, i) in ranking" :key="i" class="row" :class="{ top: i < 3 }">
        <span class="rank">{{ medal(i) }}</span>
        <span class="name">{{ r.name }}</span>
        <span class="org">{{ r.org }}</span>
        <span class="meta">完成 {{ r.completedCourses }} 课 · 打卡 {{ r.checkinDays }} 天</span>
        <span class="mins">{{ r.totalMinutes }} <small>分钟</small></span>
      </div>
      <p v-if="!ranking.length && !error" class="empty">暂无学员数据</p>
    </div>
  </div>
</template>
<style scoped>
.board { min-height: 100vh; background: linear-gradient(160deg, #0f2a52, #1d4e9e 60%, #2f7bff); color: #fff; padding: 40px 5vw 60px; }
h1 { text-align: center; font-size: clamp(30px, 5vw, 54px); margin: 0; letter-spacing: 2px; }
.sub { text-align: center; opacity: .85; margin: 10px 0 30px; font-size: clamp(14px, 2vw, 19px); }
.list { max-width: 980px; margin: 0 auto; display: flex; flex-direction: column; gap: 10px; }
.row { display: flex; align-items: center; gap: 16px; background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.25); border-radius: 16px; padding: 14px 22px; font-size: clamp(15px, 2.2vw, 22px); }
.row.top { background: rgba(255, 196, 0, .22); border-color: rgba(255,196,0,.6); }
.rank { width: 52px; text-align: center; font-weight: 800; }
.name { font-weight: 800; min-width: 110px; }
.org { opacity: .85; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta { opacity: .85; font-size: .82em; }
.mins { font-weight: 800; color: #ffd75e; min-width: 120px; text-align: right; }
.empty, .err { text-align: center; opacity: .9; }
@media (max-width: 640px) { .meta { display: none; } .name { min-width: 76px; } }
</style>
