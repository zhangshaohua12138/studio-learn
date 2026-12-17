<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api.js'
const emit = defineEmits(['unauthorized'])
const form = reactive({ dailyMinutes: 15, quizMaxAttempts: 3, minStudyRatioPercent: 50 })
const loading = ref(true); const saving = ref(false)
async function load() {
  try {
    const d = await api.getSettings()
    form.dailyMinutes = d.settings.dailyMinutes
    form.quizMaxAttempts = d.settings.quizMaxAttempts
    form.minStudyRatioPercent = Math.round(d.settings.minStudyRatio * 100)
  } catch (e) { if (e.status === 401) emit('unauthorized'); else ElMessage.error(e.message) }
  finally { loading.value = false }
}
async function save() {
  saving.value = true
  try {
    await api.saveSettings({ dailyMinutes: form.dailyMinutes, quizMaxAttempts: form.quizMaxAttempts, minStudyRatio: form.minStudyRatioPercent / 100 })
    ElMessage.success('设置已保存')
  } catch (e) { ElMessage.error(e.message) } finally { saving.value = false }
}
onMounted(load)
</script>
<template>
  <el-card v-loading="loading" shadow="never" class="panel">
    <template #header><b>学习与打卡设置</b></template>
    <el-form label-width="180px" style="max-width:560px">
      <el-form-item label="每日打卡需学满（分钟）">
        <el-input-number v-model="form.dailyMinutes" :min="1" :max="600" />
        <div class="muted small tip">学员当天计入学时达到这个数，即可打卡（达标自动打卡）。</div>
      </el-form-item>
      <el-form-item label="每课测验最多次数">
        <el-input-number v-model="form.quizMaxAttempts" :min="1" :max="20" />
      </el-form-item>
      <el-form-item label="计学时最短学习比例（%）">
        <el-input-number v-model="form.minStudyRatioPercent" :min="0" :max="100" />
        <div class="muted small tip">防刷：实际学习时长达到课程学时的这个比例，才能点完成计学时。例如课程 10 分钟、比例 50%，至少学 5 分钟。时长由服务端计时。</div>
      </el-form-item>
      <el-form-item><el-button type="primary" :loading="saving" @click="save">保存设置</el-button></el-form-item>
    </el-form>
  </el-card>
</template>
<style scoped>
.panel { border-radius: 18px; }
.tip { margin-top: 4px; line-height: 1.6; }
</style>
