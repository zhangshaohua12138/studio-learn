<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api.js'
const emit = defineEmits(['unauthorized'])
const students = ref([]); const orgs = ref([]); const loading = ref(true)
async function load() {
  loading.value = true
  try { const d = await api.stats(); students.value = d.students; orgs.value = d.orgs }
  catch (e) { if (e.status === 401) emit('unauthorized'); else ElMessage.error(e.message) }
  finally { loading.value = false }
}
async function exportCsv() { try { await api.exportStats() } catch (e) { ElMessage.error(e.message) } }
onMounted(load)
</script>
<template>
  <div v-loading="loading">
    <el-card shadow="never" class="panel">
      <div class="toolbar"><b>单位汇总</b><span class="spacer" /><el-button type="primary" @click="exportCsv">导出学员统计 CSV</el-button></div>
      <el-table :data="orgs" empty-text="暂无数据">
        <el-table-column prop="org" label="单位" min-width="180" />
        <el-table-column prop="studentCount" label="人数" width="80" />
        <el-table-column prop="totalMinutes" label="总学时(分钟)" width="120" />
        <el-table-column prop="avgMinutes" label="人均学时" width="100" />
        <el-table-column prop="completedCourses" label="完成课程(人次)" width="140" />
        <el-table-column prop="checkinDays" label="打卡(人天)" width="110" />
      </el-table>
    </el-card>
    <el-card shadow="never" class="panel">
      <div class="toolbar"><b>学员明细</b><span class="muted small">按总学时排序</span></div>
      <el-table :data="students" empty-text="暂无学员">
        <el-table-column type="index" label="#" width="48" />
        <el-table-column prop="name" label="姓名" width="110" />
        <el-table-column prop="org" label="单位" min-width="150" show-overflow-tooltip />
        <el-table-column prop="phone" label="手机号" width="135" />
        <el-table-column prop="totalMinutes" label="总学时" width="90" />
        <el-table-column label="完成课程" width="110"><template #default="{ row }">{{ row.completedCourses }}/{{ row.totalCourses }}</template></el-table-column>
        <el-table-column label="完成率" width="90"><template #default="{ row }">{{ row.completionRate }}%</template></el-table-column>
        <el-table-column prop="checkinDays" label="打卡天数" width="90" />
        <el-table-column prop="streak" label="连续打卡" width="90" />
        <el-table-column prop="todayMinutes" label="今日学时" width="90" />
      </el-table>
    </el-card>
  </div>
</template>
<style scoped>.panel { border-radius: 18px; margin-bottom: 16px; }</style>
