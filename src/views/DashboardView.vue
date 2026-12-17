<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Calendar, Collection, Reading, Trophy, User } from '@element-plus/icons-vue'
import QrCard from '../components/QrCard.vue'
import { api, studentUrl } from '../api.js'
const emit = defineEmits(['unauthorized', 'navigate'])
const stats = ref(null)
const ranking = ref([])
const loading = ref(true)
async function load() {
  loading.value = true
  try {
    const d = await api.dashboard()
    stats.value = d.stats; ranking.value = d.ranking
  } catch (e) {
    if (e.status === 401) emit('unauthorized')
    else ElMessage.error(e.message)
  } finally { loading.value = false }
}
onMounted(load)
</script>
<template>
  <div v-loading="loading">
    <div v-if="stats" class="stat-grid">
      <div class="stat-card"><div class="stat-icon blue"><el-icon><Collection /></el-icon></div><div><div class="stat-value">{{ stats.publishedCount }}</div><div class="stat-label">已上架课程（共 {{ stats.courseCount }}）</div></div></div>
      <div class="stat-card"><div class="stat-icon pink"><el-icon><User /></el-icon></div><div><div class="stat-value">{{ stats.studentCount }}</div><div class="stat-label">学员人数</div></div></div>
      <div class="stat-card"><div class="stat-icon green"><el-icon><Reading /></el-icon></div><div><div class="stat-value">{{ stats.totalMinutes }}</div><div class="stat-label">累计学时（分钟）</div></div></div>
      <div class="stat-card"><div class="stat-icon orange"><el-icon><Calendar /></el-icon></div><div><div class="stat-value">{{ stats.todayCheckins }}</div><div class="stat-label">今日打卡（完成课程 {{ stats.todayCompletions }}）</div></div></div>
    </div>
    <el-row :gutter="16" class="dash-row">
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel">
          <template #header><span class="head-left"><b>学员学习入口</b><span class="muted small">发到群里或打印张贴，学员扫码用姓名+手机号登录</span></span></template>
          <QrCard :url="studentUrl()" title="在线学习" subtitle="请用手机扫码，姓名+手机号登录学习" />
        </el-card>
      </el-col>
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel">
          <template #header>
            <b class="head-left"><el-icon><Trophy /></el-icon>学时排行榜</b>
            <el-button link type="primary" @click="emit('navigate', 'board')">打开大屏</el-button>
          </template>
          <el-table :data="ranking" size="small" empty-text="暂无学员，先去导入名单">
            <el-table-column type="index" label="#" width="44" />
            <el-table-column prop="name" label="姓名" />
            <el-table-column prop="org" label="单位" show-overflow-tooltip />
            <el-table-column prop="totalMinutes" label="学时(分钟)" width="100" />
            <el-table-column prop="checkinDays" label="打卡天数" width="90" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>
<style scoped>
/* 两张并排卡片等高、底边对齐 */
.dash-row { align-items: stretch; row-gap: 16px; }
.dash-row .el-col { display: flex; }
.panel {
  border-radius: 18px;
  flex: 1;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.panel :deep(.el-card__body) { flex: 1; }
.head-left { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
</style>
