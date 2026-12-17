<script setup>
import { Collection, DataAnalysis, EditPen, Monitor, Reading, Setting, Trophy, User } from '@element-plus/icons-vue'
defineProps({ active: { type: String, required: true }, collapsed: { type: Boolean, default: false } })
const emit = defineEmits(['select'])
const items = [
  { index: 'dashboard', label: '工作台', icon: Reading },
  { index: 'courses', label: '课程管理', icon: Collection },
  { index: 'students', label: '学员名单', icon: User },
  { index: 'questions', label: '测验题库', icon: EditPen },
  { index: 'stats', label: '统计报表', icon: DataAnalysis },
  { index: 'board', label: '排行榜大屏', icon: Trophy },
  { index: 'settings', label: '学习设置', icon: Setting },
]
</script>
<template>
  <div class="side-menu-wrap">
    <el-menu :default-active="active" :collapse="collapsed" class="side-menu" @select="(i) => emit('select', i)">
      <el-menu-item v-for="it in items" :key="it.index" :index="it.index">
        <el-icon><component :is="it.icon" /></el-icon>
        <template #title>{{ it.label }}</template>
      </el-menu-item>
    </el-menu>
    <div v-if="!collapsed" class="menu-tip">
      <el-icon><Monitor /></el-icon>
      <span>学员扫码用姓名+手机号登录学习；排行榜大屏可投屏展示。</span>
    </div>
  </div>
</template>
<style scoped>
.side-menu-wrap { display: flex; flex-direction: column; height: 100%; }
.side-menu { border-right: none; flex: 1; }
.menu-tip { margin: 12px; padding: 10px 12px; border-radius: 12px; background: #eef5ff; color: #5b7a99; font-size: 12.5px; line-height: 1.6; display: flex; gap: 8px; }
</style>
